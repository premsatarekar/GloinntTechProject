import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EMPLOYEE, PASSWORD, PROJECT, USER, addAllocation, addLeave, addTimesheet, addWorkedExample, anonymous, as, db, find, useTestDatabase,
} from './helpers/testApp.js';

useTestDatabase();

describe('login', () => {
  const login = (email, password) => anonymous().post('/api/auth/login').send({ email, password });

  it('returns a working token and never the password hash', async () => {
    const response = await login(' ADMIN@Example.com ', PASSWORD);
    assert.equal(response.status, 200);
    assert.equal(response.text.includes('passwordHash'), false);
    const me = await anonymous().get('/api/auth/me').set('Authorization', `Bearer ${response.body.data.token}`);
    assert.equal(me.body.data.role, 'ADMIN');
  });

  it('returns 401 for a wrong password, no token, a bad token and a disabled user', async () => {
    assert.equal((await login('admin@example.com', 'wrong')).status, 401);
    assert.equal((await anonymous().get('/api/employees')).status, 401);
    assert.equal((await anonymous().get('/api/employees').set('Authorization', 'Bearer nonsense')).status, 401);
    await db('users').where({ id: USER.e01 }).update({ active: 0 });
    assert.equal((await as('e01').get('/employees')).status, 401);
  });
});

describe('roles', () => {
  it('returns 403 when the role is not enough', async () => {
    const forbidden = [
      as('hr').get('/users'), as('manager1').post('/departments', { name: 'New' }), as('e01').get('/departments'),
      as('hr').get('/timesheets'), as('hr').post('/projects', {}), as('hr').post('/allocations', {}), as('e01').post('/projects', {}),
    ];
    for (const response of await Promise.all(forbidden)) assert.equal(response.status, 403);
  });

  it('hides cost from managers and employees, and budget from HR', async () => {
    assert.equal((await as('admin').get('/employees')).body.data[0].hourlyCost, '800.00');
    assert.equal('hourlyCost' in (await as('manager1').get('/employees')).body.data[0], false);
    const own = await as('e01').get('/employees');
    assert.deepEqual(own.body.data.map((row) => row.id), [EMPLOYEE.e01]);
    assert.equal('hourlyCost' in own.body.data[0], false);
    assert.equal((await as('e01').get(`/employees/${EMPLOYEE.e02}`)).status, 403);
    assert.equal('budget' in (await as('hr').get('/projects')).body.data[0], false);
  });

  it("keeps a manager away from another manager's project", async () => {
    assert.equal((await as('manager1').get(`/projects/${PROJECT.B}`)).status, 403);
    assert.equal((await as('manager1').patch(`/projects/${PROJECT.B}`, { version: 1, name: 'Mine now' })).status, 403);
    assert.equal((await as('manager1').post(`/projects/${PROJECT.B}/transition`, { version: 1, status: 'COMPLETED' })).status, 403);
    assert.equal((await find('projects', PROJECT.B)).name, 'Project B');
  });

  it('hides the hourly cost inside the audit history of an employee', async () => {
    await as('admin').patch(`/employees/${EMPLOYEE.e01}`, { version: 1, hourlyCost: 990 });
    const response = await as('e01').get('/audit-logs');
    assert.equal(response.body.data.length, 1);
    assert.equal(response.text.includes('hourlyCost'), false);
  });
});

describe('employees and departments', () => {
  const body = {
    name: 'New Person', email: 'New.Person@Example.com', departmentId: 1, designation: 'Tester', dailyCapacityHours: 8, hourlyCost: '500.50',
  };

  it('creates an employee and treats the email as unique in any letter case', async () => {
    const response = await as('hr').post('/employees', body);
    assert.equal(response.status, 201);
    assert.equal(response.body.data.email, 'new.person@example.com');
    const again = await as('hr').post('/employees', { ...body, email: 'NEW.PERSON@example.com' });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'EMAIL_IN_USE');
  });

  it('validates capacity and cost', async () => {
    for (const change of [{ dailyCapacityHours: 9 }, { dailyCapacityHours: 7.5 }, { hourlyCost: 0 }, { hourlyCost: 10.123 }]) {
      const response = await as('hr').post('/employees', { ...body, ...change });
      assert.equal(response.status, 400);
      assert.equal(response.body.error.details.fields.length, 1);
    }
  });

  it('pages, filters and sorts on the server', async () => {
    const page = await as('admin').get('/employees?page=2&pageSize=2&sortBy=name&sortOrder=desc');
    assert.deepEqual(page.body.data.map((row) => row.name), ['E03', 'E02']);
    assert.deepEqual(page.body.meta, { page: 2, pageSize: 2, total: 5, totalPages: 3 });
    assert.equal((await as('admin').get('/employees?page=99')).body.data.length, 0);
    for (const query of ['pageSize=101', 'page=0', 'sortBy=hourlyCost', 'sortBy=name;DROP TABLE users']) {
      assert.equal((await as('admin').get(`/employees?${encodeURI(query)}`)).status, 400, query);
    }
  });

  it('treats SQL text in a search as normal text', async () => {
    const response = await as('admin').get(`/employees?search=${encodeURIComponent("' OR 1=1; DROP TABLE employees; --")}`);
    assert.equal(response.status, 200);
    assert.equal(response.body.meta.total, 0);
    assert.equal((await as('admin').get('/employees?search=%25')).body.meta.total, 0);
    assert.equal((await db('employees')).length, 5);
  });

  it('deactivates only when no current or future work is left', async () => {
    await addAllocation({ employeeId: EMPLOYEE.e01, projectId: PROJECT.A, percentage: 50, startDate: '2026-12-07', endDate: '2026-12-11' });
    await addAllocation({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 50 });
    await addLeave({ employeeId: EMPLOYEE.e03, startDate: '2027-02-01', endDate: '2027-02-02', status: 'APPROVED' });
    assert.equal((await as('hr').delete(`/employees/${EMPLOYEE.e01}`)).status, 204);
    assert.equal((await as('hr').delete(`/employees/${EMPLOYEE.e02}`)).status, 409);
    assert.equal((await as('hr').delete(`/employees/${EMPLOYEE.e03}`)).status, 409);
    assert.notEqual((await find('employees', EMPLOYEE.e01)).deletedAt, null);
    assert.equal((await as('e01').get('/auth/me')).status, 401);
  });

  it('starts a new capacity on the next working day, and blocks it during active work', async () => {
    const response = await as('hr').patch(`/employees/${EMPLOYEE.e03}`, { version: 1, dailyCapacityHours: 6 });
    assert.equal(response.status, 200);
    const newest = await db('capacity_history').where({ employeeId: EMPLOYEE.e03 }).orderBy('effectiveFrom', 'desc').first();
    assert.deepEqual([newest.effectiveFrom, newest.dailyCapacityHours], ['2027-01-05', 6]);

    await addAllocation({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 50 });
    assert.equal((await as('hr').patch(`/employees/${EMPLOYEE.e02}`, { version: 1, dailyCapacityHours: 6 })).status, 409);
  });

  it('returns 409 for an old version', async () => {
    const change = (designation) => as('hr').patch(`/employees/${EMPLOYEE.e01}`, { version: 1, designation });
    assert.equal((await change('Lead')).status, 200);
    assert.equal((await change('Junior')).body.error.code, 'VERSION_CONFLICT');
    assert.equal((await find('employees', EMPLOYEE.e01)).designation, 'Lead');
  });

  it('removes only empty departments', async () => {
    assert.equal((await as('hr').delete('/departments/1')).status, 409);
    assert.equal((await as('hr').delete('/departments/2')).status, 204);
    assert.equal((await as('hr').delete('/departments/99')).status, 404);
  });
});

describe('leave', () => {
  const day = { startDate: '2027-01-12', endDate: '2027-01-12' };

  it('employees ask for themselves only, HR asks on behalf', async () => {
    assert.equal((await as('e01').post('/leaves', day)).status, 201);
    assert.equal((await as('e01').post('/leaves', { ...day, employeeId: EMPLOYEE.e02 })).status, 403);
    assert.equal((await as('hr').post('/leaves', { ...day, employeeId: EMPLOYEE.e02 })).status, 201);
    assert.equal((await as('e01').post('/leaves', { startDate: '2027-01-16', endDate: '2027-01-17' })).body.error.code, 'NO_WORKING_DAYS');
  });

  it('employees cancel pending leave, only HR or Admin cancel approved future leave', async () => {
    const pending = await addLeave({ employeeId: EMPLOYEE.e01, ...day });
    const approved = await addLeave({ employeeId: EMPLOYEE.e01, startDate: '2027-02-01', endDate: '2027-02-01', status: 'APPROVED' });
    const body = { version: 1, reason: 'Plans changed' };
    assert.equal((await as('e02').post(`/leaves/${pending}/cancel`, body)).status, 403);
    assert.equal((await as('e01').post(`/leaves/${pending}/cancel`, body)).status, 200);
    assert.equal((await as('e01').post(`/leaves/${approved}/cancel`, body)).status, 403);
    assert.equal((await as('hr').post(`/leaves/${approved}/cancel`, body)).status, 200);
  });
});

describe('project lifecycle', () => {
  const complete = (version = 1) => as('manager1').post(`/projects/${PROJECT.A}/transition`, { version, status: 'COMPLETED' });

  it('releases future days and keeps the past when a project completes', async () => {
    const { a } = await addWorkedExample();
    const future = await addAllocation({
      employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 50, startDate: '2027-02-01', endDate: '2027-02-12',
    });
    const response = await complete();
    assert.equal(response.status, 200);
    const running = await find('allocation_requests', a);
    assert.deepEqual([running.status, running.startDate, running.endDate, running.effectiveEndDate],
      ['APPROVED', '2027-01-04', '2027-01-15', '2027-01-04']);
    assert.equal((await find('allocation_requests', future)).status, 'CANCELLED');
  });

  it('cannot complete with pending requests or open timesheets, and cannot reopen', async () => {
    const id = await addAllocation({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 50, status: 'REQUESTED' });
    assert.equal((await complete()).body.error.code, 'PROJECT_HAS_OPEN_WORK');
    await db('allocation_requests').where({ id }).update({ status: 'REJECTED' });

    const sheet = await addTimesheet({
      employeeId: EMPLOYEE.e02, weekStart: '2027-01-04', entries: [{ projectId: PROJECT.A, workDate: '2027-01-04', hours: 1 }],
    });
    assert.equal((await complete()).body.error.code, 'PROJECT_HAS_OPEN_WORK');
    await db('timesheets').where({ id: sheet }).update({ status: 'APPROVED' });

    assert.equal((await complete()).status, 200);
    const reopen = await as('admin').post(`/projects/${PROJECT.A}/transition`, { version: 2, status: 'ACTIVE' });
    assert.equal(reopen.body.error.code, 'INVALID_STATUS');
  });

  it('never leaves an approved future allocation when completing and approving at once', async () => {
    const id = await addAllocation({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 50, status: 'REQUESTED', startDate: '2027-01-11' });
    await Promise.all([complete(), as('hr').postOnce(`/allocations/${id}/approve`, { version: 1 })]);
    const project = await find('projects', PROJECT.A);
    const allocation = await find('allocation_requests', id);
    assert.equal(project.status === 'COMPLETED' && allocation.status === 'APPROVED', false);
  });

  it('changes dates only while planned', async () => {
    const change = { version: 1, endDate: '2027-04-30' };
    assert.equal((await as('manager1').patch(`/projects/${PROJECT.A}`, change)).body.error.code, 'PROJECT_DATES_LOCKED');
    await db('projects').where({ id: PROJECT.A }).update({ status: 'PLANNED' });
    assert.equal((await as('manager1').patch(`/projects/${PROJECT.A}`, change)).status, 200);
  });
});

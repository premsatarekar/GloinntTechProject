import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  EMPLOYEE, PROJECT, USER, addAllocation, addLeave, addTimesheet, addWorkedExample, as, countAudit, db, find, useTestDatabase,
} from './helpers/testApp.js';

useTestDatabase({ today: '2027-01-15' });
beforeEach(addWorkedExample);

const entry = (projectId, hours, workDate = '2027-01-11') => ({ projectId, hours, workDate });
const owned = (values) => addTimesheet({ employeeId: EMPLOYEE.e01, ...values });

describe('saving entries', () => {
  const save = (id, entries, version = 1) => as('e01').put(`/timesheets/${id}/entries`, { version, entries });

  it('accepts 4.75 h on A and 2.25 h on B', async () => {
    const response = await save(await owned(), [entry(PROJECT.A, 4.75), entry(PROJECT.B, 2.25)]);
    assert.equal(response.status, 200);
    assert.equal(response.body.data.totalHours, 7);
    assert.equal(response.body.data.version, 2);
  });

  it('rejects 5 h on A, because 60% of 8 h is 4.8 h', async () => {
    const id = await owned();
    const response = await save(id, [entry(PROJECT.A, 5)]);
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'TIMESHEET_INVALID');
    assert.equal((await db('time_entries')).length, 0);
  });

  it('rejects wrong hours and dates with 400', async () => {
    const id = await owned();
    const bad = [
      [entry(PROJECT.A, 1.1)], [entry(PROJECT.A, 0)], [entry(PROJECT.A, -1)],
      [entry(PROJECT.A, 1, '2027-01-16')], [entry(PROJECT.A, 1, '2027-01-18')],
      [entry(PROJECT.A, 1), entry(PROJECT.A, 2)],
    ];
    for (const entries of bad) assert.equal((await save(id, entries)).status, 400, JSON.stringify(entries));
  });

  it('rejects days without an allocation and days on leave', async () => {
    const id = await owned();
    assert.equal((await save(id, [entry(PROJECT.C, 1)])).status, 409);
    await addLeave({ employeeId: EMPLOYEE.e01, startDate: '2027-01-12', endDate: '2027-01-12', status: 'APPROVED' });
    assert.equal((await save(id, [entry(PROJECT.A, 1, '2027-01-12')])).status, 409);
  });

  it('keeps the first of two saves made from the same version', async () => {
    const id = await owned();
    const responses = await Promise.all([save(id, [entry(PROJECT.A, 1)]), save(id, [entry(PROJECT.A, 2)])]);
    const winner = responses.find((response) => response.status === 200);
    const loser = responses.find((response) => response.status === 409);
    assert.equal(loser.body.error.code, 'VERSION_CONFLICT');
    assert.equal(Number((await db('time_entries').first()).hours), winner.body.data.totalHours);
  });

  it('allows one timesheet per week, starting on a Monday that is not in the future', async () => {
    const create = (weekStart) => as('e01').post('/timesheets', { weekStart });
    assert.equal((await create('2027-01-11')).status, 201);
    assert.equal((await create('2027-01-11')).body.error.code, 'TIMESHEET_EXISTS');
    assert.equal((await create('2027-01-12')).status, 400);
    assert.equal((await create('2027-01-18')).status, 400);
  });
});

describe('submit and review', () => {
  const bothProjects = [entry(PROJECT.A, 4.75), entry(PROJECT.B, 2.25)];

  it('replays a repeated submit and refuses an empty timesheet', async () => {
    const id = await owned({ entries: bothProjects });
    const first = await as('e01').postOnce(`/timesheets/${id}/submit`, { version: 1 }, 'submit-1');
    const second = await as('e01').postOnce(`/timesheets/${id}/submit`, { version: 1 }, 'submit-1');
    assert.equal(first.status, 200);
    assert.equal(second.text, first.text);
    assert.equal(await countAudit({ entityType: 'TIMESHEET', action: 'SUBMIT' }), 1);

    const empty = await owned({ weekStart: '2027-01-04' });
    assert.equal((await as('e01').postOnce(`/timesheets/${empty}/submit`, { version: 1 })).body.error.code, 'TIMESHEET_EMPTY');
  });

  it('checks the whole timesheet again on submit and on approval', async () => {
    const draft = await owned({ entries: [entry(PROJECT.A, 6)] });
    assert.equal((await as('e01').postOnce(`/timesheets/${draft}/submit`, { version: 1 })).status, 409);
    await db('timesheets').where({ id: draft }).update({ status: 'SUBMITTED' });
    assert.equal((await as('manager1').postOnce(`/timesheets/${draft}/approve`, { version: 1 })).status, 409);
    assert.equal((await find('timesheets', draft)).status, 'SUBMITTED');
  });

  it('needs Admin when the projects have different managers', async () => {
    const id = await owned({ status: 'SUBMITTED', entries: bothProjects });
    assert.equal((await as('manager1').postOnce(`/timesheets/${id}/approve`, { version: 1 })).status, 403);
    assert.equal((await as('hr').postOnce(`/timesheets/${id}/approve`, { version: 1 })).status, 403);
    assert.equal((await as('admin').postOnce(`/timesheets/${id}/approve`, { version: 1 })).status, 200);
  });

  it('shows a manager only the hours of their own projects', async () => {
    const id = await owned({ status: 'SUBMITTED', entries: bothProjects });
    const response = await as('manager1').get(`/timesheets/${id}`);
    assert.deepEqual(response.body.data.entries.map((row) => row.projectId), [PROJECT.A]);
    assert.equal(response.body.data.hiddenEntryCount, 1);
    assert.equal(response.body.data.canReview, false);
  });

  it('lets a manager approve when all projects are theirs, but never their own timesheet', async () => {
    const id = await owned({ status: 'SUBMITTED', entries: [entry(PROJECT.A, 4)] });
    assert.equal((await as('manager1').postOnce(`/timesheets/${id}/approve`, { version: 1 })).status, 200);

    await addAllocation({ employeeId: EMPLOYEE.manager1, projectId: PROJECT.A, percentage: 50 });
    const own = await addTimesheet({ employeeId: EMPLOYEE.manager1, status: 'SUBMITTED', entries: [entry(PROJECT.A, 4)] });
    const response = await as('manager1').postOnce(`/timesheets/${own}/approve`, { version: 1 });
    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, 'SELF_APPROVAL');
  });

  it('goes from rejected to draft, submitted and approved, then stays locked', async () => {
    const id = await owned({ status: 'SUBMITTED', entries: [entry(PROJECT.A, 4)] });
    assert.equal((await as('manager1').post(`/timesheets/${id}/reject`, { version: 1 })).status, 400);
    const rejected = await as('manager1').post(`/timesheets/${id}/reject`, { version: 1, reason: 'Hours are missing' });
    assert.equal(rejected.body.data.rejectionReason, 'Hours are missing');
    assert.equal((await as('e01').post(`/timesheets/${id}/reopen`, { version: 2 })).body.data.status, 'DRAFT');
    assert.equal((await as('e01').put(`/timesheets/${id}/entries`, { version: 3, entries: [entry(PROJECT.A, 4.5)] })).status, 200);
    assert.equal((await as('e01').postOnce(`/timesheets/${id}/submit`, { version: 4 })).status, 200);
    assert.equal((await as('manager1').postOnce(`/timesheets/${id}/approve`, { version: 5 })).status, 200);
    const locked = await as('e01').put(`/timesheets/${id}/entries`, { version: 6, entries: [] });
    assert.equal(locked.body.error.code, 'INVALID_STATUS');
  });

  it('does not show one employee the timesheet of another', async () => {
    const id = await owned({ entries: bothProjects });
    const response = await as('e02').get(`/timesheets/${id}`);
    assert.equal(response.status, 403);
    assert.equal(response.body.data, undefined);
    assert.equal((await as('e02').put(`/timesheets/${id}/entries`, { version: 1, entries: [] })).status, 403);
    assert.equal((await as('manager1').get(`/timesheets/${id}`)).status, 403); // still a draft
  });
});

describe('cost history', () => {
  it('keeps the approved cost of 5,600 after the hourly cost changes', async () => {
    const id = await owned({ status: 'SUBMITTED', entries: [entry(PROJECT.A, 4.75), entry(PROJECT.B, 2.25)] });
    await as('admin').postOnce(`/timesheets/${id}/approve`, { version: 1 });
    const costs = async () => (await as('admin').get('/reports/project-costs')).body.data.map((row) => row.approvedCost);
    assert.deepEqual(await costs(), ['3800.00', '1800.00', '0.00']);

    const changed = await as('admin').patch(`/employees/${EMPLOYEE.e01}`, { version: 1, hourlyCost: 1000 });
    assert.equal(changed.body.data.hourlyCost, '1000.00');
    assert.deepEqual(await costs(), ['3800.00', '1800.00', '0.00']);
  });

  it('does not count submitted hours, and shows a manager only their own projects', async () => {
    await owned({ status: 'SUBMITTED', entries: [entry(PROJECT.A, 4)] });
    const response = await as('manager1').get('/reports/project-costs');
    assert.deepEqual(response.body.data.map((row) => [row.projectId, row.approvedCost]), [[PROJECT.A, '0.00'], [PROJECT.C, '0.00']]);
    assert.equal((await as('hr').get('/reports/project-costs')).status, 403);
    assert.equal((await as('e01').get('/reports/project-costs')).status, 403);
  });
});

describe('utilization', () => {
  it('leaves out leave days and divides the totals at the end', async () => {
    await addLeave({ employeeId: EMPLOYEE.e02, startDate: '2027-01-11', endDate: '2027-01-15', status: 'APPROVED', requestedBy: USER.e02 });
    const { employees, departments } = (await as('admin').get('/reports/utilization?from=2027-01-11&to=2027-01-17')).body.data;
    const e01 = employees.find((row) => row.employeeId === EMPLOYEE.e01);
    assert.deepEqual([e01.availableHours, e01.plannedHours, e01.unallocatedHours, e01.utilization], [40, 36, 4, 90]);
    const e02 = employees.find((row) => row.employeeId === EMPLOYEE.e02);
    assert.deepEqual([e02.availableHours, e02.utilization], [0, null]);
    assert.deepEqual([departments[0].availableHours, departments[0].plannedHours, departments[0].utilization], [160, 36, 22.5]);
  });

  it('shows an employee only their own row', async () => {
    const { employees } = (await as('e01').get('/reports/utilization?from=2027-01-11&to=2027-01-17')).body.data;
    assert.deepEqual(employees.map((row) => row.employeeId), [EMPLOYEE.e01]);
  });
});

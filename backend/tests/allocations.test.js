import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import {
  EMPLOYEE, PROJECT, USER, addAllocation, addLeave, addTimesheet, addWorkedExample, as, countAudit, db, find, useTestDatabase,
} from './helpers/testApp.js';
import { audit } from '../src/shared/audit.js';

useTestDatabase();

const request = (values) => addAllocation({ status: 'REQUESTED', ...values });
const statuses = (responses) => responses.map((response) => response.status).sort();

describe('worked example: E01 has A 60% and B 30%', () => {
  const cases = [
    { percentage: 20, startDate: '2027-01-06', endDate: '2027-01-08', expected: 200 },
    { percentage: 20, startDate: '2027-01-11', endDate: '2027-01-13', expected: 409 },
    { percentage: 10, startDate: '2027-01-11', endDate: '2027-01-13', expected: 200 },
    { percentage: 50, startDate: '2027-01-18', endDate: '2027-01-22', expected: 200 },
  ];
  for (const { expected, ...values } of cases) {
    it(`${values.percentage}% from ${values.startDate} to ${values.endDate} returns ${expected}`, async () => {
      await addWorkedExample();
      const id = await request({ employeeId: EMPLOYEE.e01, projectId: PROJECT.C, ...values });
      const response = await as('hr').postOnce(`/allocations/${id}/approve`, { version: 1 });

      assert.equal(response.status, expected);
      assert.equal((await find('allocation_requests', id)).status, expected === 200 ? 'APPROVED' : 'REQUESTED');
      if (expected === 409) {
        assert.equal(response.body.error.code, 'CAPACITY_EXCEEDED');
        assert.deepEqual(response.body.error.details.conflicts[0], {
          date: '2027-01-11', usedPercentage: 90, remainingPercentage: 10, requestedPercentage: 20,
        });
      }
    });
  }

  it('leave on 11 Jan is rejected because of project work', async () => {
    await addWorkedExample();
    const id = await addLeave({ employeeId: EMPLOYEE.e01, startDate: '2027-01-11', endDate: '2027-01-11' });
    const response = await as('hr').postOnce(`/leaves/${id}/approve`, { version: 1 });
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'ALLOCATION_CONFLICT');
    assert.equal((await find('leave_requests', id)).status, 'REQUESTED');
  });
});

describe('simultaneous approvals', () => {
  it('approves only one of two 30% requests when 60% is used', async () => {
    const values = { employeeId: EMPLOYEE.e02, startDate: '2027-01-11', endDate: '2027-01-11' };
    await addAllocation({ ...values, projectId: PROJECT.A, percentage: 60 });
    const first = await request({ ...values, projectId: PROJECT.B, percentage: 30, requestedBy: USER.manager2 });
    const second = await request({ ...values, projectId: PROJECT.C, percentage: 30 });

    const responses = await Promise.all([
      as('hr').postOnce(`/allocations/${first}/approve`, { version: 1 }),
      as('admin').postOnce(`/allocations/${second}/approve`, { version: 1 }),
    ]);

    assert.deepEqual(statuses(responses), [200, 409]);
    const { total } = await db('allocation_requests').where({ status: 'APPROVED' }).sum({ total: 'percentage' }).first();
    assert.equal(Number(total), 90);
    assert.equal(await countAudit({ entityType: 'ALLOCATION', action: 'APPROVE' }), 1);
  });

  it('never approves leave and project work on the same day', async () => {
    const day = { employeeId: EMPLOYEE.e02, startDate: '2027-01-12', endDate: '2027-01-12' };
    const allocation = await request({ ...day, projectId: PROJECT.A, percentage: 50 });
    const leave = await addLeave({ ...day, requestedBy: USER.e02 });

    const responses = await Promise.all([
      as('hr').postOnce(`/allocations/${allocation}/approve`, { version: 1 }),
      as('admin').postOnce(`/leaves/${leave}/approve`, { version: 1 }),
    ]);

    assert.deepEqual(statuses(responses), [200, 409]);
    const approved = [await find('allocation_requests', allocation), await find('leave_requests', leave)].filter((row) => row.status === 'APPROVED');
    assert.equal(approved.length, 1);
  });

  it('lets one of two people decide on the same version', async () => {
    const id = await request({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 20 });
    const responses = await Promise.all([
      as('hr').postOnce(`/allocations/${id}/approve`, { version: 1 }),
      as('admin').post(`/allocations/${id}/reject`, { version: 1, reason: 'Not needed' }),
    ]);
    assert.deepEqual(statuses(responses), [200, 409]);
    assert.equal(responses.find((response) => response.status === 409).body.error.code, 'VERSION_CONFLICT');
    assert.equal((await find('allocation_requests', id)).version, 2);
  });
});

describe('idempotency', () => {
  it('sends the same result for a repeated key and changes nothing', async () => {
    const id = await request({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 20 });
    const first = await as('hr').postOnce(`/allocations/${id}/approve`, { version: 1 }, 'key-1');
    const second = await as('hr').postOnce(`/allocations/${id}/approve`, { version: 1 }, 'key-1');

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(second.text, first.text);
    assert.equal(second.headers['idempotent-replayed'], 'true');
    assert.equal(await countAudit({ entityType: 'ALLOCATION', entityId: id }), 1);

    const different = await as('hr').postOnce(`/allocations/${id}/approve`, { version: 2 }, 'key-1');
    assert.equal(different.status, 409);
    assert.equal(different.body.error.code, 'IDEMPOTENCY_CONFLICT');
  });

  it('is safe when the same request arrives five times at once', async () => {
    const id = await request({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 20 });
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => as('hr').postOnce(`/allocations/${id}/approve`, { version: 1 }, 'same-key')),
    );
    assert.deepEqual(statuses(responses), [200, 200, 200, 200, 200]);
    assert.equal(new Set(responses.map((response) => response.text)).size, 1);
    assert.equal(await countAudit({ entityType: 'ALLOCATION', entityId: id }), 1);
  });

  it('requires the header, and a failed attempt does not use up the key', async () => {
    await addWorkedExample();
    const id = await request({ employeeId: EMPLOYEE.e01, projectId: PROJECT.C, percentage: 20, startDate: '2027-01-11', endDate: '2027-01-11' });
    assert.equal((await as('hr').post(`/allocations/${id}/approve`, { version: 1 })).status, 400);
    assert.equal((await as('hr').postOnce(`/allocations/${id}/approve`, { version: 1 }, 'retry')).status, 409);
    await db('allocation_requests').where({ projectId: PROJECT.B }).update({ status: 'CANCELLED' });
    assert.equal((await as('hr').postOnce(`/allocations/${id}/approve`, { version: 1 }, 'retry')).status, 200);
  });
});

describe('request rules', () => {
  const body = { employeeId: EMPLOYEE.e02, projectId: PROJECT.A, startDate: '2027-01-11', endDate: '2027-01-15', percentage: 20 };

  it('creates a pending request that uses no capacity', async () => {
    const response = await as('manager1').post('/allocations', body);
    assert.equal(response.status, 201);
    assert.equal(response.body.data.status, 'REQUESTED');
  });

  it('rejects bad dates and percentages with 400 and saves nothing', async () => {
    const cases = [
      [{ endDate: '2027-04-01' }, 'OUTSIDE_PROJECT_DATES'],
      [{ startDate: '2027-01-09', endDate: '2027-01-10' }, 'NO_WORKING_DAYS'],
      [{ startDate: '2027-01-01' }, 'START_DATE_IN_PAST'],
      [{ startDate: '2027-01-20' }, 'VALIDATION_ERROR'],
      [{ startDate: '2027-02-30', endDate: '2027-03-05' }, 'VALIDATION_ERROR'],
      [{ percentage: 0 }, 'VALIDATION_ERROR'],
      [{ percentage: 101 }, 'VALIDATION_ERROR'],
      [{ percentage: 12.5 }, 'VALIDATION_ERROR'],
    ];
    for (const [change, code] of cases) {
      const response = await as('manager1').post('/allocations', { ...body, ...change });
      assert.equal(response.status, 400, JSON.stringify(change));
      assert.equal(response.body.error.code, code);
    }
    assert.equal((await db('allocation_requests')).length, 0);
  });

  it('rejects a duplicate employee and project overlap below 100%', async () => {
    await addAllocation({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 20 });
    const created = await as('manager1').post('/allocations', body);
    assert.equal(created.body.error.code, 'DUPLICATE_ALLOCATION');

    const id = await request({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 10 });
    const approved = await as('hr').postOnce(`/allocations/${id}/approve`, { version: 1 });
    assert.equal(approved.status, 409);
    assert.equal(approved.body.error.code, 'DUPLICATE_ALLOCATION');
  });

  it('refuses inactive employees, closed projects and other managers', async () => {
    await db('employees').where({ id: EMPLOYEE.e02 }).update({ active: 0 });
    assert.equal((await as('manager1').post('/allocations', body)).body.error.code, 'EMPLOYEE_INACTIVE');
    assert.equal((await as('manager2').post('/allocations', body)).status, 403);
    await db('projects').where({ id: PROJECT.A }).update({ status: 'COMPLETED' });
    assert.equal((await as('manager1').post('/allocations', { ...body, employeeId: EMPLOYEE.e03 })).body.error.code, 'PROJECT_CLOSED');
  });

  it('does not allow self-approval', async () => {
    const id = await request({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 20, requestedBy: USER.admin });
    const response = await as('admin').postOnce(`/allocations/${id}/approve`, { version: 1 });
    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, 'SELF_APPROVAL');
  });

  it('refuses project work on approved leave', async () => {
    await addLeave({ employeeId: EMPLOYEE.e02, startDate: '2027-01-13', endDate: '2027-01-13', status: 'APPROVED' });
    const id = await request({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 20 });
    const response = await as('hr').postOnce(`/allocations/${id}/approve`, { version: 1 });
    assert.equal(response.body.error.code, 'LEAVE_CONFLICT');
    assert.equal(response.body.error.details.conflicts[0].date, '2027-01-13');
  });

  it('previews conflicts without saving', async () => {
    await addWorkedExample();
    const query = `employeeId=${EMPLOYEE.e01}&projectId=${PROJECT.C}&startDate=2027-01-11&endDate=2027-01-13&percentage=20`;
    const response = await as('manager1').get(`/allocations/preview?${query}`);
    assert.equal(response.body.data.fits, false);
    assert.equal(response.body.data.lowestRemainingPercentage, 10);
  });
});

describe('cancel, end and amend', () => {
  it('needs a reason, and managers cancel only their own pending requests', async () => {
    const id = await request({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 20 });
    assert.equal((await as('manager1').post(`/allocations/${id}/cancel`, { version: 1 })).status, 400);
    assert.equal((await as('manager2').post(`/allocations/${id}/cancel`, { version: 1, reason: 'x' })).status, 403);
    assert.equal((await as('manager1').post(`/allocations/${id}/cancel`, { version: 1, reason: 'Plan changed' })).status, 200);
  });

  it('ending on a day frees that day onward and keeps the original dates', async () => {
    const id = await addAllocation({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 60 });
    const response = await as('hr').post(`/allocations/${id}/end`, { version: 1, reason: 'Done early', releaseFrom: '2027-01-12' });
    assert.equal(response.status, 200);
    assert.equal(response.body.data.endDate, '2027-01-15');
    assert.equal(response.body.data.effectiveEndDate, '2027-01-11');
  });

  it('does not end an allocation where submitted hours exist', async () => {
    const id = await addAllocation({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 60 });
    await addTimesheet({
      employeeId: EMPLOYEE.e02, status: 'SUBMITTED', entries: [{ projectId: PROJECT.A, workDate: '2027-01-13', hours: 4 }],
    });
    const response = await as('hr').post(`/allocations/${id}/end`, { version: 1, reason: 'Done', releaseFrom: '2027-01-12' });
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'ALLOCATION_HAS_TIME');
  });

  it('amends without counting the old percentage twice, or rolls back completely', async () => {
    const id = await addAllocation({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 60 });
    await addAllocation({ employeeId: EMPLOYEE.e02, projectId: PROJECT.B, percentage: 30 });
    const body = { version: 1, reason: 'More work', startDate: '2027-01-11', endDate: '2027-01-15' };

    const tooMuch = await as('hr').postOnce(`/allocations/${id}/amend`, { ...body, percentage: 80 });
    assert.equal(tooMuch.status, 409);
    assert.equal((await find('allocation_requests', id)).effectiveEndDate, null);

    const fits = await as('hr').postOnce(`/allocations/${id}/amend`, { ...body, percentage: 70 });
    assert.equal(fits.status, 200);
    assert.equal(fits.body.data.amendedFromId, id);
    assert.equal((await find('allocation_requests', id)).effectiveEndDate, '2027-01-10');
  });
});

it('rolls back everything when writing the audit row fails', async () => {
  const id = await request({ employeeId: EMPLOYEE.e02, projectId: PROJECT.A, percentage: 20 });
  const failingAudit = mock.method(audit, 'write', async () => { throw new Error('Simulated audit failure'); });
  const hideLog = mock.method(console, 'error', () => {});

  const response = await as('hr').postOnce(`/allocations/${id}/approve`, { version: 1 }, 'audit-key');
  failingAudit.mock.restore();
  hideLog.mock.restore();

  assert.equal(response.status, 500);
  assert.equal(response.body.error.message.includes('Simulated'), false);
  const row = await find('allocation_requests', id);
  assert.equal(row.status, 'REQUESTED');
  assert.equal(row.version, 1);
  assert.equal((await db('idempotency_records')).length, 0);
});

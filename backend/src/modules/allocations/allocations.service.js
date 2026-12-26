import { db, withTransaction } from '../../config/database.js';
import { ENTITY, OPEN_PROJECT_STATUSES, REQUEST_STATUS, ROLES, TIMESHEET_STATUS } from '../../constants/enums.js';
import { audit } from '../../shared/audit.js';
import {
  assertAllocationFits, findAllocationProblem, getApprovedAllocations, getApprovedLeaves, lastDayOf,
  requireWorkingDays, usageByDay,
} from '../../shared/capacity.js';
import { checkVersion, lockRow, updateWithVersion } from '../../shared/locks.js';
import { AppError } from '../../utils/AppError.js';
import { addDays, today } from '../../utils/dates.js';
import { paginate } from '../../utils/pagination.js';
import { assertCanManageProject } from '../projects/projects.service.js';

const isApprover = (user) => [ROLES.ADMIN, ROLES.HR].includes(user.role);

const COLUMNS = [
  'a.id', 'a.employeeId', 'e.name as employeeName', 'a.projectId', 'p.name as projectName',
  'a.startDate', 'a.endDate', 'a.effectiveEndDate', 'a.percentage', 'a.status',
  'a.requestedBy', db.raw('COALESCE(re.name, ru.email) AS requestedByName'),
  'a.decidedBy', db.raw('COALESCE(de.name, du.email) AS decidedByName'),
  'a.decisionAt', 'a.reason', 'a.amendedFromId', 'a.version', 'a.createdAt',
];
const allocationsQuery = (connection = db) =>
  connection('allocation_requests as a')
    .join('employees as e', 'e.id', 'a.employeeId')
    .join('projects as p', 'p.id', 'a.projectId')
    .join('users as ru', 'ru.id', 'a.requestedBy')
    .leftJoin('employees as re', 're.id', 'ru.employeeId')
    .leftJoin('users as du', 'du.id', 'a.decidedBy')
    .leftJoin('employees as de', 'de.id', 'du.employeeId');

const getAllocation = (trx, id) => allocationsQuery(trx).where('a.id', id).first(COLUMNS);

export async function listAllocations(user, filters) {
  const query = allocationsQuery();
  if (user.role === ROLES.EMPLOYEE || filters.mine) {
    query.where('a.employeeId', user.employeeId);
  } else if (user.role === ROLES.MANAGER) {
    query.where((own) => own.where('p.managerUserId', user.id).orWhere('a.employeeId', user.employeeId));
  }
  if (filters.status) query.where('a.status', filters.status);
  if (filters.employeeId) query.where('a.employeeId', filters.employeeId);
  if (filters.projectId) query.where('a.projectId', filters.projectId);
  if (filters.to) query.where('a.startDate', '<=', filters.to);
  if (filters.from) query.whereRaw('COALESCE(a.effectiveEndDate, a.endDate) >= ?', [filters.from]);

  return paginate(query, filters, {
    columns: COLUMNS,
    sortColumns: {
      createdAt: 'a.createdAt', startDate: 'a.startDate', endDate: 'a.endDate', percentage: 'a.percentage', status: 'a.status',
    },
    tieBreaker: 'a.id',
  });
}

/** Rules that both creation and approval must follow. */
function assertRequestAllowed(project, employee, { startDate, endDate }) {
  if (!OPEN_PROJECT_STATUSES.includes(project.status)) throw new AppError('PROJECT_CLOSED');
  if (!employee.active) throw new AppError('EMPLOYEE_INACTIVE');
  if (startDate < project.startDate || endDate > project.endDate) {
    throw new AppError('OUTSIDE_PROJECT_DATES', { projectStart: project.startDate, projectEnd: project.endDate });
  }
}

export function createAllocation(user, body) {
  return withTransaction(async (trx) => {
    const project = await lockRow(trx, 'projects', body.projectId);
    assertCanManageProject(user, project);
    const employee = await lockRow(trx, 'employees', body.employeeId);

    const days = requireWorkingDays(body.startDate, body.endDate);
    if (body.startDate < today()) throw new AppError('START_DATE_IN_PAST');
    assertRequestAllowed(project, employee, body);

    // Capacity is decided at approval, but a duplicate can never be approved, so stop it here.
    const allocations = await getApprovedAllocations(trx, body.employeeId, body.startDate, body.endDate);
    const problem = findAllocationProblem(body, days, allocations, []);
    if (problem?.code === 'DUPLICATE_ALLOCATION') throw new AppError(problem.code, problem.details);

    const [id] = await trx('allocation_requests').insert({ ...body, requestedBy: user.id });
    await audit.write(trx, {
      user, entityType: ENTITY.ALLOCATION, entityId: id, action: 'REQUEST', after: { ...body, status: REQUEST_STATUS.REQUESTED },
      employeeId: body.employeeId, projectId: body.projectId,
    });
    return getAllocation(trx, id);
  });
}

/** Lets a form show conflicts before the request is sent. It changes nothing. */
export async function previewAllocation(user, request) {
  const project = await db('projects').where({ id: request.projectId }).first();
  if (!project) throw new AppError('NOT_FOUND');
  if (user.role !== ROLES.HR) assertCanManageProject(user, project);

  const { employeeId, startDate, endDate } = request;
  const days = requireWorkingDays(startDate, endDate);
  const allocations = (await getApprovedAllocations(db, employeeId, startDate, endDate))
    .filter((allocation) => allocation.id !== request.ignoreAllocationId);
  const leaves = await getApprovedLeaves(db, employeeId, startDate, endDate);
  const problem = findAllocationProblem(request, days, allocations, leaves);

  return {
    fits: !problem,
    code: problem?.code ?? null,
    message: problem ? new AppError(problem.code).message : 'The employee is free for this work.',
    conflicts: problem?.details.conflicts ?? [],
    lowestRemainingPercentage: Math.min(...usageByDay(days, allocations).map((day) => day.remainingPercentage)),
  };
}

/** Locks project, employee and allocation, always in this order. */
async function lockAllocation(trx, id) {
  const found = await trx('allocation_requests').where({ id }).first('projectId', 'employeeId');
  if (!found) throw new AppError('NOT_FOUND');
  const project = await lockRow(trx, 'projects', found.projectId);
  const employee = await lockRow(trx, 'employees', found.employeeId);
  const allocation = await lockRow(trx, 'allocation_requests', id);
  return { project, employee, allocation };
}

function assertStatus(allocation, ...allowed) {
  if (!allowed.includes(allocation.status)) throw new AppError('INVALID_STATUS', { currentStatus: allocation.status });
}

/** Nobody may approve a request they made, or one that is about themselves. */
function assertNotOwnRequest(user, allocation) {
  if (allocation.requestedBy === user.id || allocation.employeeId === user.employeeId) throw new AppError('SELF_APPROVAL');
}

async function changeAllocation(trx, user, allocation, action, changes) {
  await updateWithVersion(trx, 'allocation_requests', allocation, changes);
  const pick = (row) => ({ status: row.status, effectiveEndDate: row.effectiveEndDate, reason: row.reason });
  await audit.write(trx, {
    user, entityType: ENTITY.ALLOCATION, entityId: allocation.id, action,
    before: pick(allocation), after: pick({ ...allocation, ...changes }),
    employeeId: allocation.employeeId, projectId: allocation.projectId,
  });
}

const decision = (trx, user) => ({ decidedBy: user.id, decisionAt: trx.fn.now() });

/** Runs inside the transaction opened by sendOnce(). */
export async function approveAllocation(trx, user, id, { version }) {
  const { project, employee, allocation } = await lockAllocation(trx, id);
  assertNotOwnRequest(user, allocation);
  checkVersion(allocation, version);
  assertStatus(allocation, REQUEST_STATUS.REQUESTED);
  assertRequestAllowed(project, employee, allocation);
  await assertAllocationFits(trx, allocation);

  await changeAllocation(trx, user, allocation, 'APPROVE', { status: REQUEST_STATUS.APPROVED, ...decision(trx, user) });
  return getAllocation(trx, id);
}

export function rejectAllocation(user, id, { version, reason }) {
  return withTransaction(async (trx) => {
    const { allocation } = await lockAllocation(trx, id);
    assertNotOwnRequest(user, allocation);
    checkVersion(allocation, version);
    assertStatus(allocation, REQUEST_STATUS.REQUESTED);
    await changeAllocation(trx, user, allocation, 'REJECT', { status: REQUEST_STATUS.REJECTED, reason, ...decision(trx, user) });
    return getAllocation(trx, id);
  });
}

export function cancelAllocation(user, id, { version, reason }) {
  return withTransaction(async (trx) => {
    const { allocation } = await lockAllocation(trx, id);
    const isRequester = allocation.requestedBy === user.id;
    if (!isApprover(user) && !isRequester) throw new AppError('FORBIDDEN');
    checkVersion(allocation, version);
    assertStatus(allocation, REQUEST_STATUS.REQUESTED, REQUEST_STATUS.APPROVED);

    if (allocation.status === REQUEST_STATUS.APPROVED) {
      if (!isApprover(user)) throw new AppError('FORBIDDEN');
      if (allocation.startDate <= today()) {
        throw new AppError('INVALID_STATUS', { hint: 'This allocation has started. End it instead.' });
      }
    }
    await changeAllocation(trx, user, allocation, 'CANCEL', { status: REQUEST_STATUS.CANCELLED, reason, ...decision(trx, user) });
    return getAllocation(trx, id);
  });
}

/** Frees the allocation from one date onward, unless real hours were already logged there. */
async function releaseFrom(trx, user, allocation, date, action, reason) {
  const logged = await trx('time_entries as te')
    .join('timesheets as t', 't.id', 'te.timesheetId')
    .where({ 't.employeeId': allocation.employeeId, 'te.projectId': allocation.projectId })
    .whereIn('t.status', [TIMESHEET_STATUS.SUBMITTED, TIMESHEET_STATUS.APPROVED])
    .whereBetween('te.workDate', [date, lastDayOf(allocation)])
    .orderBy('te.workDate')
    .first('te.workDate');
  if (logged) throw new AppError('ALLOCATION_HAS_TIME', { conflicts: [{ date: logged.workDate }] });

  // If nothing is left before the date, the whole allocation is cancelled.
  const changes = date <= allocation.startDate ? { status: REQUEST_STATUS.CANCELLED } : { effectiveEndDate: addDays(date, -1) };
  await changeAllocation(trx, user, allocation, action, { ...changes, reason });
}

export function endAllocation(user, id, { version, reason, releaseFrom: date }) {
  return withTransaction(async (trx) => {
    const { allocation } = await lockAllocation(trx, id);
    checkVersion(allocation, version);
    assertStatus(allocation, REQUEST_STATUS.APPROVED);
    if (date < today() || date < allocation.startDate || date > lastDayOf(allocation)) throw new AppError('INVALID_END_DATE');
    await releaseFrom(trx, user, allocation, date, 'END', reason);
    return getAllocation(trx, id);
  });
}

/**
 * Replaces the rest of an approved allocation with new terms, in one transaction.
 * The old one is released first, so its percentage is not counted twice.
 */
export async function amendAllocation(trx, user, id, { version, reason, startDate, endDate, percentage }) {
  const { project, employee, allocation } = await lockAllocation(trx, id);
  assertNotOwnRequest(user, allocation);
  checkVersion(allocation, version);
  assertStatus(allocation, REQUEST_STATUS.APPROVED);
  if (startDate < today()) throw new AppError('START_DATE_IN_PAST');
  if (startDate > lastDayOf(allocation)) throw new AppError('INVALID_END_DATE');

  const request = { employeeId: allocation.employeeId, projectId: allocation.projectId, startDate, endDate, percentage };
  assertRequestAllowed(project, employee, request);
  await releaseFrom(trx, user, allocation, startDate, 'AMEND_END', reason);
  await assertAllocationFits(trx, request);

  const amended = {
    ...request, status: REQUEST_STATUS.APPROVED, requestedBy: allocation.requestedBy,
    amendedFromId: allocation.id, reason,
  };
  const [newId] = await trx('allocation_requests').insert({ ...amended, ...decision(trx, user) });
  await audit.write(trx, {
    user, entityType: ENTITY.ALLOCATION, entityId: newId, action: 'AMEND_APPROVE', after: amended,
    employeeId: allocation.employeeId, projectId: allocation.projectId,
  });
  return getAllocation(trx, newId);
}

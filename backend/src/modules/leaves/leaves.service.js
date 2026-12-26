import { appConfig } from '../../config/appConfig.js';
import { db, withTransaction } from '../../config/database.js';
import { ENTITY, REQUEST_STATUS, ROLES } from '../../constants/enums.js';
import { audit } from '../../shared/audit.js';
import { assertLeaveFits, requireWorkingDays } from '../../shared/capacity.js';
import { checkVersion, lockRow, updateWithVersion } from '../../shared/locks.js';
import { AppError } from '../../utils/AppError.js';
import { countDays, today } from '../../utils/dates.js';
import { paginate } from '../../utils/pagination.js';

const isApprover = (user) => [ROLES.ADMIN, ROLES.HR].includes(user.role);

const COLUMNS = [
  'l.id', 'l.employeeId', 'e.name as employeeName', 'l.startDate', 'l.endDate', 'l.reason', 'l.status',
  'l.requestedBy', 'l.decidedBy', db.raw('COALESCE(de.name, du.email) AS decidedByName'),
  'l.decisionAt', 'l.decisionReason', 'l.version', 'l.createdAt',
];
const leavesQuery = (connection = db) =>
  connection('leave_requests as l')
    .join('employees as e', 'e.id', 'l.employeeId')
    .leftJoin('users as du', 'du.id', 'l.decidedBy')
    .leftJoin('employees as de', 'de.id', 'du.employeeId');
const getLeave = (trx, id) => leavesQuery(trx).where('l.id', id).first(COLUMNS);

export async function listLeaves(user, filters) {
  const query = leavesQuery();
  if (!isApprover(user) || filters.mine) query.where('l.employeeId', user.employeeId);
  if (filters.status) query.where('l.status', filters.status);
  if (filters.employeeId) query.where('l.employeeId', filters.employeeId);
  if (filters.to) query.where('l.startDate', '<=', filters.to);
  if (filters.from) query.where('l.endDate', '>=', filters.from);

  return paginate(query, filters, {
    columns: COLUMNS,
    sortColumns: { createdAt: 'l.createdAt', startDate: 'l.startDate', endDate: 'l.endDate', status: 'l.status' },
    tieBreaker: 'l.id',
  });
}

export function createLeave(user, body) {
  const employeeId = body.employeeId ?? user.employeeId;
  if (!employeeId) throw new AppError('EMPLOYEE_PROFILE_REQUIRED');
  if (!isApprover(user) && employeeId !== user.employeeId) throw new AppError('FORBIDDEN');

  const { startDate, endDate, reason = null } = body;
  if (countDays(startDate, endDate) > appConfig.maxReportDays) throw new AppError('DATE_RANGE_TOO_LONG');
  requireWorkingDays(startDate, endDate);
  if (startDate < today()) throw new AppError('START_DATE_IN_PAST');

  return withTransaction(async (trx) => {
    const employee = await lockRow(trx, 'employees', employeeId);
    if (!employee.active) throw new AppError('EMPLOYEE_INACTIVE');

    const overlap = await trx('leave_requests')
      .where({ employeeId })
      .whereIn('status', [REQUEST_STATUS.REQUESTED, REQUEST_STATUS.APPROVED])
      .where('startDate', '<=', endDate)
      .where('endDate', '>=', startDate)
      .first();
    if (overlap) throw new AppError('LEAVE_OVERLAP', { conflicts: [{ date: overlap.startDate }] });

    const [id] = await trx('leave_requests').insert({ employeeId, startDate, endDate, reason, requestedBy: user.id });
    await audit.write(trx, {
      user, entityType: ENTITY.LEAVE, entityId: id, action: 'REQUEST', employeeId,
      after: { startDate, endDate, status: REQUEST_STATUS.REQUESTED },
    });
    return getLeave(trx, id);
  });
}

/** Locks the employee first. Allocation approval uses the same lock, so the two cannot clash. */
async function lockLeave(trx, id) {
  const found = await trx('leave_requests').where({ id }).first('employeeId');
  if (!found) throw new AppError('NOT_FOUND');
  const employee = await lockRow(trx, 'employees', found.employeeId);
  const leave = await lockRow(trx, 'leave_requests', id);
  return { employee, leave };
}

function assertStatus(leave, ...allowed) {
  if (!allowed.includes(leave.status)) throw new AppError('INVALID_STATUS', { currentStatus: leave.status });
}

function assertNotOwnRequest(user, leave) {
  if (leave.requestedBy === user.id || leave.employeeId === user.employeeId) throw new AppError('SELF_APPROVAL');
}

async function changeLeave(trx, user, leave, action, changes) {
  await updateWithVersion(trx, 'leave_requests', leave, { ...changes, decidedBy: user.id, decisionAt: trx.fn.now() });
  await audit.write(trx, {
    user, entityType: ENTITY.LEAVE, entityId: leave.id, action, employeeId: leave.employeeId,
    before: { status: leave.status }, after: changes,
  });
  return getLeave(trx, leave.id);
}

/** Runs inside the transaction opened by sendOnce(). */
export async function approveLeave(trx, user, id, { version }) {
  const { employee, leave } = await lockLeave(trx, id);
  assertNotOwnRequest(user, leave);
  checkVersion(leave, version);
  assertStatus(leave, REQUEST_STATUS.REQUESTED);
  if (!employee.active) throw new AppError('EMPLOYEE_INACTIVE');
  await assertLeaveFits(trx, leave);
  return changeLeave(trx, user, leave, 'APPROVE', { status: REQUEST_STATUS.APPROVED });
}

export function rejectLeave(user, id, { version, reason }) {
  return withTransaction(async (trx) => {
    const { leave } = await lockLeave(trx, id);
    assertNotOwnRequest(user, leave);
    checkVersion(leave, version);
    assertStatus(leave, REQUEST_STATUS.REQUESTED);
    return changeLeave(trx, user, leave, 'REJECT', { status: REQUEST_STATUS.REJECTED, decisionReason: reason });
  });
}

export function cancelLeave(user, id, { version, reason }) {
  return withTransaction(async (trx) => {
    const { leave } = await lockLeave(trx, id);
    if (!isApprover(user) && leave.employeeId !== user.employeeId) throw new AppError('FORBIDDEN');
    checkVersion(leave, version);
    assertStatus(leave, REQUEST_STATUS.REQUESTED, REQUEST_STATUS.APPROVED);
    if (leave.status === REQUEST_STATUS.APPROVED) {
      if (!isApprover(user)) throw new AppError('FORBIDDEN');
      if (leave.startDate <= today()) throw new AppError('INVALID_STATUS', { hint: 'Only future leave can be cancelled.' });
    }
    return changeLeave(trx, user, leave, 'CANCEL', { status: REQUEST_STATUS.CANCELLED, decisionReason: reason });
  });
}

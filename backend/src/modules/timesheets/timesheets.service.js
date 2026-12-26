import { db, withTransaction } from '../../config/database.js';
import { ENTITY, OPEN_PROJECT_STATUSES, ROLES, TIMESHEET_STATUS } from '../../constants/enums.js';
import { audit } from '../../shared/audit.js';
import { checkVersion, lockRow, lockRows, updateWithVersion } from '../../shared/locks.js';
import { AppError } from '../../utils/AppError.js';
import { addDays, isMonday, isWorkingDay, today } from '../../utils/dates.js';
import { paginate } from '../../utils/pagination.js';
import { findEntryProblems, loadWeek, projectLimits } from './timesheetRules.js';

const COLUMNS = [
  't.id', 't.employeeId', 'e.name as employeeName', 't.weekStart', 't.status', 't.submittedAt',
  't.decidedBy', db.raw('COALESCE(de.name, du.email) AS decidedByName'), 't.decisionAt', 't.rejectionReason', 't.version',
];
const timesheetsQuery = (connection = db) =>
  connection('timesheets as t')
    .join('employees as e', 'e.id', 't.employeeId')
    .leftJoin('users as du', 'du.id', 't.decidedBy')
    .leftJoin('employees as de', 'de.id', 'du.employeeId');

const isOwner = (user, timesheet) => user.employeeId !== null && timesheet.employeeId === user.employeeId;

/** Sub-query: entries of timesheet "t" on projects this manager runs, or does not run. */
const entriesManagedBy = (operator, userId) =>
  db('time_entries as te').join('projects as p', 'p.id', 'te.projectId')
    .whereRaw('te.timesheetId = t.id').where('p.managerUserId', operator, userId).select(db.raw('1'));

/** Keeps only submitted timesheets that this user is allowed to decide on. */
function onlyReviewable(query, user) {
  query.where('t.status', TIMESHEET_STATUS.SUBMITTED);
  if (user.employeeId) query.whereNot('t.employeeId', user.employeeId);
  if (user.role === ROLES.MANAGER) {
    query.whereExists(entriesManagedBy('=', user.id)).whereNotExists(entriesManagedBy('<>', user.id));
  } else if (user.role !== ROLES.ADMIN) {
    query.whereRaw('1 = 0');
  }
}

export const reviewableTimesheets = (user) => timesheetsQuery().modify(onlyReviewable, user);

export async function listTimesheets(user, filters) {
  const query = timesheetsQuery();
  if (filters.scope === 'review') {
    onlyReviewable(query, user);
  } else if (filters.scope === 'mine' || user.role === ROLES.EMPLOYEE) {
    query.where('t.employeeId', user.employeeId);
  } else if (user.role === ROLES.MANAGER) {
    query.where((visible) =>
      visible.where('t.employeeId', user.employeeId).orWhere((team) =>
        team.whereNot('t.status', TIMESHEET_STATUS.DRAFT).whereExists(entriesManagedBy('=', user.id))));
  }
  if (filters.status) query.where('t.status', filters.status);
  if (filters.employeeId) query.where('t.employeeId', filters.employeeId);
  if (filters.from) query.where('t.weekStart', '>=', filters.from);
  if (filters.to) query.where('t.weekStart', '<=', filters.to);

  // A manager sees only the hours of their own projects on other people's timesheets.
  const totalHours = db('time_entries as te').join('projects as p', 'p.id', 'te.projectId')
    .whereRaw('te.timesheetId = t.id').sum('te.hours').as('totalHours');
  if (user.role === ROLES.MANAGER) {
    totalHours.where((own) => own.where('p.managerUserId', user.id).orWhereRaw('t.employeeId = ?', [user.employeeId]));
  }
  const { rows, meta } = await paginate(query, filters, {
    columns: [...COLUMNS, totalHours],
    sortColumns: { weekStart: 't.weekStart', status: 't.status', submittedAt: 't.submittedAt' },
    tieBreaker: 't.id',
  });
  return { rows: rows.map((row) => ({ ...row, totalHours: Number(row.totalHours ?? 0) })), meta };
}

const getEntries = (trx, timesheetId) =>
  trx('time_entries as te')
    .join('projects as p', 'p.id', 'te.projectId')
    .where('te.timesheetId', timesheetId)
    .orderBy(['te.workDate', 'p.name'])
    .select('te.projectId', 'p.name as projectName', 'p.managerUserId', 'te.workDate', 'te.hours');

function canReview(user, timesheet, entries) {
  if (isOwner(user, timesheet)) return false;
  if (user.role === ROLES.ADMIN) return true;
  return user.role === ROLES.MANAGER && entries.length > 0 && entries.every((entry) => entry.managerUserId === user.id);
}

/** The rows of the weekly grid: each project the employee may log hours on. */
async function buildGrid(trx, timesheet, entries) {
  const week = await loadWeek(trx, timesheet);
  const projectIds = [...new Set([...week.allocations, ...entries].map((item) => item.projectId))];
  const projects = await trx('projects').whereIn('id', projectIds).orderBy('name').select('id', 'name');
  return {
    days: week.days,
    projects: projects.map(({ id, name }) => ({ projectId: id, projectName: name, limits: projectLimits(week, id) })),
  };
}

export async function getTimesheet(user, id, connection = db) {
  const timesheet = await timesheetsQuery(connection).where('t.id', id).first(COLUMNS);
  if (!timesheet) throw new AppError('NOT_FOUND');

  const owner = isOwner(user, timesheet);
  const allEntries = await getEntries(connection, id);
  let visible = allEntries;
  if (!owner && user.role !== ROLES.ADMIN) {
    visible = allEntries.filter((entry) => entry.managerUserId === user.id);
    const isManagerView = user.role === ROLES.MANAGER && timesheet.status !== TIMESHEET_STATUS.DRAFT && visible.length > 0;
    if (!isManagerView) throw new AppError('FORBIDDEN');
  }

  const entries = visible.map(({ managerUserId, ...entry }) => ({ ...entry, hours: Number(entry.hours) }));
  return {
    ...timesheet,
    entries,
    totalHours: entries.reduce((sum, entry) => sum + entry.hours, 0), // quarter hours add up exactly
    hiddenEntryCount: allEntries.length - visible.length,
    isOwner: owner,
    canReview: timesheet.status === TIMESHEET_STATUS.SUBMITTED && canReview(user, timesheet, allEntries),
    grid: owner ? await buildGrid(connection, timesheet, entries) : null,
  };
}

export function createTimesheet(user, { weekStart }) {
  if (!user.employeeId) throw new AppError('EMPLOYEE_PROFILE_REQUIRED');
  if (!isMonday(weekStart)) throw new AppError('WEEK_START_NOT_MONDAY');
  if (weekStart > today()) throw new AppError('FUTURE_WEEK');

  return withTransaction(async (trx) => {
    const [id] = await trx('timesheets').insert({ employeeId: user.employeeId, weekStart });
    await audit.write(trx, {
      user, entityType: ENTITY.TIMESHEET, entityId: id, action: 'CREATE', employeeId: user.employeeId,
      after: { weekStart, status: TIMESHEET_STATUS.DRAFT },
    });
    return getTimesheet(user, id, trx);
  });
}

const findTimesheet = async (trx, id) => {
  const timesheet = await trx('timesheets').where({ id }).first();
  if (!timesheet) throw new AppError('NOT_FOUND');
  return timesheet;
};

/** Locks the employee, then the timesheet, so allocations and leave cannot change meanwhile. */
async function lockTimesheet(trx, { id, employeeId }, version, requiredStatus) {
  const employee = await lockRow(trx, 'employees', employeeId);
  const timesheet = await lockRow(trx, 'timesheets', id);
  checkVersion(timesheet, version);
  if (timesheet.status !== requiredStatus) throw new AppError('INVALID_STATUS', { currentStatus: timesheet.status });
  return { employee, timesheet };
}

async function assertEntriesValid(trx, timesheet, entries) {
  const problems = findEntryProblems(await loadWeek(trx, timesheet), entries);
  if (problems.length > 0) throw new AppError('TIMESHEET_INVALID', { conflicts: problems });
}

async function changeStatus(trx, user, timesheet, action, changes) {
  await updateWithVersion(trx, 'timesheets', timesheet, changes);
  await audit.write(trx, {
    user, entityType: ENTITY.TIMESHEET, entityId: timesheet.id, action, employeeId: timesheet.employeeId,
    before: { status: timesheet.status },
    after: { status: changes.status, ...(changes.rejectionReason && { rejectionReason: changes.rejectionReason }) },
  });
}

/** Checks that do not need the database. */
function assertEntryShape(weekStart, entries) {
  const seen = new Set();
  for (const { projectId, workDate } of entries) {
    const inWeek = workDate >= weekStart && workDate <= addDays(weekStart, 6);
    if (!inWeek || !isWorkingDay(workDate) || workDate > today()) {
      throw new AppError('INVALID_ENTRY_DATE', { conflicts: [{ date: workDate, projectId }] });
    }
    const key = `${projectId}|${workDate}`;
    if (seen.has(key)) throw new AppError('DUPLICATE_ENTRY_IN_REQUEST', { conflicts: [{ date: workDate, projectId }] });
    seen.add(key);
  }
}

export function saveEntries(user, id, { version, entries }) {
  return withTransaction(async (trx) => {
    const found = await findTimesheet(trx, id);
    if (!isOwner(user, found)) throw new AppError('FORBIDDEN');
    assertEntryShape(found.weekStart, entries);

    // Lock the projects first, so none of them can be closed while we add hours to it.
    const projects = await lockRows(trx, 'projects', entries.map((entry) => entry.projectId));
    const { timesheet } = await lockTimesheet(trx, found, version, TIMESHEET_STATUS.DRAFT);
    if (projects.some((project) => !OPEN_PROJECT_STATUSES.includes(project.status))) throw new AppError('PROJECT_CLOSED');
    await assertEntriesValid(trx, timesheet, entries);

    const before = await trx('time_entries').where({ timesheetId: id }).select('projectId', 'workDate', 'hours');
    await trx('time_entries').where({ timesheetId: id }).delete();
    if (entries.length > 0) await trx('time_entries').insert(entries.map((entry) => ({ ...entry, timesheetId: id })));
    await updateWithVersion(trx, 'timesheets', timesheet, {});

    const total = (rows) => rows.reduce((sum, row) => sum + Number(row.hours), 0);
    await audit.write(trx, {
      user, entityType: ENTITY.TIMESHEET, entityId: id, action: 'SAVE_ENTRIES', employeeId: timesheet.employeeId,
      before: { entries: before.length, totalHours: total(before) },
      after: { entries: entries.length, totalHours: total(entries) },
    });
    return getTimesheet(user, id, trx);
  });
}

/** Runs inside the transaction opened by sendOnce(). */
export async function submitTimesheet(trx, user, id, { version }) {
  const found = await findTimesheet(trx, id);
  if (!isOwner(user, found)) throw new AppError('FORBIDDEN');
  const { timesheet } = await lockTimesheet(trx, found, version, TIMESHEET_STATUS.DRAFT);

  const entries = await getEntries(trx, id);
  if (entries.length === 0) throw new AppError('TIMESHEET_EMPTY');
  await assertEntriesValid(trx, timesheet, entries);

  await changeStatus(trx, user, timesheet, 'SUBMIT', {
    status: TIMESHEET_STATUS.SUBMITTED, submittedAt: trx.fn.now(), rejectionReason: null, decidedBy: null, decisionAt: null,
  });
  return getTimesheet(user, id, trx);
}

/** Checks that this user may decide, then locks everything in the usual order. */
async function lockForReview(trx, user, id, version) {
  const found = await findTimesheet(trx, id);
  if (isOwner(user, found)) throw new AppError('SELF_APPROVAL');
  await lockRows(trx, 'projects', (await getEntries(trx, id)).map((entry) => entry.projectId));
  const entries = await getEntries(trx, id);
  if (!canReview(user, found, entries)) throw new AppError('FORBIDDEN');
  return { ...(await lockTimesheet(trx, found, version, TIMESHEET_STATUS.SUBMITTED)), entries };
}

/** Runs inside the transaction opened by sendOnce(). */
export async function approveTimesheet(trx, user, id, { version }) {
  const { employee, timesheet, entries } = await lockForReview(trx, user, id, version);
  await assertEntriesValid(trx, timesheet, entries);

  // Save today's cost on each entry, so later cost changes never alter old amounts.
  await trx('time_entries').where({ timesheetId: id }).update({ hourlyCostSnapshot: employee.hourlyCost });
  await changeStatus(trx, user, timesheet, 'APPROVE', {
    status: TIMESHEET_STATUS.APPROVED, decidedBy: user.id, decisionAt: trx.fn.now(),
  });
  return getTimesheet(user, id, trx);
}

export function rejectTimesheet(user, id, { version, reason }) {
  return withTransaction(async (trx) => {
    const { timesheet } = await lockForReview(trx, user, id, version);
    await changeStatus(trx, user, timesheet, 'REJECT', {
      status: TIMESHEET_STATUS.REJECTED, rejectionReason: reason, decidedBy: user.id, decisionAt: trx.fn.now(),
    });
    return getTimesheet(user, id, trx);
  });
}

export function reopenTimesheet(user, id, { version }) {
  return withTransaction(async (trx) => {
    const found = await findTimesheet(trx, id);
    if (!isOwner(user, found)) throw new AppError('FORBIDDEN');
    const { timesheet } = await lockTimesheet(trx, found, version, TIMESHEET_STATUS.REJECTED);
    await changeStatus(trx, user, timesheet, 'REOPEN', { status: TIMESHEET_STATUS.DRAFT });
    return getTimesheet(user, id, trx);
  });
}

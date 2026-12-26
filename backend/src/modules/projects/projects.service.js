import { db, withTransaction } from '../../config/database.js';
import {
  ENTITY, OPEN_PROJECT_STATUSES, PROJECT_STATUS, PROJECT_TRANSITIONS, REQUEST_STATUS, ROLES, TIMESHEET_STATUS,
} from '../../constants/enums.js';
import { audit } from '../../shared/audit.js';
import { checkVersion, lockRow, lockRows, updateWithVersion } from '../../shared/locks.js';
import { AppError } from '../../utils/AppError.js';
import { today } from '../../utils/dates.js';
import { likeText, paginate } from '../../utils/pagination.js';

const canSeeBudget = (user) => [ROLES.ADMIN, ROLES.MANAGER].includes(user.role);

const COLUMNS = [
  'p.id', 'p.name', 'p.managerUserId', 'p.startDate', 'p.endDate', 'p.status', 'p.version', 'p.createdAt',
  db.raw('COALESCE(me.name, mu.email) AS managerName'),
];
const columnsFor = (user) => (canSeeBudget(user) ? [...COLUMNS, 'p.budget'] : COLUMNS);
const projectsQuery = (connection = db) =>
  connection('projects as p')
    .join('users as mu', 'mu.id', 'p.managerUserId')
    .leftJoin('employees as me', 'me.id', 'mu.employeeId');

const assignedProjectIds = (employeeId) =>
  db('allocation_requests').where({ employeeId, status: REQUEST_STATUS.APPROVED }).select('projectId');

const auditFields = ({ name, managerUserId, startDate, endDate, budget, status }) => ({
  name, managerUserId, startDate, endDate, budget, status,
});

/** Admin can change every project, a manager only their own. */
export function assertCanManageProject(user, project) {
  const isOwner = user.role === ROLES.MANAGER && project.managerUserId === user.id;
  if (user.role !== ROLES.ADMIN && !isOwner) throw new AppError('FORBIDDEN');
}

export async function listProjects(user, filters) {
  const query = projectsQuery();
  if (user.role === ROLES.MANAGER) query.where('p.managerUserId', user.id);
  if (user.role === ROLES.EMPLOYEE) query.whereIn('p.id', assignedProjectIds(user.employeeId));
  if (filters.search) query.where('p.name', 'like', likeText(filters.search));
  if (filters.status) query.where('p.status', filters.status);

  return paginate(query, filters, {
    columns: columnsFor(user),
    sortColumns: {
      name: 'p.name', startDate: 'p.startDate', endDate: 'p.endDate', status: 'p.status', createdAt: 'p.createdAt',
    },
    tieBreaker: 'p.id',
  });
}

export async function getProject(user, id, connection = db) {
  const project = await projectsQuery(connection).where('p.id', id).first(columnsFor(user));
  if (!project) throw new AppError('NOT_FOUND');

  if (user.role === ROLES.MANAGER && project.managerUserId !== user.id) throw new AppError('FORBIDDEN');
  if (user.role === ROLES.EMPLOYEE) {
    const assigned = await assignedProjectIds(user.employeeId).where({ projectId: id }).first();
    if (!assigned) throw new AppError('FORBIDDEN');
  }
  return project;
}

async function requireActiveManager(trx, userId) {
  const manager = await trx('users').where({ id: userId, role: ROLES.MANAGER, active: 1 }).forUpdate().first('id');
  if (!manager) throw new AppError('MANAGER_ROLE_REQUIRED');
}

export function createProject(user, body) {
  const managerUserId = user.role === ROLES.MANAGER ? user.id : body.managerUserId;
  if (!managerUserId) {
    throw new AppError('VALIDATION_ERROR', { fields: [{ field: 'managerUserId', message: 'Choose a manager' }] });
  }
  return withTransaction(async (trx) => {
    await requireActiveManager(trx, managerUserId);
    const project = { ...body, managerUserId, status: PROJECT_STATUS.PLANNED };
    const [id] = await trx('projects').insert(project);
    await audit.write(trx, {
      user, entityType: ENTITY.PROJECT, entityId: id, action: 'CREATE', after: auditFields(project), projectId: id,
    });
    return getProject(user, id, trx);
  });
}

async function assertAllocationsFitDates(trx, projectId, startDate, endDate) {
  const outside = await trx('allocation_requests')
    .where({ projectId })
    .whereIn('status', [REQUEST_STATUS.REQUESTED, REQUEST_STATUS.APPROVED])
    .where((dates) => dates.where('startDate', '<', startDate).orWhereRaw('COALESCE(effectiveEndDate, endDate) > ?', [endDate]))
    .count({ total: '*' }).first();
  if (outside.total > 0) throw new AppError('PROJECT_DATES_CONFLICT', { blockers: { allocations: outside.total } });
}

export function updateProject(user, id, { version, ...changes }) {
  return withTransaction(async (trx) => {
    const project = await lockRow(trx, 'projects', id);
    assertCanManageProject(user, project);
    checkVersion(project, version);
    if (!OPEN_PROJECT_STATUSES.includes(project.status)) throw new AppError('PROJECT_CLOSED');

    if (changes.managerUserId && changes.managerUserId !== project.managerUserId) {
      if (user.role !== ROLES.ADMIN) throw new AppError('FORBIDDEN');
      await requireActiveManager(trx, changes.managerUserId);
    }

    const updated = { ...project, ...changes };
    if (updated.startDate !== project.startDate || updated.endDate !== project.endDate) {
      if (project.status !== PROJECT_STATUS.PLANNED) throw new AppError('PROJECT_DATES_LOCKED');
      if (updated.startDate > updated.endDate) {
        throw new AppError('VALIDATION_ERROR', {
          fields: [{ field: 'endDate', message: 'The end date must be on or after the start date' }],
        });
      }
      await assertAllocationsFitDates(trx, id, updated.startDate, updated.endDate);
    }

    await updateWithVersion(trx, 'projects', project, changes);
    await audit.write(trx, {
      user, entityType: ENTITY.PROJECT, entityId: id, action: 'UPDATE', projectId: id,
      before: auditFields(project), after: auditFields(updated),
    });
    return getProject(user, id, trx);
  });
}

/** A project can only be closed when nothing is waiting on it. */
async function assertNoOpenWork(trx, projectId) {
  const pending = await trx('allocation_requests')
    .where({ projectId, status: REQUEST_STATUS.REQUESTED })
    .count({ total: '*' }).first();
  // A rejected timesheet goes back to draft, so it is still open work.
  const timesheets = await trx('timesheets as t')
    .join('time_entries as te', 'te.timesheetId', 't.id')
    .where('te.projectId', projectId)
    .whereIn('t.status', [TIMESHEET_STATUS.DRAFT, TIMESHEET_STATUS.SUBMITTED, TIMESHEET_STATUS.REJECTED])
    .countDistinct({ total: 't.id' }).first();

  if (pending.total > 0 || timesheets.total > 0) {
    throw new AppError('PROJECT_HAS_OPEN_WORK', {
      blockers: { pendingAllocations: pending.total, openTimesheets: timesheets.total },
    });
  }
}

/** Frees all days after today. Past days, original dates and costs stay as they are. */
async function releaseFutureAllocations(trx, user, project) {
  const lastDay = today();
  const findFuture = () =>
    trx('allocation_requests')
      .where({ projectId: project.id, status: REQUEST_STATUS.APPROVED })
      .whereRaw('COALESCE(effectiveEndDate, endDate) > ?', [lastDay]);

  await lockRows(trx, 'employees', (await findFuture()).map((row) => row.employeeId));
  const allocations = await findFuture().forUpdate();

  for (const allocation of allocations) {
    const changes =
      allocation.startDate > lastDay ? { status: REQUEST_STATUS.CANCELLED } : { effectiveEndDate: lastDay };
    await updateWithVersion(trx, 'allocation_requests', allocation, { ...changes, reason: 'Project closed' });
    await audit.write(trx, {
      user, entityType: ENTITY.ALLOCATION, entityId: allocation.id, action: 'RELEASE',
      before: { status: allocation.status, effectiveEndDate: allocation.effectiveEndDate },
      after: { status: allocation.status, effectiveEndDate: allocation.effectiveEndDate, ...changes },
      employeeId: allocation.employeeId, projectId: project.id,
    });
  }
}

export function transitionProject(user, id, { status, version }) {
  return withTransaction(async (trx) => {
    const project = await lockRow(trx, 'projects', id);
    assertCanManageProject(user, project);
    checkVersion(project, version);
    if (!PROJECT_TRANSITIONS[project.status].includes(status)) {
      throw new AppError('INVALID_STATUS', { currentStatus: project.status, allowed: PROJECT_TRANSITIONS[project.status] });
    }

    if (PROJECT_TRANSITIONS[status].length === 0) {
      await assertNoOpenWork(trx, id);
      await releaseFutureAllocations(trx, user, project);
    }

    await updateWithVersion(trx, 'projects', project, { status });
    await audit.write(trx, {
      user, entityType: ENTITY.PROJECT, entityId: id, action: 'TRANSITION', projectId: id,
      before: { status: project.status }, after: { status },
    });
    return getProject(user, id, trx);
  });
}

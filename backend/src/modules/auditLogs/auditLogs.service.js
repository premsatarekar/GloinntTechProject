import { appConfig } from '../../config/appConfig.js';
import { db } from '../../config/database.js';
import { ENTITY, ROLES } from '../../constants/enums.js';
import { addDays } from '../../utils/dates.js';
import { paginate } from '../../utils/pagination.js';

const HR_ENTITIES = [ENTITY.EMPLOYEE, ENTITY.DEPARTMENT, ENTITY.ALLOCATION, ENTITY.LEAVE];

function limitToRole(query, user) {
  if (user.role === ROLES.HR) query.whereIn('l.entityType', HR_ENTITIES);
  if (user.role === ROLES.MANAGER) {
    query.where((own) =>
      own.where('l.actorUserId', user.id)
        .orWhereIn('l.projectId', db('projects').where({ managerUserId: user.id }).select('id'))
        .orWhere((sheets) => sheets.where('l.entityType', ENTITY.TIMESHEET).whereIn('l.entityId',
          db('time_entries as te').join('projects as p', 'p.id', 'te.projectId').where('p.managerUserId', user.id).select('te.timesheetId'))));
  }
  if (user.role === ROLES.EMPLOYEE) {
    query.where((own) => own.where('l.actorUserId', user.id).orWhere('l.employeeId', user.employeeId));
  }
}

/** Employee cost is only for Admin and HR, also inside old history rows. */
function hideCost(user, data) {
  if (!data || [ROLES.ADMIN, ROLES.HR].includes(user.role)) return data;
  const { hourlyCost, ...visible } = data;
  return visible;
}

export async function listAuditLogs(user, filters) {
  const query = db('audit_logs as l').join('users as u', 'u.id', 'l.actorUserId').leftJoin('employees as e', 'e.id', 'u.employeeId');
  limitToRole(query, user);
  if (filters.entityType) query.where('l.entityType', filters.entityType);
  if (filters.entityId) query.where('l.entityId', filters.entityId);

  // The filter dates are business days, createdAt is UTC.
  const startOfDay = (date) => db.raw('CAST(? AS DATETIME) - INTERVAL ? MINUTE', [date, appConfig.businessUtcOffsetMinutes]);
  if (filters.from) query.where('l.createdAt', '>=', startOfDay(filters.from));
  if (filters.to) query.where('l.createdAt', '<', startOfDay(addDays(filters.to, 1)));

  const { rows, meta } = await paginate(query, filters, {
    columns: [
      'l.id', 'l.entityType', 'l.entityId', 'l.action', 'l.beforeData as before', 'l.afterData as after', 'l.createdAt',
      'l.actorUserId', db.raw('COALESCE(e.name, u.email) AS actorName'),
    ],
    sortColumns: { createdAt: 'l.createdAt' },
    tieBreaker: 'l.id',
  });
  return { rows: rows.map((row) => ({ ...row, before: hideCost(user, row.before), after: hideCost(user, row.after) })), meta };
}

import { appConfig } from '../../config/appConfig.js';
import { db } from '../../config/database.js';
import { REQUEST_STATUS, ROLES } from '../../constants/enums.js';
import { isOnLeave, usageByDay } from '../../shared/capacity.js';
import { capacityOn } from '../../shared/capacityHistory.js';
import { AppError } from '../../utils/AppError.js';
import { countDays, listWorkingDays } from '../../utils/dates.js';
import { likeText, paginate } from '../../utils/pagination.js';
import { getProject } from '../projects/projects.service.js';

function byEmployee(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.employeeId)) groups.set(row.employeeId, []);
    groups.get(row.employeeId).push(row);
  }
  return groups;
}

/** The day-by-day table: how much of each person is booked on every working day. */
export async function getSchedule(user, filters) {
  const { from, to, projectId } = filters;
  if (countDays(from, to) > appConfig.maxScheduleDays) throw new AppError('DATE_RANGE_TOO_LONG');
  if (projectId) await getProject(user, projectId); // checks the permission

  const query = db('employees as e').where('e.active', 1);
  if (user.role === ROLES.EMPLOYEE) query.where('e.id', user.employeeId);
  if (filters.search) query.where('e.name', 'like', likeText(filters.search));
  if (filters.departmentId) query.where('e.departmentId', filters.departmentId);
  if (projectId || user.role === ROLES.MANAGER) {
    query.whereExists(function onTheseProjects() {
      this.from('allocation_requests as a')
        .join('projects as p', 'p.id', 'a.projectId')
        .whereRaw('a.employeeId = e.id')
        .where('a.status', REQUEST_STATUS.APPROVED)
        .where('a.startDate', '<=', to)
        .whereRaw('COALESCE(a.effectiveEndDate, a.endDate) >= ?', [from]);
      if (projectId) this.where('a.projectId', projectId);
      if (user.role === ROLES.MANAGER) this.where('p.managerUserId', user.id);
    });
  }

  const { rows: employees, meta } = await paginate(query, filters, {
    columns: ['e.id', 'e.name', 'e.designation'], sortColumns: { name: 'e.name' }, tieBreaker: 'e.id',
  });

  // One query per table for the whole page of employees, not one per employee.
  const ids = employees.map((employee) => employee.id);
  const approvedInRange = (table, lastDay) =>
    db(table).whereIn('employeeId', ids).where('status', REQUEST_STATUS.APPROVED)
      .where('startDate', '<=', to).whereRaw(`${lastDay} >= ?`, [from]);
  const [allocations, leaves, capacities] = await Promise.all([
    approvedInRange('allocation_requests', 'COALESCE(effectiveEndDate, endDate)').then(byEmployee),
    approvedInRange('leave_requests', 'endDate').then(byEmployee),
    db('capacity_history').whereIn('employeeId', ids).orderBy('effectiveFrom', 'desc').then(byEmployee),
  ]);

  const days = listWorkingDays(from, to);
  const rows = employees.map((employee) => ({
    ...employee,
    days: usageByDay(days, allocations.get(employee.id) ?? []).map((day) => ({
      date: day.date,
      usedPercentage: day.usedPercentage,
      onLeave: isOnLeave(leaves.get(employee.id) ?? [], day.date),
      capacityHours: capacityOn(capacities.get(employee.id) ?? [], day.date),
    })),
  }));
  return { data: { days, employees: rows }, meta };
}

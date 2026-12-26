import { db } from '../../config/database.js';
import { PROJECT_STATUS, REQUEST_STATUS, ROLES } from '../../constants/enums.js';
import { addDays, today, weekday } from '../../utils/dates.js';
import { reviewableTimesheets } from '../timesheets/timesheets.service.js';
import { getProjectCosts } from './projectCosts.service.js';
import { getUtilizationTotal } from './utilization.service.js';

const countRows = async (query) => Number((await query.count({ total: '*' }).first()).total);

async function countProjectsByStatus(user) {
  const query = db('projects as p').groupBy('p.status').select('p.status').count({ total: '*' });
  if (user.role === ROLES.MANAGER) query.where('p.managerUserId', user.id);
  if (user.role === ROLES.EMPLOYEE) {
    query.whereIn('p.id', db('allocation_requests').select('projectId')
      .where({ employeeId: user.employeeId, status: REQUEST_STATUS.APPROVED }));
  }
  const counts = Object.fromEntries(Object.values(PROJECT_STATUS).map((status) => [status, 0]));
  for (const row of await query) counts[row.status] = row.total;
  return counts;
}

function countPendingAllocations(user) {
  const query = db('allocation_requests as a').join('projects as p', 'p.id', 'a.projectId').where('a.status', REQUEST_STATUS.REQUESTED);
  if (user.role === ROLES.MANAGER) query.where('p.managerUserId', user.id);
  if (user.role === ROLES.EMPLOYEE) query.where('a.employeeId', user.employeeId);
  return countRows(query);
}

function countPendingLeaves(user) {
  const query = db('leave_requests').where({ status: REQUEST_STATUS.REQUESTED });
  if (![ROLES.ADMIN, ROLES.HR].includes(user.role)) query.where({ employeeId: user.employeeId });
  return countRows(query);
}

export async function getDashboard(user) {
  const monday = addDays(today(), -((weekday(today()) + 6) % 7));
  const week = { from: monday, to: addDays(monday, 6) };
  const seesMoney = [ROLES.ADMIN, ROLES.MANAGER].includes(user.role);

  const [projectStatusCounts, allocations, leaves, timesheets, utilization, costs] = await Promise.all([
    countProjectsByStatus(user),
    countPendingAllocations(user),
    countPendingLeaves(user),
    countRows(reviewableTimesheets(user)),
    getUtilizationTotal(user, week),
    seesMoney ? getProjectCosts(user, {}) : [],
  ]);

  return {
    week,
    projectStatusCounts,
    pending: { allocations, leaves, timesheets },
    utilization,
    overBudgetProjects: costs.filter((project) => project.overBudget)
      .map(({ projectId, projectName, budget, approvedCost, variance }) => ({ projectId, projectName, budget, approvedCost, variance })),
  };
}

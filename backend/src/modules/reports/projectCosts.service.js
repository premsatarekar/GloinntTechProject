import { db } from '../../config/database.js';
import { ROLES } from '../../constants/enums.js';

/**
 * Official cost = approved hours x the cost saved at approval time.
 * The budget is compared with the full approved cost; the date filter only changes costInRange.
 */
export async function getProjectCosts(user, { from = '1000-01-01', to = '9999-12-31' }) {
  const isManager = user.role === ROLES.MANAGER;
  const [projects] = await db.raw(
    `WITH project_costs AS (
       SELECT te.projectId,
         SUM(IF(t.status = 'APPROVED', te.hours * te.hourlyCostSnapshot, 0)) AS cost,
         SUM(IF(t.status = 'APPROVED' AND te.workDate BETWEEN :from AND :to, te.hours * te.hourlyCostSnapshot, 0)) AS rangeCost,
         SUM(IF(t.status = 'APPROVED' AND te.workDate BETWEEN :from AND :to, te.hours, 0)) AS rangeHours
       FROM time_entries te JOIN timesheets t ON t.id = te.timesheetId
       GROUP BY te.projectId
     )
     SELECT p.id AS projectId, p.name AS projectName, COALESCE(me.name, mu.email) AS managerName, p.status, p.budget,
       ROUND(COALESCE(c.cost, 0), 2) AS approvedCost,
       ROUND(p.budget - COALESCE(c.cost, 0), 2) AS variance,
       COALESCE(c.cost, 0) > p.budget AS overBudget,
       ROUND(COALESCE(c.rangeCost, 0), 2) AS costInRange,
       COALESCE(c.rangeHours, 0) AS approvedHoursInRange
     FROM projects p
     JOIN users mu ON mu.id = p.managerUserId
     LEFT JOIN employees me ON me.id = mu.employeeId
     LEFT JOIN project_costs c ON c.projectId = p.id
     ${isManager ? 'WHERE p.managerUserId = :userId' : ''}
     ORDER BY p.name`,
    { from, to, userId: user.id },
  );
  return projects.map((row) => ({
    ...row, overBudget: Boolean(row.overBudget), approvedHoursInRange: Number(row.approvedHoursInRange),
  }));
}

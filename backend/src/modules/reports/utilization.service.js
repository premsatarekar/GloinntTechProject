import { appConfig } from '../../config/appConfig.js';
import { db } from '../../config/database.js';
import { ROLES } from '../../constants/enums.js';
import { AppError } from '../../utils/AppError.js';
import { countDays } from '../../utils/dates.js';

/**
 * Builds one row per employee and working day, then adds the days up in MySQL:
 *   available = capacity on that date (0 on approved leave)
 *   planned   = capacity x approved allocation %
 * All arithmetic uses exact DECIMAL values.
 */
function buildEmployeeTotals(user, { from, to, departmentId }) {
  const params = {
    from, to, departmentId: departmentId ?? null, userId: user.id, employeeId: user.employeeId,
    offset: appConfig.businessUtcOffsetMinutes,
  };
  const isManager = user.role === ROLES.MANAGER;

  const employeeScope = [
    departmentId && 'AND e.departmentId = :departmentId',
    user.role === ROLES.EMPLOYEE && 'AND e.id = :employeeId',
    isManager && `AND EXISTS (
      SELECT 1 FROM allocation_requests a JOIN projects p ON p.id = a.projectId
      WHERE a.employeeId = e.id AND a.status = 'APPROVED' AND p.managerUserId = :userId
        AND a.startDate <= :to AND COALESCE(a.effectiveEndDate, a.endDate) >= :from)`,
  ].filter(Boolean).join('\n');

  const sql = `
    WITH RECURSIVE calendar AS (
      SELECT CAST(:from AS DATE) AS day
      UNION ALL
      SELECT day + INTERVAL 1 DAY FROM calendar WHERE day < :to
    ),
    employee_days AS (
      SELECT e.id AS employeeId, c.day,
        IF(EXISTS (
          SELECT 1 FROM leave_requests l
          WHERE l.employeeId = e.id AND l.status = 'APPROVED' AND c.day BETWEEN l.startDate AND l.endDate
        ), 0, COALESCE((
          SELECT h.dailyCapacityHours FROM capacity_history h
          WHERE h.employeeId = e.id AND h.effectiveFrom <= c.day
          ORDER BY h.effectiveFrom DESC LIMIT 1
        ), 0)) AS capacity
      FROM employees e
      JOIN calendar c ON WEEKDAY(c.day) < 5
      WHERE (e.deletedAt IS NULL OR c.day < DATE(e.deletedAt + INTERVAL :offset MINUTE)) ${employeeScope}
    ),
    day_totals AS (
      SELECT d.employeeId, d.day, d.capacity, d.capacity * COALESCE(SUM(a.percentage), 0) / 100 AS planned
      FROM employee_days d
      LEFT JOIN allocation_requests a ON a.employeeId = d.employeeId AND a.status = 'APPROVED'
        AND d.day BETWEEN a.startDate AND COALESCE(a.effectiveEndDate, a.endDate)
      GROUP BY d.employeeId, d.day, d.capacity
    ),
    plan AS (
      SELECT employeeId, SUM(capacity) AS available, SUM(planned) AS planned FROM day_totals GROUP BY employeeId
    ),
    actual AS (
      SELECT t.employeeId,
        SUM(IF(t.status = 'SUBMITTED', te.hours, 0)) AS submitted,
        SUM(IF(t.status = 'APPROVED', te.hours, 0)) AS approved
      FROM time_entries te
      JOIN timesheets t ON t.id = te.timesheetId
      JOIN projects p ON p.id = te.projectId
      WHERE te.workDate BETWEEN :from AND :to ${isManager ? 'AND p.managerUserId = :userId' : ''}
      GROUP BY t.employeeId
    ),
    totals AS (
      SELECT e.id AS employeeId, e.name AS employeeName, d.id AS departmentId, d.name AS departmentName,
        plan.available, plan.planned, COALESCE(actual.submitted, 0) AS submitted, COALESCE(actual.approved, 0) AS approved
      FROM plan
      JOIN employees e ON e.id = plan.employeeId
      JOIN departments d ON d.id = e.departmentId
      LEFT JOIN actual ON actual.employeeId = plan.employeeId
    )`;
  return { sql, params };
}

// Hours are added up first and divided last, so big and small teams are weighted correctly.
const MEASURES = `
  COALESCE(ROUND(SUM(available), 2), 0) AS availableHours,
  COALESCE(ROUND(SUM(planned), 2), 0) AS plannedHours,
  COALESCE(ROUND(SUM(available) - SUM(planned), 2), 0) AS unallocatedHours,
  COALESCE(ROUND(SUM(submitted), 2), 0) AS submittedHours,
  COALESCE(ROUND(SUM(approved), 2), 0) AS approvedHours,
  ROUND(SUM(planned) / NULLIF(SUM(available), 0) * 100, 2) AS utilization`;

const NUMBER_FIELDS = ['availableHours', 'plannedHours', 'unallocatedHours', 'submittedHours', 'approvedHours'];
function toNumbers(row) {
  const result = { ...row, utilization: row.utilization === null ? null : Number(row.utilization) };
  for (const field of NUMBER_FIELDS) result[field] = Number(row[field]);
  return result;
}

const SELECTS = {
  employees: `SELECT employeeId, employeeName, departmentName, ${MEASURES} FROM totals
    GROUP BY employeeId, employeeName, departmentName ORDER BY employeeName`,
  departments: `SELECT departmentId, departmentName, COUNT(*) AS employeeCount, ${MEASURES} FROM totals
    GROUP BY departmentId, departmentName ORDER BY departmentName`,
  total: `SELECT ${MEASURES} FROM totals`,
};

async function run(user, filters, name) {
  const { sql, params } = buildEmployeeTotals(user, filters);
  const [rows] = await db.raw(`${sql} ${SELECTS[name]}`, params);
  return rows.map(toNumbers);
}

export const getUtilizationTotal = async (user, filters) => (await run(user, filters, 'total'))[0];

export async function getUtilization(user, filters) {
  if (countDays(filters.from, filters.to) > appConfig.maxReportDays) throw new AppError('DATE_RANGE_TOO_LONG');
  const [employees, departments, [total]] = await Promise.all([
    run(user, filters, 'employees'), run(user, filters, 'departments'), run(user, filters, 'total'),
  ]);
  return { from: filters.from, to: filters.to, employees, departments, total };
}

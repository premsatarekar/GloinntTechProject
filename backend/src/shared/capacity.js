import { AppError } from '../utils/AppError.js';
import { REQUEST_STATUS } from '../constants/enums.js';
import { listWorkingDays } from '../utils/dates.js';

// The allocation and leave engine. Capacity is checked for every single working
// day, because a total over the whole range can hide one overbooked day.

/** The last day an allocation really counts (it may have been ended early). */
export const lastDayOf = (allocation) => allocation.effectiveEndDate ?? allocation.endDate;

const covers = (allocation, day) => allocation.startDate <= day && lastDayOf(allocation) >= day;

export const getApprovedAllocations = (trx, employeeId, from, to) =>
  trx('allocation_requests')
    .where({ employeeId, status: REQUEST_STATUS.APPROVED })
    .where('startDate', '<=', to)
    .whereRaw('COALESCE(effectiveEndDate, endDate) >= ?', [from]);

export const getApprovedLeaves = (trx, employeeId, from, to) =>
  trx('leave_requests')
    .where({ employeeId, status: REQUEST_STATUS.APPROVED })
    .where('startDate', '<=', to)
    .where('endDate', '>=', from);

export const isOnLeave = (leaves, day) => leaves.some((leave) => leave.startDate <= day && leave.endDate >= day);

export function requireWorkingDays(from, to) {
  const days = listWorkingDays(from, to);
  if (days.length === 0) throw new AppError('NO_WORKING_DAYS');
  return days;
}

/** For each day, the total percentage already used by approved allocations. */
export function usageByDay(days, allocations) {
  return days.map((day) => {
    const used = allocations.filter((item) => covers(item, day)).reduce((sum, item) => sum + item.percentage, 0);
    return { date: day, usedPercentage: used, remainingPercentage: 100 - used };
  });
}

/**
 * Finds the reason why a new allocation does not fit.
 * Returns null when it fits, or { code, details } with the clashing days.
 */
export function findAllocationProblem({ projectId, percentage }, days, allocations, leaves) {
  const usage = usageByDay(days, allocations).map((day) => ({ ...day, requestedPercentage: percentage }));
  const problem = (code, conflicts) => ({ code, details: { conflicts } });

  const leaveDays = usage.filter((day) => isOnLeave(leaves, day.date));
  if (leaveDays.length > 0) return problem('LEAVE_CONFLICT', leaveDays);

  const sameProject = allocations.filter((item) => item.projectId === projectId);
  const duplicateDays = usage.filter((day) => sameProject.some((item) => covers(item, day.date)));
  if (duplicateDays.length > 0) return problem('DUPLICATE_ALLOCATION', duplicateDays);

  const fullDays = usage.filter((day) => day.usedPercentage + percentage > 100);
  if (fullDays.length > 0) return problem('CAPACITY_EXCEEDED', fullDays);

  return null;
}

/** Reads the current data and throws a 409 if the allocation does not fit. */
export async function assertAllocationFits(trx, request) {
  const { employeeId, startDate, endDate } = request;
  const days = requireWorkingDays(startDate, endDate);
  const allocations = await getApprovedAllocations(trx, employeeId, startDate, endDate);
  const leaves = await getApprovedLeaves(trx, employeeId, startDate, endDate);

  const problem = findAllocationProblem(request, days, allocations, leaves);
  if (problem) throw new AppError(problem.code, problem.details);
}

/** Leave can only be approved on days without approved leave or project work. */
export async function assertLeaveFits(trx, { employeeId, startDate, endDate }) {
  const days = requireWorkingDays(startDate, endDate);

  const leaves = await getApprovedLeaves(trx, employeeId, startDate, endDate);
  const leaveDays = days.filter((day) => isOnLeave(leaves, day));
  if (leaveDays.length > 0) throw new AppError('LEAVE_OVERLAP', { conflicts: leaveDays.map((day) => ({ date: day })) });

  const allocations = await getApprovedAllocations(trx, employeeId, startDate, endDate);
  const busyDays = usageByDay(days, allocations).filter((day) => day.usedPercentage > 0);
  if (busyDays.length > 0) throw new AppError('ALLOCATION_CONFLICT', { conflicts: busyDays });
}

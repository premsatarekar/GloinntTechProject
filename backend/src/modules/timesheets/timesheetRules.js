import { capacityOn } from '../../shared/capacityHistory.js';
import { getApprovedAllocations, getApprovedLeaves, isOnLeave, lastDayOf } from '../../shared/capacity.js';
import { addDays, listWorkingDays, today } from '../../utils/dates.js';

// Hours are compared as whole hundredths (4.75 hours = 475), never as decimals.
// Limit in hundredths = capacity hours x percentage. Example: 8 x 60 = 480 = 4.80 hours.
const toHundredths = (hours) => Math.round(Number(hours) * 100);

/** Loads everything needed to check one week of one employee. */
export async function loadWeek(trx, { employeeId, weekStart }) {
  const weekEnd = addDays(weekStart, 6);
  const allocations = await getApprovedAllocations(trx, employeeId, weekStart, weekEnd);
  const leaves = await getApprovedLeaves(trx, employeeId, weekStart, weekEnd);
  const history = await trx('capacity_history').where({ employeeId }).orderBy('effectiveFrom', 'desc');

  const days = listWorkingDays(weekStart, weekEnd).map((date) => ({
    date,
    isFuture: date > today(),
    onLeave: isOnLeave(leaves, date),
    capacityHours: capacityOn(history, date),
  }));
  return { days, allocations };
}

const findAllocation = (allocations, projectId, date) =>
  allocations.find((item) => item.projectId === projectId && item.startDate <= date && lastDayOf(item) >= date);

/** The most hours allowed for each project on each day. Also used to draw the weekly grid. */
export function projectLimits({ days, allocations }, projectId) {
  return days.map(({ date, capacityHours, onLeave, isFuture }) => {
    const allocation = findAllocation(allocations, projectId, date);
    const open = allocation && !onLeave && !isFuture;
    return { date, maxHours: open ? (capacityHours * allocation.percentage) / 100 : 0 };
  });
}

/** Checks every entry and returns the list of problems (empty when all is fine). */
export function findEntryProblems(week, entries) {
  const problems = [];
  const add = (date, message, projectId = null) => problems.push({ date, projectId, message });

  for (const { projectId, workDate, hours } of entries) {
    const day = week.days.find((item) => item.date === workDate);
    const allocation = findAllocation(week.allocations, projectId, workDate);

    if (!day || day.isFuture) add(workDate, 'Hours can only be added for past or current working days.', projectId);
    else if (day.onLeave) add(workDate, 'You are on approved leave on this day.', projectId);
    else if (!allocation) add(workDate, 'There is no approved allocation for this project on this day.', projectId);
    else {
      const limit = day.capacityHours * allocation.percentage;
      if (toHundredths(hours) > limit) {
        add(workDate, `${Number(hours)} h is more than the ${limit / 100} h allowed on this project.`, projectId);
      }
    }
  }

  for (const { date, capacityHours } of week.days) {
    const total = entries.filter((entry) => entry.workDate === date).reduce((sum, entry) => sum + toHundredths(entry.hours), 0);
    if (total > capacityHours * 100) add(date, `The day total of ${total / 100} h is more than the daily capacity of ${capacityHours} h.`);
  }
  return problems;
}

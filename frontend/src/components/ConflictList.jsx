import { formatDate } from '../utils/format';

const BLOCKER_LABELS = {
  allocations: 'Current or future allocations',
  submittedTimesheets: 'Submitted timesheets',
  leaves: 'Approved leave',
  pendingAllocations: 'Allocation requests waiting for a decision',
  openTimesheets: 'Draft, submitted or rejected timesheets',
};
const MAX_ROWS = 6;

/** Explains a 409 answer: which days clash, how much is used and how much is free. */
export function ConflictList({ details }) {
  const { conflicts = [], blockers, hint } = details;
  const hasUsage = conflicts.some((day) => day.usedPercentage !== undefined);

  return (
    <div className="conflicts">
      {hint && <p>{hint}</p>}
      {blockers && (
        <ul>
          {Object.entries(blockers).filter(([, total]) => total > 0).map(([name, total]) => (
            <li key={name}>{BLOCKER_LABELS[name] ?? name}: <strong>{total}</strong></li>
          ))}
        </ul>
      )}
      {conflicts.length > 0 && (hasUsage ? (
        <table>
          <thead><tr><th>Day</th><th>Already used</th><th>Free</th>{conflicts[0].requestedPercentage && <th>Requested</th>}</tr></thead>
          <tbody>
            {conflicts.slice(0, MAX_ROWS).map((day) => (
              <tr key={day.date}>
                <td>{formatDate(day.date)}</td>
                <td>{day.usedPercentage}%</td>
                <td>{day.remainingPercentage}%</td>
                {day.requestedPercentage && <td>{day.requestedPercentage}%</td>}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <ul>
          {conflicts.slice(0, MAX_ROWS).map((item, index) => (
            <li key={index}><strong>{formatDate(item.date)}</strong>{item.message && `: ${item.message}`}</li>
          ))}
        </ul>
      ))}
      {conflicts.length > MAX_ROWS && <p>and {conflicts.length - MAX_ROWS} more</p>}
    </div>
  );
}

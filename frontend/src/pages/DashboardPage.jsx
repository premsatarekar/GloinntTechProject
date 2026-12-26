import { Link } from 'react-router-dom';
import { reportsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { PageHeader } from '../components/PageHeader';
import { QueryState } from '../components/States';
import { StatusTag } from '../components/StatusTag';
import { PROJECT_STATUSES, ROLES } from '../constants/enums';
import { useAuth } from '../context/AuthContext';
import { useOne } from '../hooks/useApi';
import { formatHours, formatMoney, formatPercent, formatRange } from '../utils/format';

function WeekPanel({ utilization }) {
  const { availableHours, plannedHours, unallocatedHours, submittedHours, approvedHours } = utilization;
  const plannedShare = availableHours > 0 ? Math.min((plannedHours / availableHours) * 100, 100) : 0;
  return (
    <section className="panel week-panel">
      <h2>Booked this week</h2>
      <div className="hero-number">{formatPercent(utilization.utilization)}</div>
      <div className="split-bar" role="img" aria-label={`${plannedHours} hours planned, ${unallocatedHours} hours free`}>
        <div className="planned" style={{ width: `${plannedShare}%` }} />
        <div className="free" />
      </div>
      <dl className="figures">
        <div><dt><i className="dot planned" />Planned</dt><dd>{formatHours(plannedHours)}</dd></div>
        <div><dt><i className="dot free" />Free</dt><dd>{formatHours(unallocatedHours)}</dd></div>
        <div><dt>Submitted</dt><dd>{formatHours(submittedHours)}</dd></div>
        <div><dt>Approved</dt><dd>{formatHours(approvedHours)}</dd></div>
      </dl>
    </section>
  );
}

function PendingPanel({ pending }) {
  const { hasRole } = useAuth();
  const decides = hasRole(ROLES.ADMIN, ROLES.HR);
  const items = [
    { label: 'Allocation requests', total: pending.allocations, to: decides ? '/approvals' : '/allocations' },
    { label: 'Leave requests', total: pending.leaves, to: decides ? '/approvals?tab=leaves' : '/leaves' },
    hasRole(ROLES.ADMIN, ROLES.MANAGER) && { label: 'Timesheets to review', total: pending.timesheets, to: '/approvals?tab=timesheets' },
  ].filter(Boolean);
  return (
    <section className="panel">
      <h2>{decides ? 'Waiting for a decision' : 'Still pending'}</h2>
      <ul className="count-list">
        {items.map((item) => (
          <li key={item.label}><Link to={item.to}><span>{item.label}</span><strong className={item.total ? 'has-items' : ''}>{item.total}</strong></Link></li>
        ))}
      </ul>
    </section>
  );
}

export function DashboardPage() {
  const { user, hasRole } = useAuth();
  const query = useOne(KEYS.dashboard, (_, signal) => reportsApi.dashboard(signal));

  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(' ')[0]}`} note={query.data && `Week of ${formatRange(query.data.week.from, query.data.week.to)}`} />
      <QueryState query={query}>
        {(data) => (
          <div className="dashboard">
            <WeekPanel utilization={data.utilization} />
            <PendingPanel pending={data.pending} />
            <section className="panel">
              <h2>{hasRole(ROLES.ADMIN, ROLES.HR) ? 'Projects' : 'Your projects'}</h2>
              <ul className="count-list">
                {PROJECT_STATUSES.map((status) => (
                  <li key={status}><Link to={`/projects?status=${status}`}><StatusTag status={status} /><strong>{data.projectStatusCounts[status]}</strong></Link></li>
                ))}
              </ul>
            </section>
            {hasRole(ROLES.ADMIN, ROLES.MANAGER) && (
              <section className="panel">
                <h2>Over budget</h2>
                {data.overBudgetProjects.length === 0 ? <p className="muted">All projects are within budget.</p> : (
                  <ul className="budget-list">
                    {data.overBudgetProjects.map((project) => (
                      <li key={project.projectId}>
                        <Link to={`/projects/${project.projectId}`}>{project.projectName}</Link>
                        <strong>{formatMoney(Math.abs(project.variance))} over</strong>
                        <span className="muted">{formatMoney(project.approvedCost)} of {formatMoney(project.budget)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        )}
      </QueryState>
    </>
  );
}

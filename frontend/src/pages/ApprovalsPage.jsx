import { Tabs } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { allocationsApi, leavesApi, timesheetsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { AllocationTable } from '../components/AllocationTable';
import { LeaveTable } from '../components/LeaveTable';
import { PageHeader } from '../components/PageHeader';
import { TimesheetTable } from '../components/TimesheetTable';
import { ROLES } from '../constants/enums';
import { useAuth } from '../context/AuthContext';
import { useList } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';

function PendingAllocations() {
  const list = useListParams({ sortBy: 'startDate', sortOrder: 'asc', status: 'REQUESTED' });
  return <AllocationTable query={useList(KEYS.allocations, allocationsApi.list, list.params)} list={list} emptyText="No allocation requests are waiting" />;
}
function PendingLeaves() {
  const list = useListParams({ sortBy: 'startDate', sortOrder: 'asc', status: 'REQUESTED' });
  return <LeaveTable query={useList(KEYS.leaves, leavesApi.list, list.params)} list={list} emptyText="No leave requests are waiting" />;
}
function PendingTimesheets() {
  const list = useListParams({ sortBy: 'weekStart', sortOrder: 'asc', scope: 'review' });
  return <TimesheetTable linkText="Review" query={useList(KEYS.timesheets, timesheetsApi.list, list.params)} list={list} emptyText="No timesheets are waiting for you" />;
}

export function ApprovalsPage() {
  const { hasRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabs = [
    hasRole(ROLES.ADMIN, ROLES.HR) && { key: 'allocations', label: 'Allocations', children: <PendingAllocations /> },
    hasRole(ROLES.ADMIN, ROLES.HR) && { key: 'leaves', label: 'Leave', children: <PendingLeaves /> },
    hasRole(ROLES.ADMIN, ROLES.MANAGER) && { key: 'timesheets', label: 'Timesheets', children: <PendingTimesheets /> },
  ].filter(Boolean);
  const active = tabs.some((tab) => tab.key === searchParams.get('tab')) ? searchParams.get('tab') : tabs[0].key;

  return (
    <>
      <PageHeader title="Approvals" />
      <section className="panel"><Tabs items={tabs} activeKey={active} onChange={(tab) => setSearchParams({ tab })} /></section>
    </>
  );
}

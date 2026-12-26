import { PageHeader } from '../components/PageHeader';
import { SchedulePanel } from '../components/SchedulePanel';
import { ROLES } from '../constants/enums';
import { useAuth } from '../context/AuthContext';

export function SchedulePage() {
  const { hasRole } = useAuth();
  const isEmployee = hasRole(ROLES.EMPLOYEE);
  return (
    <>
      <PageHeader title={isEmployee ? 'My schedule' : 'Schedule'} note="How much of each working day is booked, in percent." />
      <SchedulePanel showFilters={hasRole(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER)} />
    </>
  );
}

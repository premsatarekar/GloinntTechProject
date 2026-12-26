import { Link } from 'react-router-dom';
import { ROLES } from '../constants/enums';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatRange } from '../utils/format';
import { AllocationActions } from './AllocationActions';
import { DataTable } from './DataTable';
import { StatusTag } from './StatusTag';

export function AllocationTable({ hideProject = false, ...props }) {
  const { user, hasRole } = useAuth();
  const columns = [
    { title: 'Employee', dataIndex: 'employeeName' },
    !hideProject && {
      title: 'Project', dataIndex: 'projectName',
      render: (name, row) => (hasRole(ROLES.MANAGER) && row.employeeId === user.employeeId ? name : <Link to={`/projects/${row.projectId}`}>{name}</Link>),
    },
    {
      title: 'Dates', key: 'startDate', sorter: true,
      render: (_, row) => (
        <>
          {formatRange(row.startDate, row.endDate)}
          {row.effectiveEndDate && <div className="muted">Ended early, last day {formatDate(row.effectiveEndDate)}</div>}
        </>
      ),
    },
    { title: 'Share', dataIndex: 'percentage', key: 'percentage', sorter: true, align: 'right', render: (value) => `${value}%` },
    {
      title: 'Status', dataIndex: 'status', key: 'status', sorter: true,
      render: (status, row) => (<><StatusTag status={status} />{row.reason && <div className="muted clip" title={row.reason}>{row.reason}</div>}</>),
    },
    { title: 'Requested by', dataIndex: 'requestedByName' },
    !hasRole(ROLES.EMPLOYEE) && { title: '', key: 'actions', align: 'right', render: (_, row) => <AllocationActions allocation={row} /> },
  ].filter(Boolean);
  return <DataTable columns={columns} {...props} />;
}

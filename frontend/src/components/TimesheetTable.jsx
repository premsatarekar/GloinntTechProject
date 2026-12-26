import { Link } from 'react-router-dom';
import { addDays, formatDateTime, formatHours, formatRange } from '../utils/format';
import { DataTable } from './DataTable';
import { StatusTag } from './StatusTag';

export function TimesheetTable({ showEmployee = true, linkText = 'Open', ...props }) {
  const columns = [
    showEmployee && { title: 'Employee', dataIndex: 'employeeName' },
    { title: 'Week', key: 'weekStart', sorter: true, render: (_, row) => formatRange(row.weekStart, addDays(row.weekStart, 6)) },
    { title: 'Hours', dataIndex: 'totalHours', align: 'right', render: formatHours },
    { title: 'Status', dataIndex: 'status', key: 'status', sorter: true, render: (status) => <StatusTag status={status} /> },
    { title: 'Submitted', dataIndex: 'submittedAt', key: 'submittedAt', sorter: true, render: formatDateTime },
    { title: '', key: 'open', align: 'right', render: (_, row) => <Link to={`/timesheets/${row.id}`}>{linkText}</Link> },
  ].filter(Boolean);
  return <DataTable columns={columns} {...props} />;
}

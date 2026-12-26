import { formatRange } from '../utils/format';
import { DataTable } from './DataTable';
import { LeaveActions } from './LeaveActions';
import { StatusTag } from './StatusTag';

const columns = [
  { title: 'Employee', dataIndex: 'employeeName' },
  { title: 'Dates', key: 'startDate', sorter: true, render: (_, row) => formatRange(row.startDate, row.endDate) },
  { title: 'Reason', dataIndex: 'reason', render: (text) => <div className="clip" title={text}>{text}</div> },
  {
    title: 'Status', dataIndex: 'status', key: 'status', sorter: true,
    render: (status, row) => (<><StatusTag status={status} />{row.decisionReason && <div className="muted clip" title={row.decisionReason}>{row.decisionReason}</div>}</>),
  },
  { title: 'Decided by', dataIndex: 'decidedByName' },
  { title: '', key: 'actions', align: 'right', render: (_, row) => <LeaveActions leave={row} /> },
];

export const LeaveTable = (props) => <DataTable columns={columns} {...props} />;

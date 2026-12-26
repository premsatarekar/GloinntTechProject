import { DatePicker, Table, Tabs, Tag } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { reportsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { PageHeader } from '../components/PageHeader';
import { DepartmentSelect } from '../components/Selects';
import { EmptyText, QueryState } from '../components/States';
import { StatusTag } from '../components/StatusTag';
import { UsageBar } from '../components/UsageBar';
import { ROLES } from '../constants/enums';
import { useAuth } from '../context/AuthContext';
import { useOne } from '../hooks/useApi';
import { addDays, formatHours, formatMoney, mondayOf, toApiDate, today } from '../utils/format';

const hoursColumn = (title, dataIndex) => ({ title, dataIndex, align: 'right', render: formatHours });
const HOUR_COLUMNS = [
  hoursColumn('Available', 'availableHours'), hoursColumn('Planned', 'plannedHours'), hoursColumn('Free', 'unallocatedHours'),
  hoursColumn('Submitted', 'submittedHours'), hoursColumn('Approved', 'approvedHours'),
  {
    title: 'Utilization', dataIndex: 'utilization',
    render: (value, row) => <UsageBar percent={value} tooltip={`${formatHours(row.plannedHours)} planned of ${formatHours(row.availableHours)} available`} />,
  },
];
const table = { pagination: false, scroll: { x: 'max-content' } };

function TotalRow({ total, columnsBefore }) {
  return (
    <Table.Summary.Row className="total-row">
      <Table.Summary.Cell index={0} colSpan={columnsBefore}>Total</Table.Summary.Cell>
      {HOUR_COLUMNS.map((column, index) => (
        <Table.Summary.Cell key={column.dataIndex} index={columnsBefore + index} align={column.align}>{column.render(total[column.dataIndex], total)}</Table.Summary.Cell>
      ))}
    </Table.Summary.Row>
  );
}

function Utilization({ range }) {
  const { hasRole } = useAuth();
  const [departmentId, setDepartmentId] = useState();
  const query = useOne([KEYS.reports, 'utilization'], reportsApi.utilization, { ...range, departmentId });
  return (
    <>
      {!hasRole(ROLES.EMPLOYEE) && <div className="toolbar"><DepartmentSelect allowClear placeholder="All departments" value={departmentId} onChange={setDepartmentId} /></div>}
      {hasRole(ROLES.MANAGER) && <p className="section-note">People on your projects. Planned hours cover all their work, submitted and approved hours only your projects.</p>}
      <QueryState query={query}>
        {({ employees, departments, total }) => (
          <>
            {!hasRole(ROLES.EMPLOYEE) && (
              <>
                <h2>By department</h2>
                <Table {...table} rowKey="departmentId" dataSource={departments} columns={[{ title: 'Department', dataIndex: 'departmentName' }, ...HOUR_COLUMNS]}
                  summary={() => departments.length > 1 && <TotalRow total={total} columnsBefore={1} />} locale={{ emptyText: <EmptyText text="No data for these dates" /> }} />
                <h2>By employee</h2>
              </>
            )}
            <Table {...table} pagination={{ pageSize: 10, hideOnSinglePage: true }} rowKey="employeeId" dataSource={employees}
              columns={[{ title: 'Employee', dataIndex: 'employeeName' }, { title: 'Department', dataIndex: 'departmentName' }, ...HOUR_COLUMNS]}
              locale={{ emptyText: <EmptyText text="No data for these dates" /> }} />
          </>
        )}
      </QueryState>
    </>
  );
}

const COST_COLUMNS = [
  { title: 'Project', dataIndex: 'projectName' },
  { title: 'Status', dataIndex: 'status', render: (status) => <StatusTag status={status} /> },
  { title: 'Budget', dataIndex: 'budget', align: 'right', render: formatMoney },
  { title: 'Approved cost', dataIndex: 'approvedCost', align: 'right', render: formatMoney },
  {
    title: 'Left in budget', dataIndex: 'variance', align: 'right',
    render: (value, row) => <>{row.overBudget && <Tag color="red">Over budget</Tag>}{formatMoney(value)}</>,
  },
  { title: 'Hours in range', dataIndex: 'approvedHoursInRange', align: 'right', render: formatHours },
  { title: 'Cost in range', dataIndex: 'costInRange', align: 'right', render: formatMoney },
];

function ProjectCosts({ range }) {
  const query = useOne([KEYS.reports, 'costs'], reportsApi.projectCosts, range);
  return (
    <>
      <p className="section-note">Only approved timesheets count. Budget is compared with the full approved cost, not only the selected dates.</p>
      <QueryState query={query}>{(rows) => <Table {...table} rowKey="projectId" dataSource={rows} columns={COST_COLUMNS} />}</QueryState>
    </>
  );
}

export function ReportsPage() {
  const { hasRole } = useAuth();
  const monday = mondayOf(today());
  const [range, setRange] = useState({ from: addDays(monday, -28), to: addDays(monday, 27) });
  const tabs = [
    { key: 'utilization', label: 'Hours and utilization', children: <Utilization range={range} /> },
    hasRole(ROLES.ADMIN, ROLES.MANAGER) && { key: 'costs', label: 'Project costs', children: <ProjectCosts range={range} /> },
  ].filter(Boolean);
  return (
    <>
      <PageHeader title="Reports" extra={
        <DatePicker.RangePicker format="D MMM YYYY" allowClear={false} value={[dayjs(range.from), dayjs(range.to)]}
          onChange={([from, to]) => setRange({ from: toApiDate(from), to: toApiDate(to) })} />
      } />
      <section className="panel"><Tabs items={tabs} /></section>
    </>
  );
}

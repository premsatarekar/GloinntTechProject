import { Button, DatePicker, Form, Input, Select } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { leavesApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { FormModal } from '../components/FormModal';
import { LeaveTable } from '../components/LeaveTable';
import { PageHeader } from '../components/PageHeader';
import { EmployeeSelect } from '../components/Selects';
import { REQUEST_STATUSES, ROLES, toOptions } from '../constants/enums';
import { MESSAGES } from '../constants/messages';
import { useAuth } from '../context/AuthContext';
import { useChange, useList } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { toApiDate, today } from '../utils/format';

function LeaveForm({ canChooseEmployee, onClose }) {
  const create = useChange('leaves', leavesApi.create, MESSAGES.leaveRequested);
  const submit = ({ range, reason, ...values }) =>
    create.mutateAsync({ ...values, reason: reason || undefined, startDate: toApiDate(range[0]), endDate: toApiDate(range[1]) });
  return (
    <FormModal title="Request leave" okText="Send request" onSubmit={submit} onClose={onClose} isSaving={create.isPending}>
      {canChooseEmployee && <Form.Item name="employeeId" label="Employee" rules={[{ required: true, message: 'Choose an employee' }]}><EmployeeSelect /></Form.Item>}
      <Form.Item name="range" label="Dates (both included)" rules={[{ required: true, message: 'Choose the dates' }]}>
        <DatePicker.RangePicker format="D MMM YYYY" style={{ width: '100%' }} minDate={dayjs(today())} />
      </Form.Item>
      <Form.Item name="reason" label="Reason"><Input.TextArea rows={2} maxLength={500} /></Form.Item>
    </FormModal>
  );
}

export function LeavesPage() {
  const { hasRole } = useAuth();
  const isApprover = hasRole(ROLES.ADMIN, ROLES.HR);
  const list = useListParams({ sortBy: 'createdAt', sortOrder: 'desc' });
  const query = useList(KEYS.leaves, leavesApi.list, list.params);
  const [isRequesting, setIsRequesting] = useState(false);

  return (
    <>
      <PageHeader title={isApprover ? 'Leave' : 'My leave'} extra={<Button type="primary" onClick={() => setIsRequesting(true)}>Request leave</Button>} />
      <section className="panel">
        <div className="toolbar">
          {isApprover && <EmployeeSelect allowClear placeholder="All employees" onChange={(employeeId) => list.setFilter({ employeeId })} />}
          <Select allowClear placeholder="All statuses" options={toOptions(REQUEST_STATUSES)} onChange={(status) => list.setFilter({ status })} />
        </div>
        <LeaveTable query={query} list={list} emptyText="No leave requests yet" />
      </section>
      {isRequesting && <LeaveForm canChooseEmployee={isApprover} onClose={() => setIsRequesting(false)} />}
    </>
  );
}

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Form, Input, InputNumber, Popconfirm, Select, Space, Typography } from 'antd';
import { useState } from 'react';
import { employeesApi } from '../api';
import { AFFECTED_BY, KEYS } from '../api/queryKeys';
import { DataTable } from '../components/DataTable';
import { FormModal } from '../components/FormModal';
import { PageHeader } from '../components/PageHeader';
import { DepartmentSelect } from '../components/Selects';
import { ActiveTag } from '../components/StatusTag';
import { ROLES } from '../constants/enums';
import { MESSAGES } from '../constants/messages';
import { useAuth } from '../context/AuthContext';
import { useChange, useList } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { formatMoney } from '../utils/format';

function EmployeeForm({ employee, onClose }) {
  const save = useChange('employees', employee ? employeesApi.update : employeesApi.create, employee ? MESSAGES.employeeUpdated : MESSAGES.employeeCreated);
  const submit = (values) => save.mutateAsync(employee ? { id: employee.id, version: employee.version, ...values } : values);
  const required = (message) => [{ required: true, message }];
  return (
    <FormModal title={employee ? `Edit ${employee.name}` : 'Add an employee'} initialValues={employee ?? { dailyCapacityHours: 8 }}
      onSubmit={submit} onClose={onClose} isSaving={save.isPending}>
      <Form.Item name="name" label="Full name" rules={[{ required: true, whitespace: true, message: 'Enter a name' }]}><Input maxLength={120} /></Form.Item>
      <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Enter a valid email' }]}><Input /></Form.Item>
      <Form.Item name="departmentId" label="Department" rules={required('Choose a department')}><DepartmentSelect /></Form.Item>
      <Form.Item name="designation" label="Designation" rules={[{ required: true, whitespace: true, message: 'Enter a designation' }]}><Input maxLength={120} /></Form.Item>
      <Space size="large" align="start">
        <Form.Item name="dailyCapacityHours" label="Hours per day" rules={required('Enter the hours')} extra={employee && 'A change starts on the next working day'}>
          <InputNumber min={1} max={8} precision={0} />
        </Form.Item>
        <Form.Item name="hourlyCost" label="Hourly cost" rules={required('Enter the cost')}><InputNumber min="0.01" step="1" precision={2} stringMode prefix="₹" style={{ width: 160 }} /></Form.Item>
      </Space>
    </FormModal>
  );
}

/** Optimistic update: the new text shows at once, and goes back if the server refuses it. */
function useEditDesignation() {
  const queryClient = useQueryClient();
  const lists = { queryKey: [KEYS.employees, 'list'] };
  return useMutation({
    mutationFn: employeesApi.update,
    meta: { successMessage: MESSAGES.employeeUpdated },
    onMutate: async ({ id, designation }) => {
      await queryClient.cancelQueries(lists);
      const previous = queryClient.getQueriesData(lists);
      queryClient.setQueriesData(lists, (old) => old && { ...old, rows: old.rows.map((row) => (row.id === id ? { ...row, designation } : row)) });
      return { previous };
    },
    onError: (_error, _variables, context) => context.previous.forEach(([key, data]) => queryClient.setQueryData(key, data)),
    onSettled: () => Promise.all(AFFECTED_BY.employees.map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  });
}

export function EmployeesPage() {
  const { hasRole } = useAuth();
  const canManage = hasRole(ROLES.ADMIN, ROLES.HR);
  const list = useListParams({ sortBy: 'name', sortOrder: 'asc', status: 'active' });
  const query = useList(KEYS.employees, employeesApi.list, list.params);
  const [editing, setEditing] = useState(null); // null = closed, {} = new, employee = edit
  const deactivate = useChange('employees', employeesApi.deactivate, MESSAGES.employeeDeactivated);
  const editDesignation = useEditDesignation();

  const columns = [
    { title: 'Name', dataIndex: 'name', key: 'name', sorter: true, render: (name, row) => <><strong>{name}</strong><div className="muted">{row.email}</div></> },
    { title: 'Department', dataIndex: 'departmentName' },
    {
      title: 'Designation', dataIndex: 'designation', key: 'designation', sorter: true,
      render: (text, row) => (canManage && row.active ? (
        <Typography.Text editable={{
          tooltip: 'Edit designation', maxLength: 120,
          onChange: (designation) => designation.trim() && designation !== text && editDesignation.mutate({ id: row.id, version: row.version, designation: designation.trim() }),
        }}>{text}</Typography.Text>
      ) : text),
    },
    { title: 'Hours per day', dataIndex: 'dailyCapacityHours', key: 'dailyCapacityHours', sorter: true, align: 'right' },
    canManage && { title: 'Hourly cost', dataIndex: 'hourlyCost', align: 'right', render: formatMoney },
    { title: 'Status', dataIndex: 'active', render: (active) => <ActiveTag active={active} /> },
    canManage && {
      title: '', key: 'actions', align: 'right',
      render: (_, row) => row.active && (
        <Space size="small">
          <Button size="small" onClick={() => setEditing(row)}>Edit</Button>
          <Popconfirm title={`Deactivate ${row.name}?`} description="Their login stops working. History and costs are kept." okText="Deactivate"
            onConfirm={() => deactivate.mutateAsync(row.id).catch(() => {})}>
            <Button size="small" type="text" danger>Deactivate</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ].filter(Boolean);

  return (
    <>
      <PageHeader title="Employees" extra={canManage && <Button type="primary" onClick={() => setEditing({})}>Add employee</Button>} />
      <section className="panel">
        <div className="toolbar">
          <Input.Search allowClear placeholder="Search name, email or designation" value={list.values.search} onChange={(event) => list.setFilter({ search: event.target.value })} />
          <DepartmentSelect allowClear placeholder="All departments" onChange={(departmentId) => list.setFilter({ departmentId })} />
          <Select allowClear placeholder="Any hours" onChange={(capacity) => list.setFilter({ capacity })} options={[8, 7, 6, 5, 4, 3, 2, 1].map((value) => ({ value, label: `${value} h per day` }))} />
          <Select value={list.values.status} onChange={(status) => list.setFilter({ status })}
            options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'all', label: 'All' }]} />
        </div>
        <DataTable query={query} list={list} columns={columns} emptyText="No employees match these filters" />
      </section>
      {editing && <EmployeeForm employee={editing.id ? editing : null} onClose={() => setEditing(null)} />}
    </>
  );
}

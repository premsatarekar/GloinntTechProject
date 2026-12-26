import { Button, Form, Input, Select, Switch } from 'antd';
import { useState } from 'react';
import { usersApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { DataTable } from '../components/DataTable';
import { FormModal } from '../components/FormModal';
import { PageHeader } from '../components/PageHeader';
import { EmployeeSelect } from '../components/Selects';
import { ActiveTag } from '../components/StatusTag';
import { ROLE_LABELS, ROLES, toOptions } from '../constants/enums';
import { MESSAGES } from '../constants/messages';
import { useChange, useList } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';

const ROLE_OPTIONS = toOptions(Object.values(ROLES), ROLE_LABELS);

function UserForm({ user, onClose }) {
  const save = useChange('users', user ? usersApi.update : usersApi.create, user ? MESSAGES.userUpdated : MESSAGES.userCreated);
  function submit({ password, employeeId = null, ...values }) {
    const body = { ...values, employeeId, ...(password && { password }) };
    if (!user) return save.mutateAsync(body);
    const { email, ...changes } = body;
    if (employeeId === user.employeeId) delete changes.employeeId;
    return save.mutateAsync({ id: user.id, ...changes });
  }
  return (
    <FormModal title={user ? `Edit ${user.email}` : 'Add a user'} onSubmit={submit} onClose={onClose} isSaving={save.isPending}
      initialValues={user ? { email: user.email, role: user.role, active: user.active, employeeId: user.employeeId ?? undefined } : { role: ROLES.EMPLOYEE }}>
      <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Enter a valid email' }]}><Input disabled={Boolean(user)} autoComplete="off" /></Form.Item>
      <Form.Item name="password" label={user ? 'New password (leave empty to keep the old one)' : 'Password'} rules={[{ required: !user, min: 8, message: 'Use at least 8 characters' }]}>
        <Input.Password autoComplete="new-password" />
      </Form.Item>
      <Form.Item name="role" label="Role" rules={[{ required: true }]}><Select options={ROLE_OPTIONS} /></Form.Item>
      <Form.Item name="employeeId" label="Employee profile" extra="Needed for timesheets and leave">
        {user?.employeeId ? <Select options={[{ value: user.employeeId, label: user.employeeName }]} /> : <EmployeeSelect allowClear />}
      </Form.Item>
      {user && <Form.Item name="active" label="Can sign in" valuePropName="checked"><Switch /></Form.Item>}
    </FormModal>
  );
}

export function UsersPage() {
  const list = useListParams({ sortBy: 'email', sortOrder: 'asc' });
  const query = useList(KEYS.users, usersApi.list, list.params);
  const [editing, setEditing] = useState(null);

  const columns = [
    { title: 'Email', dataIndex: 'email', key: 'email', sorter: true },
    { title: 'Role', dataIndex: 'role', key: 'role', sorter: true, render: (role) => ROLE_LABELS[role] },
    { title: 'Employee', dataIndex: 'employeeName' },
    { title: 'Status', dataIndex: 'active', render: (active) => <ActiveTag active={active} /> },
    { title: '', key: 'actions', align: 'right', render: (_, row) => <Button size="small" onClick={() => setEditing(row)}>Edit</Button> },
  ];

  return (
    <>
      <PageHeader title="Users" extra={<Button type="primary" onClick={() => setEditing({})}>Add user</Button>} />
      <section className="panel">
        <div className="toolbar">
          <Input.Search allowClear placeholder="Search email or name" onChange={(event) => list.setFilter({ search: event.target.value })} />
          <Select allowClear placeholder="All roles" options={ROLE_OPTIONS} onChange={(role) => list.setFilter({ role })} />
        </div>
        <DataTable query={query} list={list} columns={columns} emptyText="No users match these filters" />
      </section>
      {editing && <UserForm user={editing.id ? editing : null} onClose={() => setEditing(null)} />}
    </>
  );
}

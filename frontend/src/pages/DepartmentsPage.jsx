import { Button, Form, Input, Popconfirm, Select, Space } from 'antd';
import { useState } from 'react';
import { departmentsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { DataTable } from '../components/DataTable';
import { FormModal } from '../components/FormModal';
import { PageHeader } from '../components/PageHeader';
import { ActiveTag } from '../components/StatusTag';
import { MESSAGES } from '../constants/messages';
import { useChange, useList } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';

export function DepartmentsPage() {
  const list = useListParams({ sortBy: 'name', sortOrder: 'asc', status: 'active' });
  const query = useList(KEYS.departments, departmentsApi.list, list.params);
  const [editing, setEditing] = useState(null);
  const create = useChange('departments', departmentsApi.create, MESSAGES.departmentCreated);
  const update = useChange('departments', departmentsApi.update, MESSAGES.departmentUpdated);
  const remove = useChange('departments', departmentsApi.remove, MESSAGES.departmentDeactivated);

  const columns = [
    { title: 'Name', dataIndex: 'name', key: 'name', sorter: true },
    { title: 'Employees', dataIndex: 'employeeCount', align: 'right' },
    { title: 'Status', dataIndex: 'active', render: (active) => <ActiveTag active={active} /> },
    {
      title: '', key: 'actions', align: 'right',
      render: (_, row) => (row.active ? (
        <Space size="small">
          <Button size="small" onClick={() => setEditing(row)}>Rename</Button>
          <Popconfirm title={`Deactivate ${row.name}?`} okText="Deactivate" onConfirm={() => remove.mutateAsync(row.id).catch(() => {})}>
            <Button size="small" type="text" danger>Deactivate</Button>
          </Popconfirm>
        </Space>
      ) : <Button size="small" loading={update.isPending} onClick={() => update.mutate({ id: row.id, active: true })}>Activate again</Button>),
    },
  ];

  return (
    <>
      <PageHeader title="Departments" extra={<Button type="primary" onClick={() => setEditing({})}>Add department</Button>} />
      <section className="panel">
        <div className="toolbar">
          <Input.Search allowClear placeholder="Search by name" onChange={(event) => list.setFilter({ search: event.target.value })} />
          <Select value={list.values.status} onChange={(status) => list.setFilter({ status })}
            options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'all', label: 'All' }]} />
        </div>
        <DataTable query={query} list={list} columns={columns} emptyText="No departments match these filters" />
      </section>
      {editing && (
        <FormModal title={editing.id ? 'Rename department' : 'Add a department'} initialValues={{ name: editing.name }} onClose={() => setEditing(null)}
          isSaving={create.isPending || update.isPending}
          onSubmit={(values) => (editing.id ? update.mutateAsync({ id: editing.id, ...values }) : create.mutateAsync(values))}>
          <Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true, message: 'Enter a name' }]}><Input maxLength={100} autoFocus /></Form.Item>
        </FormModal>
      )}
    </>
  );
}

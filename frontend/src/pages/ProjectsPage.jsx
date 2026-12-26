import { Button, Input, Select } from 'antd';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { projectsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { DataTable } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { ProjectForm } from '../components/ProjectForm';
import { StatusTag } from '../components/StatusTag';
import { PROJECT_STATUSES, ROLES, toOptions } from '../constants/enums';
import { useAuth } from '../context/AuthContext';
import { useList } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { formatDate, formatMoney } from '../utils/format';

export function ProjectsPage() {
  const { hasRole } = useAuth();
  const canManage = hasRole(ROLES.ADMIN, ROLES.MANAGER);
  const [searchParams] = useSearchParams();
  const list = useListParams({ sortBy: 'startDate', sortOrder: 'desc', status: searchParams.get('status') ?? undefined });
  const query = useList(KEYS.projects, projectsApi.list, list.params);
  const [isCreating, setIsCreating] = useState(false);

  const columns = [
    { title: 'Project', dataIndex: 'name', key: 'name', sorter: true, render: (name, row) => <Link to={`/projects/${row.id}`}>{name}</Link> },
    { title: 'Manager', dataIndex: 'managerName' },
    { title: 'Start', dataIndex: 'startDate', key: 'startDate', sorter: true, render: formatDate },
    { title: 'End', dataIndex: 'endDate', key: 'endDate', sorter: true, render: formatDate },
    canManage && { title: 'Budget', dataIndex: 'budget', align: 'right', render: formatMoney },
    { title: 'Status', dataIndex: 'status', key: 'status', sorter: true, render: (status) => <StatusTag status={status} /> },
  ].filter(Boolean);

  return (
    <>
      <PageHeader title="Projects" extra={canManage && <Button type="primary" onClick={() => setIsCreating(true)}>Create project</Button>} />
      <section className="panel">
        <div className="toolbar">
          <Input.Search allowClear placeholder="Search by name" onChange={(event) => list.setFilter({ search: event.target.value })} />
          <Select allowClear placeholder="All statuses" value={list.values.status} options={toOptions(PROJECT_STATUSES)} onChange={(status) => list.setFilter({ status })} />
        </div>
        <DataTable query={query} list={list} columns={columns} emptyText="No projects to show" />
      </section>
      {isCreating && <ProjectForm onClose={() => setIsCreating(false)} />}
    </>
  );
}

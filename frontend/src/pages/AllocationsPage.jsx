import { Button, Select } from 'antd';
import { useState } from 'react';
import { allocationsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { AllocationRequestModal } from '../components/AllocationForm';
import { AllocationTable } from '../components/AllocationTable';
import { PageHeader } from '../components/PageHeader';
import { EmployeeSelect, ProjectSelect } from '../components/Selects';
import { REQUEST_STATUSES, ROLES, toOptions } from '../constants/enums';
import { useAuth } from '../context/AuthContext';
import { useList } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';

export function AllocationsPage() {
  const { hasRole } = useAuth();
  const list = useListParams({ sortBy: 'createdAt', sortOrder: 'desc' });
  const query = useList(KEYS.allocations, allocationsApi.list, list.params);
  const [isRequesting, setIsRequesting] = useState(false);

  return (
    <>
      <PageHeader title="Allocations" extra={hasRole(ROLES.ADMIN, ROLES.MANAGER) && <Button type="primary" onClick={() => setIsRequesting(true)}>Request allocation</Button>} />
      <section className="panel">
        <div className="toolbar">
          {!hasRole(ROLES.EMPLOYEE) && <EmployeeSelect allowClear placeholder="All employees" onChange={(employeeId) => list.setFilter({ employeeId })} />}
          <ProjectSelect allowClear placeholder="All projects" onChange={(projectId) => list.setFilter({ projectId })} />
          <Select allowClear placeholder="All statuses" options={toOptions(REQUEST_STATUSES)} onChange={(status) => list.setFilter({ status })} />
        </div>
        <AllocationTable query={query} list={list} emptyText="No allocations match these filters" />
      </section>
      {isRequesting && <AllocationRequestModal onClose={() => setIsRequesting(false)} />}
    </>
  );
}

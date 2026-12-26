import { Select } from 'antd';
import { useState } from 'react';
import { departmentsApi, employeesApi, projectsApi, usersApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { useDebounce } from '../hooks/useDebounce';
import { useList } from '../hooks/useApi';

/** A dropdown that searches on the server while the user types. */
function SearchSelect({ queryKey, fetchList, params, toOption, ...rest }) {
  const [text, setText] = useState('');
  const search = useDebounce(text);
  const query = useList(queryKey, fetchList, { pageSize: 50, ...params, search });
  return (
    <Select
      showSearch={{ filterOption: false, onSearch: setText }}
      loading={query.isFetching}
      options={query.data?.rows.map(toOption)}
      notFoundContent={query.isPending ? 'Loading...' : 'No match'}
      {...rest}
    />
  );
}

export const EmployeeSelect = (props) => (
  <SearchSelect queryKey={KEYS.employees} fetchList={employeesApi.list} placeholder="Choose an employee"
    toOption={(row) => ({ value: row.id, label: `${row.name} (${row.designation})` })} {...props} />
);
export const ProjectSelect = ({ onlyOpen, ...props }) => (
  <SearchSelect queryKey={KEYS.projects} fetchList={projectsApi.list} placeholder="Choose a project"
    toOption={(row) => ({ value: row.id, label: row.name, disabled: onlyOpen && !['PLANNED', 'ACTIVE'].includes(row.status) })}
    {...props} />
);
export const DepartmentSelect = (props) => (
  <SearchSelect queryKey={KEYS.departments} fetchList={departmentsApi.list} placeholder="Choose a department"
    toOption={(row) => ({ value: row.id, label: row.name })} {...props} />
);
export const ManagerSelect = (props) => (
  <SearchSelect queryKey={KEYS.users} fetchList={usersApi.list} params={{ role: 'MANAGER', active: true }} placeholder="Choose a manager"
    toOption={(row) => ({ value: row.id, label: row.employeeName ?? row.email })} {...props} />
);

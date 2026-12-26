import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Input, Space } from 'antd';
import { useState } from 'react';
import { allocationsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { useList } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { addDays, formatRange, mondayOf, today } from '../utils/format';
import { ScheduleTable } from './ScheduleTable';
import { DepartmentSelect } from './Selects';
import { QueryState } from './States';

const WEEKS = 4;

/** Four weeks of bookings with previous and next buttons. */
export function SchedulePanel({ projectId, initialDate, showFilters = false }) {
  const [from, setFrom] = useState(mondayOf(initialDate ?? today()));
  const [filters, setFilters] = useState({ page: 1 });
  const search = useDebounce(filters.search);
  const to = addDays(from, WEEKS * 7 - 3); // Friday of the last week

  const query = useList(KEYS.schedule, allocationsApi.schedule, { ...filters, search, from, to, projectId, pageSize: 20 });
  const changeFilter = (changes) => setFilters((old) => ({ ...old, ...changes, page: 1 }));

  return (
    <section className="panel">
      <div className="toolbar">
        <Space.Compact>
          <Button icon={<LeftOutlined />} aria-label="Earlier" onClick={() => setFrom(addDays(from, -14))} />
          <Button onClick={() => setFrom(mondayOf(today()))}>This week</Button>
          <Button icon={<RightOutlined />} aria-label="Later" onClick={() => setFrom(addDays(from, 14))} />
        </Space.Compact>
        <strong>{formatRange(from, to)}</strong>
        {showFilters && (
          <>
            <Input.Search allowClear placeholder="Search by name" onChange={(event) => changeFilter({ search: event.target.value })} />
            <DepartmentSelect allowClear placeholder="All departments" onChange={(departmentId) => changeFilter({ departmentId })} />
          </>
        )}
      </div>
      <QueryState query={query}>
        {({ rows, meta }) => (
          <ScheduleTable data={rows} meta={meta} onPageChange={(page) => setFilters((old) => ({ ...old, page }))} />
        )}
      </QueryState>
    </section>
  );
}

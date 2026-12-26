import { Button, DatePicker, Form, Segmented, Select } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { timesheetsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { FormModal } from '../components/FormModal';
import { PageHeader } from '../components/PageHeader';
import { TimesheetTable } from '../components/TimesheetTable';
import { ROLES, TIMESHEET_STATUSES, toOptions } from '../constants/enums';
import { MESSAGES } from '../constants/messages';
import { useAuth } from '../context/AuthContext';
import { useChange, useList } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { addDays, formatRange, mondayOf, toApiDate, today } from '../utils/format';

function NewTimesheet({ onClose }) {
  const navigate = useNavigate();
  const create = useChange('timesheets', timesheetsApi.create, MESSAGES.timesheetCreated);
  const submit = async ({ day }) => navigate(`/timesheets/${(await create.mutateAsync({ weekStart: mondayOf(toApiDate(day)) })).id}`);
  return (
    <FormModal title="Start a timesheet" okText="Start" initialValues={{ day: dayjs(mondayOf(today())) }} onSubmit={submit} onClose={onClose} isSaving={create.isPending}>
      <Form.Item name="day" label="Pick any day of the week" rules={[{ required: true, message: 'Choose a day' }]}>
        <DatePicker format={(day) => { const monday = mondayOf(toApiDate(day)); return formatRange(monday, addDays(monday, 6)); }}
          maxDate={dayjs(today())} style={{ width: '100%' }} allowClear={false} inputReadOnly />
      </Form.Item>
    </FormModal>
  );
}

export function TimesheetsPage() {
  const { hasRole } = useAuth();
  const isManager = hasRole(ROLES.MANAGER);
  const list = useListParams({ sortBy: 'weekStart', sortOrder: 'desc', scope: hasRole(ROLES.ADMIN) ? 'all' : 'mine' });
  const query = useList(KEYS.timesheets, timesheetsApi.list, list.params);
  const [isCreating, setIsCreating] = useState(false);
  const isMine = list.values.scope === 'mine';

  return (
    <>
      <PageHeader title={isMine ? 'My timesheets' : 'Timesheets'}
        extra={!hasRole(ROLES.ADMIN) && <Button type="primary" onClick={() => setIsCreating(true)}>Start a timesheet</Button>} />
      <section className="panel">
        <div className="toolbar">
          {isManager && <Segmented value={list.values.scope} onChange={(scope) => list.setFilter({ scope })} options={[{ value: 'mine', label: 'Mine' }, { value: 'all', label: 'My projects' }]} />}
          <Select allowClear placeholder="All statuses" options={toOptions(TIMESHEET_STATUSES)} onChange={(status) => list.setFilter({ status })} />
        </div>
        <TimesheetTable showEmployee={!isMine} query={query} list={list} emptyText="No timesheets yet" />
      </section>
      {isCreating && <NewTimesheet onClose={() => setIsCreating(false)} />}
    </>
  );
}

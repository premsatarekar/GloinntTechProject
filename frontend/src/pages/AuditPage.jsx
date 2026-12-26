import { DatePicker, Select } from 'antd';
import { reportsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { DataTable } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { ENTITIES } from '../constants/enums';
import { useList } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { formatDateTime, toApiDate } from '../utils/format';

const toText = (value) => (value === null || value === undefined ? 'empty' : String(value));
const toLabel = (field) => field.replace(/([A-Z])/g, ' $1').toLowerCase();
const toSentence = (text) => text.charAt(0) + text.slice(1).toLowerCase().replaceAll('_', ' ');

/** Shows only the fields that changed. */
function Changes({ before, after }) {
  const fields = Object.keys(after ?? {}).filter((field) => after[field] !== null && toText(before?.[field]) !== toText(after[field]));
  return (
    <ul className="changes">
      {fields.map((field) => (
        <li key={field}><span className="muted">{toLabel(field)}</span> {before && <><s>{toText(before[field])}</s> </>}<strong>{toText(after[field])}</strong></li>
      ))}
    </ul>
  );
}

const columns = [
  { title: 'When', dataIndex: 'createdAt', key: 'createdAt', sorter: true, render: formatDateTime },
  { title: 'Who', dataIndex: 'actorName' },
  { title: 'Action', dataIndex: 'action', render: toSentence },
  { title: 'Record', dataIndex: 'entityType', render: (type, row) => `${ENTITIES[type]} #${row.entityId}` },
  { title: 'Changes', key: 'changes', render: (_, row) => <Changes before={row.before} after={row.after} /> },
];

export function AuditPage() {
  const list = useListParams({ sortBy: 'createdAt', sortOrder: 'desc' });
  const query = useList(KEYS.audit, reportsApi.auditLogs, list.params);
  return (
    <>
      <PageHeader title="History" note="Every change, who made it and when." />
      <section className="panel">
        <div className="toolbar">
          <Select allowClear placeholder="All records" options={Object.entries(ENTITIES).map(([value, label]) => ({ value, label }))} onChange={(entityType) => list.setFilter({ entityType })} />
          <DatePicker.RangePicker format="D MMM YYYY" onChange={(range) => list.setFilter({ from: toApiDate(range?.[0]), to: toApiDate(range?.[1]) })} />
        </div>
        <DataTable query={query} list={list} columns={columns} emptyText="No history for these filters" />
      </section>
    </>
  );
}

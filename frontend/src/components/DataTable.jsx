import { Table } from 'antd';
import { EmptyText, ErrorState } from './States';

/** A table for a paged API list, with loading, empty and error states. */
export function DataTable({ query, columns, list, emptyText = 'Nothing to show yet', ...rest }) {
  if (query.error && !query.data) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const meta = query.data?.meta;

  return (
    <Table
      rowKey="id"
      columns={columns}
      dataSource={query.data?.rows}
      loading={query.isPending || query.isPlaceholderData}
      onChange={list?.onTableChange}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText: query.isPending ? ' ' : <EmptyText text={emptyText} /> }}
      pagination={{
        current: meta?.page, pageSize: meta?.pageSize, total: meta?.total, showSizeChanger: true,
        pageSizeOptions: [10, 20, 50], hideOnSinglePage: (meta?.total ?? 0) <= 10,
        showTotal: (total, [from, to]) => `${from} to ${to} of ${total}`,
      }}
      {...rest}
    />
  );
}

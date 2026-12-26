import { Button, Empty, Result, Skeleton } from 'antd';
import { Link } from 'react-router-dom';

export const Forbidden = () => (
  <Result
    status="403"
    title="You cannot open this page"
    subTitle="Your role does not have access to it."
    extra={<Link to="/"><Button type="primary">Go to dashboard</Button></Link>}
  />
);

export const NotFound = () => (
  <Result status="404" title="Page not found" extra={<Link to="/"><Button type="primary">Go to dashboard</Button></Link>} />
);

export function ErrorState({ error, onRetry }) {
  if (error.status === 403) return <Forbidden />;
  if (error.status === 404) return <NotFound />;
  return (
    <Result
      status="warning"
      title="Could not load this"
      subTitle={error.message}
      extra={<Button onClick={() => onRetry()}>Try again</Button>}
    />
  );
}

/** Shows loading, error or the content of a query. */
export function QueryState({ query, children }) {
  if (query.isPending) return <Skeleton active paragraph={{ rows: 6 }} />;
  if (query.error) return <ErrorState error={query.error} onRetry={query.refetch} />;
  return children(query.data);
}

export const EmptyText = ({ text }) => <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={text} />;

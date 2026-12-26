import { Typography } from 'antd';

export function PageHeader({ title, note, extra, children }) {
  return (
    <header className="page-header">
      <div>
        <div className="page-title">
          <Typography.Title level={1}>{title}</Typography.Title>
          {children}
        </div>
        {note && <p className="page-note">{note}</p>}
      </div>
      {extra && <div className="page-actions">{extra}</div>}
    </header>
  );
}

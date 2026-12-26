import { Alert, Button, Table } from 'antd';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { timesheetsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { PageHeader } from '../components/PageHeader';
import { ReasonModal } from '../components/ReasonModal';
import { QueryState } from '../components/States';
import { StatusTag } from '../components/StatusTag';
import { TimesheetGrid } from '../components/TimesheetGrid';
import { MESSAGES } from '../constants/messages';
import { useChange, useOne } from '../hooks/useApi';
import { addDays, formatDate, formatDateTime, formatHours, formatRange } from '../utils/format';

function ReviewButtons({ timesheet }) {
  const navigate = useNavigate();
  const [isRejecting, setIsRejecting] = useState(false);
  const approve = useChange('timesheets', timesheetsApi.approve, MESSAGES.timesheetApproved);
  const reject = useChange('timesheets', timesheetsApi.reject, MESSAGES.timesheetRejected);
  const { id, version } = timesheet;
  const goBack = () => navigate('/approvals?tab=timesheets');
  return (
    <>
      <Button danger disabled={approve.isPending} onClick={() => setIsRejecting(true)}>Reject</Button>
      <Button type="primary" loading={approve.isPending} onClick={() => approve.mutate({ id, version, idempotencyKey: crypto.randomUUID() }, { onSuccess: goBack })}>Approve</Button>
      {isRejecting && (
        <ReasonModal title="Reject this timesheet?" okText="Reject" label="What should be corrected?" onClose={() => setIsRejecting(false)}
          isSaving={reject.isPending} onSubmit={(values) => reject.mutateAsync({ id, version, ...values })} />
      )}
    </>
  );
}

const ENTRY_COLUMNS = [
  { title: 'Day', dataIndex: 'workDate', render: formatDate },
  { title: 'Project', dataIndex: 'projectName' },
  { title: 'Hours', dataIndex: 'hours', align: 'right', render: formatHours },
];

function TimesheetDetail({ timesheet }) {
  const reopen = useChange('timesheets', timesheetsApi.reopen, MESSAGES.timesheetReopened);
  const { id, version, status, weekStart, isOwner, canReview } = timesheet;
  const week = formatRange(weekStart, addDays(weekStart, 6));

  return (
    <>
      <PageHeader title={isOwner ? week : timesheet.employeeName} extra={canReview && <ReviewButtons timesheet={timesheet} />}
        note={[!isOwner && week, timesheet.submittedAt && `Submitted ${formatDateTime(timesheet.submittedAt)}`, timesheet.decidedByName && `Decided by ${timesheet.decidedByName}`].filter(Boolean).join(', ')}>
        <StatusTag status={status} />
      </PageHeader>

      {timesheet.rejectionReason && (
        <Alert type="error" showIcon title="This timesheet was rejected" description={timesheet.rejectionReason} className="page-alert"
          action={isOwner && status === 'REJECTED' && <Button loading={reopen.isPending} onClick={() => reopen.mutate({ id, version })}>Fix and resubmit</Button>} />
      )}
      {isOwner && status === 'SUBMITTED' && <Alert type="info" showIcon title="Waiting for approval. You can edit it again only if it is rejected." className="page-alert" />}
      {isOwner && status === 'APPROVED' && <Alert type="success" showIcon title="Approved. This week is locked." className="page-alert" />}
      {timesheet.hiddenEntryCount > 0 && (
        <Alert type="info" showIcon title="This week also has hours on other managers' projects, so only an Admin can decide on it." className="page-alert" />
      )}

      <section className="panel">
        {/* The key makes the grid start again from the server data after each save or conflict. */}
        {isOwner ? <TimesheetGrid key={version} timesheet={timesheet} /> : (
          <Table rowKey={(row) => `${row.projectId}-${row.workDate}`} columns={ENTRY_COLUMNS} dataSource={timesheet.entries} pagination={false}
            summary={() => (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={2}><strong>Total</strong></Table.Summary.Cell>
                <Table.Summary.Cell index={2} align="right"><strong>{formatHours(timesheet.totalHours)}</strong></Table.Summary.Cell>
              </Table.Summary.Row>
            )} />
        )}
      </section>
    </>
  );
}

export function TimesheetDetailPage() {
  const query = useOne(KEYS.timesheets, timesheetsApi.get, Number(useParams().id));
  return <QueryState query={query}>{(timesheet) => <TimesheetDetail timesheet={timesheet} />}</QueryState>;
}

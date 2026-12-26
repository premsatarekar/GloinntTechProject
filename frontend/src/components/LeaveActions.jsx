import { Button, Space } from 'antd';
import { useState } from 'react';
import { leavesApi } from '../api';
import { ROLES } from '../constants/enums';
import { MESSAGES } from '../constants/messages';
import { useAuth } from '../context/AuthContext';
import { useChange } from '../hooks/useApi';
import { formatRange, today } from '../utils/format';
import { ReasonModal } from './ReasonModal';

export function LeaveActions({ leave }) {
  const { user, hasRole } = useAuth();
  const [open, setOpen] = useState(null);
  const approve = useChange('leaves', leavesApi.approve, MESSAGES.leaveApproved);
  const reject = useChange('leaves', leavesApi.reject, MESSAGES.leaveRejected);
  const cancel = useChange('leaves', leavesApi.cancel, MESSAGES.leaveCancelled);

  const { id, version, status } = leave;
  const isApprover = hasRole(ROLES.ADMIN, ROLES.HR);
  const isOwn = leave.requestedBy === user.id || leave.employeeId === user.employeeId;
  const canDecide = isApprover && status === 'REQUESTED' && !isOwn;
  const canCancel = status === 'REQUESTED' || (isApprover && status === 'APPROVED' && leave.startDate > today());
  const about = <p>{leave.employeeName}, {formatRange(leave.startDate, leave.endDate)}</p>;
  const close = () => setOpen(null);

  return (
    <Space size="small">
      {canDecide && (
        <>
          <Button size="small" type="primary" loading={approve.isPending} onClick={() => approve.mutate({ id, version, idempotencyKey: crypto.randomUUID() })}>Approve</Button>
          <Button size="small" danger disabled={approve.isPending} onClick={() => setOpen('reject')}>Reject</Button>
        </>
      )}
      {canCancel && <Button size="small" type="text" disabled={approve.isPending} onClick={() => setOpen('cancel')}>Cancel</Button>}
      {open === 'reject' && (
        <ReasonModal title="Reject this leave?" okText="Reject" onClose={close} isSaving={reject.isPending}
          onSubmit={(values) => reject.mutateAsync({ id, version, ...values })}>{about}</ReasonModal>
      )}
      {open === 'cancel' && (
        <ReasonModal title="Cancel this leave?" okText="Cancel leave" onClose={close} isSaving={cancel.isPending}
          onSubmit={(values) => cancel.mutateAsync({ id, version, ...values })}>{about}</ReasonModal>
      )}
    </Space>
  );
}

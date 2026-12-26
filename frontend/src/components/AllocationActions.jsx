import { Button, DatePicker, Form, Space } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { allocationsApi } from '../api';
import { ROLES } from '../constants/enums';
import { MESSAGES } from '../constants/messages';
import { useAuth } from '../context/AuthContext';
import { useChange } from '../hooks/useApi';
import { formatRange, toApiDate, today } from '../utils/format';
import { CapacityCheck, PercentageField, RangeField } from './AllocationForm';
import { ReasonModal } from './ReasonModal';

/** The buttons a user may press for one allocation. The server checks every rule again. */
export function AllocationActions({ allocation }) {
  const { user, hasRole } = useAuth();
  const [open, setOpen] = useState(null);
  const approve = useChange('allocations', allocationsApi.approve, MESSAGES.allocationApproved);
  const reject = useChange('allocations', allocationsApi.reject, MESSAGES.allocationRejected);
  const cancel = useChange('allocations', allocationsApi.cancel, MESSAGES.allocationCancelled);
  const end = useChange('allocations', allocationsApi.end, MESSAGES.allocationEnded);
  const amend = useChange('allocations', allocationsApi.amend, MESSAGES.allocationAmended);

  const { id, version, status, startDate } = allocation;
  const lastDay = allocation.effectiveEndDate ?? allocation.endDate;
  const isApprover = hasRole(ROLES.ADMIN, ROLES.HR);
  const isOwn = allocation.requestedBy === user.id || allocation.employeeId === user.employeeId;
  const isPending = status === 'REQUESTED';
  const isRunning = status === 'APPROVED' && lastDay >= today();
  const firstDay = startDate > today() ? startDate : today();

  const canDecide = isApprover && isPending && !isOwn;
  const canCancel = (isPending && (isApprover || allocation.requestedBy === user.id)) || (isApprover && status === 'APPROVED' && startDate > today());
  const canEnd = isApprover && isRunning && startDate <= today();
  const canAmend = isApprover && isRunning && !isOwn;

  const close = () => setOpen(null);
  const about = <p>{allocation.employeeName} on {allocation.projectName}, {allocation.percentage}%, {formatRange(startDate, lastDay)}</p>;

  return (
    <Space size="small">
      {canDecide && (
        <>
          <Button size="small" type="primary" loading={approve.isPending} onClick={() => approve.mutate({ id, version, idempotencyKey: crypto.randomUUID() })}>Approve</Button>
          <Button size="small" danger disabled={approve.isPending} onClick={() => setOpen('reject')}>Reject</Button>
        </>
      )}
      {canAmend && <Button size="small" onClick={() => setOpen('amend')}>Change</Button>}
      {canEnd && <Button size="small" onClick={() => setOpen('end')}>End</Button>}
      {canCancel && <Button size="small" type="text" disabled={approve.isPending} onClick={() => setOpen('cancel')}>Cancel</Button>}

      {open === 'reject' && (
        <ReasonModal title="Reject this allocation?" okText="Reject" onClose={close} isSaving={reject.isPending}
          onSubmit={(values) => reject.mutateAsync({ id, version, ...values })}>{about}</ReasonModal>
      )}
      {open === 'cancel' && (
        <ReasonModal title="Cancel this allocation?" okText="Cancel allocation" onClose={close} isSaving={cancel.isPending}
          onSubmit={(values) => cancel.mutateAsync({ id, version, ...values })}>{about}</ReasonModal>
      )}
      {open === 'end' && (
        <ReasonModal title="End this allocation early" okText="End allocation" onClose={close} isSaving={end.isPending}
          initialValues={{ releaseFrom: dayjs(firstDay) }}
          onSubmit={({ releaseFrom, reason }) => end.mutateAsync({ id, version, reason, releaseFrom: toApiDate(releaseFrom) })}>
          {about}
          <Form.Item name="releaseFrom" label="First free day" rules={[{ required: true, message: 'Choose a day' }]}
            extra="The employee is free from this day onward.">
            <DatePicker format="D MMM YYYY" minDate={dayjs(firstDay)} maxDate={dayjs(lastDay)} />
          </Form.Item>
        </ReasonModal>
      )}
      {open === 'amend' && (
        <ReasonModal title="Change this allocation" okText="Apply change" label="Reason for the change" onClose={close} isSaving={amend.isPending}
          initialValues={{ percentage: allocation.percentage, range: [dayjs(firstDay), dayjs(lastDay)] }}
          onSubmit={({ range, percentage, reason }) => amend.mutateAsync({
            id, version, reason, percentage, startDate: toApiDate(range[0]), endDate: toApiDate(range[1]), idempotencyKey: crypto.randomUUID(),
          })}>
          {about}
          <p className="muted">The current allocation stops when the new one starts.</p>
          <RangeField minDate={today()} />
          <PercentageField />
          <Form.Item noStyle shouldUpdate>
            {(form) => (
              <CapacityCheck employeeId={allocation.employeeId} projectId={allocation.projectId} ignoreAllocationId={id}
                range={form.getFieldValue('range')} percentage={form.getFieldValue('percentage')} />
            )}
          </Form.Item>
        </ReasonModal>
      )}
    </Space>
  );
}

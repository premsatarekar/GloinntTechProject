import { Alert, DatePicker, Form, InputNumber } from 'antd';
import dayjs from 'dayjs';
import { allocationsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { MESSAGES } from '../constants/messages';
import { useChange, useOne } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { toApiDate, today } from '../utils/format';
import { ConflictList } from './ConflictList';
import { FormModal } from './FormModal';
import { EmployeeSelect, ProjectSelect } from './Selects';

const required = (message) => [{ required: true, message }];

/** Checks the free capacity while the user fills in the form. It runs only when all fields are set. */
export function CapacityCheck({ employeeId, projectId, range, percentage, ignoreAllocationId }) {
  const params = useDebounce({
    employeeId, projectId, percentage, ignoreAllocationId, startDate: toApiDate(range?.[0]), endDate: toApiDate(range?.[1]),
  });
  const isComplete = Boolean(params.employeeId && params.projectId && params.percentage && params.startDate && params.endDate);
  const { data, error } = useOne([KEYS.schedule, 'preview'], allocationsApi.preview, params, { enabled: isComplete });

  if (!isComplete) return null;
  if (error) return <Alert type="error" showIcon title={error.message} />;
  if (!data) return null;
  if (data.fits) return <Alert type="success" showIcon title={`Fits. At least ${data.lowestRemainingPercentage}% is free on every day before this request.`} />;
  return <Alert type="warning" showIcon title={data.message} description={<ConflictList details={{ conflicts: data.conflicts }} />} />;
}

export function PercentageField() {
  return (
    <Form.Item name="percentage" label="Share of the working day" rules={required('Enter a percentage')}>
      <InputNumber min={1} max={100} precision={0} suffix="%" style={{ width: 160 }} />
    </Form.Item>
  );
}

export function RangeField({ minDate = today(), maxDate }) {
  return (
    <Form.Item name="range" label="Dates (both included)" rules={required('Choose the dates')}>
      <DatePicker.RangePicker format="D MMM YYYY" style={{ width: '100%' }} minDate={dayjs(minDate)} maxDate={maxDate && dayjs(maxDate)} />
    </Form.Item>
  );
}

/** Request form. Pass `project` when it is opened from a project page. */
export function AllocationRequestModal({ project, onClose }) {
  const create = useChange('allocations', allocationsApi.create, MESSAGES.allocationRequested);
  const submit = ({ range, ...values }) =>
    create.mutateAsync({ ...values, startDate: toApiDate(range[0]), endDate: toApiDate(range[1]) });
  const minDate = project && project.startDate > today() ? project.startDate : today();

  return (
    <FormModal
      title="Request an allocation" okText="Send request" initialValues={{ projectId: project?.id, percentage: 50 }}
      onSubmit={submit} onClose={onClose} isSaving={create.isPending}
    >
      <Form.Item name="projectId" label="Project" rules={required('Choose a project')} hidden={Boolean(project)}>
        <ProjectSelect onlyOpen />
      </Form.Item>
      <Form.Item name="employeeId" label="Employee" rules={required('Choose an employee')}><EmployeeSelect /></Form.Item>
      <RangeField minDate={minDate} maxDate={project?.endDate} />
      <PercentageField />
      <Form.Item noStyle shouldUpdate>{(form) => <CapacityCheck {...form.getFieldsValue(true)} />}</Form.Item>
    </FormModal>
  );
}

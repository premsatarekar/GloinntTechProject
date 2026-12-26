import { DatePicker, Form, Input, InputNumber } from 'antd';
import dayjs from 'dayjs';
import { projectsApi } from '../api';
import { ROLES } from '../constants/enums';
import { MESSAGES } from '../constants/messages';
import { useAuth } from '../context/AuthContext';
import { useChange } from '../hooks/useApi';
import { toApiDate } from '../utils/format';
import { FormModal } from './FormModal';
import { ManagerSelect } from './Selects';

export function ProjectForm({ project, onClose }) {
  const { hasRole } = useAuth();
  const save = useChange('projects', project ? projectsApi.update : projectsApi.create, project ? MESSAGES.projectUpdated : MESSAGES.projectCreated);
  const submit = ({ range, ...values }) => {
    const body = { ...values, startDate: toApiDate(range[0]), endDate: toApiDate(range[1]) };
    return save.mutateAsync(project ? { id: project.id, version: project.version, ...body } : body);
  };
  const datesLocked = Boolean(project) && project.status !== 'PLANNED';
  return (
    <FormModal title={project ? 'Edit project' : 'Create a project'} onSubmit={submit} onClose={onClose} isSaving={save.isPending}
      initialValues={project && { name: project.name, budget: project.budget, managerUserId: project.managerUserId, range: [dayjs(project.startDate), dayjs(project.endDate)] }}>
      <Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true, message: 'Enter a name' }]}><Input maxLength={150} /></Form.Item>
      {hasRole(ROLES.ADMIN) && (
        <Form.Item name="managerUserId" label="Manager" rules={[{ required: true, message: 'Choose a manager' }]}><ManagerSelect /></Form.Item>
      )}
      <Form.Item name="range" label="Start and end date" rules={[{ required: true, message: 'Choose the dates' }]} extra={datesLocked && 'Dates can change only while the project is planned'}>
        <DatePicker.RangePicker format="D MMM YYYY" style={{ width: '100%' }} disabled={datesLocked || save.isPending} />
      </Form.Item>
      <Form.Item name="budget" label="Budget" rules={[{ required: true, message: 'Enter the budget' }]}><InputNumber min="0.01" precision={2} stringMode prefix="₹" style={{ width: 220 }} /></Form.Item>
    </FormModal>
  );
}

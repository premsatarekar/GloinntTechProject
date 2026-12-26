import { Button, Popconfirm } from 'antd';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { projectsApi } from '../api';
import { KEYS } from '../api/queryKeys';
import { AllocationRequestModal } from '../components/AllocationForm';
import { AllocationTable } from '../components/AllocationTable';
import { PageHeader } from '../components/PageHeader';
import { ProjectForm } from '../components/ProjectForm';
import { SchedulePanel } from '../components/SchedulePanel';
import { QueryState } from '../components/States';
import { StatusTag } from '../components/StatusTag';
import { OPEN_PROJECT_STATUSES, ROLES } from '../constants/enums';
import { MESSAGES } from '../constants/messages';
import { useAuth } from '../context/AuthContext';
import { useChange, useList, useOne } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { formatMoney, formatRange, today } from '../utils/format';

const TRANSITIONS = {
  PLANNED: [{ to: 'ACTIVE', label: 'Start project' }, { to: 'CANCELLED', label: 'Cancel project', closes: true }],
  ACTIVE: [{ to: 'COMPLETED', label: 'Complete project', closes: true }, { to: 'CANCELLED', label: 'Cancel project', closes: true }],
  COMPLETED: [],
  CANCELLED: [],
};

function ProjectActions({ project, onEdit, onRequest }) {
  const move = useChange('projects', projectsApi.transition, MESSAGES.projectMoved);
  const change = (status) => move.mutateAsync({ id: project.id, version: project.version, status }).catch(() => {});
  if (!OPEN_PROJECT_STATUSES.includes(project.status)) return null;
  return (
    <>
      {TRANSITIONS[project.status].map(({ to, label, closes }) => (
        <Popconfirm key={to} title={`${label}?`} okText={label} onConfirm={() => change(to)}
          description={closes ? 'Bookings after today are released. This cannot be undone.' : 'Dates can no longer be changed after this.'}>
          <Button loading={move.isPending && move.variables.status === to} disabled={move.isPending} danger={to === 'CANCELLED'}>{label}</Button>
        </Popconfirm>
      ))}
      <Button onClick={onEdit}>Edit</Button>
      <Button type="primary" onClick={onRequest}>Request allocation</Button>
    </>
  );
}

function ProjectDetail({ project }) {
  const { user, hasRole } = useAuth();
  const canManage = hasRole(ROLES.ADMIN) || (hasRole(ROLES.MANAGER) && project.managerUserId === user.id);
  const [open, setOpen] = useState(null);
  const list = useListParams({ sortBy: 'createdAt', sortOrder: 'desc' });
  const allocations = useList(KEYS.allocations, (params, signal) => projectsApi.allocations(project.id, params, signal), { ...list.params, projectId: project.id });
  const scheduleStart = project.startDate > today() ? project.startDate : today();

  return (
    <>
      <PageHeader title={project.name} note={`${formatRange(project.startDate, project.endDate)}, managed by ${project.managerName}${project.budget ? `, budget ${formatMoney(project.budget)}` : ''}`}
        extra={canManage && <ProjectActions project={project} onEdit={() => setOpen('edit')} onRequest={() => setOpen('request')} />}>
        <StatusTag status={project.status} />
      </PageHeader>
      <h2 className="section-title">Team schedule</h2>
      <p className="section-note">Numbers are the total booked share of each day in percent, over all projects.</p>
      <SchedulePanel projectId={project.id} initialDate={scheduleStart} />
      <h2 className="section-title">Allocations</h2>
      <section className="panel"><AllocationTable hideProject query={allocations} list={list} emptyText="No allocations yet" /></section>
      {open === 'edit' && <ProjectForm project={project} onClose={() => setOpen(null)} />}
      {open === 'request' && <AllocationRequestModal project={project} onClose={() => setOpen(null)} />}
    </>
  );
}

export function ProjectDetailPage() {
  const id = Number(useParams().id);
  const query = useOne(KEYS.projects, projectsApi.get, id);
  return <QueryState query={query}>{(project) => <ProjectDetail key={project.id} project={project} />}</QueryState>;
}

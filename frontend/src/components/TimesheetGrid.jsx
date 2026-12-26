import { Alert, Button, InputNumber, Space } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { timesheetsApi } from '../api';
import { MESSAGES } from '../constants/messages';
import { useChange } from '../hooks/useApi';
import { formatHours } from '../utils/format';
import { EmptyText } from './States';

const cellKey = (projectId, date) => `${projectId}|${date}`;
const sum = (numbers) => numbers.reduce((total, value) => total + (value ?? 0), 0);
/** 4.8 h allowed means at most 4.75 h, because hours go in steps of 0.25. */
const highestStep = (hours) => Math.floor(hours * 4) / 4;

/** The weekly grid. It can be edited only while the timesheet is a draft. */
export function TimesheetGrid({ timesheet }) {
  const { id, version, grid, status } = timesheet;
  const saved = Object.fromEntries(timesheet.entries.map((entry) => [cellKey(entry.projectId, entry.workDate), entry.hours]));
  const [hours, setHours] = useState(saved);
  const save = useChange('timesheets', timesheetsApi.saveEntries, MESSAGES.timesheetSaved);
  const saveBeforeSubmit = useChange('timesheets', timesheetsApi.saveEntries);
  const submit = useChange('timesheets', timesheetsApi.submit, MESSAGES.timesheetSubmitted);

  const isDraft = status === 'DRAFT';
  const isBusy = save.isPending || saveBeforeSubmit.isPending || submit.isPending;
  const valueOf = (projectId, date) => hours[cellKey(projectId, date)];
  const dayTotal = (date) => sum(grid.projects.map((project) => valueOf(project.projectId, date)));
  const weekTotal = sum(Object.values(hours));

  const problems = grid.days.filter((day) => dayTotal(day.date) > day.capacityHours).map((day) => dayjs(day.date).format('dddd'))
    .concat(grid.projects.flatMap((project) =>
      project.limits.filter((limit) => valueOf(project.projectId, limit.date) > limit.maxHours)
        .map((limit) => `${project.projectName} on ${dayjs(limit.date).format('dddd')}`)));

  const isChanged = [...new Set([...Object.keys(saved), ...Object.keys(hours)])].some((key) => (saved[key] ?? null) !== (hours[key] ?? null));
  const toEntries = () => Object.entries(hours).filter(([, value]) => value > 0).map(([key, value]) => {
    const [projectId, workDate] = key.split('|');
    return { projectId: Number(projectId), workDate, hours: value };
  });

  async function submitWeek() {
    try {
      let currentVersion = version;
      if (isChanged) currentVersion = (await saveBeforeSubmit.mutateAsync({ id, version, entries: toEntries() })).version;
      await submit.mutateAsync({ id, version: currentVersion, idempotencyKey: crypto.randomUUID() });
    } catch {
      // The toast is already shown by queryClient.js.
    }
  }

  if (grid.projects.length === 0) return <EmptyText text="You have no approved allocations in this week, so there is nothing to log." />;

  return (
    <>
      <div className="schedule-scroll">
        <table className="timesheet-grid">
          <thead>
            <tr>
              <th scope="col">Project</th>
              {grid.days.map((day) => (
                <th scope="col" key={day.date}>{dayjs(day.date).format('ddd D MMM')}<small>{day.onLeave ? 'On leave' : `${day.capacityHours} h day`}</small></th>
              ))}
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {grid.projects.map((project) => (
              <tr key={project.projectId}>
                <th scope="row">{project.projectName}</th>
                {project.limits.map(({ date, maxHours }) => {
                  const value = valueOf(project.projectId, date);
                  const canEdit = isDraft && (maxHours > 0 || value > 0);
                  return (
                    <td key={date}>
                      {canEdit ? (
                        <>
                          <InputNumber
                            min={0} max={8} step={0.25} value={value} disabled={isBusy} controls={false}
                            aria-label={`${project.projectName}, ${dayjs(date).format('dddd')}, hours`}
                            status={value > maxHours || (value * 4) % 1 !== 0 && value ? 'error' : undefined}
                            onChange={(next) => setHours((old) => ({ ...old, [cellKey(project.projectId, date)]: next || undefined }))}
                          />
                          <small>max {highestStep(maxHours)}</small>
                        </>
                      ) : <span className={value ? '' : 'muted'}>{value ?? '–'}</span>}
                    </td>
                  );
                })}
                <td className="total">{formatHours(sum(project.limits.map(({ date }) => valueOf(project.projectId, date))))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Daily total</th>
              {grid.days.map((day) => (
                <td key={day.date} className={dayTotal(day.date) > day.capacityHours ? 'over' : ''}>{formatHours(dayTotal(day.date))}</td>
              ))}
              <td className="total">{formatHours(weekTotal)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {isDraft && (
        <>
          {problems.length > 0 && <Alert type="warning" showIcon title={`Too many hours: ${problems.join(', ')}`} />}
          <Space className="grid-actions">
            <Button type="primary" disabled={weekTotal === 0 || problems.length > 0 || save.isPending} loading={submit.isPending || saveBeforeSubmit.isPending} onClick={submitWeek}>
              Submit for approval
            </Button>
            <Button disabled={!isChanged || problems.length > 0 || isBusy} loading={save.isPending} onClick={() => save.mutate({ id, version, entries: toEntries() })}>
              Save draft
            </Button>
            {isChanged && <span className="muted">You have unsaved changes</span>}
          </Space>
        </>
      )}
    </>
  );
}

import { z } from 'zod';
import { TIMESHEET_STATUS } from '../../constants/enums.js';
import { date, id, listQuery, version } from '../../utils/validators.js';

export const listTimesheetsQuery = z.object({
  ...listQuery(['weekStart', 'status', 'submittedAt'], 'weekStart', 'desc'),
  scope: z.enum(['mine', 'review', 'all']).default('all'),
  status: z.enum(Object.values(TIMESHEET_STATUS)).optional(),
  employeeId: id.optional(),
  from: date.optional(),
  to: date.optional(),
});
export const createTimesheetBody = z.object({ weekStart: date });

const hours = z
  .number({ error: 'Enter the hours' })
  .positive('Must be more than 0')
  .max(8, 'At most 8 hours')
  .multipleOf(0.25, 'Use steps of 0.25 hours');

export const saveEntriesBody = z.object({
  version,
  entries: z.array(z.object({ projectId: id, workDate: date, hours })).max(200),
});
export const versionBody = z.object({ version });

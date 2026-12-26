import { z } from 'zod';
import { REQUEST_STATUS } from '../../constants/enums.js';
import { date, datesInOrder, id, listQuery, text, version } from '../../utils/validators.js';

export const listLeavesQuery = z.object({
  ...listQuery(['createdAt', 'startDate', 'endDate', 'status'], 'createdAt', 'desc'),
  status: z.enum(Object.values(REQUEST_STATUS)).optional(),
  employeeId: id.optional(),
  from: date.optional(),
  to: date.optional(),
  mine: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
});
export const createLeaveBody = z
  .object({ employeeId: id.optional(), startDate: date, endDate: date, reason: text(500).optional() })
  .refine(...datesInOrder('startDate', 'endDate'));
export const approveLeaveBody = z.object({ version });

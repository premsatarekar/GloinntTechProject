import { z } from 'zod';
import { REQUEST_STATUS } from '../../constants/enums.js';
import { date, datesInOrder, id, listQuery, requiredReason, version } from '../../utils/validators.js';

const percentage = z.coerce.number({ error: 'Enter a percentage' }).int('Use a whole number').min(1).max(100);
const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

export const listAllocationsQuery = z.object({
  ...listQuery(['createdAt', 'startDate', 'endDate', 'percentage', 'status'], 'createdAt', 'desc'),
  status: z.enum(Object.values(REQUEST_STATUS)).optional(),
  employeeId: id.optional(),
  projectId: id.optional(),
  from: date.optional(),
  to: date.optional(),
  mine: flag.optional(),
});

const requestFields = { employeeId: id, projectId: id, startDate: date, endDate: date, percentage };
export const createAllocationBody = z.object(requestFields).refine(...datesInOrder('startDate', 'endDate'));
export const previewQuery = z
  .object({ ...requestFields, ignoreAllocationId: id.optional() })
  .refine(...datesInOrder('startDate', 'endDate'));

export const scheduleQuery = z
  .object({
    ...listQuery(['name'], 'name'),
    from: date,
    to: date,
    projectId: id.optional(),
    departmentId: id.optional(),
    search: z.string().trim().max(100).optional(),
  })
  .refine(...datesInOrder('from', 'to'));

export const approveBody = z.object({ version });
export const endBody = requiredReason.extend({ releaseFrom: date });
export const amendBody = requiredReason
  .extend({ startDate: date, endDate: date, percentage })
  .refine(...datesInOrder('startDate', 'endDate'));

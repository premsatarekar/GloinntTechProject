import { z } from 'zod';
import { listQuery, text } from '../../utils/validators.js';

export const listDepartmentsQuery = z.object({
  ...listQuery(['name', 'createdAt'], 'name'),
  search: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'inactive', 'all']).default('active'),
});
export const createDepartmentBody = z.object({ name: text(100) });
export const updateDepartmentBody = z
  .object({ name: text(100).optional(), active: z.literal(true).optional() })
  .refine((body) => Object.keys(body).length > 0, 'Nothing to update');

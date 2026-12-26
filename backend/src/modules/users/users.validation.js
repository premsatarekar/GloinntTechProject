import { z } from 'zod';
import { ROLES } from '../../constants/enums.js';
import { email, id, listQuery } from '../../utils/validators.js';

const role = z.enum(Object.values(ROLES));
const password = z.string().min(8, 'Use at least 8 characters').max(72);

export const listUsersQuery = z.object({
  ...listQuery(['email', 'role', 'createdAt'], 'email'),
  search: z.string().trim().max(100).optional(),
  role: role.optional(),
  active: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
});
export const createUserBody = z.object({ email, password, role, employeeId: id.nullable().default(null) });
export const updateUserBody = z
  .object({ password, role, active: z.boolean(), employeeId: id.nullable() })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Nothing to update');

import { z } from 'zod';
import { email, id, listQuery, money, text, version } from '../../utils/validators.js';

const capacity = z.coerce.number({ error: 'Enter the hours' }).int('Use whole hours').min(1).max(8);

export const listEmployeesQuery = z.object({
  ...listQuery(['name', 'email', 'designation', 'dailyCapacityHours', 'createdAt'], 'name'),
  search: z.string().trim().max(100).optional(),
  departmentId: id.optional(),
  capacity: capacity.optional(),
  status: z.enum(['active', 'inactive', 'all']).default('active'),
});

const employeeFields = {
  name: text(120),
  email,
  departmentId: id,
  designation: text(120),
  dailyCapacityHours: capacity,
  hourlyCost: money(99999999),
};
export const createEmployeeBody = z.object(employeeFields);
export const updateEmployeeBody = z.object(employeeFields).partial().extend({ version });

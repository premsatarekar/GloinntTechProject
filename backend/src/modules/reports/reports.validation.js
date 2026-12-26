import { z } from 'zod';
import { date, datesInOrder, id } from '../../utils/validators.js';

export const utilizationQuery = z
  .object({ from: date, to: date, departmentId: id.optional() })
  .refine(...datesInOrder('from', 'to'));
export const projectCostsQuery = z
  .object({ from: date.optional(), to: date.optional() })
  .refine(...datesInOrder('from', 'to'));

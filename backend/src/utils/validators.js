import { z } from 'zod';
import { appConfig } from '../config/appConfig.js';
import { isRealDate } from './dates.js';

// Small building blocks shared by the validation files of all modules.
export const id = z.coerce.number().int().positive();
export const version = z.number({ error: 'Version is required' }).int().positive();
export const text = (max) => z.string().trim().min(1, 'This field is required').max(max);
export const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email').max(190));
export const date = z.string().refine(isRealDate, 'Enter a valid date (YYYY-MM-DD)');
export const requiredReason = z.object({ reason: text(500), version });

/** Money above zero with at most 2 decimals. Kept as text ("800.00") so it stays exact. */
export const money = (max) =>
  z.coerce
    .number({ error: 'Enter an amount' })
    .positive('Must be more than 0')
    .max(max)
    .refine((value) => Number(value.toFixed(2)) === value, 'Use at most 2 decimals')
    .transform((value) => value.toFixed(2));

/** "from" must not be after "to". */
export const datesInOrder = (from, to) => [
  (value) => !value[from] || !value[to] || value[from] <= value[to],
  { path: [to], error: 'The end date must be on or after the start date' },
];

export const idParams = z.object({ id });

/** Query fields that every list endpoint accepts. */
export const listQuery = (sortFields, defaultSort, defaultOrder = 'asc') => ({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(appConfig.maxPageSize).default(appConfig.defaultPageSize),
  sortBy: z.enum(sortFields).default(defaultSort),
  sortOrder: z.enum(['asc', 'desc']).default(defaultOrder),
});

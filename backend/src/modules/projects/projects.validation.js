import { z } from 'zod';
import { PROJECT_STATUS } from '../../constants/enums.js';
import { date, datesInOrder, id, listQuery, money, text, version } from '../../utils/validators.js';

export const listProjectsQuery = z.object({
  ...listQuery(['name', 'startDate', 'endDate', 'status', 'createdAt'], 'startDate', 'desc'),
  search: z.string().trim().max(100).optional(),
  status: z.enum(Object.values(PROJECT_STATUS)).optional(),
});

const projectFields = {
  name: text(150),
  startDate: date,
  endDate: date,
  budget: money(999999999999),
  managerUserId: id.optional(), // only Admin may choose; managers always own what they create
};
export const createProjectBody = z.object(projectFields).refine(...datesInOrder('startDate', 'endDate'));
export const updateProjectBody = z.object(projectFields).partial().extend({ version });

export const transitionBody = z.object({
  status: z.enum([PROJECT_STATUS.ACTIVE, PROJECT_STATUS.COMPLETED, PROJECT_STATUS.CANCELLED]),
  version,
});

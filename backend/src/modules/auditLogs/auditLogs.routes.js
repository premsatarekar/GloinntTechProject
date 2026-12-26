import { Router } from 'express';
import { z } from 'zod';
import { ENTITY } from '../../constants/enums.js';
import { validate } from '../../middleware/validate.js';
import { sendOk } from '../../utils/response.js';
import { date, datesInOrder, id, listQuery } from '../../utils/validators.js';
import { listAuditLogs } from './auditLogs.service.js';

const listAuditLogsQuery = z
  .object({
    ...listQuery(['createdAt'], 'createdAt', 'desc'),
    entityType: z.enum(Object.values(ENTITY)).optional(),
    entityId: id.optional(),
    from: date.optional(),
    to: date.optional(),
  })
  .refine(...datesInOrder('from', 'to'));

export const auditLogRoutes = Router();

auditLogRoutes.get('/', validate({ query: listAuditLogsQuery }), async (req, res) => {
  const { rows, meta } = await listAuditLogs(req.user, req.valid.query);
  sendOk(res, rows, meta);
});

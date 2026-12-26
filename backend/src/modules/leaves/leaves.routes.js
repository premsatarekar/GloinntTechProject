import { Router } from 'express';
import { ROLES } from '../../constants/enums.js';
import { allowRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParams, requiredReason } from '../../utils/validators.js';
import * as controller from './leaves.controller.js';
import { approveLeaveBody, createLeaveBody, listLeavesQuery } from './leaves.validation.js';

export const leaveRoutes = Router();
const canApprove = allowRoles(ROLES.ADMIN, ROLES.HR);

leaveRoutes.get('/', validate({ query: listLeavesQuery }), controller.list);
leaveRoutes.post('/', validate({ body: createLeaveBody }), controller.create);
leaveRoutes.post('/:id/approve', canApprove, validate({ params: idParams, body: approveLeaveBody }), controller.approve);
leaveRoutes.post('/:id/reject', canApprove, validate({ params: idParams, body: requiredReason }), controller.reject);
leaveRoutes.post('/:id/cancel', validate({ params: idParams, body: requiredReason }), controller.cancel);

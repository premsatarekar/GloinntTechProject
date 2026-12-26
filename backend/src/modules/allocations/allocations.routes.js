import { Router } from 'express';
import { ROLES } from '../../constants/enums.js';
import { allowRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParams, requiredReason } from '../../utils/validators.js';
import * as controller from './allocations.controller.js';
import {
  amendBody, approveBody, createAllocationBody, endBody, listAllocationsQuery, previewQuery, scheduleQuery,
} from './allocations.validation.js';

export const allocationRoutes = Router();
const canRequest = allowRoles(ROLES.ADMIN, ROLES.MANAGER);
const canApprove = allowRoles(ROLES.ADMIN, ROLES.HR);
const staff = allowRoles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER);

allocationRoutes.get('/', validate({ query: listAllocationsQuery }), controller.list);
allocationRoutes.get('/schedule', validate({ query: scheduleQuery }), controller.schedule);
allocationRoutes.get('/preview', staff, validate({ query: previewQuery }), controller.preview);
allocationRoutes.post('/', canRequest, validate({ body: createAllocationBody }), controller.create);
allocationRoutes.post('/:id/approve', canApprove, validate({ params: idParams, body: approveBody }), controller.approve);
allocationRoutes.post('/:id/reject', canApprove, validate({ params: idParams, body: requiredReason }), controller.reject);
allocationRoutes.post('/:id/cancel', staff, validate({ params: idParams, body: requiredReason }), controller.cancel);
allocationRoutes.post('/:id/end', canApprove, validate({ params: idParams, body: endBody }), controller.end);
allocationRoutes.post('/:id/amend', canApprove, validate({ params: idParams, body: amendBody }), controller.amend);

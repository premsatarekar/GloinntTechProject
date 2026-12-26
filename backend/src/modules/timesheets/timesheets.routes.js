import { Router } from 'express';
import { ROLES } from '../../constants/enums.js';
import { allowRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParams, requiredReason } from '../../utils/validators.js';
import * as controller from './timesheets.controller.js';
import { createTimesheetBody, listTimesheetsQuery, saveEntriesBody, versionBody } from './timesheets.validation.js';

export const timesheetRoutes = Router();
const canSubmit = allowRoles(ROLES.MANAGER, ROLES.EMPLOYEE);
const canReview = allowRoles(ROLES.ADMIN, ROLES.MANAGER);
const withVersion = validate({ params: idParams, body: versionBody });

timesheetRoutes.use(allowRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.EMPLOYEE));
timesheetRoutes.get('/', validate({ query: listTimesheetsQuery }), controller.list);
timesheetRoutes.get('/:id', validate({ params: idParams }), controller.getOne);
timesheetRoutes.post('/', canSubmit, validate({ body: createTimesheetBody }), controller.create);
timesheetRoutes.put('/:id/entries', canSubmit, validate({ params: idParams, body: saveEntriesBody }), controller.saveEntries);
timesheetRoutes.post('/:id/submit', canSubmit, withVersion, controller.submit);
timesheetRoutes.post('/:id/reopen', canSubmit, withVersion, controller.reopen);
timesheetRoutes.post('/:id/approve', canReview, withVersion, controller.approve);
timesheetRoutes.post('/:id/reject', canReview, validate({ params: idParams, body: requiredReason }), controller.reject);

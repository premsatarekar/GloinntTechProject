import { Router } from 'express';
import { ROLES } from '../../constants/enums.js';
import { allowRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/validators.js';
import { listAllocationsQuery } from '../allocations/allocations.validation.js';
import * as controller from './projects.controller.js';
import { createProjectBody, listProjectsQuery, transitionBody, updateProjectBody } from './projects.validation.js';

export const projectRoutes = Router();
const canManage = allowRoles(ROLES.ADMIN, ROLES.MANAGER);

projectRoutes.get('/', validate({ query: listProjectsQuery }), controller.list);
projectRoutes.get('/:id', validate({ params: idParams }), controller.getOne);
projectRoutes.get('/:id/allocations', validate({ params: idParams, query: listAllocationsQuery }), controller.allocations);
projectRoutes.post('/', canManage, validate({ body: createProjectBody }), controller.create);
projectRoutes.patch('/:id', canManage, validate({ params: idParams, body: updateProjectBody }), controller.update);
projectRoutes.post('/:id/transition', canManage, validate({ params: idParams, body: transitionBody }), controller.transition);

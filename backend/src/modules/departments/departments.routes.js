import { Router } from 'express';
import { ROLES } from '../../constants/enums.js';
import { allowRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/validators.js';
import * as controller from './departments.controller.js';
import { createDepartmentBody, listDepartmentsQuery, updateDepartmentBody } from './departments.validation.js';

export const departmentRoutes = Router();
const canManage = allowRoles(ROLES.ADMIN, ROLES.HR);

departmentRoutes.get('/', allowRoles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER), validate({ query: listDepartmentsQuery }), controller.list);
departmentRoutes.post('/', canManage, validate({ body: createDepartmentBody }), controller.create);
departmentRoutes.patch('/:id', canManage, validate({ params: idParams, body: updateDepartmentBody }), controller.update);
departmentRoutes.delete('/:id', canManage, validate({ params: idParams }), controller.remove);

import { Router } from 'express';
import { ROLES } from '../../constants/enums.js';
import { allowRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/validators.js';
import * as controller from './employees.controller.js';
import { createEmployeeBody, listEmployeesQuery, updateEmployeeBody } from './employees.validation.js';

export const employeeRoutes = Router();
const canManage = allowRoles(ROLES.ADMIN, ROLES.HR);

employeeRoutes.get('/', validate({ query: listEmployeesQuery }), controller.list);
employeeRoutes.get('/:id', validate({ params: idParams }), controller.getOne);
employeeRoutes.post('/', canManage, validate({ body: createEmployeeBody }), controller.create);
employeeRoutes.patch('/:id', canManage, validate({ params: idParams, body: updateEmployeeBody }), controller.update);
employeeRoutes.delete('/:id', canManage, validate({ params: idParams }), controller.remove);

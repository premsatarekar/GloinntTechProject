import { Router } from 'express';
import { ROLES } from '../../constants/enums.js';
import { allowRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/validators.js';
import * as controller from './users.controller.js';
import { createUserBody, listUsersQuery, updateUserBody } from './users.validation.js';

export const userRoutes = Router();

userRoutes.use(allowRoles(ROLES.ADMIN));
userRoutes.get('/', validate({ query: listUsersQuery }), controller.list);
userRoutes.post('/', validate({ body: createUserBody }), controller.create);
userRoutes.patch('/:id', validate({ params: idParams, body: updateUserBody }), controller.update);

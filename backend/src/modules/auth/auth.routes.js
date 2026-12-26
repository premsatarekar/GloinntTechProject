import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './auth.controller.js';
import { loginBody } from './auth.validation.js';

export const authRoutes = Router();

authRoutes.post('/login', validate({ body: loginBody }), controller.login);
authRoutes.get('/me', requireAuth, controller.me);

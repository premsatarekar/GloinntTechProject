import { sendOk } from '../../utils/response.js';
import * as authService from './auth.service.js';

export const login = async (req, res) => sendOk(res, await authService.login(req.valid.body));
export const me = async (req, res) => sendOk(res, await authService.getProfile(req.user.id));

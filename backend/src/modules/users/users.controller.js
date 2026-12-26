import { sendCreated, sendOk } from '../../utils/response.js';
import * as service from './users.service.js';

export async function list(req, res) {
  const { rows, meta } = await service.listUsers(req.valid.query);
  sendOk(res, rows, meta);
}
export const create = async (req, res) => sendCreated(res, await service.createUser(req.user, req.valid.body));
export const update = async (req, res) =>
  sendOk(res, await service.updateUser(req.user, req.valid.params.id, req.valid.body));

import { sendCreated, sendNoContent, sendOk } from '../../utils/response.js';
import * as service from './departments.service.js';

export async function list(req, res) {
  const { rows, meta } = await service.listDepartments(req.valid.query);
  sendOk(res, rows, meta);
}
export const create = async (req, res) => sendCreated(res, await service.createDepartment(req.user, req.valid.body));
export const update = async (req, res) =>
  sendOk(res, await service.updateDepartment(req.user, req.valid.params.id, req.valid.body));
export async function remove(req, res) {
  await service.removeDepartment(req.user, req.valid.params.id);
  sendNoContent(res);
}

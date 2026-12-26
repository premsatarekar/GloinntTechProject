import { sendCreated, sendNoContent, sendOk } from '../../utils/response.js';
import * as service from './employees.service.js';

export async function list(req, res) {
  const { rows, meta } = await service.listEmployees(req.user, req.valid.query);
  sendOk(res, rows, meta);
}
export const getOne = async (req, res) => sendOk(res, await service.getEmployee(req.user, req.valid.params.id));
export const create = async (req, res) => sendCreated(res, await service.createEmployee(req.user, req.valid.body));
export const update = async (req, res) =>
  sendOk(res, await service.updateEmployee(req.user, req.valid.params.id, req.valid.body));
export async function remove(req, res) {
  await service.deactivateEmployee(req.user, req.valid.params.id);
  sendNoContent(res);
}

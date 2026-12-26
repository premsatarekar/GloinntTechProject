import { sendCreated, sendOk } from '../../utils/response.js';
import { listAllocations } from '../allocations/allocations.service.js';
import * as service from './projects.service.js';

export async function list(req, res) {
  const { rows, meta } = await service.listProjects(req.user, req.valid.query);
  sendOk(res, rows, meta);
}
export const getOne = async (req, res) => sendOk(res, await service.getProject(req.user, req.valid.params.id));
export const create = async (req, res) => sendCreated(res, await service.createProject(req.user, req.valid.body));
export const update = async (req, res) =>
  sendOk(res, await service.updateProject(req.user, req.valid.params.id, req.valid.body));
export const transition = async (req, res) =>
  sendOk(res, await service.transitionProject(req.user, req.valid.params.id, req.valid.body));

export async function allocations(req, res) {
  const project = await service.getProject(req.user, req.valid.params.id); // also checks the permission
  const { rows, meta } = await listAllocations(req.user, { ...req.valid.query, projectId: project.id });
  sendOk(res, rows, meta);
}

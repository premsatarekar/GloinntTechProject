import { sendOnce } from '../../shared/idempotency.js';
import { sendCreated, sendOk } from '../../utils/response.js';
import * as service from './leaves.service.js';

export async function list(req, res) {
  const { rows, meta } = await service.listLeaves(req.user, req.valid.query);
  sendOk(res, rows, meta);
}
export const create = async (req, res) => sendCreated(res, await service.createLeave(req.user, req.valid.body));
export const approve = (req, res) =>
  sendOnce(req, res, 'leave.approve', (trx) => service.approveLeave(trx, req.user, req.valid.params.id, req.valid.body));
export const reject = async (req, res) =>
  sendOk(res, await service.rejectLeave(req.user, req.valid.params.id, req.valid.body));
export const cancel = async (req, res) =>
  sendOk(res, await service.cancelLeave(req.user, req.valid.params.id, req.valid.body));

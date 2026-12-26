import { sendOnce } from '../../shared/idempotency.js';
import { sendCreated, sendOk } from '../../utils/response.js';
import * as service from './allocations.service.js';
import { getSchedule } from './schedule.service.js';

export async function list(req, res) {
  const { rows, meta } = await service.listAllocations(req.user, req.valid.query);
  sendOk(res, rows, meta);
}
export async function schedule(req, res) {
  const { data, meta } = await getSchedule(req.user, req.valid.query);
  sendOk(res, data, meta);
}
export const preview = async (req, res) => sendOk(res, await service.previewAllocation(req.user, req.valid.query));
export const create = async (req, res) => sendCreated(res, await service.createAllocation(req.user, req.valid.body));

export const approve = (req, res) =>
  sendOnce(req, res, 'allocation.approve', (trx) =>
    service.approveAllocation(trx, req.user, req.valid.params.id, req.valid.body));
export const amend = (req, res) =>
  sendOnce(req, res, 'allocation.amend', (trx) =>
    service.amendAllocation(trx, req.user, req.valid.params.id, req.valid.body));

export const reject = async (req, res) =>
  sendOk(res, await service.rejectAllocation(req.user, req.valid.params.id, req.valid.body));
export const cancel = async (req, res) =>
  sendOk(res, await service.cancelAllocation(req.user, req.valid.params.id, req.valid.body));
export const end = async (req, res) =>
  sendOk(res, await service.endAllocation(req.user, req.valid.params.id, req.valid.body));

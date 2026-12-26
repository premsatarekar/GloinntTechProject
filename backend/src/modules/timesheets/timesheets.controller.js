import { sendOnce } from '../../shared/idempotency.js';
import { sendCreated, sendOk } from '../../utils/response.js';
import * as service from './timesheets.service.js';

export async function list(req, res) {
  const { rows, meta } = await service.listTimesheets(req.user, req.valid.query);
  sendOk(res, rows, meta);
}
export const getOne = async (req, res) => sendOk(res, await service.getTimesheet(req.user, req.valid.params.id));
export const create = async (req, res) => sendCreated(res, await service.createTimesheet(req.user, req.valid.body));
export const saveEntries = async (req, res) =>
  sendOk(res, await service.saveEntries(req.user, req.valid.params.id, req.valid.body));

export const submit = (req, res) =>
  sendOnce(req, res, 'timesheet.submit', (trx) =>
    service.submitTimesheet(trx, req.user, req.valid.params.id, req.valid.body));
export const approve = (req, res) =>
  sendOnce(req, res, 'timesheet.approve', (trx) =>
    service.approveTimesheet(trx, req.user, req.valid.params.id, req.valid.body));

export const reject = async (req, res) =>
  sendOk(res, await service.rejectTimesheet(req.user, req.valid.params.id, req.valid.body));
export const reopen = async (req, res) =>
  sendOk(res, await service.reopenTimesheet(req.user, req.valid.params.id, req.valid.body));

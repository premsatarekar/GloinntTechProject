import { createHash } from 'node:crypto';
import { withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';

const hashRequest = (payload) => createHash('sha256').update(JSON.stringify(payload)).digest('hex');

/**
 * Runs an action at most once per Idempotency-Key.
 * - The key row is inserted first, inside the same transaction as the action.
 *   A second identical request waits on that row until the first one finishes.
 * - If the first one succeeded, its saved response is sent again.
 * - If it failed, the key row was rolled back too, so the user can retry.
 */
export async function sendOnce(req, res, operation, action) {
  const idempotencyKey = req.get('Idempotency-Key')?.trim();
  if (!idempotencyKey || idempotencyKey.length > 100) throw new AppError('IDEMPOTENCY_KEY_REQUIRED');

  const record = { actorUserId: req.user.id, operation, idempotencyKey };
  const requestHash = hashRequest({ id: req.valid.params.id, body: req.valid.body });

  const result = await withTransaction(async (trx) => {
    try {
      await trx('idempotency_records').insert({ ...record, requestHash });
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      const saved = await trx('idempotency_records').where(record).forShare().first();
      if (!saved) throw error;
      if (saved.requestHash !== requestHash) throw new AppError('IDEMPOTENCY_CONFLICT');
      return { status: saved.responseStatus, body: saved.responseBody, replayed: true };
    }

    const data = await action(trx);
    const body = JSON.stringify({ success: true, data });
    await trx('idempotency_records').where(record).update({ responseStatus: 200, responseBody: body });
    return { status: 200, body, replayed: false };
  });

  if (result.replayed) res.set('Idempotent-Replayed', 'true');
  res.status(result.status).type('application/json').send(result.body);
}

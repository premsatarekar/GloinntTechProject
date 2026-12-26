import { AppError } from '../utils/AppError.js';

/**
 * Row locks. While one request holds a lock, other requests that need the same
 * row wait for it. Always lock in this order to avoid deadlocks:
 *   1. projects (lowest id first)  2. employees (lowest id first)  3. the request or timesheet
 */
export async function lockRow(trx, table, id) {
  const row = await trx(table).where({ id }).forUpdate().first();
  if (!row) throw new AppError('NOT_FOUND');
  return row;
}

export async function lockRows(trx, table, ids) {
  const uniqueIds = [...new Set(ids)].sort((a, b) => a - b);
  const rows = [];
  for (const id of uniqueIds) rows.push(await lockRow(trx, table, id));
  return rows;
}

/** Stops an update that was made from an old copy of the record. */
export function checkVersion(row, version) {
  if (row.version !== version) throw new AppError('VERSION_CONFLICT', { currentVersion: row.version });
}

/** Updates a row and increases its version by one. */
export async function updateWithVersion(trx, table, row, changes) {
  const updated = await trx(table)
    .where({ id: row.id, version: row.version })
    .update({ ...changes, version: row.version + 1 });
  if (updated !== 1) throw new AppError('VERSION_CONFLICT');
}

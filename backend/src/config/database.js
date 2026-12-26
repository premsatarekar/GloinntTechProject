import knex from 'knex';
import { env } from './env.js';
import { appConfig } from './appConfig.js';

export const db = knex({
  client: 'mysql2',
  connection: {
    ...env.db,
    dateStrings: true, // keep dates as 'YYYY-MM-DD' text, so timezones cannot shift them
    charset: 'utf8mb4',
  },
  // Knex would also print each connection error. Our own handlers already do that.
  log: { warn() {}, error() {} },
  pool: {
    min: 0,
    max: 10,
    afterCreate: (connection, done) => {
      connection.query("SET time_zone = '+00:00'", (error) => done(error, connection));
    },
  },
});

const RETRYABLE_ERRORS = ['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'];

/**
 * Runs the work in one transaction: everything is saved, or nothing is.
 * READ COMMITTED makes sure that, after waiting for a lock, we read the newest data.
 */
export async function withTransaction(work) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await db.transaction(work, { isolationLevel: 'read committed' });
    } catch (error) {
      const canRetry = RETRYABLE_ERRORS.includes(error.code) && attempt < appConfig.maxDeadlockRetries;
      if (!canRetry) throw error;
    }
  }
}

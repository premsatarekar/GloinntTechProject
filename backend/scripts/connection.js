import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { env } from '../src/config/env.js';

export const databaseFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../database');

/** A connection that can run a whole .sql file. Used by the scripts only, never by the API. */
export function openScriptConnection(options = {}) {
  const { database, ...login } = env.db; // the database may not exist yet
  return mysql.createConnection({ ...login, multipleStatements: true, ...options });
}

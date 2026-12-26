import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../src/config/env.js';
import { databaseFolder, openScriptConnection } from './connection.js';

const connection = await openScriptConnection({ database: env.db.database });
const [[{ total }]] = await connection.query('SELECT COUNT(*) AS total FROM users');

if (total > 0) {
  console.log('The database already has data, so nothing was added.');
} else {
  await connection.query(await fs.readFile(path.join(databaseFolder, 'seed.sql'), 'utf8'));
  console.log('Sample data added.');
}
await connection.end();

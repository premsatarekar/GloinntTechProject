import fs from 'node:fs/promises';
import path from 'node:path';
import { databaseFolder, openScriptConnection } from './connection.js';

/** Creates the database if needed and runs each migration file that has not run yet. */
export async function runMigrations(databaseName) {
  const connection = await openScriptConnection();
  try {
    await connection.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4', [databaseName]);
    await connection.query('USE ??', [databaseName]);
    await connection.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(190) PRIMARY KEY, appliedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)',
    );

    const [rows] = await connection.query('SELECT name FROM schema_migrations');
    const done = new Set(rows.map((row) => row.name));
    const folder = path.join(databaseFolder, 'migrations');
    const pending = (await fs.readdir(folder)).filter((file) => file.endsWith('.sql') && !done.has(file)).sort();

    for (const file of pending) {
      await connection.query(await fs.readFile(path.join(folder, file), 'utf8'));
      await connection.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
    }
    return pending;
  } finally {
    await connection.end();
  }
}

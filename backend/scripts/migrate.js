import { env } from '../src/config/env.js';
import { runMigrations } from './runMigrations.js';

const applied = await runMigrations(env.db.database);
console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'The database is already up to date.');

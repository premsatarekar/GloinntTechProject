import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const backendFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.join(backendFolder, '.env'), quiet: true });

const required = ['DB_HOST', 'DB_USER', 'DB_NAME', 'JWT_SECRET'];
const missing = required.filter((name) => !process.env[name]);

if (missing.length > 0) {
  console.error(`\nMissing in backend/.env: ${missing.join(', ')}`);
  console.error('Run "npm run setup" in the main folder, then check backend/.env.\n');
  process.exit(1);
}

const isLocalDatabase = ['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST);

export const env = {
  port: Number(process.env.PORT) || 4000,
  jwtSecret: process.env.JWT_SECRET,
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    // MySQL 8 and newer need this for a password login without TLS. Only allowed on your own computer.
    allowPublicKeyRetrieval: isLocalDatabase,
  },
};

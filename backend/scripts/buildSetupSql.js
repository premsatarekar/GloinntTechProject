// Joins the migrations and the sample data into one file for MySQL Workbench.
// Run "npm run db:build-script" after you change a file in database/.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const databaseFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../database');
const migrationsFolder = path.join(databaseFolder, 'migrations');
const files = (await fs.readdir(migrationsFolder)).filter((file) => file.endsWith('.sql')).sort();
const migrations = await Promise.all(files.map((file) => fs.readFile(path.join(migrationsFolder, file), 'utf8')));
const seed = await fs.readFile(path.join(databaseFolder, 'seed.sql'), 'utf8');

const setup = `-- =====================================================================
-- Workforce Planning & Timesheet Management: full database setup
-- MySQL Workbench: File > Open SQL Script > this file > click the lightning bolt.
--
-- WARNING: this deletes the old workforce_db database and creates it again.
-- Run it again any time you want to go back to fresh sample data.
--
-- Generated from database/migrations and database/seed.sql.
-- =====================================================================

DROP DATABASE IF EXISTS workforce_db;
CREATE DATABASE workforce_db CHARACTER SET utf8mb4;
USE workforce_db;

${migrations.join('\n')}
CREATE TABLE schema_migrations (
  name      VARCHAR(190) PRIMARY KEY,
  appliedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO schema_migrations (name) VALUES ${files.map((file) => `('${file}')`).join(', ')};

${seed}
SELECT 'Database is ready' AS result,
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM employees) AS employees,
       (SELECT COUNT(*) FROM projects) AS projects;
`;

await fs.writeFile(path.join(databaseFolder, 'workforce_setup.sql'), setup);
console.log('Created database/workforce_setup.sql');

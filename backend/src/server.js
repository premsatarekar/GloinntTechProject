import { app } from './app.js';
import { db } from './config/database.js';
import { env } from './config/env.js';

const HINTS = {
  ECONNREFUSED: 'MySQL is not running. Start it from System Settings > MySQL, or check DB_HOST and DB_PORT.',
  ER_ACCESS_DENIED_ERROR: 'Wrong MySQL user or password. Check DB_USER and DB_PASSWORD in backend/.env.',
  ER_BAD_DB_ERROR: 'The database does not exist yet. Run database/workforce_setup.sql in MySQL Workbench.',
  ER_NO_SUCH_TABLE: 'The tables do not exist yet. Run database/workforce_setup.sql in MySQL Workbench.',
};

try {
  await db('users').first('id');
} catch (error) {
  console.error(`\nCould not start the API. ${HINTS[error.code] ?? error.message}\nFix it, then run "npm run dev" again.\n`);
  process.exit(1);
}

const server = app.listen(env.port, (error) => {
  if (error) {
    console.error(`\nCould not use port ${env.port} (${error.code}). Change PORT in backend/.env.\n`);
    process.exit(1);
  }
  console.log(`API is running on http://localhost:${env.port}`);
});

process.on('SIGTERM', () => server.close(() => db.destroy()));

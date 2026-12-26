// Imported first: points the app at a separate test database, so your real data is never touched.
import dotenv from 'dotenv';

dotenv.config({ quiet: true });
process.env.DB_NAME = `${process.env.DB_NAME ?? 'workforce_db'}_test`;
process.env.JWT_SECRET ||= 'only-for-tests';

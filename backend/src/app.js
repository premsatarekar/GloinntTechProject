import express from 'express';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRoutes } from './routes.js';

export const app = express();

app.use(helmet());
app.use(express.json({ limit: '200kb' }));
app.get('/api/health', (req, res) => res.json({ success: true, data: { status: 'ok' } }));
app.use('/api', apiRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

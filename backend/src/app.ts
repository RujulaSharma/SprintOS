import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import pino from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { auth } from './routes/auth';
import { projects } from './routes/projects';
import { tasks } from './routes/tasks';
import { workspace } from './routes/workspace';
import { authenticate } from './middleware/auth';
import { errors } from './lib/errors';
import { openapi } from './openapi';
export const app = express();
app.disable('x-powered-by');
app.use(
  pino({
    enabled: process.env.NODE_ENV !== 'test',
    redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers.set-cookie'],
  }),
);
app.use(helmet());
app.use(cors({ origin: process.env.APP_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(
  '/api',
  rateLimit({ windowMs: 60000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false }),
);
// Cookies authorize refresh/logout only. Reject foreign origins before consuming them.
app.use('/api/auth', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && origin !== (process.env.APP_URL || 'http://localhost:5173'))
    return res.status(403).json({ error: 'Origin not allowed.' });
  next();
});
app.get('/api/health', (_req, res) => res.json({ data: { status: 'ok' } }));
app.get('/api/openapi.json', (_req, res) => res.json(openapi));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));
app.use('/api/auth', auth);
app.use('/api/projects', authenticate, projects);
app.use('/api/tasks', authenticate, tasks);
app.use('/api/workspace', authenticate, workspace);
app.use((_req, res) => res.status(404).json({ error: 'Endpoint not found.' }));
app.use(errors);

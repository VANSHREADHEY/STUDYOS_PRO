import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import cron from 'node-cron';
import { env } from './config/env.js';
import { router } from './routes/index.js';
import { analyticsQueue } from './lib/queue.js';

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(pinoHttp());
app.use(rateLimit({ windowMs: 60_000, max: 100 }));

app.get('/health', (_req, res) => res.json({ ok: true, ts: new Date().toISOString() }));
app.use('/api', router);
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Internal Server Error', message: err?.message || 'unknown' });
});

cron.schedule('*/30 * * * *', async () => {
  await analyticsQueue.add('sync-analytics', { at: new Date().toISOString() });
});

app.listen(env.PORT, () => console.log(`API on ${env.PORT}`));

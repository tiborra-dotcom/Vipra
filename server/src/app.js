import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { scoreRoutes } from './routes/scoreRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = path.resolve(__dirname, '../../client');

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // IP réelle derrière Render/Nginx

  const origins = config.corsOrigin.split(',').map((o) => o.trim());
  app.use(cors({ origin: origins.includes('*') ? true : origins }));
  app.use(express.json({ limit: '4kb' }));

  app.use('/api', scoreRoutes());

  // Sert le front (même origine → aucune config CORS côté client).
  app.use(express.static(CLIENT_DIR));

  // 404 API en JSON
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // Gestion d'erreurs (JSON malformé, etc.)
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.type === 'entity.parse.failed' ? 400 : 500;
    res.status(status).json({ error: status === 400 ? 'Invalid JSON' : 'Server error' });
  });

  return app;
}

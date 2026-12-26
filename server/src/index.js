import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import matchesRouter from './routes/matches.js';
import predictionsRouter from './routes/predictions.js';
import chatRouter from './routes/chat.js';
import askRouter from './routes/ask.js';
import { resumeSimulators } from './services/simulator.js';
import { loadBallCache } from './services/ballCache.js';
import { attachWebSocketServer } from './services/wsHub.js';
import { attachCommentaryListener } from './services/commentary.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.use('/api', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/matches', predictionsRouter);
  app.use('/api/matches', chatRouter);
  app.use('/api/matches', askRouter);

  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        return next();
      }
      return res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return app;
}

export async function startServer(port = config.port) {
  await runMigrations();
  await seedDatabase();
  await loadBallCache();
  if (process.env.NODE_ENV !== 'test' && config.simulatorEnabled) {
    await resumeSimulators();
  }
  const app = createApp();
  const server = http.createServer(app);
  attachWebSocketServer(server);
  attachCommentaryListener();
  await new Promise((resolve) => server.listen(port, resolve));
  console.log(`Krikbuzz Live server listening on http://localhost:${port}`);
  return { app, server };
}

if (process.argv[1] && process.argv[1].endsWith('index.js')) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

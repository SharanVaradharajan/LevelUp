import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { initializeDatabase } from './server/db.ts';
import { apiRouter } from './server/routes.ts';
import { sendError } from './server/auth.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  initializeDatabase();

  const app = express();
  app.set('trust proxy', 1);

  // Explicit CORS policy (same-origin / configured APP_URL, never wildcard on authenticated APIs)
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    const allowedOrigins = new Set<string>(['http://localhost:3000', 'http://127.0.0.1:3000']);
    if (process.env.APP_URL) {
      allowedOrigins.add(process.env.APP_URL.replace(/\/$/, ''));
    }
    if (process.env.RENDER_EXTERNAL_URL) {
      allowedOrigins.add(process.env.RENDER_EXTERNAL_URL.replace(/\/$/, ''));
    }
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'LevelUp API' });
  });

  // Mount REST API
  app.use('/api', apiRouter);

  // 404 handler for unknown API routes
  app.use('/api', (req: Request, res: Response) => {
    sendError(res, req, 404, `Endpoint not found: ${req.method} ${req.originalUrl}`);
  });

  // Global error handler (no stack traces leaked)
  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    sendError(res, req, 500, 'An unexpected server error occurred.');
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LevelUp server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LevelUp server:', err);
  process.exit(1);
});

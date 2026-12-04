import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Express, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type { BillingRouterOptions } from './server/billing/routes.ts';
import { createBillingRouter } from './server/billing/routes.ts';
import type { Mt5BridgeRouterOptions } from './server/mt5Bridge.ts';
import { createMt5BridgeRouter } from './server/mt5Bridge.ts';
import { createHelmetMiddleware } from './server/security.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);

export interface AppServerOptions {
  billingOptions?: BillingRouterOptions;
  mt5BridgeOptions?: Mt5BridgeRouterOptions;
  skipFrontend?: boolean;
}

export async function createAppServer(
  options: AppServerOptions = {},
): Promise<Express> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(createHelmetMiddleware());
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'mytrademetrics-mt5-bridge' });
  });

  app.use('/api/billing', createBillingRouter(options.billingOptions));
  app.use('/api/mt5', createMt5BridgeRouter(options.mt5BridgeOptions));

  if (!options.skipFrontend) {
    if (process.env.NODE_ENV !== 'production') {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(__dirname, 'dist');
      if (fs.existsSync(distDir)) {
        app.use(express.static(distDir));
        app.get('*', (_req: Request, res: Response) => {
          res.sendFile(path.join(distDir, 'index.html'));
        });
      }
    }
  }

  return app;
}

async function startServer() {
  if (
    process.env.NODE_ENV === 'production' &&
    !(process.env.ADMIN_PASSCODE ?? '').trim()
  ) {
    console.warn(
      '[SECURITY] ADMIN_PASSCODE is not configured in production mode. Admin billing authentication is locked until ADMIN_PASSCODE is set.',
    );
  }

  const app = await createAppServer();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MyTradeMetrics server listening on http://0.0.0.0:${PORT}`);
  });
}

const isMainModule =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start MyTradeMetrics server:', err);
    process.exit(1);
  });
}

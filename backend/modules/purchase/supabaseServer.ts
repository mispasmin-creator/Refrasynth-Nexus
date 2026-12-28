import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createServer } from 'node:http';
import { createServer as createViteServer } from 'vite';
import { registerSupabaseRoutes } from './server/supabaseRoutes.js';

dotenv.config();

function getPort(): number {
  const args = process.argv.slice(2);
  const portIndex = args.findIndex((arg) => arg === '--port' || arg === '-p');
  if (portIndex !== -1 && args[portIndex + 1]) {
    const parsed = Number.parseInt(args[portIndex + 1], 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  const inlinePort = args.find((arg) => arg.startsWith('--port='));
  if (inlinePort) {
    const parsed = Number.parseInt(inlinePort.split('=')[1], 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  const envPort = Number.parseInt(process.env.PORT || '', 10);
  return Number.isFinite(envPort) ? envPort : 3000;
}

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const port = getPort();
  const host = '127.0.0.1';

  app.use(express.json({ limit: '25mb' }));

  if (!registerSupabaseRoutes(app)) {
    throw new Error(
      'Supabase configuration missing. Set PURCHASE_SUPABASE_URL and PURCHASE_SUPABASE_SECRET_KEY in .env.',
    );
  }

  if (process.env.NODE_ENV !== 'production') {
    const configUrl = new URL('../../../vite.config.js', import.meta.url);
    const { featureViteConfig } = await import(configUrl.href);
    const config = featureViteConfig('purchase');
    const vite = await createViteServer({
      ...config,
      configFile: false,
      server: {
        ...config.server,
        middlewareMode: true,
        host,
        hmr: config.server.hmr === false ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(port, host, () => {
    console.log(`Refrasynth Purchase FMS: http://localhost:${port}`);
    console.log('Database: Supabase');
  });
}

startServer().catch((error) => {
  console.error('Fatal server error:', error);
  process.exitCode = 1;
});

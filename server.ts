import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createApiApp } from './server/app';
import { serverEnv } from './server/config/env';

async function startServer() {
  const app = createApiApp();
  const rootDir = process.cwd();

  if (!serverEnv.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(rootDir, 'dist');
    app.use(express.static(distDir));

    app.get('{*path}', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(serverEnv.port, '0.0.0.0', () => {
    console.log(
      `[CampusPortal] Server listening on http://0.0.0.0:${serverEnv.port} (mode=${serverEnv.hasSupabaseConfig ? 'supabase' : 'local_preview'}, env=${serverEnv.nodeEnv})`
    );
  });
}

startServer().catch((err) => {
  console.error('[CampusPortal] Failed to start server:', err);
  process.exit(1);
});

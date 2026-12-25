import { buildApp } from './app.js';
import { getEnv } from './config/env.js';
import { prisma } from './db/client.js';
import { initializeProductionDatabase } from './db/prod-init.js';

async function start(): Promise<void> {
  const env = getEnv();

  if (env.NODE_ENV === 'production') {
    try {
      await initializeProductionDatabase();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[prod-init] Automatic database initialization failed:', msg);
      // Keep starting HTTP server so /api/health reports the exact safe Prisma diagnostic
    }
  }

  const app = await buildApp();

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down server');
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.PORT, host: env.HOST });
}

start().catch((err) => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});

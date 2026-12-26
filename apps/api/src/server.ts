import path from 'node:path';
import next from 'next';
import { Rider } from './models/Rider';
import http from 'http';
import { createApp } from './app';
import { connectDB, disconnectDB } from './config/db';
import { env } from './config/env';
import { initSocket } from './realtime/socket';
import { bootRiderSchedulers } from './services/riderDispatch';

async function bootstrap() {
  await connectDB();
  // Dispatch uses a geospatial query immediately on startup.
  await Rider.init();
  const app = createApp();
  const web = process.env.UNIFIED_WEB === 'false' ? null : next({
    dev: env.NODE_ENV !== 'production',
    dir: path.resolve(__dirname, '../../web'),
    port: env.PORT,
    hostname: new URL(env.APP_ORIGIN).hostname,
  });
  await web?.prepare();
  const handle = web?.getRequestHandler();
  const server = http.createServer((req, res) => {
    if (!handle || /^\/(v1|health|ready)(?:[/?]|$)/i.test(req.url || '')) {
      app(req, res);
      return;
    }
    handle(req, res).catch(error => {
      console.error(error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  initSocket(server);
  bootRiderSchedulers();

  server.listen(env.PORT, () => {
    console.log(`FirstStore listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await web?.close();
    await disconnectDB();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start FirstStore API:', err);
  process.exit(1);
});

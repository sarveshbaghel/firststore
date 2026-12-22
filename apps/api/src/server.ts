import http from 'http';
import { createApp } from './app';
import { connectDB, disconnectDB } from './config/db';
import { env } from './config/env';
import { initSocket } from './realtime/socket';
import { bootRiderSchedulers } from './services/riderDispatch';

async function bootstrap() {
  await connectDB();
  const app = createApp();
  const server = http.createServer(app);
  initSocket(server);
  bootRiderSchedulers();

  server.listen(env.PORT, () => {
    console.log(`FirstStore API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    server.close();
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

import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { corsOrigins } from '../config/env';

let io: SocketIOServer | null = null;

export function initSocket(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: corsOrigins,
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    socket.on('join:admin', () => socket.join('admin'));
    socket.on('join:store', (storeId: string) => socket.join(`store:${storeId}`));
    socket.on('join:order', (orderId: string) => socket.join(`order:${orderId}`));
    socket.on('join:rider', (riderId: string) => socket.join(`rider:${riderId}`));
  });

  return io;
}

export function getIO(): SocketIOServer | null {
  return io;
}

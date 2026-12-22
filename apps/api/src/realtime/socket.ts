import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { corsOrigins, env } from '../config/env';

let io: SocketIOServer | null = null;

export function initSocket(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: corsOrigins,
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    const token =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : typeof socket.handshake.headers?.authorization === 'string' &&
          socket.handshake.headers.authorization.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice(7)
        : null;

    let socketRole: string | null = null;
    let socketRiderId: string | null = null;

    if (token) {
      try {
        const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as { id?: string; type?: string };
        socketRole = decoded.type || 'admin';
        if (decoded.type === 'rider' && decoded.id) {
          socketRiderId = decoded.id;
          socket.join(`rider:${decoded.id}`);
        }
      } catch {
        // Unauthenticated or expired token cannot join privileged rider rooms
      }
    }

    socket.on('join:admin', () => {
      if (socketRole === 'rider') return;
      socket.join('admin');
    });
    socket.on('join:store', (storeId: string) => {
      if (socketRole === 'rider') return;
      socket.join(`store:${storeId}`);
    });
    socket.on('join:order', (orderId: string) => {
      if (socketRole === 'rider') return;
      socket.join(`order:${orderId}`);
    });
    socket.on('join:rider', (riderId: string) => {
      if (socketRole === 'rider' && socketRiderId !== riderId) return;
      socket.join(`rider:${riderId}`);
    });
  });

  return io;
}

export function getIO(): SocketIOServer | null {
  return io;
}

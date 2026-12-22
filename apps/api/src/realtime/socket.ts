import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { corsOrigins, env } from '../config/env';

let io: SocketIOServer | null = null;

interface DecodedSocketToken {
  id?: string;
  type?: 'customer' | 'partner' | 'rider';
  storeIds?: string[];
  role?: string;
}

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

    let decoded: DecodedSocketToken | null = null;
    if (token) {
      try {
        decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as DecodedSocketToken;
        if (decoded.type === 'rider' && decoded.id) {
          socket.join(`rider:${decoded.id}`);
        }
      } catch {
        decoded = null;
      }
    }

    socket.on('join:admin', () => {
      if (!decoded || decoded.type) return; // only admin JWT (no app-specific type)
      socket.join('admin');
    });

    socket.on('join:store', (storeId: string) => {
      if (!decoded) return;
      if (decoded.type === 'partner' && decoded.storeIds?.includes(String(storeId))) {
        socket.join(`store:${storeId}`);
      } else if (!decoded.type) {
        socket.join(`store:${storeId}`);
      }
    });

    socket.on('join:order', (orderId: string) => {
      if (!decoded || decoded.type === 'rider') return;
      socket.join(`order:${orderId}`);
    });

    socket.on('join:rider', (riderId: string) => {
      if (!decoded) return;
      if (decoded.type === 'rider' && decoded.id === String(riderId)) {
        socket.join(`rider:${riderId}`);
      } else if (!decoded.type) {
        socket.join(`rider:${riderId}`);
      }
    });
  });

  return io;
}

export function getIO(): SocketIOServer | null {
  return io;
}

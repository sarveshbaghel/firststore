import { io } from 'socket.io-client';

export function connectSocket(role: 'partner' | 'rider' | 'customer') {
  return io(process.env.NEXT_PUBLIC_SOCKET_URL || undefined, {
    withCredentials: true, auth: { role }, transports: ['websocket', 'polling'],
  });
}

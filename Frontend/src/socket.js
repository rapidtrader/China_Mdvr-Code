import { io } from 'socket.io-client';
import { getSocketUrl } from './api';

let socket = null;

export const getMdvrSocket = () => {
  if (socket) return socket;

  socket = io(getSocketUrl(), {
    path: '/socket.io',
    // Polling first, then upgrade — production nginx often blocks WS-only handshake
    transports: ['polling', 'websocket'],
    upgrade: true,
    withCredentials: true,
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: Infinity
  });

  return socket;
};
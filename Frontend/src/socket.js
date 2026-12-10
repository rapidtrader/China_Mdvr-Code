import { io } from 'socket.io-client';
import { getSocketUrl } from './api';

let socket = null;

export const getMdvrSocket = () => {
  if (socket) return socket;

  socket = io(getSocketUrl(), {
    transports: ['websocket', 'polling'],
    withCredentials: true,
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: Infinity
  });

  return socket;
};
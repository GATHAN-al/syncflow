import http from 'http';
import app from './app.js';
import { env } from './config/env.js';
import { initSocket } from './realtime/socket.js';

const server = http.createServer(app);

export const io = initSocket(server);

server.on('error', (err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});

server.listen(env.PORT, () => {
  console.log(`Server running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

let isShuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`Received ${signal}, shutting down gracefully...`);

  const forceExit = setTimeout(() => {
    console.error('Graceful shutdown timed out, forcing exit.');
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  io.close(() => {
    clearTimeout(forceExit);
    console.log('Server and Socket.io closed.');
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

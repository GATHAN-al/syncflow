import http from 'http';
import app from './app.js';
import { env } from './config/env.js';
import { initSocket } from './realtime/socket.js';

const server = http.createServer(app);

export const io = initSocket(server);

server.listen(env.PORT, () => {
  console.log(`Server running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

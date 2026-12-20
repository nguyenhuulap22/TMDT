import { pathToFileURL } from 'node:url';
import { app } from './app.js';
import { env } from './config/env.js';

export function startServer(port = env.PORT) {
  const server = app.listen(port, () => {
    const address = server.address();
    const listeningPort = typeof address === 'object' && address ? address.port : port;
    console.log(`IDOLMATE backend listening on port ${listeningPort}`);
  });

  server.on('error', error => {
    console.error('Unable to start IDOLMATE backend:', error.message);
    process.exitCode = 1;
  });

  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  startServer();
}

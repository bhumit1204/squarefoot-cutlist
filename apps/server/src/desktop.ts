import { serve } from '@hono/node-server';
import { openApp } from './openApp';

/** The window that started this. Electron adds it to the process. */
interface Port {
  postMessage: (message: string) => void;
  once: (event: 'message', then: () => void) => void;
}
const { parentPort } = process as unknown as { parentPort: Port };
const port = Number(process.argv[2]);

/**
 * The server of the desktop app, the same as in the browser version. It is a process of its own, so
 * that the window never waits for it. Only this computer can reach it. See apps/desktop/src/main.ts.
 */
const { app, db } = await openApp({ withWeb: true });
const server = serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => parentPort.postMessage('ready'));
server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? `Another program uses port ${port}.` : error.message);
  void db.close().finally(() => process.exit(1));
});

parentPort.once('message', () => {
  server.close();
  void db.close().finally(() => process.exit(0));
});

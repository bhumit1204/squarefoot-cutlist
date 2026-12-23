import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { indianDate } from '@squarefoot/core';
import { createApp } from './app';
import { backUp, openDb } from './db';
import { DATA_FOLDER, dbFile, WEB_FOLDER } from './paths';
import { readWebFiles } from './webFiles';

/** While developing, Vite shows the web app and passes /api on to here. */
const isDev = process.argv.includes('--dev');
const port = Number(process.env.PORT ?? (isDev ? 8787 : 8080));
const HOUR_MS = 60 * 60 * 1000;

const db = openDb(dbFile());
const makeBackup = () => {
  try {
    backUp(db, join(DATA_FOLDER, 'backups'), indianDate(new Date()));
  } catch (error) {
    console.error('The daily backup could not be made:', error);
  }
};
makeBackup();
setInterval(makeBackup, HOUR_MS).unref();

const addressOf = (c: Parameters<typeof getConnInfo>[0]) => getConnInfo(c).remote.address ?? '';
const app = createApp(db, {
  addressOf,
  isLocal: (c) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(addressOf(c)),
});

if (!isDev) {
  if (!existsSync(join(WEB_FOLDER, 'index.html'))) {
    console.error('The web app isn’t built yet. Run: pnpm start');
    process.exit(1);
  }
  const files = readWebFiles(WEB_FOLDER);
  app.get('*', (c) => {
    const file = files.get(c.req.path);
    return file ? c.body(file.body, 200, file.headers) : c.text('Not found', 404);
  });
}

const server = serve({ fetch: app.fetch, port, hostname: isDev ? '127.0.0.1' : '0.0.0.0' }, () => {
  if (isDev) return console.log(`Server ready. Data is in ${DATA_FOLDER}`);
  const addresses = Object.values(networkInterfaces()).flat()
    .filter((a) => a?.family === 'IPv4' && !a.internal).map((a) => `http://${a!.address}:${port}`);
  console.log(`\nSquareFoot is running. Keep this window open.\n\n  On this computer:   http://localhost:${port}`);
  for (const address of addresses) console.log(`  On other computers: ${address}`);
  console.log(`\n  Data and backups:   ${DATA_FOLDER}\n`);
});
server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? `The app is already running, or something else uses port ${port}.` : error);
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close();
    db.close();
    process.exit(0);
  });
}

import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { DATA_FOLDER, usesSupabase } from './open';
import { openApp } from './openApp';

/** While developing, Vite shows the web app and passes /api on to here. */
const isDev = process.argv.includes('--dev');
const port = Number(process.env.PORT ?? (isDev ? 8787 : 8080));

const { app, db } = await openApp({ withWeb: !isDev });

const place = usesSupabase ? 'Supabase' : DATA_FOLDER;
const server = serve({ fetch: app.fetch, port, hostname: isDev ? '127.0.0.1' : '0.0.0.0' }, () => {
  if (isDev) return console.log(`Server ready. Data is in ${place}`);
  const addresses = Object.values(networkInterfaces()).flat()
    .filter((a) => a?.family === 'IPv4' && !a.internal).map((a) => `http://${a!.address}:${port}`);
  console.log(`\nSquareFoot is running. Keep this window open.\n\n  On this computer:   http://localhost:${port}`);
  for (const address of addresses) console.log(`  On other computers: ${address}`);
  console.log(`\n  Data:               ${place}\n  Daily backups:      ${join(DATA_FOLDER, 'backups')}\n`);
});
server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? `The app is already running, or something else uses port ${port}.` : error);
  process.exit(1);
});

let isClosing = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    if (isClosing) return;
    isClosing = true;
    server.close();
    void db.close().finally(() => process.exit(0));
  });
}

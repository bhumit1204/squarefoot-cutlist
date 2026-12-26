import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getConnInfo } from '@hono/node-server/conninfo';
import { indianDate } from '@squarefoot/core';
import type { Context } from 'hono';
import { createApp } from './app';
import { backUpDaily } from './backup';
import { openNotify, reportError } from './errorReports';
import { openFiles } from './files';
import { backUpOnline } from './onlineBackup';
import { DATA_FOLDER, openDb, WEB_FOLDER } from './open';
import { readWebFiles } from './webFiles';
import { openWhatsApp } from './whatsapp';

const HOUR_MS = 60 * 60 * 1000;

const isThisComputer = (address: string) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);
/** Vite passes requests on from this computer, and adds where they really came from at the end. */
function addressOf(c: Context): string {
  const direct = getConnInfo(c).remote.address ?? '';
  const before = isThisComputer(direct) ? c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() : undefined;
  return before ?? direct;
}

/**
 * Opens the database and makes the app on it, with daily backups. For a server on a computer of
 * the business and for the desktop app. Stops the program if it can't.
 * @param withWeb also gives out the built web app. While developing, Vite does that.
 */
export async function openApp({ withWeb }: { withWeb: boolean }) {
  const db = await openDb();
  const files = openFiles(process.env);
  const notify = openNotify(process.env);
  const makeBackups = async () => {
    try {
      await backUpDaily(db, join(DATA_FOLDER, 'backups'), indianDate(new Date()));
      if (files) await backUpOnline(db, files, new Date());
    } catch (error) {
      console.error('The daily backup could not be made:', error);
      await reportError(db, notify, error, 'daily backup');
    }
  };
  void makeBackups();
  setInterval(makeBackups, HOUR_MS).unref();

  const app = createApp(db, { addressOf, secure: false, files, notify, whatsApp: openWhatsApp(process.env), isLocal: (c) => isThisComputer(addressOf(c)) });
  if (withWeb) {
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
  return { app, db };
}

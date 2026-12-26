import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { connectPostgres, migrate, openLocal, type Db } from './db';

const ROOT = resolve(import.meta.dirname, '../../..');
/** The installed desktop app has these two in places of its own. */
const HOME = process.env.SQUAREFOOT_HOME || ROOT;
export const WEB_FOLDER = process.env.SQUAREFOOT_WEB || join(ROOT, 'apps/web/dist');
const ENV_FILE = join(HOME, '.env');
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

/** Backups, and the built-in database. Set SQUAREFOOT_DATA to use another folder. */
export const DATA_FOLDER = resolve(process.env.SQUAREFOOT_DATA || join(HOME, 'data'));
export const usesSupabase = Boolean(process.env.DATABASE_URL);

const BUSY = 'Another connection to the database is holding it up. Close other copies of the app, wait two minutes and start again';
/** What to do about it, by the code of the error. */
const ADVICE: Record<string, string> = {
  ENOTFOUND: 'There is no server with the name in the address. Copy the address of the Transaction pooler from Supabase, and check the internet connection',
  '28P01': 'The password in the address isn’t right',
  '57014': BUSY,
  '55P03': BUSY,
};

/** The database in DATABASE_URL, or else the one built in. Stops with a clear message if it can't. */
export async function openDb(): Promise<Db> {
  try {
    const url = process.env.DATABASE_URL;
    const db = url ? connectPostgres(url) : await openLocal(join(DATA_FOLDER, 'local'));
    await migrate(db);
    return db;
  } catch (error) {
    // The address has the password in it, so it is never shown.
    const { message, code } = error as Error & { code?: string };
    console.error(usesSupabase
      ? `The database in DATABASE_URL can’t be opened (${code ?? message}). ${ADVICE[code ?? ''] ?? 'Check the address and password in the .env file, and the internet connection'}.`
      : `The database can’t be opened. ${message}`);
    process.exit(1);
  }
}

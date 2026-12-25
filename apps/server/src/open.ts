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
      ? `The database in DATABASE_URL can’t be opened (${code ?? message}). Check the address and password in the .env file, and the internet connection.`
      : `The database can’t be opened. ${message}`);
    process.exit(1);
  }
}

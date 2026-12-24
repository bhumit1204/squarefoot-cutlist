import { existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { restore, type Tables } from './backup';
import type { Db } from './db';

/** The first version kept everything in a SQLite file. Moves that into a new database, once. */
export async function moveOldData(db: Db, dataFolder: string): Promise<boolean> {
  const file = join(dataFolder, 'squarefoot.db');
  if (!existsSync(file)) return false;
  const [used] = await db.query('SELECT 1 FROM squarefoot.users LIMIT 1');
  if (used) return false;

  const old = new DatabaseSync(file);
  const tables: Tables = {};
  try {
    for (const name of ['users', 'settings', 'secrets', 'customers', 'jobs', 'documents', 'catalogue']) {
      tables[name] = old.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all();
    }
  } finally {
    // This also puts the last changes in the file itself.
    old.close();
  }
  if (tables.users!.length === 0) return false;
  await restore(db, tables);
  renameSync(file, join(dataFolder, 'squarefoot-old.db'));
  return true;
}

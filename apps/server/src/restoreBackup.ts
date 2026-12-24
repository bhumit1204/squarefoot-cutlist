import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readBackup, restore } from './backup';
import { openDb } from './open';

/** Puts a backup in a new, empty database, such as when moving to Supabase. */
const file = process.argv[2];
if (!file) {
  console.log('Give the file: pnpm restore-backup squarefoot-2026-12-24.json.gz');
} else {
  // pnpm runs this in the folder of the server, and keeps where it was typed in INIT_CWD.
  const tables = await Promise.resolve().then(() => readBackup(readFileSync(resolve(process.env.INIT_CWD ?? '.', file))))
    .catch((error: Error) => void console.error(error.message));
  if (tables) {
    const db = await openDb();
    await restore(db, tables).then(
      () => console.log(`Done: ${tables.jobs?.length ?? 0} jobs and ${tables.documents?.length ?? 0} bills and quotations.`),
      (error: Error) => console.error(error.message),
    );
    await db.close();
  }
}

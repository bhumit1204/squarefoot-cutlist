import { indianDate } from '@squarefoot/core';
import { makeBackup } from './backup';
import type { Db } from './db';
import type { FileStore } from './files';

/** Daily ones are kept this long. Those of the 1st of a month stay. */
const DAYS_KEPT = 30;
/** Also looks this much further back, in case it didn't run for some days. */
const DAYS_LATE = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

const keyOf = (date: string) => `backups/squarefoot-${date}.json.gz`;

/** The day of the last backup in the bucket. null if there never was one. */
export async function lastOnlineBackup(db: Db): Promise<string | null> {
  const [row] = await db.query<{ day: string }>("SELECT day FROM squarefoot.chores WHERE name = 'backup'");
  return row?.day ?? null;
}

/** Puts a backup of today in the bucket, unless there is one. @param again also if there is one */
export async function backUpOnline(db: Db, files: FileStore, now: Date, again = false): Promise<void> {
  const today = indianDate(now);
  if (!again && (await lastOnlineBackup(db)) === today) return;
  await files.put(keyOf(today), await makeBackup(db), 'application/gzip');
  await db.query(
    `INSERT INTO squarefoot.chores (name, day) VALUES ('backup', $1) ON CONFLICT (name) DO UPDATE SET day = excluded.day`, [today],
  );
  const old = Array.from({ length: DAYS_LATE }, (_, i) => indianDate(new Date(now.getTime() - (DAYS_KEPT + i) * DAY_MS)));
  await Promise.all(old.filter((date) => !date.endsWith('-01')).map((date) => files.remove(keyOf(date))));
}

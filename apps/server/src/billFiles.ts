import type { User } from '@squarefoot/core';
import { billPdf } from './billPdf';
import type { Db } from './db';
import { readDocument } from './documents';
import type { FileStore } from './files';

/** At most this many in one request, so that it doesn't take too long. */
const AT_ONCE = 10;

/** A cancelled bill gets a file of its own, next to the one from before. */
const keyOf = (year: string, number: string, cancelled: boolean) =>
  `bills/${year}/${number.replace(/[^A-Za-z0-9-]+/g, '-')}${cancelled ? '-cancelled' : ''}.pdf`;

const WAITING = `kind = 'bill' AND NOT demo AND "storedAt" IS NULL`;

export async function filesState(db: Db, files: FileStore | null): Promise<{ on: boolean; stored: number; waiting: number }> {
  const [row] = await db.query<{ stored: string; waiting: string }>(
    `SELECT count(*) FILTER (WHERE "storedAt" IS NOT NULL) AS stored, count(*) FILTER (WHERE ${WAITING}) AS waiting
     FROM squarefoot.documents WHERE kind = 'bill' AND NOT demo`,
  );
  return { on: files !== null, stored: Number(row!.stored), waiting: Number(row!.waiting) };
}

/**
 * Stores the PDFs of bills that aren't stored yet, the newest first. The bill itself is safe in the
 * database, so making or cancelling one never fails because of this: it is tried again next time.
 */
export async function storeBills(db: Db, files: FileStore | null, atOnce = AT_ONCE): Promise<{ error?: string }> {
  if (!files) return {};
  try {
    const rows = await db.query<{ id: string; year: string }>(`SELECT id, year FROM squarefoot.documents WHERE ${WAITING} ORDER BY seq DESC LIMIT $1`, [atOnce]);
    const anyone = { role: 'owner', rights: [] as User['rights'] } as User;
    for (const { id, year } of rows) {
      const saved = await readDocument(db, anyone, id);
      await files.put(keyOf(year, saved.number, Boolean(saved.cancelled)), await billPdf(saved), 'application/pdf');
      // Not if it was cancelled in the meantime. Then its new file still has to be stored.
      await db.query(
        `UPDATE squarefoot.documents SET "storedAt" = $1 WHERE id = $2 AND ("cancelledAt" IS NOT NULL) = $3`, [new Date().toISOString(), id, Boolean(saved.cancelled)],
      );
    }
    return {};
  } catch (error) {
    const { message } = error as Error;
    console.error('The PDF of a bill could not be stored:', message);
    return { error: message };
  }
}

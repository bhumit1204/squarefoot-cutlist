import {
  optimize, orderProblems, orderToCut, sheetType, type JobCut, type OffcutInStock, type SheetStock, type Stock, type StockMove, type StockMoveInput,
  type StockOffcut, type User,
} from '@squarefoot/core';
import type { Db, Row } from './db';
import { Problem } from './problem';
import { checkId, readJob, readSettings } from './store';

const MOST_SHEETS = 100_000;
const MOVES_SHOWN = 200;
const nameOf = ({ name, colour }: { name: string; colour: string }) => [name, colour].filter(Boolean).join(', ');

const toOffcut = (row: Row): OffcutInStock => ({
  id: row.id as string, materialId: row.materialId as string, materialName: row.name as string, length: row.length as number,
  width: row.width as number, fromJob: row.fromJobNumber as string | null, createdAt: row.createdAt as string,
});

/** Everything in Setup, also what there is none of, and what was removed from Setup but is still there. */
export async function readStock(db: Db): Promise<Stock> {
  const [{ settings }, counts, offcuts, levels] = await Promise.all([
    readSettings(db),
    db.query(`SELECT "materialId", max(name) AS name, sum(sheets)::integer AS sheets FROM squarefoot."stockMoves" GROUP BY "materialId"`),
    db.query('SELECT * FROM squarefoot.offcuts WHERE "goneAt" IS NULL ORDER BY name, length * width DESC, seq'),
    db.query('SELECT "materialId", "warnBelow" FROM squarefoot."stockLevels"'),
  ]);
  const types = [...settings.materials, ...settings.laminates];
  const sheets: SheetStock[] = types.map((type) => ({
    materialId: type.id, name: nameOf(type), sheets: (counts.find((c) => c.materialId === type.id)?.sheets as number | undefined) ?? 0,
  }));
  for (const row of counts) {
    if (row.sheets !== 0 && !types.some((t) => t.id === row.materialId)) {
      sheets.push({ materialId: row.materialId as string, name: row.name as string, sheets: row.sheets as number });
    }
  }
  for (const sheet of sheets) {
    const level = levels.find((l) => l.materialId === sheet.materialId);
    if (level) sheet.warnBelow = level.warnBelow as number;
  }
  return { sheets, offcuts: offcuts.map(toOffcut) };
}

/** Newest first. @param limit null for all */
export const listMoves = async (db: Db, limit: number | null = MOVES_SHOWN): Promise<StockMove[]> =>
  (await db.query('SELECT * FROM squarefoot."stockMoves" ORDER BY seq DESC LIMIT $1', [limit])).map((row) => ({
    id: row.id as string, kind: row.kind as StockMove['kind'], name: row.name as string, sheets: row.sheets as number,
    jobNumber: row.jobNumber as string | null, note: row.note as string, createdBy: row.createdBy as string, createdAt: row.createdAt as string,
  }));

async function addMove(
  tx: Db, user: User, move: { id: string; kind: StockMove['kind']; materialId: string; name: string; sheets: number; note?: string }, job?: { id: string; number: string },
) {
  await tx.query(
    `INSERT INTO squarefoot."stockMoves" (id, kind, "materialId", name, sheets, "jobId", "jobNumber", note, "createdBy", "createdAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [move.id, move.kind, move.materialId, move.name, move.sheets, job?.id ?? null, job?.number ?? null, move.note ?? '', user.name, new Date().toISOString()],
  );
}

/** Sheets that were bought, or how many there really are after counting. */
export async function changeStock(db: Db, user: User, input: StockMoveInput): Promise<void> {
  const { kind, sheets, note } = input;
  const id = checkId(input.id);
  if (kind !== 'bought' && kind !== 'counted') throw new Problem(400, 'Choose bought or counted');
  if (!Number.isSafeInteger(sheets) || sheets < (kind === 'bought' ? 1 : 0) || sheets > MOST_SHEETS) throw new Problem(400, 'Enter a number of sheets');
  if (typeof note !== 'string' || note.length > 200) throw new Problem(400, 'The note is too long');
  await db.transaction(async (tx) => {
    const [sent] = await tx.query('SELECT 1 FROM squarefoot."stockMoves" WHERE id = $1', [id]);
    if (sent) return;
    const known = (await readStock(tx)).sheets.find((s) => s.materialId === input.materialId);
    if (!known) throw new Problem(404, 'This sheet isn’t in Setup any more');
    await addMove(tx, user, { id, kind, materialId: known.materialId, name: known.name, sheets: kind === 'bought' ? sheets : sheets - known.sheets, note: note.trim() });
  });
}

async function insertOffcut(tx: Db, user: User, offcut: StockOffcut & { name: string }, job?: { id: string; number: string }) {
  await tx.query(
    `INSERT INTO squarefoot.offcuts (id, "materialId", name, length, width, "fromJobId", "fromJobNumber", "createdBy", "createdAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (id) DO NOTHING`,
    [offcut.id, offcut.materialId, offcut.name, offcut.length, offcut.width, job?.id ?? null, job?.number ?? null, user.name, new Date().toISOString()],
  );
}

/** One that was lying around already. */
export async function addOffcut(db: Db, user: User, input: StockOffcut): Promise<void> {
  const { settings } = await readSettings(db);
  const type = sheetType(input.materialId, settings);
  if (!type) throw new Problem(404, 'This sheet isn’t in Setup any more');
  const isSize = (n: unknown) => Number.isSafeInteger(n) && (n as number) > 0 && (n as number) <= Math.max(type.sheetLength, type.sheetWidth);
  if (!isSize(input.length) || !isSize(input.width)) throw new Problem(400, 'The size must be smaller than a whole sheet');
  await insertOffcut(db, user, { id: checkId(input.id), materialId: type.id, name: nameOf(type), length: input.length, width: input.width });
}

export async function removeOffcut(db: Db, user: User, id: string): Promise<void> {
  await db.query('UPDATE squarefoot.offcuts SET "goneAt" = $1, "goneBy" = $2 WHERE id = $3 AND "goneAt" IS NULL', [new Date().toISOString(), user.name, id]);
}

/** null if the job isn't marked as cut. */
export async function readCut(db: Db, jobId: string): Promise<JobCut | null> {
  const [row] = await db.query('SELECT * FROM squarefoot.cuts WHERE "jobId" = $1', [jobId]);
  return row ? { at: row.at as string, by: row.by as string, version: row.version as number, ...(JSON.parse(row.data as string) as Pick<JobCut, 'sheets' | 'offcutsUsed' | 'offcutsKept'>) } : null;
}

/** Takes the sheets and chosen offcuts of a job out of stock, and puts its usable leftovers in. */
export function markAsCut(db: Db, user: User, jobId: string, version: number): Promise<JobCut> {
  return db.transaction(async (tx) => {
    const job = await readJob(tx, jobId);
    if (!job) throw new Problem(404, 'This job doesn’t exist');
    if (await readCut(tx, jobId)) throw new Problem(400, 'This job is already marked as cut');
    if (job.version !== version) throw new Problem(409, `${job.updatedBy} changed this job. Load it again to see it as it is now`, 'changed');
    const order = orderToCut(job.order);
    const [problem] = orderProblems(job.order);
    if (problem || order.panels.length === 0) throw new Problem(400, problem ?? 'This job has nothing to cut');

    // As they are in stock, whatever sizes the job has for them.
    const { offcuts } = await readStock(tx);
    const chosen = (order.stockOffcuts ?? []).map(({ id }) => offcuts.find((o) => o.id === id));
    if (chosen.includes(undefined)) throw new Problem(400, 'An offcut chosen for this job isn’t in stock any more. Take it off, and look at the layout again');
    const layout = optimize(order.panels, order.settingsSnapshot, chosen as OffcutInStock[]);
    if (layout.unplaced.length > 0) throw new Problem(400, 'Some panels don’t fit on a sheet');

    const time = new Date().toISOString();
    const of = { id: jobId, number: order.number };
    const names = new Map([...order.settingsSnapshot.materials, ...order.settingsSnapshot.laminates].map((m) => [m.id, nameOf(m)]));
    const sheets = layout.perMaterial.filter((m) => m.sheets > 0).map((m) => ({ materialId: m.materialId, name: names.get(m.materialId)!, sheets: m.sheets }));
    for (const sheet of sheets) await addMove(tx, user, { ...sheet, id: crypto.randomUUID(), kind: 'cut', sheets: -sheet.sheets }, of);
    const used = layout.sheets.flatMap((s) => (s.stockOffcut ? [s.stockOffcut.id] : []));
    for (const id of used) {
      await tx.query('UPDATE squarefoot.offcuts SET "goneAt" = $1, "goneBy" = $2, "usedByJobId" = $3 WHERE id = $4', [time, user.name, jobId, id]);
    }
    const kept = layout.sheets.flatMap((s) => s.offcuts.map((rect) => ({ ...rect, materialId: s.materialId })));
    for (const { materialId, length, width } of kept) {
      await insertOffcut(tx, user, { id: crypto.randomUUID(), materialId, name: names.get(materialId)!, length, width }, of);
    }
    await tx.query(
      'INSERT INTO squarefoot.cuts ("jobId", at, by, version, data) VALUES ($1, $2, $3, $4, $5)',
      [jobId, time, user.name, version, JSON.stringify({ sheets, offcutsUsed: used.length, offcutsKept: kept.length })],
    );
    return (await readCut(tx, jobId))!;
  });
}

/** Puts everything back as it was, for a job that was marked by mistake. */
export function undoCut(db: Db, user: User, jobId: string): Promise<void> {
  return db.transaction(async (tx) => {
    const cut = await readCut(tx, jobId);
    if (!cut) throw new Problem(400, 'This job isn’t marked as cut');
    const [gone] = await tx.query(
      'SELECT 1 FROM squarefoot.offcuts WHERE "fromJobId" = $1 AND "createdAt" >= $2 AND "usedByJobId" IS NOT NULL LIMIT 1', [jobId, cut.at],
    );
    if (gone) throw new Problem(400, 'An offcut of this job was used for another job already, so this can’t be taken back. Correct the stock by hand instead');
    const { order } = (await readJob(tx, jobId))!;
    for (const { materialId, name, sheets } of cut.sheets) {
      await addMove(tx, user, { id: crypto.randomUUID(), kind: 'notCut', materialId, name, sheets }, { id: jobId, number: order.number });
    }
    await tx.query('DELETE FROM squarefoot.offcuts WHERE "fromJobId" = $1 AND "createdAt" >= $2', [jobId, cut.at]);
    await tx.query('UPDATE squarefoot.offcuts SET "goneAt" = NULL, "goneBy" = NULL, "usedByJobId" = NULL WHERE "usedByJobId" = $1', [jobId]);
    await tx.query('DELETE FROM squarefoot.cuts WHERE "jobId" = $1', [jobId]);
  });
}

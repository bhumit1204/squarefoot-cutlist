import { can, indianDate, reachedStage, STAGES, stageOf, type Stage, type User, type WorkChoice, type WorkJob } from '@squarefoot/core';
import type { Db } from './db';
import { Problem } from './problem';
import { checkId } from './store';

/** Every job with how far it is, the one changed last first. No amounts, as everyone in the workshop sees it. */
export async function listWork(db: Db, user: User, id?: string): Promise<WorkJob[]> {
  const rows = await db.query(
    `SELECT jobs.id, jobs.number, jobs.products, customers.data AS customer, chosen.stage, chosen."dueOn", chosen.note,
       (SELECT max(date) FROM squarefoot.documents d WHERE d."jobId" = jobs.id AND d.kind = 'quotation' AND NOT d.demo) AS "quotedOn",
       EXISTS (SELECT 1 FROM squarefoot.documents d WHERE d."jobId" = jobs.id AND d.kind = 'bill' AND NOT d.demo AND d."cancelledAt" IS NULL)
         OR EXISTS (SELECT 1 FROM squarefoot.payments p WHERE p."jobId" = jobs.id AND p.kind = 'received' AND p."cancelledAt" IS NULL) AS "isOrdered",
       EXISTS (SELECT 1 FROM squarefoot.cuts WHERE cuts."jobId" = jobs.id) AS "isCut",
       (SELECT status FROM squarefoot.messages m WHERE m."jobId" = jobs.id AND m.kind = 'stage' ORDER BY m.seq DESC LIMIT 1) AS told
     FROM squarefoot.jobs LEFT JOIN squarefoot.customers ON customers.id = jobs."customerId"
       LEFT JOIN squarefoot."jobStages" chosen ON chosen."jobId" = jobs.id
     ${id ? 'WHERE jobs.id = $1' : ''} ORDER BY jobs."updatedAt" DESC`, id ? [id] : [],
  );
  const seesPhone = can(user, 'jobs', 'quotations', 'bills');
  return rows.map((row) => {
    const facts = { quotedOn: row.quotedOn as string | null, isOrdered: row.isOrdered as boolean, isCut: row.isCut as boolean };
    const customer = row.customer ? (JSON.parse(row.customer as string) as { name: string; phone: string }) : null;
    return {
      id: row.id as string, number: row.number as string, products: row.products as number,
      customerName: customer?.name ?? '', customerPhone: seesPhone ? (customer?.phone ?? '') : '',
      stage: stageOf((row.stage as Stage | null) ?? undefined, facts), dueOn: row.dueOn as string | null, note: (row.note as string | null) ?? '', notTold: row.told === 'failed', ...facts,
    };
  });
}

export async function saveWork(db: Db, user: User, id: string, { stage, dueOn, note }: WorkChoice, time: Date): Promise<WorkJob> {
  if (!STAGES.includes(stage)) throw new Problem(400, 'Choose how far the job is');
  if (dueOn !== null && (typeof dueOn !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(dueOn) || Number.isNaN(Date.parse(dueOn)) || indianDate(new Date(dueOn)) !== dueOn)) {
    throw new Problem(400, 'The date isn’t valid');
  }
  if (typeof note !== 'string' || note.length > 300) throw new Problem(400, 'The note is too long');
  return db.transaction(async (tx) => {
    const [job] = await listWork(tx, user, checkId(id));
    if (!job) throw new Problem(404, 'This job doesn’t exist');
    const reached = reachedStage(job);
    if (STAGES.indexOf(stage) < STAGES.indexOf(reached)) {
      throw new Problem(400, job.isCut ? 'This job is already marked as cut' : job.isOrdered ? 'This job already has a bill or a payment' : 'This job already has a quotation');
    }
    await tx.query(
      `INSERT INTO squarefoot."jobStages" ("jobId", stage, "dueOn", note, "updatedAt", "updatedBy") VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT ("jobId") DO UPDATE SET stage = excluded.stage, "dueOn" = excluded."dueOn", note = excluded.note,
         "updatedAt" = excluded."updatedAt", "updatedBy" = excluded."updatedBy"`,
      [id, stage, dueOn, note.trim(), time.toISOString(), user.name],
    );
    return (await listWork(tx, user, id))[0]!;
  });
}

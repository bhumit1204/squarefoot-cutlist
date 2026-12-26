import { randomUUID } from 'node:crypto';
import {
  billMoneyText, cleanValue, documentTitle, fillTemplate, indianDate, isLow, isToldStage, lowStockText, NO_MESSAGES, rupeesText, STAGE_UPDATES,
  STAGES, TOLD_STAGES, whatsAppNumber, type MessageOptions, type MessagesInfo, type SentMessage, type Stage, type TemplateId, type User,
} from '@squarefoot/core';
import { billPdf } from './billPdf';
import type { Db } from './db';
import { listDocuments, readDocument } from './documents';
import { Problem } from './problem';
import { readStock } from './stock';
import { checkId, findCustomer, readJob } from './store';
import { errorText, WhatsAppError, type WhatsApp } from './whatsapp';
import { listWork } from './work';

const SHOWN = 100;
const COLUMNS = 'id, at, kind, name, phone, text, status, error, "jobNumber", by';
/** Sees every job and phone number, for what the app does by itself. */
const APP = { id: '', name: 'The app', username: '', role: 'owner', rights: [], active: true } as unknown as User;

export async function readOptions(db: Db): Promise<MessageOptions> {
  const [row] = await db.query('SELECT data FROM squarefoot."messageOptions" WHERE id = 1');
  return row ? { ...NO_MESSAGES, ...(JSON.parse(row.data as string) as MessageOptions) } : NO_MESSAGES;
}

export async function saveOptions(db: Db, { stages, stockAlerts, ownerPhone }: MessageOptions): Promise<void> {
  if (!Array.isArray(stages) || stages.some((s) => !TOLD_STAGES.includes(s)) || typeof stockAlerts !== 'boolean' || typeof ownerPhone !== 'string' || ownerPhone.length > 40) {
    throw new Problem(400, 'The request isn’t valid');
  }
  if (stockAlerts && !whatsAppNumber(ownerPhone)) throw new Problem(400, 'Enter a mobile number for the alerts');
  const data = JSON.stringify({ stages: TOLD_STAGES.filter((s) => stages.includes(s)), stockAlerts, ownerPhone: ownerPhone.trim() } satisfies MessageOptions);
  await db.query('INSERT INTO squarefoot."messageOptions" (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = excluded.data', [data]);
}

const readMessage = async (db: Db, id: string) => (await db.query<SentMessage & Record<string, never>>(`SELECT ${COLUMNS} FROM squarefoot.messages WHERE id = $1`, [id]))[0]!;

export async function messagesInfo(db: Db, whatsApp: WhatsApp | null): Promise<MessagesInfo> {
  const month = new Date(`${indianDate(new Date()).slice(0, 7)}-01T00:00:00+05:30`).toISOString();
  const [options, messages, [count]] = await Promise.all([
    readOptions(db),
    db.query<SentMessage & Record<string, never>>(`SELECT ${COLUMNS} FROM squarefoot.messages ORDER BY seq DESC LIMIT ${SHOWN}`),
    db.query(`SELECT count(*)::integer AS n FROM squarefoot.messages WHERE at >= $1 AND status IN ('sent', 'delivered', 'read')`, [month]),
  ]);
  return { on: whatsApp !== null, verifyToken: whatsApp?.verifyToken ?? null, options, messages, thisMonth: count!.n as number };
}

interface Outgoing {
  id?: string;
  kind: 'quotation' | 'bill' | 'stage' | 'stock' | 'test';
  template: TemplateId;
  values: string[];
  name: string;
  phone: string;
  by: string;
  job?: { id: string; number: string };
  documentId?: string;
  /** Two messages with the same text here are the same one, so only the first goes out. */
  once?: string;
  pdf?: { name: string; file: Uint8Array };
}

/** Sends what is noted already, and notes how it went. */
async function deliver(db: Db, whatsApp: WhatsApp, id: string, { template, values, phone, pdf }: Pick<Outgoing, 'template' | 'values' | 'phone' | 'pdf'>): Promise<void> {
  try {
    const to = whatsAppNumber(phone);
    if (!to) throw new WhatsAppError('There is no valid mobile number');
    const waId = await whatsApp.send({ to, template, values, ...(pdf && { pdf }) });
    await db.query(`UPDATE squarefoot.messages SET status = 'sent', "waId" = $1, error = NULL WHERE id = $2`, [waId, id]);
  } catch (error) {
    if (!(error instanceof WhatsAppError)) throw error;
    await db.query(`UPDATE squarefoot.messages SET status = 'failed', error = $1 WHERE id = $2`, [error.message, id]);
  }
}

/** Noted before it is sent, so that nothing goes out twice. Gives null if it went out before. */
async function send(db: Db, whatsApp: WhatsApp, message: Outgoing): Promise<SentMessage | null> {
  const { id = randomUUID(), kind, template, name, phone, by, job, documentId, once } = message;
  const values = message.values.map((value) => cleanValue(value));
  const [added] = await db.query(
    `INSERT INTO squarefoot.messages (id, at, kind, name, phone, text, "values", status, "jobId", "jobNumber", "documentId", by, once)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'sending', $8, $9, $10, $11, $12) ON CONFLICT DO NOTHING RETURNING id`,
    [id, new Date().toISOString(), kind, name, phone, fillTemplate(template, values), JSON.stringify(values), job?.id ?? null, job?.number ?? null, documentId ?? null, by, once ?? null],
  );
  if (!added) return null;
  await deliver(db, whatsApp, id, { ...message, values });
  return readMessage(db, id);
}

const needsWhatsApp = (whatsApp: WhatsApp | null): WhatsApp => {
  if (!whatsApp) throw new Problem(400, 'WhatsApp isn’t connected');
  return whatsApp;
};

/** A saved quotation or bill with its PDF. @param id made in the browser, so that a second click doesn't send it again */
export async function sendDocument(db: Db, whatsApp: WhatsApp | null, user: User, documentId: string, id: unknown): Promise<SentMessage> {
  const open = needsWhatsApp(whatsApp);
  const messageId = checkId(id as string);
  const saved = await readDocument(db, user, documentId);
  if (saved.demo) throw new Problem(400, 'This one is from the demo');
  if (saved.cancelled) throw new Problem(400, 'This bill is cancelled');
  if ((await listDocuments(db, user)).some((d) => d.kind === saved.kind && d.number === saved.number && d.revision > saved.revision)) {
    throw new Problem(400, 'There is a newer revision of this quotation. Send that one');
  }
  const { customer, kind, total } = saved;
  if (!whatsAppNumber(customer.phone)) throw new Problem(400, 'There is no mobile number for this customer on it');
  const number = documentTitle(saved);
  // Asked for as the app, as not everyone who sends a bill may see payments.
  const paid = kind === 'bill' ? ((await readDocument(db, APP, documentId)).paid ?? 0) : 0;
  const values = [customer.name, number, rupeesText(total), ...(kind === 'bill' ? [billMoneyText(total, paid)] : [])];
  const sent = await send(db, open, {
    id: messageId, kind, template: kind, values, name: customer.name, phone: customer.phone, by: user.name, documentId,
    job: { id: saved.jobId, number: saved.jobNumber }, pdf: { name: `${saved.number.replace(/[^A-Za-z0-9-]+/g, '-')}.pdf`, file: await billPdf(saved) },
  });
  return sent ?? readMessage(db, messageId);
}
/** The newest first, for whoever may open it. */
export async function messagesOf(db: Db, user: User, documentId: string): Promise<SentMessage[]> {
  await readDocument(db, user, documentId);
  return db.query<SentMessage & Record<string, never>>(`SELECT ${COLUMNS} FROM squarefoot.messages WHERE "documentId" = $1 ORDER BY seq DESC LIMIT 5`, [documentId]);
}

const stageOfJob = async (db: Db, jobId: string): Promise<Stage | undefined> => (await listWork(db, APP, jobId))[0]?.stage;

/**
 * Does something with a job, and tells the customer if the job is further afterwards. Each stage is told once.
 * What was done stands, whatever happens to the message.
 */
export async function tellingStage<T>(db: Db, whatsApp: WhatsApp | null, jobId: unknown, user: User, work: () => Promise<T>, onError: (error: unknown) => Promise<void>): Promise<T> {
  let before: Stage | undefined;
  let stages: MessageOptions['stages'] = [];
  if (whatsApp && typeof jobId === 'string') {
    try {
      ({ stages } = await readOptions(db));
      if (stages.length > 0) before = await stageOfJob(db, jobId);
    } catch (error) {
      await onError(error);
    }
  }
  const result = await work();
  if (!whatsApp || !before) return result;
  try {
    const [job] = await listWork(db, APP, jobId as string);
    if (!job || !isToldStage(job.stage) || !stages.includes(job.stage) || STAGES.indexOf(job.stage) <= STAGES.indexOf(before)) return result;
    const customer = await findCustomer(db, (await readJob(db, job.id))!.order.customerId);
    if (!customer?.phone.trim() || customer.noUpdates) return result;
    await send(db, whatsApp, {
      kind: 'stage', template: 'stage', values: [customer.name, job.number, STAGE_UPDATES[job.stage]], name: customer.name, phone: customer.phone,
      by: user.name, job, once: `${job.id} ${job.stage}`,
    });
  } catch (error) {
    await onError(error);
  }
  return result;
}

/** Tries one about a job again, to the number the customer has now. */
export async function sendAgain(db: Db, whatsApp: WhatsApp | null, id: string): Promise<SentMessage> {
  const open = needsWhatsApp(whatsApp);
  const [row] = await db.query(
    `UPDATE squarefoot.messages SET status = 'sending', error = NULL WHERE id = $1 AND kind = 'stage' AND status = 'failed' RETURNING "values", "jobId", phone`, [id],
  );
  if (!row) throw new Problem(400, 'This one can’t be sent again');
  const customer = await findCustomer(db, (await readJob(db, row.jobId as string))?.order.customerId ?? null);
  const phone = customer?.phone || (row.phone as string);
  await db.query('UPDATE squarefoot.messages SET phone = $1 WHERE id = $2', [phone, id]);
  await deliver(db, open, id, { template: 'stage', values: JSON.parse(row.values as string) as string[], phone });
  return readMessage(db, id);
}

/** From how many sheets on the owner hears about it. null for never. */
export async function saveLevel(db: Db, materialId: string, warnBelow: unknown): Promise<void> {
  if (warnBelow !== null && (!Number.isSafeInteger(warnBelow) || (warnBelow as number) < 1 || (warnBelow as number) > 100_000)) throw new Problem(400, 'Enter a number of sheets');
  const found = (await readStock(db)).sheets.find((s) => s.materialId === materialId);
  if (!found) throw new Problem(404, 'This sheet isn’t in Setup any more');
  if (warnBelow === null) return void (await db.query('DELETE FROM squarefoot."stockLevels" WHERE "materialId" = $1', [materialId]));
  // The owner sees right there that it is low already, and needn't be told.
  const toldAt = isLow({ ...found, warnBelow: warnBelow as number }) ? new Date().toISOString() : null;
  await db.query(
    `INSERT INTO squarefoot."stockLevels" ("materialId", "warnBelow", "toldAt") VALUES ($1, $2, $3)
     ON CONFLICT ("materialId") DO UPDATE SET "warnBelow" = excluded."warnBelow", "toldAt" = excluded."toldAt"`, [materialId, warnBelow as number, toldAt],
  );
}

/** After the stock changed. Everything that became low is one message, and is told again only after it was filled up. */
export async function tellLowStock(db: Db, whatsApp: WhatsApp | null): Promise<void> {
  const [{ sheets }, options] = await Promise.all([readStock(db), readOptions(db)]);
  const told = await db.query('SELECT "materialId" FROM squarefoot."stockLevels" WHERE "toldAt" IS NOT NULL');
  for (const { materialId } of told) {
    const sheet = sheets.find((s) => s.materialId === materialId);
    if (sheet && !isLow(sheet)) await db.query('UPDATE squarefoot."stockLevels" SET "toldAt" = NULL WHERE "materialId" = $1', [materialId as string]);
  }
  if (!whatsApp || !options.stockAlerts) return;
  // Taken one by one, so that two changes at the same moment don't both tell it.
  const mine: typeof sheets = [];
  for (const sheet of sheets.filter(isLow)) {
    const [taken] = await db.query(
      'UPDATE squarefoot."stockLevels" SET "toldAt" = $1 WHERE "materialId" = $2 AND "toldAt" IS NULL RETURNING "materialId"', [new Date().toISOString(), sheet.materialId],
    );
    if (taken) mine.push(sheet);
  }
  if (mine.length === 0) return;
  const sent = await send(db, whatsApp, { kind: 'stock', template: 'stock', values: [lowStockText(mine)], name: 'You', phone: options.ownerPhone, by: APP.name });
  if (sent?.status !== 'failed') return;
  // The next change tries again.
  for (const { materialId } of mine) await db.query('UPDATE squarefoot."stockLevels" SET "toldAt" = NULL WHERE "materialId" = $1', [materialId]);
}

export async function sendTest(db: Db, whatsApp: WhatsApp | null, user: User): Promise<SentMessage> {
  const { ownerPhone } = await readOptions(db);
  if (!whatsAppNumber(ownerPhone)) throw new Problem(400, 'Enter your mobile number first');
  return (await send(db, needsWhatsApp(whatsApp), {
    kind: 'test', template: 'stock', values: ['nothing really, this is only a test'], name: 'You', phone: ownerPhone, by: user.name,
  }))!;
}

/** What may come before each. Meta's reports can arrive in any order. */
const BEFORE: Record<string, string> = { delivered: `'sent'`, read: `'sent', 'delivered'`, failed: `'sent'` };
interface Report {
  entry?: { changes?: { value?: {
    statuses?: { id: string; status: string; errors?: { code?: number }[] }[];
    contacts?: { wa_id?: string; profile?: { name?: string } }[];
    messages?: { id: string; from: string; type: string; text?: { body?: string } }[];
  } }[] }[];
}

/** What Meta tells: whether messages arrived, and what customers answer. Gives false if Meta should tell it again later. */
export async function receiveReport(db: Db, report: Report): Promise<boolean> {
  let isDone = true;
  for (const { value } of (report.entry ?? []).flatMap((e) => e.changes ?? [])) {
    for (const { id, status, errors } of value?.statuses ?? []) {
      const [known] = await db.query('SELECT 1 FROM squarefoot.messages WHERE "waId" = $1', [id]);
      if (!known) {
        // Perhaps faster than the answer to our own request
        const [open] = await db.query(`SELECT 1 FROM squarefoot.messages WHERE status = 'sending' AND at > $1 LIMIT 1`, [new Date(Date.now() - 60_000).toISOString()]);
        if (open) isDone = false;
      } else if (BEFORE[status]) {
        await db.query(
          `UPDATE squarefoot.messages SET status = $1, error = $2 WHERE "waId" = $3 AND status IN (${BEFORE[status]})`,
          [status, status === 'failed' ? errorText(errors?.[0]?.code) : null, id],
        );
      }
    }
    for (const { id, from, type, text } of value?.messages ?? []) {
      const name = value?.contacts?.find((c) => c.wa_id === from)?.profile?.name ?? '';
      const body = type === 'text' ? (text?.body ?? '') : `(${type === 'button' ? 'pressed a button' : `sent something that the app can’t show: ${type}`})`;
      await db.query(
        `INSERT INTO squarefoot.messages (id, at, kind, name, phone, text, "values", status, by) VALUES ($1, $2, 'reply', $3, $4, $5, '[]', 'received', '') ON CONFLICT DO NOTHING`,
        [`in ${id}`.slice(0, 300), new Date().toISOString(), name.slice(0, 200), `+${from}`.slice(0, 20), body.slice(0, 2000)],
      );
    }
  }
  return isDone;
}

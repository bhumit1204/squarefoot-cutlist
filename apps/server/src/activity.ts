import { indianDate, reachedStage, type ActivityEntry, type User, type WorkJob } from '@squarefoot/core';
import { createMiddleware } from 'hono/factory';
import type { Db, Row } from './db';
import { readStock } from './stock';

/** How long it is kept, and how much the owner sees */
const DAYS_KEPT = 400;
const SHOWN = 300;
const DAY_MS = 24 * 60 * 60 * 1000;

type Json = Record<string, unknown>;
interface Request {
  id: string;
  /** What was sent, and what came back */
  sent: Json;
  reply: Json;
  /** From `before` */
  old: Row | undefined;
}
interface Kind {
  method: string;
  path: RegExp;
  /** Looked up first, for what is gone afterwards. */
  before?: string;
  /** null if it isn't worth telling. */
  tell: (request: Request, db: Db) => string | null | undefined | Promise<string | null>;
  /** Told once a day for each of them, as these are saved with every few letters. */
  daily?: boolean;
}

const rupees = (paise: unknown) => `₹${(Number(paise) / 100).toLocaleString('en-IN')}`;
const jobNumber = async (db: Db, id: string) => (await db.query('SELECT number FROM squarefoot.jobs WHERE id = $1', [id]))[0]?.number ?? '';
const STAGE_TEXTS = {
  enquiry: 'an enquiry', quoted: 'quoted', confirmed: 'confirmed', making: 'being made', ready: 'ready', delivered: 'delivered', lost: 'not ordered',
};

/** Every change that is told. Passwords and prices are never in it. */
const KINDS: Kind[] = [
  { method: 'PUT', path: /^\/api\/jobs\/([^/]+)$/, daily: true, tell: ({ reply }) => `worked on job ${reply.number}` },
  {
    method: 'POST', path: /^\/api\/documents$/,
    // The same quotation again isn't a new one.
    tell: ({ reply: r }) => (Date.now() - Date.parse(String(r.createdAt)) > 60_000 ? null
      : `made ${r.kind} ${r.number}${Number(r.revision) > 1 ? ` (revision ${r.revision})` : ''} for ${r.customerName}, ${rupees(r.total)}`),
  },
  {
    method: 'POST', path: /^\/api\/documents\/([^/]+)\/send$/,
    tell: async ({ id, reply }, db) => {
      const [d] = await db.query('SELECT kind, number FROM squarefoot.documents WHERE id = $1', [id]);
      return `${reply.status === 'failed' ? 'could not send' : 'sent'} ${d?.kind} ${d?.number} to ${reply.name} on WhatsApp`;
    },
  },
  { method: 'PUT', path: /^\/api\/messages\/options$/, daily: true, tell: () => 'changed which WhatsApp messages go out' },
  { method: 'POST', path: /^\/api\/documents\/([^/]+)\/cancel$/, tell: ({ reply, sent }) => `cancelled bill ${reply.number}: ${sent.reason}` },
  {
    method: 'POST', path: /^\/api\/payments$/,
    tell: ({ reply: r }) => `recorded ${rupees(r.amount)} ${r.kind === 'returned' ? 'given back to' : 'from'} ${r.customerName} (${r.number})`,
  },
  { method: 'POST', path: /^\/api\/payments\/([^/]+)\/cancel$/, tell: ({ reply, sent }) => `cancelled payment ${reply.number}, ${rupees(reply.amount)}: ${sent.reason}` },
  { method: 'POST', path: /^\/api\/jobs\/([^/]+)\/cut$/, tell: async ({ id }, db) => `marked job ${await jobNumber(db, id)} as cut` },
  { method: 'DELETE', path: /^\/api\/jobs\/([^/]+)\/cut$/, tell: async ({ id }, db) => `took back that job ${await jobNumber(db, id)} was cut` },
  {
    method: 'PUT', path: /^\/api\/work\/([^/]+)$/,
    tell: ({ reply, old }) => {
      const job = reply as unknown as WorkJob;
      return (old?.stage ?? reachedStage(job)) === job.stage ? null : `marked job ${job.number} as ${STAGE_TEXTS[job.stage]}`;
    },
    before: 'SELECT stage FROM squarefoot."jobStages" WHERE "jobId" = $1',
  },
  {
    method: 'POST', path: /^\/api\/stock\/moves$/,
    tell: async ({ sent }, db) => {
      const [move] = await db.query('SELECT name FROM squarefoot."stockMoves" WHERE id = $1', [String(sent.id)]);
      return sent.kind === 'bought' ? `added ${sent.sheets} sheets of ${move?.name}` : `counted ${sent.sheets} sheets of ${move?.name}`;
    },
  },
  {
    method: 'PUT', path: /^\/api\/stock\/levels\/([^/]+)$/,
    tell: async ({ id, sent }, db) => {
      const name = (await readStock(db)).sheets.find((s) => s.materialId === id)?.name;
      return sent.warnBelow === null ? `took off the low stock number of ${name}` : `set ${name} to be low below ${sent.warnBelow}`;
    },
  },
  {
    method: 'DELETE', path: /^\/api\/stock\/offcuts\/([^/]+)$/, before: 'SELECT name, length, width FROM squarefoot.offcuts WHERE id = $1',
    tell: ({ old }) => old && `removed an offcut of ${old.name}, ${old.length} × ${old.width} mm`,
  },
  { method: 'PUT', path: /^\/api\/customers\/([^/]+)$/, daily: true, tell: ({ sent }) => (sent.name ? `entered or changed customer ${sent.name}` : null) },
  {
    method: 'DELETE', path: /^\/api\/customers\/([^/]+)$/, before: `SELECT data::json ->> 'name' AS name FROM squarefoot.customers WHERE id = $1`,
    tell: ({ old }) => old && `deleted customer ${old.name}`,
  },
  { method: 'PUT', path: /^\/api\/settings$/, daily: true, tell: () => 'changed Setup or the company details' },
  {
    method: 'POST', path: /^\/api\/import$/,
    tell: ({ sent }) => {
      const count = (list: unknown, one: string) => (Array.isArray(list) && list.length > 0 ? `${list.length} ${one}${list.length === 1 ? '' : 's'}` : false);
      return `imported from Excel: ${[sent.settings && 'prices and materials', count(sent.customers, 'customer'), count(sent.catalogue, 'product')].filter(Boolean).join(', ')}`;
    },
  },
  { method: 'PUT', path: /^\/api\/catalogue\/([^/]+)$/, daily: true, tell: ({ sent }) => `saved product ${sent.code} in the products list` },
  {
    method: 'DELETE', path: /^\/api\/catalogue\/([^/]+)$/, before: 'SELECT code FROM squarefoot.catalogue WHERE id = $1',
    tell: ({ old }) => old && `deleted product ${old.code} from the products list`,
  },
  { method: 'POST', path: /^\/api\/users$/, tell: ({ reply }) => `added user ${reply.name} (${reply.username})` },
  {
    method: 'PATCH', path: /^\/api\/users\/([^/]+)$/,
    tell: ({ reply, sent }) => {
      const what = [
        sent.password !== undefined && 'a new password', sent.rights !== undefined && 'the rights', sent.role !== undefined && 'the role',
        sent.active !== undefined && (sent.active ? 'switched on' : 'switched off'), sent.name !== undefined && 'the name',
      ].filter(Boolean);
      return `changed user ${reply.name}: ${what.join(', ')}`;
    },
  },
  {
    method: 'DELETE', path: /^\/api\/users\/([^/]+)$/, before: 'SELECT name, username FROM squarefoot.users WHERE id = $1',
    tell: ({ old }) => old && `deleted user ${old.name} (${old.username})`,
  },
  { method: 'GET', path: /^\/api\/backup$/, tell: () => 'downloaded a backup' },
];

async function keep(db: Db, user: User, text: string, once: string | null, time: Date): Promise<void> {
  await db.query(
    'INSERT INTO squarefoot.activity (at, by, text, once) VALUES ($1, $2, $3, $4) ON CONFLICT (once) DO NOTHING',
    [time.toISOString(), user.name, text.slice(0, 400), once],
  );
  await db.query('DELETE FROM squarefoot.activity WHERE at < $1', [new Date(time.getTime() - DAYS_KEPT * DAY_MS).toISOString()]);
}

/**
 * Notes who did what, once it worked. It stands beside the other routes and never stops one of them.
 * @param onError hears when it couldn't be noted
 */
export const noteActivity = (db: Db, onError: (error: unknown) => Promise<void>) =>
  createMiddleware<{ Variables: { user: User } }>(async (c, next) => {
    const kind = KINDS.find((k) => k.method === c.req.method && k.path.test(c.req.path));
    if (!kind) return next();
    const id = kind.path.exec(c.req.path)![1] ?? '';
    // The user may be the one that is deleted.
    const user = c.get('user');
    const old = kind.before ? (await db.query(kind.before, [id]).catch(() => []))[0] : undefined;
    await next();
    if (c.res.status >= 400) return;
    try {
      const isJson = (text: string | null | undefined) => Boolean(text?.includes('json'));
      const sent = ['PUT', 'POST', 'PATCH'].includes(c.req.method) ? await c.req.json<Json>() : {};
      const reply = isJson(c.res.headers.get('content-type')) ? ((await c.res.clone().json()) as Json) : {};
      const text = await kind.tell({ id, sent, reply, old }, db);
      const time = new Date();
      if (text) await keep(db, user, text, kind.daily ? `${indianDate(time)} ${user.id} ${c.req.path}` : null, time);
    } catch (error) {
      await onError(error);
    }
  });

/** The newest first. */
export const listActivity = (db: Db) =>
  db.query<ActivityEntry & Row>(`SELECT at, by, text FROM squarefoot.activity ORDER BY seq DESC LIMIT ${SHOWN}`);

import { createHash } from 'node:crypto';
import type { Db } from './db';

/** What went wrong in the code, without anything about customers or jobs. */
export interface ErrorReport {
  text: string;
  place: string;
  count: number;
  firstAt: string;
  lastAt: string;
}
/** Tells whoever looks after the app. */
export type Notify = (text: string) => Promise<void>;

const DAY_MS = 24 * 60 * 60 * 1000;
const PATIENCE_MS = 4000;
const LINES_SHOWN = 6;
const REPORTS_SHOWN = 20;
/** The version on Vercel, or else nothing to go by but the date. */
const VERSION = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'on a computer';

/** The browser and Node.js make these messages themselves, from the code. Others can have a name or an amount in them. */
const FROM_CODE = ['TypeError', 'ReferenceError', 'RangeError'];

/** The kind of error and the lines of code, which is all that is kept. */
export function describe(error: unknown): string {
  const { name, message, code, stack } = (typeof error === 'object' && error !== null ? error : {}) as Record<string, unknown>;
  const kind = typeof name === 'string' && /^\w{1,40}$/.test(name) ? name : 'Error';
  const detail = FROM_CODE.includes(kind) && typeof message === 'string' ? `: ${message.slice(0, 200)}` : '';
  const number = typeof code === 'string' && /^\w{1,40}$/.test(code) ? ` ${code}` : '';
  // Such as 'saveJob store.ts:120:5'. Only the name of a file, as its folder can have a person's name.
  const lines = typeof stack !== 'string' ? [] : [...stack.slice(0, 5000).matchAll(/^\s*(?:at\s+)?(?:([\w.$<>[\] ]{1,60}?)\s*[(@])?[^\n]*?([\w.-]{1,60}\.[cm]?[jt]sx?:\d+(?::\d+)?)\)?\s*$/gm)]
    .slice(0, LINES_SHOWN).map(([, inside, line]) => `  ${inside ? `${inside.trim()} ` : ''}${line}`);
  return [`${kind}${number}${detail}`, ...lines].join('\n');
}

/** Sends to a channel in Slack, Google Chat or Discord. null if there is no address. */
export function openNotify(env: Record<string, string | undefined>): Notify | null {
  const address = env.ERROR_WEBHOOK_URL?.trim();
  if (!address) return null;
  const isDiscord = /(^|\.)discord(app)?\.com$/.test(new URL(address).hostname);
  return async (text) => {
    const response = await fetch(address, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isDiscord ? { content: text.slice(0, 1900) } : { text }),
      signal: AbortSignal.timeout(PATIENCE_MS),
    });
    if (!response.ok) throw new Error(`The address for error reports answered ${response.status}`);
  };
}

const messageFor = (text: string, place: string, count: number) =>
  `SquareFoot app: ${count > 1 ? `error again, ${count} times now` : 'new error'} (${place}, version ${VERSION})\n${text}`;

/** When this copy of the server last told that the database can't be reached. */
let toldAt = 0;

/** Keeps an error, and tells about it the first time and then once a day. Never throws, as something already went wrong. */
export async function reportError(db: Db | null, notify: Notify | null, error: unknown, place: string): Promise<void> {
  const text = describe(error);
  const now = new Date();
  try {
    if (!db) throw new Error('No database');
    const id = createHash('sha256').update(`${place}\n${text}`).digest('hex');
    const [row] = await db.query<{ count: number; isDue: boolean }>(
      `INSERT INTO squarefoot.errors AS e (id, text, place, count, "firstAt", "lastAt", "toldAt") VALUES ($1, $2, $3, 1, $4, $4, $4)
       ON CONFLICT (id) DO UPDATE SET count = e.count + 1, "lastAt" = excluded."lastAt",
         "toldAt" = CASE WHEN e."toldAt" < $5 THEN excluded."toldAt" ELSE e."toldAt" END
       RETURNING count, "toldAt" = $4 AS "isDue"`,
      [id, text, place, now.toISOString(), new Date(now.getTime() - DAY_MS).toISOString()],
    );
    if (row!.isDue) await notify?.(messageFor(text, place, row!.count));
  } catch (problem) {
    console.error('An error could not be reported:', (problem as Error).message);
    // Most likely the database is out of reach, which is worth knowing at once.
    if (now.getTime() - toldAt < DAY_MS / 24) return;
    toldAt = now.getTime();
    await notify?.(messageFor(text, `${place}, and it could not be kept in the database`, 1)).catch(() => {});
  }
}

export const listErrors = (db: Db) =>
  db.query<ErrorReport>(`SELECT text, place, count, "firstAt", "lastAt" FROM squarefoot.errors ORDER BY "lastAt" DESC LIMIT ${REPORTS_SHOWN}`);
export const clearErrors = (db: Db) => db.query('DELETE FROM squarefoot.errors');

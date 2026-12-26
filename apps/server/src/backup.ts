import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { Db, Row } from './db';

/** What a backup holds, with the columns in it. Logins that are open aren't worth keeping. */
const TABLES: { name: string; columns: string[]; order: string }[] = [
  { name: 'users', columns: ['id', 'username', 'name', 'role', 'rights', 'active', 'password', 'createdAt', 'updatedAt'], order: 'id' },
  { name: 'settings', columns: ['id', 'version', 'data'], order: 'id' },
  { name: 'secrets', columns: ['name', 'value'], order: 'name' },
  { name: 'customers', columns: ['id', 'data', 'updatedAt'], order: 'id' },
  { name: 'jobs', columns: ['id', 'number', 'customerId', 'version', 'data', 'products', 'updatedAt', 'updatedBy'], order: 'id' },
  {
    name: 'documents', order: 'seq',
    columns: [
      'id', 'kind', 'number', 'revision', 'demo', 'year', 'sequence', 'date', 'jobId', 'jobNumber', 'customerName', 'customerPhone',
      'total', 'cost', 'data', 'createdBy', 'createdAt', 'cancelledAt', 'cancelledBy', 'cancelReason', 'storedAt',
    ],
  },
  {
    name: 'payments', order: 'seq',
    columns: [
      'id', 'kind', 'number', 'year', 'sequence', 'date', 'jobId', 'jobNumber', 'billNumber', 'customerName', 'customerPhone', 'amount',
      'method', 'note', 'company', 'createdBy', 'createdAt', 'cancelledAt', 'cancelledBy', 'cancelReason',
    ],
  },
  { name: '"stockMoves"', columns: ['id', 'kind', 'materialId', 'name', 'sheets', 'jobId', 'jobNumber', 'note', 'createdBy', 'createdAt'], order: 'seq' },
  {
    name: 'offcuts', order: 'seq',
    columns: ['id', 'materialId', 'name', 'length', 'width', 'fromJobId', 'fromJobNumber', 'createdBy', 'createdAt', 'goneAt', 'goneBy', 'usedByJobId'],
  },
  { name: 'cuts', columns: ['jobId', 'at', 'by', 'version', 'data'], order: '"jobId"' },
  { name: '"jobStages"', columns: ['jobId', 'stage', 'dueOn', 'note', 'updatedAt', 'updatedBy'], order: '"jobId"' },
  { name: 'activity', columns: ['at', 'by', 'text'], order: 'seq' },
  { name: '"stockLevels"', columns: ['materialId', 'warnBelow', 'toldAt'], order: '"materialId"' },
  { name: '"messageOptions"', columns: ['id', 'data'], order: 'id' },
  {
    name: 'messages', order: 'seq',
    columns: ['id', 'at', 'kind', 'name', 'phone', 'text', 'values', 'status', 'error', 'waId', 'jobId', 'jobNumber', 'documentId', 'by', 'once'],
  },
  { name: 'catalogue', columns: ['id', 'code', 'data'], order: 'id' },
];
/** Backups from before there were rights don't have them. Those staff could do everything. */
const MISSING: Row = { rights: 'jobs,cutting,quotations,bills,cancelBills,products' };
const FORMAT = 'squarefoot-backup-1';

export type Tables = Record<string, Row[]>;
const list = (columns: string[]) => columns.map((column) => `"${column}"`).join(', ');

/** Everything, as one compressed file. */
export async function makeBackup(db: Db): Promise<Buffer> {
  const tables: Tables = {};
  // In one transaction, so that nothing changes halfway.
  await db.transaction(async (tx) => {
    for (const { name, columns, order } of TABLES) {
      tables[name] = await tx.query(`SELECT ${list(columns)} FROM squarefoot.${name} ORDER BY ${order}`);
    }
  });
  return gzipSync(JSON.stringify({ format: FORMAT, tables }));
}

export function readBackup(file: Buffer): Tables {
  try {
    const { format, tables } = JSON.parse(gunzipSync(file).toString()) as { format: string; tables: Tables };
    if (format === FORMAT) return tables;
  } catch {
    // Cut short, or something else altogether.
  }
  throw new Error('This isn’t a complete backup of this app.');
}

/** Fills a new database. Never one that is in use, as nothing is merged. */
export async function restore(db: Db, tables: Tables): Promise<void> {
  await db.transaction(async (tx) => {
    const [used] = await tx.query('SELECT 1 FROM squarefoot.users LIMIT 1');
    if (used) throw new Error('This database is already in use. A backup can only be put in a new one.');
    await tx.query('DELETE FROM squarefoot.secrets');
    for (const { name, columns } of TABLES) {
      const places = columns.map((_, i) => `$${i + 1}`).join(', ');
      for (const row of tables[name] ?? []) {
        const values = columns.map((column) => (row[column] ?? MISSING[column] ?? null) as string | number | boolean | null);
        await tx.query(`INSERT INTO squarefoot.${name} (${list(columns)}) VALUES (${places})`, values);
      }
    }
  });
}

const BACKUPS_KEPT = 30;

/** One file a day, keeping the last 30. */
export async function backUpDaily(db: Db, folder: string, date: string): Promise<void> {
  mkdirSync(folder, { recursive: true });
  const ours = () => readdirSync(folder).filter((name) => /^squarefoot-\d{4}-\d\d-\d\d\.json\.gz$/.test(name)).sort();
  const name = `squarefoot-${date}.json.gz`;
  if (!ours().includes(name)) writeFileSync(join(folder, name), await makeBackup(db));
  for (const old of ours().slice(0, -BACKUPS_KEPT)) rmSync(join(folder, old));
}

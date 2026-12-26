import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite, Transaction } from '@electric-sql/pglite';
import pg from 'pg';
import { makeExtraTables } from './extraTables';

export type Row = Record<string, unknown>;

/** The one way to the database, whether that is Supabase or the one built in. */
export interface Db {
  query<T = Row>(sql: string, params?: (string | number | boolean | null)[]): Promise<T[]>;
  /**
   * All of it is saved, or nothing. Changes wait for each other, so what is checked first stays
   * true. Use only the `Db` it passes on inside. Inside another transaction, it is part of that one.
   */
  transaction<T>(work: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/**
 * Each step runs once, in order. Only add to the end, so that existing databases can follow.
 * The tables are in a schema of their own, as Supabase puts what is in `public` on the internet.
 */
const MIGRATIONS = [
  [
    `CREATE TABLE squarefoot.users (
      id text PRIMARY KEY, username text NOT NULL UNIQUE, name text NOT NULL,
      role text NOT NULL CHECK (role IN ('owner', 'staff')), active boolean NOT NULL DEFAULT true,
      password text NOT NULL, "createdAt" text NOT NULL, "updatedAt" text NOT NULL
    )`,
    `CREATE TABLE squarefoot.sessions (
      "tokenHash" text PRIMARY KEY, "userId" text NOT NULL REFERENCES squarefoot.users(id), "expiresAt" text NOT NULL
    )`,
    // Wrong passwords, by login name and by computer. Times are in ms.
    'CREATE TABLE squarefoot.tries (key text PRIMARY KEY, count integer NOT NULL, until bigint NOT NULL)',
    // One row. The settings, with the company details.
    'CREATE TABLE squarefoot.settings (id integer PRIMARY KEY CHECK (id = 1), version integer NOT NULL, data text NOT NULL)',
    // Random texts made on the first start.
    'CREATE TABLE squarefoot.secrets (name text PRIMARY KEY, value text NOT NULL)',
    `INSERT INTO squarefoot.secrets VALUES ('rates', gen_random_uuid()::text)`,
    'CREATE TABLE squarefoot.customers (id text PRIMARY KEY, data text NOT NULL, "updatedAt" text NOT NULL)',
    `CREATE TABLE squarefoot.jobs (
      id text PRIMARY KEY, number text NOT NULL UNIQUE, "customerId" text, version integer NOT NULL,
      data text NOT NULL, products integer NOT NULL, "updatedAt" text NOT NULL, "updatedBy" text NOT NULL
    )`,
    // Kept as they were made. Only the three cancel columns are ever filled in later.
    `CREATE TABLE squarefoot.documents (
      seq bigint GENERATED ALWAYS AS IDENTITY,
      id text PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('quotation', 'bill')), number text NOT NULL,
      revision integer NOT NULL, demo boolean NOT NULL, year text NOT NULL, sequence integer NOT NULL,
      date text NOT NULL, "jobId" text NOT NULL, "jobNumber" text NOT NULL, "customerName" text NOT NULL,
      "customerPhone" text NOT NULL, total bigint NOT NULL, cost bigint NOT NULL, data text NOT NULL,
      "createdBy" text NOT NULL, "createdAt" text NOT NULL,
      "cancelledAt" text, "cancelledBy" text, "cancelReason" text,
      UNIQUE (kind, number, revision), UNIQUE (kind, demo, year, sequence, revision)
    )`,
    'CREATE INDEX "documentsOfJob" ON squarefoot.documents ("jobId", kind)',
    'CREATE TABLE squarefoot.catalogue (id text PRIMARY KEY, code text NOT NULL, data text NOT NULL)',
    'CREATE UNIQUE INDEX "catalogueCode" ON squarefoot.catalogue (lower(code))',
    // A second lock on the door: only the app's own login to the database can read them.
    ...['users', 'sessions', 'tries', 'settings', 'secrets', 'customers', 'jobs', 'documents', 'catalogue']
      .map((table) => `ALTER TABLE squarefoot.${table} ENABLE ROW LEVEL SECURITY`),
  ],
  [
    // Staff from before there were rights keep what they could do.
    `ALTER TABLE squarefoot.users ADD COLUMN rights text NOT NULL DEFAULT 'jobs,cutting,quotations,bills,cancelBills,products'`,
  ],
  [
    // Kept as they were made, like documents.
    `CREATE TABLE squarefoot.payments (
      seq bigint GENERATED ALWAYS AS IDENTITY,
      id text PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('received', 'returned')), number text NOT NULL UNIQUE,
      year text NOT NULL, sequence integer NOT NULL, date text NOT NULL,
      "jobId" text NOT NULL REFERENCES squarefoot.jobs(id), "jobNumber" text NOT NULL, "billNumber" text,
      "customerName" text NOT NULL, "customerPhone" text NOT NULL, amount bigint NOT NULL CHECK (amount > 0),
      method text NOT NULL, note text NOT NULL, company text NOT NULL, "createdBy" text NOT NULL, "createdAt" text NOT NULL,
      "cancelledAt" text, "cancelledBy" text, "cancelReason" text,
      UNIQUE (kind, year, sequence)
    )`,
    'CREATE INDEX "paymentsOfJob" ON squarefoot.payments ("jobId")',
    'ALTER TABLE squarefoot.payments ENABLE ROW LEVEL SECURITY',
  ],
  [
    // The number of sheets in stock is the sum of these.
    `CREATE TABLE squarefoot."stockMoves" (
      seq bigint GENERATED ALWAYS AS IDENTITY,
      id text PRIMARY KEY, kind text NOT NULL, "materialId" text NOT NULL, name text NOT NULL, sheets integer NOT NULL,
      "jobId" text REFERENCES squarefoot.jobs(id), "jobNumber" text, note text NOT NULL, "createdBy" text NOT NULL, "createdAt" text NOT NULL
    )`,
    // One that is gone stays here, so that marking a job as cut can be taken back.
    `CREATE TABLE squarefoot.offcuts (
      seq bigint GENERATED ALWAYS AS IDENTITY,
      id text PRIMARY KEY, "materialId" text NOT NULL, name text NOT NULL,
      length integer NOT NULL CHECK (length > 0), width integer NOT NULL CHECK (width > 0),
      "fromJobId" text REFERENCES squarefoot.jobs(id), "fromJobNumber" text, "createdBy" text NOT NULL, "createdAt" text NOT NULL,
      "goneAt" text, "goneBy" text, "usedByJobId" text REFERENCES squarefoot.jobs(id)
    )`,
    // Jobs that are marked as cut.
    `CREATE TABLE squarefoot.cuts (
      "jobId" text PRIMARY KEY REFERENCES squarefoot.jobs(id), at text NOT NULL, by text NOT NULL, version integer NOT NULL, data text NOT NULL
    )`,
    'ALTER TABLE squarefoot."stockMoves" ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE squarefoot.offcuts ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE squarefoot.cuts ENABLE ROW LEVEL SECURITY',
  ],
  // When its PDF was stored in Cloudflare R2
  ['ALTER TABLE squarefoot.documents ADD COLUMN "storedAt" text'],
  [
    // The last day that something daily was done, such as the backup in the bucket
    'CREATE TABLE squarefoot.chores (name text PRIMARY KEY, day text NOT NULL)',
    // Errors in the code. Nothing about customers or jobs. Neither table is in a backup.
    `CREATE TABLE squarefoot.errors (
      id text PRIMARY KEY, text text NOT NULL, place text NOT NULL, count integer NOT NULL, "firstAt" text NOT NULL, "lastAt" text NOT NULL, "toldAt" text NOT NULL
    )`,
    'ALTER TABLE squarefoot.chores ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE squarefoot.errors ENABLE ROW LEVEL SECURITY',
  ],
];

/** Any number, as long as every copy of the server uses the same. */
const LOCK = 'SELECT pg_advisory_xact_lock(7316)';

/**
 * For one transaction. If a copy of the server is cut off in the middle of its work, the database lets go
 * of what it held after a minute. Whoever waits for something held gives up after 20 seconds.
 */
const LIMITS = "SELECT set_config('idle_in_transaction_session_timeout', '60s', true), set_config('lock_timeout', '20s', true)";

/** Makes the tables, or brings them up to date. */
export async function migrate(db: Db): Promise<void> {
  await runMigrations(db);
  await makeExtraTables(db);
}

async function runMigrations(db: Db): Promise<void> {
  const doneIn = async (at: Db) => {
    const [found] = await at.query("SELECT to_regclass('squarefoot.migrations') IS NOT NULL AS exists");
    if (!found!.exists) return 0;
    const [last] = await at.query<{ done: number }>('SELECT coalesce(max(id), 0) AS done FROM squarefoot.migrations');
    return last!.done;
  };
  const done = await doneIn(db);
  if (done > MIGRATIONS.length) throw new Error('This database was made by a newer version of the app. Update the app first.');
  if (done === MIGRATIONS.length) return;
  await db.transaction(async (tx) => {
    // Another copy of the server may have done it while this one waited.
    const from = await doneIn(tx);
    if (from === 0) {
      await tx.query('CREATE SCHEMA IF NOT EXISTS squarefoot');
      await tx.query('CREATE TABLE IF NOT EXISTS squarefoot.migrations (id integer PRIMARY KEY)');
      await tx.query('ALTER TABLE squarefoot.migrations ENABLE ROW LEVEL SECURITY');
    }
    for (const [i, statements] of MIGRATIONS.slice(from).entries()) {
      for (const statement of statements) await tx.query(statement);
      await tx.query('INSERT INTO squarefoot.migrations (id) VALUES ($1)', [from + i + 1]);
    }
  });
}

type Params = (string | number | boolean | null)[];

/**
 * Supabase, or any other Postgres. One request at a time on each connection, as Supabase's pooler
 * can give the answer to one request to another if several are under way.
 */
export function connectPostgres(url: string): Db {
  const address = new URL(url);
  const isHere = ['localhost', '127.0.0.1'].includes(address.hostname);
  // Decided here, whatever the address says.
  address.searchParams.delete('sslmode');
  const pool = new pg.Pool({
    connectionString: address.href, max: 4, keepAlive: true, ssl: isHere ? false : { rejectUnauthorized: false },
    idleTimeoutMillis: 20_000, connectionTimeoutMillis: 15_000,
    // A connection that went silent is given up, and a new one is made.
    query_timeout: 60_000,
  });
  // One that breaks while nobody uses it is replaced the next time. Without this, it would stop the server.
  pool.on('error', (error) => console.error('A connection to the database was lost:', error.message));

  return {
    query: async <T>(text: string, params: Params = []) => (await pool.query(text, params)).rows as T[],
    transaction: async (work) => {
      const client = await pool.connect();
      // Lost while it waits between two requests. The next one fails and says so.
      const ignore = () => {};
      client.on('error', ignore);
      // Those that are asked for together wait for each other.
      let last: Promise<unknown> = Promise.resolve();
      const run = (text: string, params: Params = []) => {
        const next = last.then(() => client.query(text, params));
        last = next.catch(() => {});
        return next;
      };
      const tx: Db = {
        query: async <T>(text: string, params?: Params) => (await run(text, params)).rows as T[],
        transaction: (inner) => inner(tx),
        close: () => pool.end(),
      };
      let isBroken = false;
      try {
        await run('BEGIN');
        await run(LIMITS);
        await run(LOCK);
        const result = await work(tx);
        await run('COMMIT');
        return result;
      } catch (error) {
        // If it can't be taken back here, closing the connection does it.
        await run('ROLLBACK').catch(() => {
          isBroken = true;
        });
        throw error;
      } finally {
        client.off('error', ignore);
        client.release(isBroken);
      }
    },
    close: () => pool.end(),
  };
}

/** For tests, and for trying the app without Supabase. */
export function wrapPglite(pglite: PGlite): Db {
  const wrap = (on: Pick<PGlite | Transaction, 'query'>, transaction?: Db['transaction']): Db => {
    const db: Db = {
      query: async <T>(text: string, params: (string | number | boolean | null)[] = []) => (await on.query<T>(text, params)).rows,
      transaction: transaction ?? ((work) => work(db)),
      close: () => pglite.close(),
    };
    return db;
  };
  return wrap(pglite, async (work) => {
    let result!: Awaited<ReturnType<typeof work>>;
    await pglite.transaction(async (tx) => {
      result = await work(wrap(tx));
    });
    return result;
  });
}

const isRunning = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};

/** The database built into the app, in a folder. Only one program at a time can have it open. */
export async function openLocal(folder: string): Promise<Db> {
  mkdirSync(folder, { recursive: true });
  const lock = join(folder, 'in-use.txt');
  const other = existsSync(lock) ? Number(readFileSync(lock, 'utf8')) : 0;
  if (other && other !== process.pid && isRunning(other)) throw new Error('The app is running already. Close its window first, or stop it with Ctrl+C where it was started.');
  writeFileSync(lock, String(process.pid));
  const { PGlite } = await import('@electric-sql/pglite');
  const db = wrapPglite(await PGlite.create(join(folder, 'db')));
  return {
    ...db,
    close: async () => {
      await db.close();
      rmSync(lock, { force: true });
    },
  };
}

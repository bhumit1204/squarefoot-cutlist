import type { Db } from './db';

/**
 * For the Work screen, the activity list and WhatsApp. They aren't in MIGRATIONS on purpose: a version of the app
 * without these parts still opens the database, and leaves these tables alone.
 */
const TABLES = [
  `CREATE TABLE IF NOT EXISTS squarefoot."jobStages" (
    "jobId" text PRIMARY KEY REFERENCES squarefoot.jobs(id), stage text NOT NULL, "dueOn" text, note text NOT NULL, "updatedAt" text NOT NULL, "updatedBy" text NOT NULL
  )`,
  // `once` is filled in for what is only told once a day, such as changes to a job.
  `CREATE TABLE IF NOT EXISTS squarefoot.activity (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, at text NOT NULL, by text NOT NULL, text text NOT NULL, once text UNIQUE
  )`,
  // `toldAt` is filled in while it is low and the owner knows.
  `CREATE TABLE IF NOT EXISTS squarefoot."stockLevels" ("materialId" text PRIMARY KEY, "warnBelow" integer NOT NULL, "toldAt" text)`,
  'CREATE TABLE IF NOT EXISTS squarefoot."messageOptions" (id integer PRIMARY KEY CHECK (id = 1), data text NOT NULL)',
  // `waId` is WhatsApp's own number for it. `once` is filled in for what must never go out twice.
  `CREATE TABLE IF NOT EXISTS squarefoot.messages (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, id text NOT NULL UNIQUE, at text NOT NULL, kind text NOT NULL, name text NOT NULL, phone text NOT NULL,
    text text NOT NULL, "values" text NOT NULL, status text NOT NULL, error text, "waId" text, "jobId" text, "jobNumber" text, "documentId" text, by text NOT NULL, once text UNIQUE
  )`,
  'CREATE INDEX IF NOT EXISTS messages_wa ON squarefoot.messages ("waId")',
  'CREATE INDEX IF NOT EXISTS messages_job ON squarefoot.messages ("jobId")',
  'ALTER TABLE squarefoot."stockLevels" ENABLE ROW LEVEL SECURITY',
  'ALTER TABLE squarefoot."messageOptions" ENABLE ROW LEVEL SECURITY',
  'ALTER TABLE squarefoot.messages ENABLE ROW LEVEL SECURITY',
  'ALTER TABLE squarefoot."jobStages" ENABLE ROW LEVEL SECURITY',
  'ALTER TABLE squarefoot.activity ENABLE ROW LEVEL SECURITY',
];

/** All of them at once, so the newest table tells whether they are there. */
export async function makeExtraTables(db: Db): Promise<void> {
  const [found] = await db.query("SELECT to_regclass('squarefoot.messages') IS NOT NULL AS exists");
  if (found!.exists) return;
  await db.transaction(async (tx) => {
    for (const statement of TABLES) await tx.query(statement);
  });
}

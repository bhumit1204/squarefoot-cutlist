import type { Db } from './db';

/**
 * For the Work screen and the activity list. They aren't in MIGRATIONS on purpose: a version of the app
 * without these two parts still opens the database, and leaves these tables alone.
 */
const TABLES = [
  `CREATE TABLE IF NOT EXISTS squarefoot."jobStages" (
    "jobId" text PRIMARY KEY REFERENCES squarefoot.jobs(id), stage text NOT NULL, "dueOn" text, note text NOT NULL, "updatedAt" text NOT NULL, "updatedBy" text NOT NULL
  )`,
  // `once` is filled in for what is only told once a day, such as changes to a job.
  `CREATE TABLE IF NOT EXISTS squarefoot.activity (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, at text NOT NULL, by text NOT NULL, text text NOT NULL, once text UNIQUE
  )`,
  'ALTER TABLE squarefoot."jobStages" ENABLE ROW LEVEL SECURITY',
  'ALTER TABLE squarefoot.activity ENABLE ROW LEVEL SECURITY',
];

export async function makeExtraTables(db: Db): Promise<void> {
  const [found] = await db.query("SELECT to_regclass('squarefoot.activity') IS NOT NULL AS exists");
  if (found!.exists) return;
  await db.transaction(async (tx) => {
    for (const statement of TABLES) await tx.query(statement);
  });
}

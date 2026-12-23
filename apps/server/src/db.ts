import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** Each step runs once, in order. Only add to the end, so that existing databases can follow. */
const MIGRATIONS = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'staff')), active INTEGER NOT NULL DEFAULT 1,
    password TEXT NOT NULL, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
  ) STRICT;
  CREATE TABLE sessions (
    tokenHash TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id), expiresAt TEXT NOT NULL
  ) STRICT;
  -- One row. The settings, with the company details.
  CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL, data TEXT NOT NULL) STRICT;
  -- Random texts made on the first start.
  CREATE TABLE secrets (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
  INSERT INTO secrets VALUES ('rates', lower(hex(randomblob(16))));
  CREATE TABLE customers (id TEXT PRIMARY KEY, data TEXT NOT NULL, updatedAt TEXT NOT NULL) STRICT;
  CREATE TABLE jobs (
    id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, customerId TEXT, version INTEGER NOT NULL,
    data TEXT NOT NULL, products INTEGER NOT NULL, updatedAt TEXT NOT NULL, updatedBy TEXT NOT NULL
  ) STRICT;
  -- Kept as they were made. Only the three cancel columns are ever filled in later.
  CREATE TABLE documents (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('quotation', 'bill')), number TEXT NOT NULL,
    revision INTEGER NOT NULL, demo INTEGER NOT NULL, year TEXT NOT NULL, sequence INTEGER NOT NULL,
    date TEXT NOT NULL, jobId TEXT NOT NULL, jobNumber TEXT NOT NULL, customerName TEXT NOT NULL,
    customerPhone TEXT NOT NULL, total INTEGER NOT NULL, cost INTEGER NOT NULL, data TEXT NOT NULL,
    createdBy TEXT NOT NULL, createdAt TEXT NOT NULL,
    cancelledAt TEXT, cancelledBy TEXT, cancelReason TEXT,
    UNIQUE (kind, number, revision), UNIQUE (kind, demo, year, sequence, revision)
  ) STRICT;
  CREATE INDEX documentsOfJob ON documents (jobId, kind);
  CREATE TABLE catalogue (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE COLLATE NOCASE, data TEXT NOT NULL) STRICT;
  `,
];

export type Db = DatabaseSync;

/** @param file a path, or ':memory:' for tests */
export function openDb(file: string): Db {
  const db = new DatabaseSync(file);
  // Other computers can read while one writes, and a power cut can't damage the file.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  const { user_version: done } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  if (done > MIGRATIONS.length) throw new Error('This database was made by a newer version of the app. Update the app first.');
  MIGRATIONS.slice(done).forEach((sql, i) => {
    inTransaction(db, () => {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${done + i + 1}`);
    });
  });
  return db;
}

/** All of it is saved, or nothing. */
export function inTransaction<T>(db: Db, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const BACKUPS_KEPT = 30;

/** Copies the database, also while it is in use. */
export function copyDb(db: Db, file: string): void {
  db.prepare('VACUUM INTO ?').run(file);
}

/** One copy a day, keeping the last 30. */
export function backUp(db: Db, folder: string, date: string): void {
  mkdirSync(folder, { recursive: true });
  const ours = () => readdirSync(folder).filter((name) => /^squarefoot-\d{4}-\d\d-\d\d\.db$/.test(name)).sort();
  const name = `squarefoot-${date}.db`;
  if (!ours().includes(name)) copyDb(db, join(folder, name));
  for (const old of ours().slice(0, -BACKUPS_KEPT)) rmSync(join(folder, old));
}

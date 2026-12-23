import { createHash, randomUUID } from 'node:crypto';
import {
  fillOrder, fillSettings, hideRates, nextOrderNumber, ratesText, sampleCustomers, sampleOrder, sampleSettings,
  type CatalogueItem, type Customer, type JobSummary, type Order, type Role, type Settings, type User,
} from '@squarefoot/core';
import { inTransaction, type Db } from './db';
import { Problem } from './problem';

const isOwner = (user: User) => user.role === 'owner';
const parse = <T>(row: Record<string, unknown> | undefined) => (row ? (JSON.parse(row.data as string) as T) : undefined);
const now = () => new Date().toISOString();

/** Changes when a rate does. The secret keeps staff from finding the rates by trying. */
function ratesId(db: Db, settings: Settings): string {
  const { value } = db.prepare("SELECT value FROM secrets WHERE name = 'rates'").get() as { value: string };
  return createHash('sha256').update(value + ratesText(settings)).digest('hex').slice(0, 16);
}
/** The settings as this user may see them. */
export const settingsFor = (db: Db, user: User, settings: Settings) =>
  isOwner(user) ? settings : hideRates(settings, ratesId(db, settings));

function withoutRatesId(settings: Settings): Settings {
  const { ratesId: _, ...rest } = settings;
  return rest;
}

const text = (value: unknown, what: string, max = 200): string => {
  if (typeof value !== 'string' || value.length > max) throw new Problem(400, `${what} isn’t valid`);
  return value;
};
const id = (value: unknown) => {
  if (typeof value !== 'string' || !/^[0-9a-f-]{36}$/i.test(value)) throw new Problem(400, 'The id isn’t valid');
  return value;
};

// Users

const toUser = (row: Record<string, unknown>): User => ({
  id: row.id as string, name: row.name as string, username: row.username as string, role: row.role as Role,
  active: row.active === 1, createdAt: row.createdAt as string, updatedAt: row.updatedAt as string,
});

export const listUsers = (db: Db): User[] =>
  db.prepare('SELECT * FROM users ORDER BY active DESC, name COLLATE NOCASE').all().map(toUser);
export const hasUsers = (db: Db) => db.prepare('SELECT 1 FROM users LIMIT 1').get() !== undefined;

export function findUser(db: Db, by: { id: string } | { username: string }): (User & { password: string }) | null {
  const row = 'id' in by
    ? db.prepare('SELECT * FROM users WHERE id = ?').get(by.id)
    : db.prepare('SELECT * FROM users WHERE username = ?').get(by.username);
  return row ? { ...toUser(row), password: row.password as string } : null;
}

function checkName(name: unknown): string {
  const checked = text(name, 'The name', 60).trim();
  if (!checked) throw new Problem(400, 'Enter a name');
  return checked;
}

export function addUser(db: Db, input: { name: unknown; username: unknown; role: unknown }, password: string): User {
  const username = text(input.username, 'The login name', 30).trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    throw new Problem(400, 'A login name has 3 to 30 letters, digits, dots or dashes, without spaces');
  }
  if (input.role !== 'owner' && input.role !== 'staff') throw new Problem(400, 'Choose owner or staff');
  if (findUser(db, { username })) throw new Problem(400, 'Somebody already has this login name');
  const time = now();
  const user: User = {
    id: randomUUID(), name: checkName(input.name), username, role: input.role, active: true, createdAt: time, updatedAt: time,
  };
  db.prepare('INSERT INTO users (id, username, name, role, active, password, createdAt, updatedAt) VALUES (?, ?, ?, ?, 1, ?, ?, ?)')
    .run(user.id, username, user.name, user.role, password, time, time);
  return user;
}

/** Changes a user. A new password, or losing access, logs them out everywhere. */
export function changeUser(
  db: Db, userId: string, changes: { name?: unknown; role?: unknown; active?: unknown }, password?: string,
): User {
  return inTransaction(db, () => {
    const user = findUser(db, { id: userId });
    if (!user) throw new Problem(404, 'This user doesn’t exist');
    const name = changes.name === undefined ? user.name : checkName(changes.name);
    const role: Role = changes.role === undefined ? user.role : changes.role === 'owner' ? 'owner' : 'staff';
    const active = changes.active === undefined ? user.active : changes.active === true;
    db.prepare('UPDATE users SET name = ?, role = ?, active = ?, password = ?, updatedAt = ? WHERE id = ?')
      .run(name, role, active ? 1 : 0, password ?? user.password, now(), userId);
    if (!db.prepare("SELECT 1 FROM users WHERE role = 'owner' AND active = 1").get()) {
      throw new Problem(400, 'There must be at least one owner who can log in');
    }
    if (password || !active) db.prepare('DELETE FROM sessions WHERE userId = ?').run(userId);
    return toUser(db.prepare('SELECT * FROM users WHERE id = ?').get(userId)!);
  });
}

// Settings

export function readSettings(db: Db): { settings: Settings; version: number } {
  const row = db.prepare('SELECT version, data FROM settings WHERE id = 1').get();
  if (!row) return { settings: sampleSettings, version: 0 };
  return { settings: fillSettings(parse<Settings>(row)), version: row.version as number };
}

export function saveSettings(db: Db, input: Settings, version: number): number {
  if (!Array.isArray(input?.materials) || !input.rules || !input.company) throw new Problem(400, 'The settings aren’t complete');
  return inTransaction(db, () => {
    const { version: current } = readSettings(db);
    if (version !== current) throw new Problem(409, 'Setup was changed on another computer', 'changed');
    db.prepare('INSERT INTO settings (id, version, data) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET version = excluded.version, data = excluded.data')
      .run(current + 1, JSON.stringify(withoutRatesId(input)));
    return current + 1;
  });
}

// Customers

export const listCustomers = (db: Db): Customer[] =>
  db.prepare('SELECT data FROM customers ORDER BY updatedAt DESC').all().map((row) => parse<Customer>(row)!);

export function saveCustomer(db: Db, input: Customer): void {
  const customer: Customer = {
    id: id(input.id), createdAt: text(input.createdAt, 'The date'), updatedAt: text(input.updatedAt, 'The date'),
    name: text(input.name, 'The name'), phone: text(input.phone, 'The phone number'),
    address: text(input.address, 'The address', 1000), stateCode: text(input.stateCode, 'The state', 2),
    ...(input.gstin && { gstin: text(input.gstin, 'The GSTIN', 15) }),
  };
  db.prepare('INSERT INTO customers (id, data, updatedAt) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data, updatedAt = excluded.updatedAt')
    .run(customer.id, JSON.stringify(customer), customer.updatedAt);
}
export const deleteCustomer = (db: Db, customerId: string) => void db.prepare('DELETE FROM customers WHERE id = ?').run(customerId);

// Jobs

export const listJobs = (db: Db): JobSummary[] =>
  db.prepare(`
    SELECT jobs.id, number, products, jobs.updatedAt, updatedBy, coalesce(customers.data ->> 'name', '') AS customerName
    FROM jobs LEFT JOIN customers ON customers.id = jobs.customerId ORDER BY jobs.updatedAt DESC
  `).all() as unknown as JobSummary[];

/** With all rates. Use `jobFor` before sending it to someone. */
export function readJob(db: Db, jobId: string): { order: Order; version: number; updatedBy: string } | null {
  const row = db.prepare('SELECT data, version, updatedBy FROM jobs WHERE id = ?').get(jobId);
  return row ? { order: fillOrder(parse<Order>(row)!), version: row.version as number, updatedBy: row.updatedBy as string } : null;
}
export const orderFor = (db: Db, user: User, order: Order): Order => ({ ...order, settingsSnapshot: settingsFor(db, user, order.settingsSnapshot) });

/**
 * The order with the real rates. Staff send it without, so theirs come from the server: today's
 * if they brought the job up to date with Setup, and otherwise those it already had.
 */
export function withRates(db: Db, user: User, order: Order, stored: Order | undefined): Order {
  if (isOwner(user)) return { ...order, settingsSnapshot: withoutRatesId(order.settingsSnapshot) };
  const { settings } = readSettings(db);
  const isToday = !stored || order.settingsSnapshot.ratesId === ratesId(db, settings);
  const rates = isToday ? settings : stored.settingsSnapshot;
  const priceIn = <T extends { id: string }>(list: T[], itemId: string) => list.find((item) => item.id === itemId);
  const sent = withoutRatesId(order.settingsSnapshot);
  return {
    ...order,
    settingsSnapshot: {
      ...sent,
      materials: sent.materials.map((m) => ({ ...m, pricePerSheet: priceIn(rates.materials, m.id)?.pricePerSheet ?? 0 })),
      laminates: sent.laminates.map((l) => ({ ...l, pricePerSheet: priceIn(rates.laminates, l.id)?.pricePerSheet ?? 0 })),
      edgeBands: sent.edgeBands.map((b) => ({ ...b, pricePerMetre: priceIn(rates.edgeBands, b.id)?.pricePerMetre ?? 0 })),
      hardware: sent.hardware.map((h) => ({ ...h, price: priceIn(rates.hardware, h.id)?.price ?? 0 })),
      labour: rates.labour,
      margin: rates.margin,
      gst: rates.gst,
    },
  };
}

export function isOrder(order: Order | undefined): order is Order {
  return Array.isArray(order?.products) && Array.isArray(order.panels) && Array.isArray(order.extraHardware) &&
    typeof order.number === 'string' && Array.isArray(order.settingsSnapshot?.materials);
}

/** @param version the one it was opened with, or 0 for a new job */
export function saveJob(db: Db, user: User, input: Order, version: number): { version: number; number: string } {
  if (!isOrder(input)) throw new Problem(400, 'The job isn’t complete');
  return inTransaction(db, () => {
    const stored = readJob(db, id(input.id));
    if ((stored?.version ?? 0) !== version) {
      throw new Problem(409, stored ? `${stored.updatedBy} changed this job on another computer` : 'This job was deleted', 'changed');
    }
    const isTaken = (number: string) =>
      db.prepare('SELECT 1 FROM jobs WHERE number = ? AND id <> ?').get(number, input.id) !== undefined;
    let number = text(input.number, 'The job number', 40).trim();
    if (!number) throw new Problem(400, 'Enter a job number');
    if (isTaken(number)) {
      if (stored) throw new Problem(400, `There is already a job ${number}`, 'numberTaken');
      // Two people started a job at the same time.
      while (isTaken(number)) number = nextOrderNumber(number);
    }
    const order = { ...withRates(db, user, input, stored?.order), number };
    db.prepare(`
      INSERT INTO jobs (id, number, customerId, version, data, products, updatedAt, updatedBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET number = excluded.number, customerId = excluded.customerId, version = excluded.version,
        data = excluded.data, products = excluded.products, updatedAt = excluded.updatedAt, updatedBy = excluded.updatedBy
    `).run(order.id, number, order.customerId, version + 1, JSON.stringify(order), order.products.length, now(), user.name);
    return { version: version + 1, number };
  });
}

// Products list

export const listCatalogue = (db: Db): CatalogueItem[] =>
  db.prepare('SELECT data FROM catalogue ORDER BY code COLLATE NOCASE').all().map((row) => parse<CatalogueItem>(row)!);

export function saveCatalogueItem(db: Db, item: CatalogueItem): void {
  const code = text(item.code, 'The code', 24).trim();
  if (!/^[A-Za-z0-9./-]+$/.test(code)) throw new Problem(400, 'A code has only letters, digits, dots, dashes and slashes');
  if (!item.product?.type) throw new Problem(400, 'The product isn’t complete');
  if (db.prepare('SELECT 1 FROM catalogue WHERE code = ? AND id <> ?').get(code, id(item.id))) {
    throw new Problem(400, `Another product already has the code ${code}`);
  }
  db.prepare('INSERT INTO catalogue (id, code, data) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET code = excluded.code, data = excluded.data')
    .run(item.id, code, JSON.stringify({ ...item, code }));
}
export const deleteCatalogueItem = (db: Db, itemId: string) => void db.prepare('DELETE FROM catalogue WHERE id = ?').run(itemId);

// The first start

export interface ImportData {
  settings?: Settings;
  customers?: Customer[];
  jobs?: Order[];
}

/** Fills a new database with what was kept in a browser before, or else with the samples. */
export function fillDb(db: Db, owner: User, data: ImportData | undefined): void {
  saveSettings(db, fillSettings(data?.settings), 0);
  for (const customer of data?.customers ?? sampleCustomers) saveCustomer(db, customer);
  // Oldest first, so that the last one used comes first in the list.
  for (const job of (data?.jobs ?? [sampleOrder]).toReversed()) {
    if (isOrder(job)) saveJob(db, owner, fillOrder(job), 0);
  }
}

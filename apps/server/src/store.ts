import { createHash, randomInt, randomUUID } from 'node:crypto';
import {
  can, fillOrder, fillSettings, hideRates, nextOrderNumber, ratesText, sampleCustomers, sampleOrder, sampleSettings, RIGHTS,
  type CatalogueItem, type Customer, type JobSummary, type Order, type Right, type Role, type Settings, type User,
} from '@squarefoot/core';
import type { Db, Row } from './db';
import { Problem } from './problem';

const isOwner = (user: User) => user.role === 'owner';
const parse = <T>(row: Row | undefined) => (row ? (JSON.parse(row.data as string) as T) : undefined);
const now = () => new Date().toISOString();

/** Changes when a rate does. The secret keeps staff from finding the rates by trying. */
async function ratesId(db: Db, settings: Settings): Promise<string> {
  const [secret] = await db.query<{ value: string }>("SELECT value FROM squarefoot.secrets WHERE name = 'rates'");
  return createHash('sha256').update(secret!.value + ratesText(settings)).digest('hex').slice(0, 16);
}
/** The settings as this user may see them. */
export const settingsFor = async (db: Db, user: User, settings: Settings): Promise<Settings> =>
  isOwner(user) ? settings : hideRates(settings, await ratesId(db, settings));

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

/** Kept in small letters, like all login names, and shown in capitals. */
const USER_ID = /^sfi-\d{4}$/;
const showLogin = (username: string) => (USER_ID.test(username) ? username.toUpperCase() : username);

const toUser = (row: Row): User => ({
  id: row.id as string, name: row.name as string, username: showLogin(row.username as string), role: row.role as Role,
  rights: RIGHTS.filter((right) => row.role === 'owner' || (row.rights as string).split(',').includes(right)),
  active: row.active as boolean, createdAt: row.createdAt as string, updatedAt: row.updatedAt as string,
});

export const listUsers = async (db: Db): Promise<User[]> =>
  (await db.query('SELECT * FROM squarefoot.users ORDER BY active DESC, lower(name)')).map(toUser);
export const hasUsers = async (db: Db) => (await db.query('SELECT 1 FROM squarefoot.users LIMIT 1')).length > 0;

export async function findUser(db: Db, by: { id: string } | { username: string }): Promise<(User & { password: string }) | null> {
  const [row] = 'id' in by
    ? await db.query('SELECT * FROM squarefoot.users WHERE id = $1', [by.id])
    : await db.query('SELECT * FROM squarefoot.users WHERE username = $1', [by.username]);
  return row ? { ...toUser(row), password: row.password as string } : null;
}

function checkName(name: unknown): string {
  const checked = text(name, 'The name', 60).trim();
  if (!checked) throw new Problem(400, 'Enter a name');
  return checked;
}

function checkRights(rights: unknown): Right[] {
  const checked = RIGHTS.filter((right) => Array.isArray(rights) && rights.includes(right));
  if (checked.length === 0) throw new Problem(400, 'Tick at least one thing they can do');
  return checked;
}

function checkUsername(input: unknown): string {
  const username = text(input, 'The login name', 30).trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username) || USER_ID.test(username)) {
    throw new Problem(400, 'A login name has 3 to 30 letters, digits, dots or dashes, without spaces, and isn’t like a user ID');
  }
  return username;
}

/** Owners choose a login name. Staff get a user ID that nobody has. */
export async function addUser(
  db: Db, input: { name: unknown; username?: unknown; role: unknown; rights?: unknown }, password: string,
): Promise<User> {
  if (input.role !== 'owner' && input.role !== 'staff') throw new Problem(400, 'Choose owner or staff');
  const name = checkName(input.name);
  const rights = input.role === 'owner' ? [...RIGHTS] : checkRights(input.rights);
  const chosen = input.role === 'owner' ? checkUsername(input.username) : null;
  for (let tries = 0; tries < 100; tries++) {
    const [row] = await db.query(
      `INSERT INTO squarefoot.users (id, username, name, role, rights, password, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7) ON CONFLICT (username) DO NOTHING RETURNING *`,
      [randomUUID(), chosen ?? `sfi-${randomInt(1000, 10_000)}`, name, input.role, rights.join(','), password, now()],
    );
    if (row) return toUser(row);
    if (chosen) throw new Problem(400, 'Somebody already has this login name');
  }
  throw new Problem(400, 'No user ID is free');
}

/** Changes a user. A new password, or losing access, logs them out everywhere. */
export function changeUser(
  db: Db, userId: string, changes: { name?: unknown; role?: unknown; rights?: unknown; active?: unknown }, password?: string,
): Promise<User> {
  return db.transaction(async (tx) => {
    const user = await findUser(tx, { id: userId });
    if (!user) throw new Problem(404, 'This user doesn’t exist');
    const name = changes.name === undefined ? user.name : checkName(changes.name);
    const role: Role = changes.role === undefined ? user.role : changes.role === 'owner' ? 'owner' : 'staff';
    const rights = changes.rights === undefined || role === 'owner' ? user.rights : checkRights(changes.rights);
    const active = changes.active === undefined ? user.active : changes.active === true;
    const [row] = await tx.query(
      'UPDATE squarefoot.users SET name = $1, role = $2, active = $3, password = $4, "updatedAt" = $5, rights = $6 WHERE id = $7 RETURNING *',
      [name, role, active, password ?? user.password, now(), rights.join(','), userId],
    );
    const owners = await tx.query("SELECT 1 FROM squarefoot.users WHERE role = 'owner' AND active LIMIT 1");
    if (owners.length === 0) throw new Problem(400, 'There must be at least one owner who can log in');
    if (password || !active) await tx.query('DELETE FROM squarefoot.sessions WHERE "userId" = $1', [userId]);
    return toUser(row!);
  });
}

// Settings

export async function readSettings(db: Db): Promise<{ settings: Settings; version: number }> {
  const [row] = await db.query('SELECT version, data FROM squarefoot.settings WHERE id = 1');
  if (!row) return { settings: sampleSettings, version: 0 };
  return { settings: fillSettings(parse<Settings>(row)), version: row.version as number };
}

export async function saveSettings(db: Db, input: Settings, version: number): Promise<number> {
  if (!Array.isArray(input?.materials) || !input.rules || !input.company) throw new Problem(400, 'The settings aren’t complete');
  return db.transaction(async (tx) => {
    const { version: current } = await readSettings(tx);
    if (version !== current) throw new Problem(409, 'Setup was changed on another computer', 'changed');
    await tx.query(
      `INSERT INTO squarefoot.settings (id, version, data) VALUES (1, $1, $2)
       ON CONFLICT (id) DO UPDATE SET version = excluded.version, data = excluded.data`,
      [current + 1, JSON.stringify(withoutRatesId(input))],
    );
    return current + 1;
  });
}

// Customers

export const listCustomers = async (db: Db): Promise<Customer[]> =>
  (await db.query('SELECT data FROM squarefoot.customers ORDER BY "updatedAt" DESC')).map((row) => parse<Customer>(row)!);
/** Someone who only cuts sees whose job it is, and no more. */
export const customersFor = (user: User, customers: Customer[]): Customer[] =>
  can(user, 'jobs', 'quotations', 'bills', 'products') ? customers
    : customers.map(({ id, name, createdAt, updatedAt }) => ({ id, name, createdAt, updatedAt, phone: '', address: '', stateCode: '' }));
export const findCustomer = async (db: Db, customerId: string | null): Promise<Customer | undefined> =>
  parse<Customer>((await db.query('SELECT data FROM squarefoot.customers WHERE id = $1', [customerId]))[0]);

export async function saveCustomer(db: Db, input: Customer): Promise<void> {
  const customer: Customer = {
    id: id(input.id), createdAt: text(input.createdAt, 'The date'), updatedAt: text(input.updatedAt, 'The date'),
    name: text(input.name, 'The name'), phone: text(input.phone, 'The phone number'),
    address: text(input.address, 'The address', 1000), stateCode: text(input.stateCode, 'The state', 2),
    ...(input.gstin && { gstin: text(input.gstin, 'The GSTIN', 15) }),
  };
  await db.query(
    `INSERT INTO squarefoot.customers (id, data, "updatedAt") VALUES ($1, $2, $3)
     ON CONFLICT (id) DO UPDATE SET data = excluded.data, "updatedAt" = excluded."updatedAt"`,
    [customer.id, JSON.stringify(customer), customer.updatedAt],
  );
}
export const deleteCustomer = async (db: Db, customerId: string) =>
  void (await db.query('DELETE FROM squarefoot.customers WHERE id = $1', [customerId]));

// Jobs

export const listJobs = (db: Db): Promise<JobSummary[]> =>
  db.query<JobSummary>(`
    SELECT jobs.id, number, products, jobs."updatedAt", "updatedBy", coalesce(customers.data::json ->> 'name', '') AS "customerName"
    FROM squarefoot.jobs LEFT JOIN squarefoot.customers ON customers.id = jobs."customerId" ORDER BY jobs."updatedAt" DESC
  `);

/** With all rates. Use `orderFor` before sending it to someone. */
export async function readJob(db: Db, jobId: string): Promise<{ order: Order; version: number; updatedBy: string } | null> {
  const [row] = await db.query('SELECT data, version, "updatedBy" FROM squarefoot.jobs WHERE id = $1', [jobId]);
  return row ? { order: fillOrder(parse<Order>(row)!), version: row.version as number, updatedBy: row.updatedBy as string } : null;
}
/** Without the rates for staff, and without any price for someone who only cuts. */
export const orderFor = async (db: Db, user: User, order: Order): Promise<Order> => ({
  ...order,
  ...(!can(user, 'jobs', 'quotations', 'bills', 'products') && {
    products: order.products.map(({ sqftRate: _, fixedPrice: __, ...product }) => product),
  }),
  settingsSnapshot: await settingsFor(db, user, order.settingsSnapshot),
});

/** The stored job with only the changes that belong to the cut list. The rest stays, whatever was sent. */
export const withCutListOf = (stored: Order, sent: Order): Order => ({
  ...stored,
  panels: sent.panels, sizeAdjustments: sent.sizeAdjustments, updatedAt: sent.updatedAt,
  products: stored.products.map(({ panelEdits: _, ...product }) => {
    const panelEdits = sent.products.find((p) => p.id === product.id)?.panelEdits;
    return { ...product, ...(panelEdits && { panelEdits }) };
  }),
});

/**
 * The order with the real rates. Staff send it without, so theirs come from the server: today's
 * if they brought the job up to date with Setup, and otherwise those it already had.
 */
export async function withRates(db: Db, user: User, order: Order, stored: Order | undefined): Promise<Order> {
  if (isOwner(user)) return { ...order, settingsSnapshot: withoutRatesId(order.settingsSnapshot) };
  const { settings } = await readSettings(db);
  const isToday = !stored || order.settingsSnapshot.ratesId === (await ratesId(db, settings));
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
export async function saveJob(db: Db, user: User, input: Order, version: number): Promise<{ version: number; number: string }> {
  if (!isOrder(input)) throw new Problem(400, 'The job isn’t complete');
  return db.transaction(async (tx) => {
    const stored = await readJob(tx, id(input.id));
    const isWhole = can(user, 'jobs');
    if (!isWhole && !stored) throw new Problem(403, 'You don’t have the right to make jobs');
    if ((stored?.version ?? 0) !== version) {
      throw new Problem(409, stored ? `${stored.updatedBy} changed this job on another computer` : 'This job was deleted', 'changed');
    }
    const isTaken = async (number: string) =>
      (await tx.query('SELECT 1 FROM squarefoot.jobs WHERE number = $1 AND id <> $2', [number, input.id])).length > 0;
    const wanted = isWhole ? input : withCutListOf(stored!.order, input);
    let number = text(wanted.number, 'The job number', 40).trim();
    if (!number) throw new Problem(400, 'Enter a job number');
    if (await isTaken(number)) {
      if (stored) throw new Problem(400, `There is already a job ${number}`, 'numberTaken');
      // Two people started a job at the same time.
      while (await isTaken(number)) number = nextOrderNumber(number);
    }
    const order = { ...(isWhole ? await withRates(tx, user, input, stored?.order) : wanted), number };
    await tx.query(
      `INSERT INTO squarefoot.jobs (id, number, "customerId", version, data, products, "updatedAt", "updatedBy")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET number = excluded.number, "customerId" = excluded."customerId", version = excluded.version,
         data = excluded.data, products = excluded.products, "updatedAt" = excluded."updatedAt", "updatedBy" = excluded."updatedBy"`,
      [order.id, number, order.customerId ?? null, version + 1, JSON.stringify(order), order.products.length, now(), user.name],
    );
    return { version: version + 1, number };
  });
}

// Products list

export const listCatalogue = async (db: Db): Promise<CatalogueItem[]> =>
  (await db.query('SELECT data FROM squarefoot.catalogue ORDER BY lower(code)')).map((row) => parse<CatalogueItem>(row)!);

export async function saveCatalogueItem(db: Db, item: CatalogueItem): Promise<void> {
  const code = text(item.code, 'The code', 24).trim();
  if (!/^[A-Za-z0-9./-]+$/.test(code)) throw new Problem(400, 'A code has only letters, digits, dots, dashes and slashes');
  if (!item.product?.type) throw new Problem(400, 'The product isn’t complete');
  const itemId = id(item.id);
  await db.transaction(async (tx) => {
    const others = await tx.query('SELECT 1 FROM squarefoot.catalogue WHERE lower(code) = lower($1) AND id <> $2', [code, itemId]);
    if (others.length > 0) throw new Problem(400, `Another product already has the code ${code}`);
    await tx.query(
      'INSERT INTO squarefoot.catalogue (id, code, data) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET code = excluded.code, data = excluded.data',
      [itemId, code, JSON.stringify({ ...item, code })],
    );
  });
}
export const deleteCatalogueItem = async (db: Db, itemId: string) =>
  void (await db.query('DELETE FROM squarefoot.catalogue WHERE id = $1', [itemId]));

// The first start

export interface ImportData {
  settings?: Settings;
  customers?: Customer[];
  jobs?: Order[];
}

/** Fills a new database with what was kept in a browser before, or else with the samples. */
export async function fillDb(db: Db, owner: User, data: ImportData | undefined): Promise<void> {
  await saveSettings(db, fillSettings(data?.settings), 0);
  for (const customer of data?.customers ?? sampleCustomers) await saveCustomer(db, customer);
  // Oldest first, so that the last one used comes first in the list.
  for (const job of (data?.jobs ?? [sampleOrder]).toReversed()) {
    if (isOrder(job)) await saveJob(db, owner, fillOrder(job), 0);
  }
}

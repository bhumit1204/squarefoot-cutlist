import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  RIGHTS, sampleCustomers, sampleOrder, sampleSettings, saveProduct, type DocumentSummary, type JobSummary, type Order, type Right, type SavedDocument,
  type StartData, type User,
} from '@squarefoot/core';
import { DatabaseSync } from 'node:sqlite';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { createApp } from '../src/app';
import { backUpDaily, makeBackup, readBackup, restore } from '../src/backup';
import { connectPostgres, migrate, wrapPglite, type Db } from '../src/db';
import { issueDocument } from '../src/documents';
import { moveOldData } from '../src/oldData';

const PASSWORD = 'correct horse';
let db: Db;
let app: ReturnType<typeof createApp>;
let isLocal: boolean;

/** Someone at a browser, with their own cookie. */
function browser() {
  let cookie = '';
  return async <T = Record<string, unknown>>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const response = await app.request(path, {
      method, headers: { 'Content-Type': 'application/json', cookie, host: 'localhost', ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const set = response.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0]!;
    return { status: response.status, body: (await response.json()) as T, set };
  };
}
type Browser = ReturnType<typeof browser>;

async function withOwner(): Promise<Browser> {
  const owner = browser();
  expect((await owner('POST', '/api/setup', { name: 'Owner', username: 'owner', password: PASSWORD })).status).toBe(200);
  return owner;
}
async function withStaff(owner: Browser, rights: readonly Right[] = RIGHTS, name = 'Ravi'): Promise<Browser> {
  const { status, body } = await owner<User>('POST', '/api/users', { name, password: PASSWORD, role: 'staff', rights });
  expect(status).toBe(200);
  const staff = browser();
  expect((await staff('POST', '/api/login', { username: body.username, password: PASSWORD })).status).toBe(200);
  return staff;
}
const openJob = async (who: Browser, id = sampleOrder.id) => (await who<{ order: Order; version: number }>('GET', `/api/jobs/${id}`)).body;
const issue = (who: Browser, kind: string, version: number, jobId = sampleOrder.id) =>
  who<SavedDocument & { error?: string }>('POST', '/api/documents', { jobId, version, kind, pricing: 'cost' });
const newRecord = () => ({ id: crypto.randomUUID(), createdAt: '', updatedAt: '' });

/** Set TEST_DATABASE_URL to use a real Postgres. Its `squarefoot` schema is deleted, so never use one with data. */
beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL;
  db = url ? connectPostgres(url) : wrapPglite(await PGlite.create());
});
afterAll(() => db.close());
const startEmpty = async () => {
  await db.query('DROP SCHEMA IF EXISTS squarefoot CASCADE');
  await migrate(db);
};
beforeEach(async () => {
  await startEmpty();
  isLocal = true;
  app = createApp(db, { isLocal: () => isLocal, addressOf: () => 'test', secure: false });
});

test('nothing can be read without logging in', async () => {
  await withOwner();
  const stranger = browser();
  for (const path of ['/api/start', '/api/documents', '/api/users', '/api/backup', `/api/jobs/${sampleOrder.id}`]) {
    expect((await stranger('GET', path)).status, path).toBe(401);
  }
  expect((await stranger('PUT', '/api/settings', { settings: sampleSettings, version: 1 })).status).toBe(401);
});

test('only the server’s own computer can make the owner, and only once', async () => {
  const input = { name: 'X', username: 'xavier', password: PASSWORD };
  isLocal = false;
  expect((await browser()('POST', '/api/setup', input)).status).toBe(403);
  isLocal = true;
  await withOwner();
  expect((await browser()('POST', '/api/setup', input)).status).toBe(400);
});

test('logging in and out', async () => {
  const owner = await withOwner();
  const other = browser();
  expect((await other('POST', '/api/login', { username: 'owner', password: 'wrong password' })).status).toBe(401);
  const { set } = await other('POST', '/api/login', { username: 'OWNER', password: PASSWORD });
  expect(set).toMatch(/HttpOnly/);
  expect(set).toMatch(/SameSite=Strict/);
  expect((await other('GET', '/api/start')).status).toBe(200);
  await other('POST', '/api/logout', {});
  expect((await other('GET', '/api/start')).status).toBe(401);
  expect((await owner('GET', '/api/start')).status).toBe(200);
  // Neither the password nor the session itself is in the database.
  const kept = JSON.stringify([await db.query('SELECT * FROM squarefoot.users'), await db.query('SELECT * FROM squarefoot.sessions')]);
  expect(kept).not.toContain(PASSWORD);
});

test('guessing passwords is stopped', async () => {
  await withOwner();
  const guesser = browser();
  for (let i = 0; i < 8; i++) expect((await guesser('POST', '/api/login', { username: 'owner', password: `guess ${i}` })).status).toBe(401);
  expect((await guesser('POST', '/api/login', { username: 'owner', password: PASSWORD })).status).toBe(429);
});

test('another website cannot change anything', async () => {
  const owner = await withOwner();
  expect((await owner('POST', '/api/logout', {}, { origin: 'https://evil.example' })).status).toBe(403);
  expect((await owner('POST', '/api/logout', {}, { 'Content-Type': 'text/plain' })).status).toBe(400);
  expect((await owner('GET', '/api/start')).status).toBe(200);
});

test('staff never receive costs, and cannot change what is the owner’s', async () => {
  const owner = await withOwner();
  const staff = await withStaff(owner);
  const start = (await staff<StartData>('GET', '/api/start')).body;
  const { order, version } = await openJob(staff);
  const quotation = (await issue(staff, 'quotation', version)).body;
  const seen = JSON.stringify([start, order, quotation, (await staff('GET', '/api/documents')).body]);
  expect(seen).not.toMatch(/"(pricePerSheet|pricePerMetre|price|margin|cost)":[1-9]/);
  expect(seen).not.toMatch(/"labour":\{"mode":"perSqft","rate":[1-9]/);
  expect((await owner<SavedDocument>('GET', `/api/documents/${quotation.id}`)).body.cost).toBeGreaterThan(0);

  const user = (await owner<User[]>('GET', '/api/users')).body.find((u) => u.name === 'Ravi')!;
  for (const [method, path, body] of [
    ['PUT', '/api/settings', { settings: sampleSettings, version: 1 }], ['GET', '/api/users'], ['GET', '/api/backup'],
    ['POST', '/api/users', { name: 'A', username: 'abc', password: PASSWORD, role: 'owner' }],
    ['PATCH', `/api/users/${user.id}`, { role: 'owner' }], ['PUT', `/api/catalogue/${user.id}`, {}], ['DELETE', `/api/catalogue/${user.id}`],
  ] as const) expect((await staff(method, path, body)).status, `${method} ${path}`).toBe(403);
});

test('a job saved by staff keeps the real rates, and costs the same', async () => {
  const owner = await withOwner();
  const staff = await withStaff(owner);
  const { order, version } = await openJob(staff);
  // Staff can't bring rates of their own either.
  const cheap = { ...order.settingsSnapshot, margin: 1 };
  await staff('PUT', `/api/jobs/${order.id}`, { order: { ...order, settingsSnapshot: cheap }, version });
  const saved = await openJob(owner);
  expect(saved.version).toBe(version + 1);
  expect(saved.order.settingsSnapshot.margin).toBe(sampleSettings.margin);
  expect(saved.order.settingsSnapshot.materials).toEqual(sampleSettings.materials);
  // As the sample job has always been
  expect((await issue(staff, 'quotation', saved.version)).body.amounts.total).toBe(48_418_00);
});

test('after a price change, a job gets the new rates only when it is updated', async () => {
  const owner = await withOwner();
  const staff = await withStaff(owner);
  await owner('PUT', '/api/settings', { settings: { ...sampleSettings, margin: 3000 }, version: 1 });
  const { order } = await openJob(staff);
  await staff('PUT', `/api/jobs/${order.id}`, { order, version: 1 });
  expect((await openJob(owner)).order.settingsSnapshot.margin).toBe(2000);
  const { settings } = (await staff<StartData>('GET', '/api/start')).body;
  expect(settings.ratesId).not.toBe(order.settingsSnapshot.ratesId);
  await staff('PUT', `/api/jobs/${order.id}`, { order: { ...order, settingsSnapshot: settings }, version: 2 });
  expect((await openJob(owner)).order.settingsSnapshot.margin).toBe(3000);
});

test('two people cannot overwrite each other', async () => {
  const owner = await withOwner();
  const staff = await withStaff(owner);
  const [a, b] = [await openJob(owner), await openJob(staff)];
  expect((await owner('PUT', `/api/jobs/${a.order.id}`, a)).status).toBe(200);
  const late = await staff<{ error: string; code: string }>('PUT', `/api/jobs/${b.order.id}`, b);
  expect(late.status).toBe(409);
  expect(late.body.error).toMatch('Owner changed this job');
  expect((await owner('PUT', '/api/settings', { settings: sampleSettings, version: 0 })).status).toBe(409);
});

test('two new jobs with the same number both get one', async () => {
  const owner = await withOwner();
  const job = { ...sampleOrder, ...newRecord(), number: 'JOB-001' };
  const { body } = await owner('PUT', `/api/jobs/${job.id}`, { order: job, version: 0 });
  expect(body).toEqual({ version: 1, number: 'JOB-002' });
  // Renaming to a number in use is refused instead.
  const renamed = await owner('PUT', `/api/jobs/${job.id}`, { order: { ...job, number: 'JOB-001' }, version: 1 });
  expect(renamed.status).toBe(400);
  expect((await owner<StartData>('GET', '/api/start')).body.jobs.map((j: JobSummary) => j.number).sort()).toEqual(['JOB-001', 'JOB-002']);
});

test('a changed quotation is a new revision, an unchanged one is not', async () => {
  const owner = await withOwner();
  const first = (await issue(owner, 'quotation', 1)).body;
  expect(first.number).toMatch(/^DEMO-QTN\/\d\d-\d\d\/0001$/);
  expect((await issue(owner, 'quotation', 1)).body.id).toBe(first.id);
  const { order } = await openJob(owner);
  const wider = saveProduct(order, { ...order.products[0]!, width: 1500 }, newRecord);
  await owner('PUT', `/api/jobs/${order.id}`, { order: wider, version: 1 });
  const second = (await issue(owner, 'quotation', 2)).body;
  expect([second.number, second.revision]).toEqual([first.number, 2]);
  // The first one is still as it was.
  expect((await owner<SavedDocument>('GET', `/api/documents/${first.id}`)).body).toEqual(first);
});

test('bills are locked, numbered without gaps, and can be cancelled', async () => {
  const owner = await withOwner();
  const bill = (await issue(owner, 'bill', 1)).body;
  expect(bill.number).toMatch(/^DEMO-SFI\/\d\d-\d\d\/0001$/);
  const again = await issue(owner, 'bill', 1);
  expect(again.status).toBe(400);
  expect(again.body.error).toMatch('already has bill');

  // Changing the job, the customer and the company leaves the bill alone.
  const { order } = await openJob(owner);
  await owner('PUT', `/api/jobs/${order.id}`, { order: { ...order, products: [] , panels: [] }, version: 1 });
  await owner('PUT', `/api/customers/${sampleCustomers[0]!.id}`, { ...sampleCustomers[0]!, name: 'Someone else' });
  await owner('PUT', '/api/settings', { settings: { ...sampleSettings, company: { ...sampleSettings.company, address: 'New' } }, version: 1 });
  expect((await owner<SavedDocument>('GET', `/api/documents/${bill.id}`)).body).toEqual(bill);

  expect((await owner('POST', `/api/documents/${bill.id}/cancel`, { reason: ' ' })).status).toBe(400);
  const cancelled = (await owner<SavedDocument>('POST', `/api/documents/${bill.id}/cancel`, { reason: 'Wrong size' })).body;
  expect(cancelled.cancelled).toMatchObject({ by: 'Owner', reason: 'Wrong size' });
  await owner('PUT', `/api/jobs/${order.id}`, { order, version: 2 });
  expect((await issue(owner, 'bill', 3)).body.number).toMatch(/0002$/);
  expect((await owner<DocumentSummary[]>('GET', '/api/documents')).body).toHaveLength(2);
});

test('real bills need a complete company, and start a series of their own', async () => {
  const owner = await withOwner();
  await issue(owner, 'bill', 1);
  const user = (await owner<User[]>('GET', '/api/users')).body[0]!;
  const save = (company: object, version: number) =>
    owner('PUT', '/api/settings', { settings: { ...sampleSettings, company: { ...sampleSettings.company, demo: false, ...company } }, version });
  await save({}, 1);
  expect((await issue(owner, 'bill', 1)).body.error).toMatch('GSTIN');
  await save({ address: '1 Main Road', gstin: '27AAPFU0939F1ZV', hsn: '9403', billStart: { year: '26-27', number: 57 } }, 2);
  // By the date in India
  const make = (at: string) => issueDocument(db, user, { jobId: sampleOrder.id, version: 1, kind: 'bill', pricing: 'cost' }, new Date(at));
  const bill = await make('2027-03-31T18:00:00Z');
  expect([bill.number, bill.date, bill.demo]).toEqual(['SFI/26-27/0057', '2027-03-31', false]);
  await owner('POST', `/api/documents/${bill.id}/cancel`, { reason: 'Test' });
  expect((await make('2027-03-31T18:29:00Z')).number).toBe('SFI/26-27/0058');
  await db.query(`UPDATE squarefoot.documents SET "cancelledAt" = 'x', "cancelledBy" = '', "cancelReason" = ''`);
  expect((await make('2027-03-31T18:31:00Z')).number).toBe('SFI/27-28/0001');
});

test('the last owner cannot be removed, and someone who left is logged out', async () => {
  const owner = await withOwner();
  const staff = await withStaff(owner);
  const users = (await owner<User[]>('GET', '/api/users')).body;
  const [me, ravi] = [users.find((u) => u.role === 'owner')!, users.find((u) => u.role === 'staff')!];
  expect((await owner('PATCH', `/api/users/${me.id}`, { role: 'staff' })).status).toBe(400);
  expect((await owner('PATCH', `/api/users/${me.id}`, { active: false })).status).toBe(400);
  expect((await owner('GET', '/api/users')).status).toBe(200);
  await owner('PATCH', `/api/users/${ravi.id}`, { active: false });
  expect((await staff('GET', '/api/start')).status).toBe(401);
  expect((await staff('POST', '/api/login', { username: 'ravi', password: PASSWORD })).status).toBe(401);
});

test('the jobs of a browser come along at the first start', async () => {
  const owner = browser();
  const customer = { ...sampleCustomers[1]!, name: 'Mine' };
  const jobs = [{ ...sampleOrder, number: 'A-7', customerId: customer.id }, { ...sampleOrder, ...newRecord(), number: 'A-6' }];
  await owner('POST', '/api/setup', {
    name: 'Owner', username: 'owner', password: PASSWORD, data: { settings: { ...sampleSettings, margin: 1500 }, customers: [customer], jobs },
  });
  const start = (await owner<StartData>('GET', '/api/start')).body;
  expect(start.settings.margin).toBe(1500);
  expect(start.jobs.map((j) => j.number).sort()).toEqual(['A-6', 'A-7']);
  expect(start.jobs.find((j) => j.number === 'A-7')!.customerName).toBe('Mine');
});

test('many bills at the same moment each get their own number', async () => {
  const owner = await withOwner();
  const jobs = Array.from({ length: 6 }, (_, i) => ({ ...sampleOrder, ...newRecord(), number: `M-${i}` }));
  await Promise.all(jobs.map((job) => owner('PUT', `/api/jobs/${job.id}`, { order: job, version: 0 })));
  const bills = await Promise.all(jobs.map((job) => issue(owner, 'bill', 1, job.id)));
  expect(bills.map((b) => b.body.number.slice(-4)).sort()).toEqual(['0001', '0002', '0003', '0004', '0005', '0006']);
  // Two clicks for one job make one bill.
  const { body } = await owner('PUT', `/api/jobs/${jobs[0]!.id}`, { order: jobs[0], version: 1 });
  const id = sampleOrder.id;
  expect(body.version).toBe(2);
  const twice = await Promise.all([issue(owner, 'bill', 1, id), issue(owner, 'bill', 1, id)]);
  expect(twice.map((b) => b.status).sort()).toEqual([200, 400]);
});

test('a job saved by two people at the same moment is saved once', async () => {
  const owner = await withOwner();
  const job = await openJob(owner);
  const saves = await Promise.all([1, 2, 3].map(() => owner('PUT', `/api/jobs/${job.order.id}`, job)));
  expect(saves.map((s) => s.status).sort()).toEqual([200, 409, 409]);
});

test('on the internet, the login only goes over HTTPS', async () => {
  app = createApp(db, { isLocal: () => true, addressOf: () => 'test', secure: true });
  const { set } = await browser()('POST', '/api/setup', { name: 'Owner', username: 'owner', password: PASSWORD });
  expect(set).toMatch(/; Secure/);
});

test('a backup can be put in a new database, and not in one that is used', async () => {
  const owner = await withOwner();
  await withStaff(owner);
  const bill = (await issue(owner, 'bill', 1)).body;
  const before = (await owner<StartData>('GET', '/api/start')).body;
  const response = await app.request('/api/backup', { headers: { cookie: '' } });
  expect(response.status).toBe(401);
  const file = await makeBackup(db);
  await expect(restore(db, readBackup(file))).rejects.toThrow('already in use');
  expect(() => readBackup(file.subarray(0, file.length - 200))).toThrow('complete backup');

  await startEmpty();
  await restore(db, readBackup(file));
  const again = browser();
  expect((await again('POST', '/api/login', { username: 'owner', password: PASSWORD })).status).toBe(200);
  expect((await again<StartData>('GET', '/api/start')).body).toEqual(before);
  expect((await again<SavedDocument>('GET', `/api/documents/${bill.id}`)).body).toEqual(bill);
  await again('POST', `/api/documents/${bill.id}/cancel`, { reason: 'Test' });
  expect((await issue(again, 'bill', 1)).body.number).toMatch(/0002$/);
});

test('what was kept in SQLite is moved once', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'squarefoot-'));
  try {
    const old = new DatabaseSync(join(folder, 'squarefoot.db'));
    old.exec(`
      CREATE TABLE users (id TEXT, username TEXT, name TEXT, role TEXT, active INTEGER, password TEXT, createdAt TEXT, updatedAt TEXT);
      CREATE TABLE settings (id INTEGER, version INTEGER, data TEXT);
      CREATE TABLE secrets (name TEXT, value TEXT);
      CREATE TABLE customers (id TEXT, data TEXT, updatedAt TEXT);
      CREATE TABLE jobs (id TEXT, number TEXT, customerId TEXT, version INTEGER, data TEXT, products INTEGER, updatedAt TEXT, updatedBy TEXT);
      CREATE TABLE documents (id TEXT, kind TEXT, number TEXT, revision INTEGER, demo INTEGER, year TEXT, sequence INTEGER, date TEXT,
        jobId TEXT, jobNumber TEXT, customerName TEXT, customerPhone TEXT, total INTEGER, cost INTEGER, data TEXT, createdBy TEXT,
        createdAt TEXT, cancelledAt TEXT, cancelledBy TEXT, cancelReason TEXT);
      CREATE TABLE catalogue (id TEXT, code TEXT, data TEXT);
      INSERT INTO users VALUES ('u1', 'asha', 'Asha', 'owner', 1, 'x:y', '', ''), ('u2', 'ravi', 'Ravi', 'staff', 0, 'x:y', '', '');
      INSERT INTO secrets VALUES ('rates', 'abc');
      INSERT INTO documents VALUES ('d1', 'bill', 'DEMO-SFI/26-27/0001', 1, 1, '26-27', 1, '2026-12-24', 'j', 'JOB-1', 'A', '', 4841800, 1,
        '{}', 'Asha', '', NULL, NULL, NULL);
    `);
    old.close();
    expect(await moveOldData(db, folder)).toBe(true);
    expect(await db.query('SELECT username, active FROM squarefoot.users ORDER BY username'))
      .toEqual([{ username: 'asha', active: true }, { username: 'ravi', active: false }]);
    expect(await db.query('SELECT number, demo FROM squarefoot.documents')).toEqual([{ number: 'DEMO-SFI/26-27/0001', demo: true }]);
    expect(readdirSync(folder)).toEqual(['squarefoot-old.db']);
    expect(await moveOldData(db, folder)).toBe(false);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('staff get a user ID of their own, which only the owner can make', async () => {
  const owner = await withOwner();
  const add = (who: Browser, body: object) => who<User>('POST', '/api/users', { name: 'Ravi', role: 'staff', password: PASSWORD, ...body });
  const { body: user } = await add(owner, { rights: ['jobs'] });
  expect(user.username).toMatch(/^SFI-\d{4}$/);
  expect(user.rights).toEqual(['jobs']);
  const { body: other } = await add(owner, { rights: ['jobs', 'everything'] });
  expect(other.username).not.toBe(user.username);
  expect(other.rights).toEqual(['jobs']);
  expect((await add(owner, { rights: [] })).status).toBe(400);
  // Nobody can choose something that looks like a user ID.
  expect((await add(owner, { role: 'owner', username: 'SFI-1234' })).status).toBe(400);

  const staff = browser();
  expect((await staff('POST', '/api/login', { username: 'Ravi', password: PASSWORD })).status).toBe(401);
  expect((await staff('POST', '/api/login', { username: user.username.toLowerCase(), password: PASSWORD })).status).toBe(200);
  expect((await add(staff, { rights: ['jobs'] })).status).toBe(403);
  // Nor can they give themselves rights.
  expect((await staff('PATCH', `/api/users/${user.id}`, { rights: RIGHTS })).status).toBe(403);
});

test('each right opens only its own part', async () => {
  const owner = await withOwner();
  const customer = sampleCustomers[0]!;
  const quotation = (await issue(owner, 'quotation', 1)).body;
  const bill = (await issue(owner, 'bill', 1)).body;
  const job = await openJob(owner);
  const price = { order: job.order, perMaterial: [], pricing: 'cost', stateCode: '27' };
  // An old version, or a bill that exists, is refused later than a missing right.
  const parts: [string, string, unknown, Right[]][] = [
    ['GET', `/api/jobs/${sampleOrder.id}`, undefined, ['jobs', 'cutting', 'quotations', 'bills', 'products']],
    ['PUT', `/api/jobs/${sampleOrder.id}`, { ...job, version: 99 }, ['jobs', 'cutting']],
    ['PUT', `/api/customers/${customer.id}`, customer, ['jobs', 'bills']],
    ['DELETE', `/api/customers/${crypto.randomUUID()}`, undefined, ['jobs']],
    ['POST', '/api/price', price, ['quotations', 'bills']],
    ['GET', `/api/documents/${quotation.id}`, undefined, ['quotations']],
    ['GET', `/api/documents/${bill.id}`, undefined, ['bills', 'cancelBills']],
    ['POST', '/api/documents', { jobId: sampleOrder.id, version: 99, kind: 'quotation', pricing: 'cost' }, ['quotations']],
    ['POST', '/api/documents', { jobId: sampleOrder.id, version: 99, kind: 'bill', pricing: 'cost' }, ['bills']],
    ['POST', `/api/documents/${bill.id}/cancel`, { reason: '' }, ['cancelBills']],
    ['PUT', '/api/settings', { settings: sampleSettings, version: 1 }, []],
    ['PUT', `/api/catalogue/${crypto.randomUUID()}`, {}, []],
    ['GET', '/api/backup', undefined, []],
  ];
  for (const right of RIGHTS) {
    const staff = await withStaff(owner, [right], right);
    for (const [method, path, body, allowed] of parts) {
      const { status } = await staff(method, path, body);
      expect(status === 403, `${right}: ${method} ${path}`).toBe(!allowed.includes(right));
    }
    const kinds = (await staff<DocumentSummary[]>('GET', '/api/documents')).body.map((d) => d.kind);
    expect(kinds, right).toEqual({ quotations: ['quotation'], bills: ['bill'], cancelBills: ['bill'] }[right as string] ?? []);
  }
});

test('someone who only cuts changes the cut list and nothing else, and sees no prices', async () => {
  const owner = await withOwner();
  const { order: original } = await openJob(owner);
  const [first, ...rest] = original.products;
  const priced = { ...original, products: [{ ...first!, fixedPrice: 5_000_000 }, ...rest] };
  await owner('PUT', `/api/jobs/${original.id}`, { order: priced, version: 1 });

  const cutter = await withStaff(owner, ['cutting']);
  const start = (await cutter<StartData>('GET', '/api/start')).body;
  const { order, version } = await openJob(cutter);
  expect(start.customers.find((c) => c.id === order.customerId)).toMatchObject({ name: sampleCustomers[0]!.name, phone: '', address: '' });
  expect(start.catalogue).toEqual([]);
  expect(JSON.stringify(order)).not.toContain('fixedPrice');

  const changed = {
    ...order, number: 'HACKED', customerId: null, products: order.products.map((p) => ({ ...p, width: 1 })),
    sizeAdjustments: [{ materialId: order.panels[0]!.materialId, length: 2, width: 0 }],
  };
  expect((await cutter('PUT', `/api/jobs/${order.id}`, { order: changed, version })).status).toBe(200);
  const { order: after } = await openJob(owner);
  expect(after.sizeAdjustments).toEqual(changed.sizeAdjustments);
  expect({ ...after, sizeAdjustments: [], updatedAt: '' }).toEqual({ ...priced, sizeAdjustments: [], updatedAt: '' });
  const job = { ...sampleOrder, ...newRecord() };
  expect((await cutter('PUT', `/api/jobs/${job.id}`, { order: job, version: 0 })).status).toBe(403);
});

test('a right that is taken away stops working at once', async () => {
  const owner = await withOwner();
  const staff = await withStaff(owner, ['quotations', 'bills']);
  const user = (await owner<User[]>('GET', '/api/users')).body.find((u) => u.name === 'Ravi')!;
  expect((await issue(staff, 'bill', 1)).status).toBe(200);
  await owner('PATCH', `/api/users/${user.id}`, { rights: ['quotations'] });
  expect((await issue(staff, 'bill', 1)).status).toBe(403);
  expect((await staff<StartData>('GET', '/api/start')).body.user.rights).toEqual(['quotations']);
});

test('staff from before there were rights keep what they could do', async () => {
  const owner = await withOwner();
  await withStaff(owner, ['jobs']);
  const tables = readBackup(await makeBackup(db));
  await startEmpty();
  await restore(db, { ...tables, users: tables.users!.map(({ rights: _, ...user }) => user) });
  const again = browser();
  await again('POST', '/api/login', { username: 'owner', password: PASSWORD });
  expect((await again<User[]>('GET', '/api/users')).body.map((u) => u.rights)).toEqual([[...RIGHTS], [...RIGHTS]]);
});

test('a database from before there were rights is brought up to date', async () => {
  const owner = await withOwner();
  await withStaff(owner, ['jobs']);
  await db.query('ALTER TABLE squarefoot.users DROP COLUMN rights');
  await db.query('DELETE FROM squarefoot.migrations WHERE id = 2');
  await migrate(db);
  expect((await owner<User[]>('GET', '/api/users')).body.map((u) => u.rights)).toEqual([[...RIGHTS], [...RIGHTS]]);
});

test('one backup a day, and the last 30 are kept', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'squarefoot-'));
  try {
    for (let day = 1; day <= 31; day++) await backUpDaily(db, folder, `2027-01-${String(day).padStart(2, '0')}`);
    await backUpDaily(db, folder, '2027-01-31');
    const names = readdirSync(folder).sort();
    expect([names.length, names[0]]).toEqual([30, 'squarefoot-2027-01-02.json.gz']);
    expect(readBackup(readFileSync(join(folder, names[29]!))).users).toEqual([]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

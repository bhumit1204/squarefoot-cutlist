import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  sampleCustomers, sampleOrder, sampleSettings, saveProduct, type DocumentSummary, type JobSummary, type Order, type SavedDocument,
  type StartData, type User,
} from '@squarefoot/core';
import { beforeEach, expect, test } from 'vitest';
import { createApp } from '../src/app';
import { backUp, openDb, type Db } from '../src/db';
import { issueDocument } from '../src/documents';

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
async function withStaff(owner: Browser): Promise<Browser> {
  expect((await owner('POST', '/api/users', { name: 'Ravi', username: 'ravi', password: PASSWORD, role: 'staff' })).status).toBe(200);
  const staff = browser();
  expect((await staff('POST', '/api/login', { username: 'Ravi', password: PASSWORD })).status).toBe(200);
  return staff;
}
const openJob = async (who: Browser, id = sampleOrder.id) => (await who<{ order: Order; version: number }>('GET', `/api/jobs/${id}`)).body;
const issue = (who: Browser, kind: string, version: number, jobId = sampleOrder.id) =>
  who<SavedDocument & { error?: string }>('POST', '/api/documents', { jobId, version, kind, pricing: 'cost' });
const newRecord = () => ({ id: crypto.randomUUID(), createdAt: '', updatedAt: '' });

beforeEach(() => {
  db = openDb(':memory:');
  isLocal = true;
  app = createApp(db, { isLocal: () => isLocal, addressOf: () => 'test' });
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
  const kept = JSON.stringify([db.prepare('SELECT * FROM users').all(), db.prepare('SELECT * FROM sessions').all()]);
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

  const user = (await owner<User[]>('GET', '/api/users')).body.find((u) => u.username === 'ravi')!;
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
  const bill = make('2027-03-31T18:00:00Z');
  expect([bill.number, bill.date, bill.demo]).toEqual(['SFI/26-27/0057', '2027-03-31', false]);
  await owner('POST', `/api/documents/${bill.id}/cancel`, { reason: 'Test' });
  expect(make('2027-03-31T18:29:00Z').number).toBe('SFI/26-27/0058');
  db.exec("UPDATE documents SET cancelledAt = 'x', cancelledBy = '', cancelReason = ''");
  expect(make('2027-03-31T18:31:00Z').number).toBe('SFI/27-28/0001');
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

test('one backup a day, and the last 30 are kept', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'squarefoot-'));
  try {
    for (let day = 1; day <= 31; day++) backUp(db, folder, `2027-01-${String(day).padStart(2, '0')}`);
    backUp(db, folder, '2027-01-31');
    const names = readdirSync(folder).sort();
    expect([names.length, names[0]]).toEqual([30, 'squarefoot-2027-01-02.db']);
    expect(openDb(join(folder, names[29]!)).prepare('SELECT count(*) AS n FROM users').get()).toMatchObject({ n: 0 });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

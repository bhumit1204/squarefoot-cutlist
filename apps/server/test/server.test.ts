import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  RIGHTS, saveProduct, startSettings, type DocumentSummary, type JobSummary, type Order, optimize, orderToCut, type JobCut, type Payment, type Report, type Right, type SavedDocument, type SavedPayment, type Stock,
  STAGE_UPDATES, whatsAppNumber, type ActivityEntry, type MessageOptions, type MessagesInfo, type SentMessage, type StartData, type User, type WorkJob,
} from '@squarefoot/core';
import { sampleCustomers, sampleOrder, sampleSettings } from '@squarefoot/core/samples';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { createApp } from '../src/app';
import { openFiles } from '../src/files';
import { backUpDaily, makeBackup, readBackup, restore } from '../src/backup';
import { connectPostgres, migrate, wrapPglite, type Db } from '../src/db';
import { issueDocument } from '../src/documents';
import { describe, openNotify } from '../src/errorReports';
import { backUpOnline } from '../src/onlineBackup';
import { listUsers, saveCustomer, saveJob, saveSettings } from '../src/store';
import { openWhatsApp } from '../src/whatsapp';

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
    return { status: response.status, body: (response.headers.get('content-type')?.includes('json') ? await response.json() : null) as T, set };
  };
}
type Browser = ReturnType<typeof browser>;

async function withOwner(): Promise<Browser> {
  const owner = browser();
  expect((await owner('POST', '/api/setup', { name: 'Owner', username: 'owner', password: PASSWORD })).status).toBe(200);
  // Something to work with
  await db.query('DELETE FROM squarefoot.settings');
  await saveSettings(db, sampleSettings, 0);
  for (const customer of sampleCustomers) await saveCustomer(db, customer);
  await saveJob(db, (await listUsers(db))[0]!, sampleOrder, 0);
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
  expect(first.number).toMatch(/^QTN\/\d\d-\d\d\/0001$/);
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
  expect(bill.number).toMatch(/^SFI\/\d\d-\d\d\/0001$/);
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

test('bills need a complete company, and go on from its last number until April', async () => {
  const owner = await withOwner();
  const user = (await owner<User[]>('GET', '/api/users')).body[0]!;
  const save = (company: object, version: number) =>
    owner('PUT', '/api/settings', { settings: { ...sampleSettings, company: { ...sampleSettings.company, ...company } }, version });
  await save({ gstin: '' }, 1);
  expect((await issue(owner, 'bill', 1)).body.error).toMatch('GSTIN');
  await save({ billStart: { year: '26-27', number: 57 } }, 2);
  // By the date in India
  const make = (at: string) => issueDocument(db, user, { jobId: sampleOrder.id, version: 1, kind: 'bill', pricing: 'cost' }, new Date(at));
  // One from the time of the demo doesn't count.
  const trial = await make('2027-03-31T17:00:00Z');
  await db.query(`UPDATE squarefoot.documents SET demo = true, number = 'DEMO-SFI/26-27/0057'`);
  expect(trial.number).toBe('SFI/26-27/0057');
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

test('a new business starts empty, and cannot quote or bill before Setup is done', async () => {
  const owner = browser();
  await owner('POST', '/api/setup', { name: 'Owner', username: 'owner', password: PASSWORD });
  const start = (await owner<StartData>('GET', '/api/start')).body;
  expect([start.customers, start.jobs, start.catalogue]).toEqual([[], [], []]);
  expect(start.settings).toEqual(startSettings);

  const customer = sampleCustomers[0]!;
  await owner('PUT', `/api/customers/${customer.id}`, customer);
  await owner('PUT', `/api/jobs/${sampleOrder.id}`, { order: { ...sampleOrder, settingsSnapshot: { ...sampleSettings, margin: 0, materials: sampleSettings.materials.map((m) => ({ ...m, pricePerSheet: 0 })) } }, version: 0 });
  expect((await issue(owner, 'quotation', 1)).body.error).toMatch('enter a price in Setup for');
  expect((await issue(owner, 'bill', 1)).body.error).toMatch('GSTIN');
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
    ['GET', `/api/documents/${bill.id}`, undefined, ['bills', 'cancelBills', 'payments']],
    ['GET', `/api/jobs/${sampleOrder.id}/paid`, undefined, ['bills', 'payments']],
    ['GET', '/api/payments', undefined, ['payments']],
    ['POST', '/api/payments', {}, ['payments']],
    ['POST', '/api/payments/x/cancel', { reason: 'x' }, []],
    ['GET', '/api/stock', undefined, ['stock', 'cutting']],
    ['GET', '/api/stock/moves', undefined, ['stock']],
    ['POST', '/api/stock/moves', {}, ['stock']],
    ['POST', '/api/stock/offcuts', {}, ['stock']],
    ['DELETE', '/api/stock/offcuts/x', undefined, ['stock']],
    ['GET', `/api/jobs/${sampleOrder.id}/cut`, undefined, ['cutting']],
    ['POST', `/api/jobs/${sampleOrder.id}/cut`, { version: 99 }, ['cutting']],
    ['DELETE', `/api/jobs/${sampleOrder.id}/cut`, undefined, ['cutting']],
    ['POST', '/api/documents', { jobId: sampleOrder.id, version: 99, kind: 'quotation', pricing: 'cost' }, ['quotations']],
    ['POST', '/api/documents', { jobId: sampleOrder.id, version: 99, kind: 'bill', pricing: 'cost' }, ['bills']],
    ['POST', `/api/documents/${bill.id}/cancel`, { reason: '' }, ['cancelBills']],
    ['PUT', '/api/settings', { settings: sampleSettings, version: 1 }, []],
    ['PUT', `/api/catalogue/${crypto.randomUUID()}`, {}, []],
    ['GET', '/api/backup', undefined, []],
    ['GET', '/api/reports?from=2026-01-01&to=2026-12-31', undefined, []],
    ['GET', '/api/files', undefined, []],
    ['POST', '/api/files', {}, []],
    ['POST', '/api/files/backup', {}, []],
    ['GET', '/api/care', undefined, []],
    ['POST', '/api/care/test', {}, []],
    ['DELETE', '/api/care/errors', undefined, []],
    ['GET', `/api/documents/${bill.id}/pdf`, undefined, ['bills', 'cancelBills', 'payments']],
  ];
  for (const right of RIGHTS) {
    const staff = await withStaff(owner, [right], right);
    for (const [method, path, body, allowed] of parts) {
      const { status } = await staff(method, path, body);
      expect(status === 403, `${right}: ${method} ${path}`).toBe(!allowed.includes(right));
    }
    const kinds = (await staff<DocumentSummary[]>('GET', '/api/documents')).body.map((d) => d.kind);
    expect(kinds, right).toEqual({ quotations: ['quotation'], bills: ['bill'], cancelBills: ['bill'], payments: ['bill'] }[right as string] ?? []);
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
  expect({ ...after, stockOffcuts: undefined, sizeAdjustments: [], updatedAt: '' }).toEqual({ ...priced, sizeAdjustments: [], updatedAt: '' });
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

const OLD_RIGHTS = ['jobs', 'cutting', 'quotations', 'bills', 'cancelBills', 'products'];

test('staff from before there were rights keep what they could do', async () => {
  const owner = await withOwner();
  await withStaff(owner, ['jobs']);
  const tables = readBackup(await makeBackup(db));
  await startEmpty();
  await restore(db, { ...tables, users: tables.users!.map(({ rights: _, ...user }) => user) });
  const again = browser();
  await again('POST', '/api/login', { username: 'owner', password: PASSWORD });
  expect((await again<User[]>('GET', '/api/users')).body.sort((a, b) => a.role.localeCompare(b.role)).map((u) => u.rights)).toEqual([[...RIGHTS], OLD_RIGHTS]);
});

test('a database from before there were rights is brought up to date', async () => {
  const owner = await withOwner();
  await withStaff(owner, ['jobs']);
  await db.query('ALTER TABLE squarefoot.users DROP COLUMN rights');
  await db.query('DROP TABLE squarefoot.payments, squarefoot."stockMoves", squarefoot.offcuts, squarefoot.cuts');
  await db.query('ALTER TABLE squarefoot.documents DROP COLUMN "storedAt"');
  await db.query('DROP TABLE squarefoot.chores, squarefoot.errors');
  await db.query('DELETE FROM squarefoot.migrations WHERE id >= 2');
  await migrate(db);
  expect((await owner<User[]>('GET', '/api/users')).body.sort((a, b) => a.role.localeCompare(b.role)).map((u) => u.rights)).toEqual([[...RIGHTS], OLD_RIGHTS]);
});

test('the owner can delete someone, whose name stays on their bills', async () => {
  const owner = await withOwner();
  const staff = await withStaff(owner);
  const bill = (await issue(staff, 'bill', 1)).body;
  const users = (await owner<User[]>('GET', '/api/users')).body;
  const [me, ravi] = [users.find((u) => u.role === 'owner')!, users.find((u) => u.name === 'Ravi')!];
  expect((await staff('DELETE', `/api/users/${me.id}`)).status).toBe(403);
  expect((await owner('DELETE', `/api/users/${me.id}`)).status).toBe(400);
  expect((await owner('DELETE', `/api/users/${ravi.id}`)).status).toBe(200);
  expect((await staff('GET', '/api/start')).status).toBe(401);
  expect((await browser()('POST', '/api/login', { username: ravi.username, password: PASSWORD })).status).toBe(401);
  expect((await owner<User[]>('GET', '/api/users')).body.map((u) => u.id)).toEqual([me.id]);
  expect((await owner<SavedDocument>('GET', `/api/documents/${bill.id}`)).body.createdBy).toBe('Ravi');
});

const pay = (who: Browser, changes: object = {}) => who<SavedPayment & { error?: string }>('POST', '/api/payments', {
  id: crypto.randomUUID(), jobId: sampleOrder.id, kind: 'received', amount: 10_000_00, method: 'upi', date: '2026-01-05', note: '', ...changes,
});
const billsOf = async (who: Browser) => (await who<DocumentSummary[]>('GET', '/api/documents')).body;

test('an advance is taken off the bill, and the rest can be paid, but not more', async () => {
  const owner = await withOwner();
  const staff = await withStaff(owner, ['payments']);
  const advance = (await pay(staff)).body;
  expect(advance).toMatchObject({ amount: 10_000_00, billNumber: null, createdBy: 'Ravi', customerName: sampleCustomers[0]!.name });
  expect(advance.number).toMatch(/^REC\/\d\d-\d\d\/0001$/);

  const bill = (await issue(owner, 'bill', 1)).body;
  expect([bill.advance, bill.paid, bill.amounts.total]).toEqual([10_000_00, 10_000_00, 48_418_00]);
  expect((await pay(staff, { amount: 38_418_01 })).body.error).toMatch('Only ₹38,418 is still to be paid');
  const rest = (await pay(staff, { amount: 38_418_00, method: 'cheque', note: ' 004512 ' })).body;
  expect([rest.billNumber, rest.note]).toEqual([bill.number, '004512']);
  expect((await billsOf(staff))[0]).toMatchObject({ paid: 48_418_00 });
  expect((await pay(staff, { amount: 1 })).body.error).toMatch('already paid');
  // The printed bill stays as it was made.
  expect((await owner<SavedDocument>('GET', `/api/documents/${bill.id}`)).body.advance).toBe(10_000_00);

  // Cancelling the bill keeps the money on the job, for its next bill.
  await owner('POST', `/api/documents/${bill.id}/cancel`, { reason: 'Wrong size' });
  expect((await issue(owner, 'bill', 1)).body.advance).toBe(48_418_00);
});

test('wrong payments are refused, and sending one twice makes one', async () => {
  const owner = await withOwner();
  for (const wrong of [{ amount: 0 }, { amount: -5 }, { amount: 1.5 }, { amount: '100' }, { method: 'card' }, { date: '2099-01-01' }, { date: '2026-13-01' }, { kind: 'x' }, { jobId: crypto.randomUUID() }, { note: 'x'.repeat(201) }]) {
    expect((await pay(owner, wrong)).status, JSON.stringify(wrong)).toBeGreaterThanOrEqual(400);
  }
  const id = crypto.randomUUID();
  const both = await Promise.all([pay(owner, { id }), pay(owner, { id })]);
  expect(both.map((b) => b.body.number)).toEqual([both[0]!.body.number, both[0]!.body.number]);
  expect((await owner<Payment[]>('GET', '/api/payments')).body).toHaveLength(1);
  // Two different ones at the same moment can't pay a bill twice.
  await issue(owner, 'bill', 1);
  const rest = await Promise.all([pay(owner, { amount: 38_418_00 }), pay(owner, { amount: 38_418_00 })]);
  expect(rest.map((r) => r.status).sort()).toEqual([200, 400]);
});

test('money can be returned, and only the owner cancels a payment', async () => {
  const owner = await withOwner();
  const staff = await withStaff(owner, ['payments']);
  const first = (await pay(staff)).body;
  expect((await pay(staff, { kind: 'returned', amount: 10_000_01 })).body.error).toMatch('Only ₹10,000 was received');
  const back = (await pay(staff, { kind: 'returned', amount: 4_000_00 })).body;
  expect(back.number).toMatch(/^RET\/.*0001$/);
  const cancel = (who: Browser, id: string, reason = 'Typed twice') => who<{ error?: string }>('POST', `/api/payments/${id}/cancel`, { reason });
  expect((await cancel(staff, back.id)).status).toBe(403);
  expect((await cancel(owner, first.id)).body.error).toMatch('was returned');
  expect((await cancel(owner, back.id, '')).status).toBe(400);
  await cancel(owner, back.id);
  await cancel(owner, first.id);
  expect((await cancel(owner, first.id)).status).toBe(400);
  expect((await staff('GET', `/api/jobs/${sampleOrder.id}/paid`)).body).toEqual({ paid: 0 });
  // It stays in the list, and its number isn't used again.
  expect((await pay(staff)).body.number).toMatch(/0002$/);
  expect((await staff<Payment[]>('GET', '/api/payments')).body.filter((p) => p.cancelled)).toHaveLength(2);

  const file = await makeBackup(db);
  const before = (await owner('GET', '/api/payments')).body;
  await startEmpty();
  await restore(db, readBackup(file));
  const again = browser();
  await again('POST', '/api/login', { username: 'owner', password: PASSWORD });
  expect((await again('GET', '/api/payments')).body).toEqual(before);
});

test('cutting a job takes its sheets from stock and keeps the leftovers, and can be taken back', async () => {
  const owner = await withOwner();
  const cutter = await withStaff(owner, ['cutting']);
  const keeper = await withStaff(owner, ['stock'], 'Keeper');
  const stock = async () => (await keeper<Stock>('GET', '/api/stock')).body;
  const sheetsOf = async (id: string) => (await stock()).sheets.find((s) => s.materialId === id)!.sheets;
  const [board] = sampleSettings.materials;
  const move = (body: object) => keeper('POST', '/api/stock/moves', { id: crypto.randomUUID(), materialId: board!.id, kind: 'bought', sheets: 10, note: '', ...body });

  const id = crypto.randomUUID();
  await Promise.all([move({ id }), move({ id })]);
  expect(await sheetsOf(board!.id)).toBe(10);
  await move({ kind: 'counted', sheets: 12 });
  expect(await sheetsOf(board!.id)).toBe(12);
  for (const wrong of [{ sheets: 0 }, { sheets: 1.5 }, { kind: 'counted', sheets: -1 }, { kind: 'cut' }, { materialId: 'x' }]) expect((await move(wrong)).status).toBeGreaterThanOrEqual(400);

  // One leftover that helps, and one of no use for this job
  const offcut = { id: crypto.randomUUID(), materialId: board!.id, length: 1200, width: 700 };
  const tiny = { ...offcut, id: crypto.randomUUID(), length: 20, width: 20 };
  for (const o of [offcut, tiny]) expect((await keeper('POST', '/api/stock/offcuts', o)).status).toBe(200);
  expect((await keeper('POST', '/api/stock/offcuts', { ...offcut, id: crypto.randomUUID(), length: 9999 })).status).toBe(400);

  const { order } = await openJob(cutter);
  await cutter('PUT', `/api/jobs/${order.id}`, { order: { ...order, stockOffcuts: [offcut, tiny] }, version: 1 });
  const before = await stock();
  const plan = optimize(orderToCut(sampleOrder).panels, sampleSettings, [offcut, tiny]);
  const cut = (version: number) => cutter<{ cut: JobCut; error?: string }>('POST', `/api/jobs/${order.id}/cut`, { version });
  expect((await cut(1)).status).toBe(409);
  const both = await Promise.all([cut(2), cut(2)]);
  expect(both.map((r) => r.status).sort()).toEqual([200, 400]);
  const needed = plan.perMaterial.find((m) => m.materialId === board!.id)!.sheets;
  expect(await sheetsOf(board!.id)).toBe(12 - needed);
  const after = await stock();
  expect(after.offcuts.map((o) => o.id)).not.toContain(offcut.id);
  expect(after.offcuts.map((o) => o.id)).toContain(tiny.id);
  expect(after.offcuts.filter((o) => o.fromJob === order.number)).toHaveLength(plan.sheets.flatMap((s) => s.offcuts).length);

  // The price is that of whole sheets, whatever it is cut from.
  expect((await issue(owner, 'quotation', 2)).body.amounts.total).toBe(48_418_00);

  // A backup has all of it.
  const file = await makeBackup(db);
  const moves = (await keeper('GET', '/api/stock/moves')).body;
  await startEmpty();
  await restore(db, readBackup(file));
  const again = browser();
  await again('POST', '/api/login', { username: 'owner', password: PASSWORD });
  expect((await again<Stock>('GET', '/api/stock')).body).toEqual(after);
  expect((await again('GET', '/api/stock/moves')).body).toEqual(moves);

  expect((await again('DELETE', `/api/jobs/${order.id}/cut`)).status).toBe(200);
  expect((await again<Stock>('GET', '/api/stock')).body).toEqual(before);
  expect((await again('DELETE', `/api/jobs/${order.id}/cut`)).status).toBe(400);
});

test('one leftover can’t be used for two jobs', async () => {
  const owner = await withOwner();
  const offcut = { id: crypto.randomUUID(), materialId: sampleSettings.materials[0]!.id, length: 1200, width: 700 };
  await owner('POST', '/api/stock/offcuts', offcut);
  const jobs = [1, 2].map((n) => ({ ...sampleOrder, ...newRecord(), number: `S-${n}`, stockOffcuts: [offcut] }));
  for (const job of jobs) await owner('PUT', `/api/jobs/${job.id}`, { order: job, version: 0 });
  const [first, second] = jobs.map((job) => () => owner<{ error?: string }>('POST', `/api/jobs/${job.id}/cut`, { version: 1 }));
  expect((await first!()).status).toBe(200);
  expect((await second!()).body.error).toMatch('isn’t in stock any more');

  // Once a leftover of the first is used, it can't be taken back.
  const { offcuts } = (await owner<Stock>('GET', '/api/stock')).body;
  const mine = offcuts.find((o) => o.materialId === offcut.materialId && o.length >= 700 && o.width >= 300) ?? offcuts[0]!;
  await owner('PUT', `/api/jobs/${jobs[1]!.id}`, { order: { ...jobs[1]!, stockOffcuts: [mine] }, version: 1 });
  expect((await owner('POST', `/api/jobs/${jobs[1]!.id}/cut`, { version: 2 })).status).toBe(200);
  const back = await owner<{ error?: string }>('DELETE', `/api/jobs/${jobs[0]!.id}/cut`);
  expect(back.body.error).toMatch('used for another job');
});

test('the report adds up the bills and payments', async () => {
  const owner = await withOwner();
  const bill = (await issue(owner, 'bill', 1)).body;
  await pay(owner, { date: bill.date });
  const report = (await owner<Report>('GET', `/api/reports?from=${bill.date}&to=${bill.date}`)).body;
  expect(report.sales).toMatchObject({ count: 1, taxable: bill.amounts.taxable, total: 48_418_00, cost: bill.cost, profit: bill.amounts.taxable - bill.cost! });
  expect([report.received.total, report.due]).toEqual([10_000_00, 38_418_00]);
  expect((await owner('GET', '/api/reports?from=2026-12-31&to=2026-01-01')).status).toBe(400);
});

test('every bill gets a PDF in the bucket, also after trouble, and is made in any case', async () => {
  const owner = await withOwner();
  const stored = new Map<string, Uint8Array>();
  let isDown = false;
  app = createApp(db, {
    isLocal: () => true, addressOf: () => 'test', secure: false,
    files: { put: async (key, file) => { if (isDown) throw new Error('down'); stored.set(key, file); }, remove: async () => {} },
  });
  const state = async () => (await owner('GET', '/api/files')).body;
  const bill = (await issue(owner, 'bill', 1)).body;
  const key = `bills/${bill.number.split('/')[1]}/${bill.number.replaceAll('/', '-')}.pdf`;
  expect([...stored.keys()]).toEqual([key]);
  expect(Buffer.from(stored.get(key)!).subarray(0, 5).toString()).toBe('%PDF-');
  expect(await state()).toEqual({ on: true, stored: 1, waiting: 0 });

  isDown = true;
  expect((await owner('POST', `/api/documents/${bill.id}/cancel`, { reason: 'Test' })).status).toBe(200);
  expect((await issue(owner, 'bill', 1)).status).toBe(200);
  expect(await state()).toEqual({ on: true, stored: 0, waiting: 2 });
  expect((await owner('POST', '/api/files', {})).status).toBe(502);
  isDown = false;
  expect((await owner('POST', '/api/files', {})).body).toEqual({ on: true, stored: 2, waiting: 0 });
  expect([...stored.keys()].sort()).toEqual([key, key.replace('.pdf', '-cancelled.pdf'), key.replace('0001', '0002')].sort());
});

test('a PDF can have Hindi, signs that the font lacks, and very long names', async () => {
  const owner = await withOwner();
  await owner('PUT', `/api/customers/${sampleCustomers[0]!.id}`, { ...sampleCustomers[0]!, name: `मीना शर्मा 😀 ${'x'.repeat(150)}`, address: 'A\tB\r\nC\u200b' });
  const { id } = (await issue(owner, 'bill', 1)).body;
  expect((await owner('GET', `/api/documents/${id}/pdf`)).status).toBe(200);
});

test('uploads to R2 are signed, and only made with all four settings', async () => {
  const seen: { url: string; auth: string; size: number }[] = [];
  const server = createServer((request, response) => {
    let size = 0;
    request.on('data', (part: Buffer) => (size += part.length)).on('end', () => {
      seen.push({ url: `${request.method} ${request.url}`, auth: request.headers.authorization ?? '', size });
      response.writeHead(request.url!.includes('bad') ? 403 : 200).end();
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    const env = { R2_ACCOUNT_ID: 'a', R2_BUCKET: 'bills', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'key', R2_ENDPOINT: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
    await openFiles(env)!.put('x/1.pdf', new Uint8Array(10), 'application/pdf');
    expect(seen[0]).toMatchObject({ url: 'PUT /bills/x/1.pdf', size: 10 });
    expect(seen[0]!.auth).toMatch(/^AWS4-HMAC-SHA256 Credential=id\/\d{8}\/auto\/s3\/aws4_request/);
    await expect(openFiles(env)!.put('bad.pdf', new Uint8Array(1), 'application/pdf')).rejects.toThrow('403');
    expect(openFiles({ ...env, R2_BUCKET: '' })).toBeNull();
    expect(openFiles({})).toBeNull();
  } finally {
    server.close();
  }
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

test('a backup goes to the bucket every night, and only Vercel can start it', async () => {
  const owner = await withOwner();
  const stored = new Map<string, Uint8Array>();
  const removed: string[] = [];
  const files = { put: async (key: string, file: Uint8Array) => void stored.set(key, file), remove: async (key: string) => void removed.push(key) };
  const options = { isLocal: () => true, addressOf: () => 'test', secure: false, files };
  const night = (secret: string) => browser()('GET', '/api/night', undefined, { authorization: `Bearer ${secret}` });

  app = createApp(db, options);
  // Without a secret of its own, nobody gets in.
  expect((await night('undefined')).status).toBe(401);
  app = createApp(db, { ...options, nightSecret: 'secret' });
  expect((await night('wrong')).status).toBe(401);
  expect(stored.size).toBe(0);
  expect((await night('secret')).status).toBe(200);
  const [[key, file]] = [...stored] as [[string, Uint8Array]];
  expect(key).toMatch(/^backups\/squarefoot-\d{4}-\d\d-\d\d\.json\.gz$/);
  expect(readBackup(Buffer.from(file)).jobs).toHaveLength(1);
  expect((await owner('GET', '/api/care')).body).toMatchObject({ backups: true, lastBackup: key.slice(19, 29) });

  // Once a day, unless it is asked for
  stored.clear();
  await night('secret');
  expect(stored.size).toBe(0);
  expect((await owner('POST', '/api/files/backup', {})).status).toBe(200);
  expect(stored.size).toBe(1);

  // Old ones go, but not those of the 1st of a month.
  removed.length = 0;
  await backUpOnline(db, files, new Date('2026-12-05T10:00:00Z'), true);
  expect(removed).toHaveLength(9);
  expect(removed).toContain('backups/squarefoot-2026-11-05.json.gz');
  expect(removed).not.toContain('backups/squarefoot-2026-11-06.json.gz');
  expect(removed).not.toContain('backups/squarefoot-2026-11-01.json.gz');
});

test('an error is told once a day, without anything about customers', async () => {
  const owner = await withOwner();
  const told: string[] = [];
  app = createApp(db, { isLocal: () => true, addressOf: () => 'test', secure: false, notify: async (text) => void told.push(text) });
  const staff = await withStaff(owner, ['cutting']);
  const send = (error: unknown, page = 'quotation') => staff('POST', '/api/errors', { error, page });
  const error = { name: 'Error', message: 'No price for Meena Shah, 98765 43210', stack: 'Error: No price for Meena Shah\n    at price (https://app.example/assets/index-Ab1.js:12:345)' };
  await send(error);
  await send(error);
  expect(told).toHaveLength(1);
  expect(told[0]).toContain('price index-Ab1.js:12:345');
  await send({ name: 'TypeError', message: "Cannot read properties of undefined (reading 'width')" }, 'Meena Shah');
  expect(told[1]).toContain("reading 'width'");
  const { errors } = (await owner<{ errors: { count: number }[] }>('GET', '/api/care')).body;
  expect(errors.map((e) => e.count).sort()).toEqual([1, 2]);
  expect(JSON.stringify([told, errors])).not.toMatch(/Meena|Shah|98765/);

  // An error on the server itself
  await db.query('ALTER TABLE squarefoot.customers RENAME TO gone');
  expect((await owner('DELETE', `/api/customers/${sampleCustomers[0]!.id}`)).status).toBe(500);
  expect(told[2]).toContain('DELETE /api/customers/:id');
  expect(told[2]).toContain('42P01');
  await db.query('ALTER TABLE squarefoot.gone RENAME TO customers');

  for (let i = 0; i < 25; i++) await send({ name: `E${i}` });
  expect(told.length).toBeLessThan(25);
  await owner('DELETE', '/api/care/errors');
  expect((await owner<{ errors: unknown[] }>('GET', '/api/care')).body.errors).toEqual([]);
});

test('error reports leave out folders, and nothing breaks on odd input', () => {
  const stack = 'x\n    at saveJob (C:\\Users\\Meena\\app\\store.ts:12:5)\n    at file:///home/meena/app/main.ts:3:1\nrender@http://a/b/index.js:1:2';
  expect(describe({ name: 'Error', stack })).toBe('Error\n  saveJob store.ts:12:5\n  main.ts:3:1\n  render index.js:1:2');
  for (const odd of [null, undefined, 'text', 5, {}, { name: 'a b', message: 5, stack: {} }]) expect(describe(odd)).toBe('Error');
  expect(openNotify({})).toBeNull();
});

const workOf = async (who: Browser) => (await who<WorkJob[]>('GET', '/api/work')).body.find((j) => j.id === sampleOrder.id)!;
const textsOf = async (owner: Browser) => (await owner<ActivityEntry[]>('GET', '/api/activity')).body.map((e) => `${e.by} ${e.text}`);

test('the list of jobs says whose they are', async () => {
  const owner = await withOwner();
  expect((await owner<StartData>('GET', '/api/start')).body.jobs[0]).toMatchObject({ id: sampleOrder.id, customerId: sampleOrder.customerId });
});

test('the Work screen follows the job by itself, and keeps what was chosen', async () => {
  const owner = await withOwner();
  const path = `/api/work/${sampleOrder.id}`;
  const choice = { stage: 'enquiry', dueOn: null, note: '' };
  expect(await workOf(owner)).toMatchObject({ stage: 'enquiry', dueOn: null, note: '', isCut: false });
  await issue(owner, 'quotation', 1);
  expect((await workOf(owner)).stage).toBe('quoted');
  expect((await owner('PUT', path, choice)).body.error).toMatch(/already has a quotation/);
  expect((await owner<WorkJob>('PUT', path, { stage: 'confirmed', dueOn: '2027-01-15', note: ' Call first ' })).body)
    .toMatchObject({ stage: 'confirmed', dueOn: '2027-01-15', note: 'Call first' });
  expect((await owner('POST', `/api/jobs/${sampleOrder.id}/cut`, { version: 1 })).status).toBe(200);
  expect(await workOf(owner)).toMatchObject({ stage: 'making', dueOn: '2027-01-15' });
  await owner('DELETE', `/api/jobs/${sampleOrder.id}/cut`);
  expect((await workOf(owner)).stage).toBe('confirmed');
  // The job itself was left alone.
  expect((await openJob(owner)).version).toBe(1);

  for (const wrong of [{ ...choice, stage: 'x' }, { ...choice, stage: 'ready', dueOn: '2027-02-30' }, { ...choice, stage: 'ready', note: 5 }]) {
    expect((await owner('PUT', path, wrong)).status, JSON.stringify(wrong)).toBe(400);
  }
  expect((await owner('PUT', `/api/work/${crypto.randomUUID()}`, choice)).status).toBe(404);
});

test('the workshop sees the work without phone numbers, and others not at all', async () => {
  const owner = await withOwner();
  const cutter = await withStaff(owner, ['cutting']);
  const seller = await withStaff(owner, ['quotations'], 'Meena');
  const cashier = await withStaff(owner, ['payments'], 'Kiran');
  expect((await workOf(seller)).customerPhone).not.toBe('');
  expect((await workOf(cutter)).customerPhone).toBe('');
  expect((await cutter('PUT', `/api/work/${sampleOrder.id}`, { stage: 'ready', dueOn: null, note: '' })).status).toBe(200);
  expect((await cashier('GET', '/api/work')).status).toBe(403);
  expect((await cutter('GET', '/api/activity')).status).toBe(403);
});

test('the owner sees who did what, without passwords, and only what worked', async () => {
  const owner = await withOwner();
  const staff = await withStaff(owner);
  const { order } = await openJob(staff);
  for (const version of [1, 2]) await staff('PUT', `/api/jobs/${order.id}`, { order, version });
  const bill = (await issue(staff, 'bill', 3)).body;
  await staff('POST', '/api/payments', { id: crypto.randomUUID(), jobId: order.id, kind: 'received', amount: 5000_00, method: 'cash', date: '2026-01-05', note: '' });
  await staff('POST', `/api/documents/${bill.id}/cancel`, { reason: '' });
  await staff('POST', `/api/documents/${bill.id}/cancel`, { reason: 'Wrong size' });
  const ravi = (await owner<User[]>('GET', '/api/users')).body.find((u) => u.name === 'Ravi')!;
  await owner('PATCH', `/api/users/${ravi.id}`, { password: 'another password' });
  await owner('DELETE', `/api/users/${ravi.id}`);
  const texts = await textsOf(owner);
  expect(texts.join()).not.toContain('another password');
  expect(texts).toEqual([
    `Owner deleted user Ravi (${ravi.username.toLowerCase()})`,
    'Owner changed user Ravi: a new password',
    `Ravi cancelled bill ${bill.number}: Wrong size`,
    expect.stringMatching(/^Ravi recorded ₹5,000 from .+ \(REC/),
    expect.stringMatching(new RegExp(`^Ravi made bill ${bill.number} for .+, ₹`)),
    `Ravi worked on job ${order.number}`,
    `Owner added user Ravi (${ravi.username})`,
  ]);
});

test('a version of the app without Work and the activity list still opens the database', async () => {
  const owner = await withOwner();
  await owner('PUT', `/api/work/${sampleOrder.id}`, { stage: 'ready', dueOn: null, note: 'By van' });
  const [{ last }] = (await db.query<{ last: number }>('SELECT max(id) AS last FROM squarefoot.migrations')) as [{ last: number }];
  expect(last).toBe(6);
  const tables = readBackup(await makeBackup(db));
  await startEmpty();
  await restore(db, tables);
  const again = browser();
  await again('POST', '/api/login', { username: 'owner', password: PASSWORD });
  expect(await workOf(again)).toMatchObject({ stage: 'ready', note: 'By van' });
  expect(await textsOf(again)).toHaveLength(1);
  // From an older backup, without them
  const { '"jobStages"': _, activity: __, ...older } = tables;
  await startEmpty();
  await restore(db, older);
  expect((await db.query('SELECT 1 FROM squarefoot.jobs')).length).toBe(1);
});

test('an Excel import is saved as a whole, by the owner only', async () => {
  const owner = await withOwner();
  const staff = await withStaff(owner);
  const [customer] = sampleCustomers;
  const { settings, settingsVersion: version } = (await owner<StartData>('GET', '/api/start')).body;
  const send = (who: Browser, changes: object) => who('POST', '/api/import', { settings: null, version, customers: [], catalogue: [], ...changes });
  const next = { ...settings, margin: 1234 };
  const added = { ...customer!, id: crypto.randomUUID(), name: 'From Excel' };

  expect((await send(staff, { customers: [added] })).status).toBe(403);
  // The product isn't complete, so the rest isn't saved either.
  expect((await send(owner, { settings: next, customers: [added], catalogue: [{ id: added.id, code: 'X' }] })).status).toBe(400);
  expect((await send(owner, { settings: next, version: version - 1, customers: [added] })).status).toBe(409);
  const before = (await owner<StartData>('GET', '/api/start')).body;
  expect(before.settings.margin).toBe(settings.margin);
  expect(before.customers.some((c) => c.name === 'From Excel')).toBe(false);

  expect((await send(owner, { settings: next, customers: [added] })).body).toEqual({ version: version + 1 });
  const after = (await owner<StartData>('GET', '/api/start')).body;
  expect(after).toMatchObject({ settingsVersion: version + 1, settings: { margin: 1234 } });
  expect(after.customers.some((c) => c.name === 'From Excel')).toBe(true);
  expect((await owner<ActivityEntry[]>('GET', '/api/activity')).body[0]!.text).toBe('imported from Excel: prices and materials, 1 customer');
});

/** Meta's service, as far as the app uses it. */
async function fakeWhatsApp() {
  const seen: { path: string; auth: string; body: string }[] = [];
  let errorCode: number | null = null;
  const server = createServer((request, response) => {
    const parts: Buffer[] = [];
    request.on('data', (part: Buffer) => parts.push(part)).on('end', () => {
      const path = request.url!;
      seen.push({ path, auth: request.headers.authorization ?? '', body: Buffer.concat(parts).toString('latin1') });
      const reply = errorCode !== null ? { error: { code: errorCode } } : path.endsWith('/media') ? { id: 'media1' } : { messages: [{ id: `wamid.${seen.length}` }] };
      response.writeHead(errorCode !== null ? 400 : 200, { 'Content-Type': 'application/json' }).end(JSON.stringify(reply));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const whatsApp = openWhatsApp({
    WHATSAPP_TOKEN: 'token', WHATSAPP_PHONE_ID: '555', WHATSAPP_APP_SECRET: 'shh', WHATSAPP_ENDPOINT: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
  })!;
  app = createApp(db, { isLocal: () => true, addressOf: () => 'test', secure: false, whatsApp });
  type Sent = { to: string; template: { name: string; language: { code: string }; components: { type: string; parameters: { text?: string; document?: object }[] }[] } };
  return {
    seen, whatsApp, close: () => server.close(),
    fail: (code: number | null) => void (errorCode = code),
    /** The messages so far, without the uploads */
    sent: () => seen.filter((s) => s.path.endsWith('/messages')).map((s) => {
      const { to, template } = JSON.parse(Buffer.from(s.body, 'latin1').toString()) as Sent;
      const values = (type: string) => template.components.find((c) => c.type === type)?.parameters;
      return { to, name: template.name, language: template.language.code, values: values('body')!.map((p) => p.text), header: values('header') };
    }),
  };
}
const options = (who: Browser, changes: Partial<MessageOptions>) =>
  who<{ error?: string }>('PUT', '/api/messages/options', { stages: [], stockAlerts: false, ownerPhone: '', ...changes });
const messages = async (who: Browser) => (await who<MessagesInfo>('GET', '/api/messages')).body;
const customer = { ...sampleCustomers.find((c) => c.id === sampleOrder.customerId)!, phone: '98765 43210' };

test('a quotation and a bill go to the customer on WhatsApp, once per click', async () => {
  const fake = await fakeWhatsApp();
  try {
    const owner = await withOwner();
    await saveCustomer(db, customer);
    const quotation = (await issue(owner, 'quotation', 1)).body;
    const send = (who: Browser, documentId: string, id: string = crypto.randomUUID()) => who<SentMessage & { error?: string }>('POST', `/api/documents/${documentId}/send`, { id });
    const id = crypto.randomUUID();
    const first = await send(owner, quotation.id, id);
    expect(first.body).toMatchObject({ id, status: 'sent', kind: 'quotation', name: customer.name });
    expect((await send(owner, quotation.id, id)).body.id).toBe(id);
    expect(fake.sent()).toEqual([{
      to: whatsAppNumber(customer.phone), name: 'sf_quotation', language: 'en', values: [customer.name, quotation.number, '₹48,418'],
      header: [{ type: 'document', document: { id: 'media1', filename: `${quotation.number.replaceAll('/', '-')}.pdf` } }],
    }]);
    expect(fake.seen[0]).toMatchObject({ path: '/555/media', auth: 'Bearer token' });
    expect(fake.seen[0]!.body).toContain('%PDF-');

    const bill = (await issue(owner, 'bill', 1)).body;
    await pay(owner, { date: bill.date });
    await send(owner, bill.id);
    expect(fake.sent()[1]!.values).toEqual([customer.name, bill.number, '₹48,418', '₹38,418 is still to be paid']);
    expect((await owner<SentMessage[]>('GET', `/api/documents/${bill.id}/messages`)).body).toHaveLength(1);

    // Whoever can't open it can't send it.
    const cutter = await withStaff(owner, ['cutting']);
    expect((await send(cutter, bill.id)).status).toBeGreaterThanOrEqual(400);
    expect((await cutter('GET', `/api/documents/${bill.id}/messages`)).status).toBeGreaterThanOrEqual(400);
    expect((await cutter('GET', '/api/messages')).status).toBe(403);
    expect((await cutter('PUT', '/api/messages/options', {})).status).toBe(403);

    fake.fail(131042);
    const failed = (await send(owner, bill.id)).body;
    expect(failed).toMatchObject({ status: 'failed', error: expect.stringContaining('payment method') });
    fake.fail(null);
    await owner('POST', `/api/documents/${bill.id}/cancel`, { reason: 'Test' });
    expect((await send(owner, bill.id)).body.error).toMatch('cancelled');
    expect(await messages(owner)).toMatchObject({ on: true, thisMonth: 2 });

    // An older revision stays where it is.
    const { order } = await openJob(owner);
    const now = await owner<{ version: number }>('PUT', `/api/jobs/${order.id}`, { order: { ...order, products: order.products.map((p) => ({ ...p, quantity: p.quantity + 1 })) }, version: 1 });
    expect(now.status).toBe(200);
    expect((await issue(owner, 'quotation', 2)).body.revision).toBe(2);
    expect((await send(owner, quotation.id)).body.error).toMatch('newer revision');
  } finally {
    fake.close();
  }
});

test('the customer hears of every stage once, and only of those that are switched on', async () => {
  const fake = await fakeWhatsApp();
  try {
    const owner = await withOwner();
    await saveCustomer(db, customer);
    const job = `/api/work/${sampleOrder.id}`;
    const move = (stage: string, more = {}) => owner<WorkJob>('PUT', job, { stage, dueOn: null, note: '', ...more });
    // Nothing before the owner wants it
    await move('confirmed');
    expect(fake.sent()).toEqual([]);
    expect((await options(owner, { stages: ['making', 'ready', 'delivered'] })).status).toBe(200);
    // Only a note, so nothing new for the customer
    await move('confirmed', { note: 'Call first' });
    const cutter = await withStaff(owner, ['cutting']);
    expect((await cutter('POST', `/api/jobs/${sampleOrder.id}/cut`, { version: 1 })).status).toBe(200);
    expect(fake.sent()).toEqual([{ to: whatsAppNumber(customer.phone), name: 'sf_job_update', language: 'en', values: [customer.name, sampleOrder.number, STAGE_UPDATES.making], header: undefined }]);

    // It doesn't arrive, and the job moves on all the same.
    fake.fail(131026);
    expect((await move('ready')).body).toMatchObject({ stage: 'ready', notTold: true });
    fake.fail(null);
    const [failed] = (await messages(owner)).messages;
    expect(failed).toMatchObject({ status: 'failed', error: 'This number can’t be reached on WhatsApp', by: 'Owner' });
    await owner('PUT', `/api/customers/${customer.id}`, { ...customer, phone: '98200 11111' });
    expect((await owner<SentMessage>('POST', `/api/messages/${failed!.id}/again`, {})).body).toMatchObject({ status: 'sent', phone: '98200 11111' });
    expect((await owner('POST', `/api/messages/${failed!.id}/again`, {})).status).toBe(400);
    expect(fake.sent().at(-1)).toMatchObject({ to: '919820011111' });

    // Back and forward again isn't told twice.
    const count = fake.sent().length;
    await move('making');
    expect((await move('ready')).body.notTold).toBe(false);
    await move('delivered', { quiet: true });
    await move('ready');
    await owner('PUT', `/api/customers/${customer.id}`, { ...customer, noUpdates: true });
    await move('delivered');
    await move('lost');
    expect(fake.sent()).toHaveLength(count);

    // An advance confirms a job by itself.
    await owner('PUT', `/api/customers/${customer.id}`, customer);
    await options(owner, { stages: ['confirmed'] });
    const other = { ...sampleOrder, ...newRecord(), number: 'S-2' };
    await owner('PUT', `/api/jobs/${other.id}`, { order: other, version: 0 });
    expect((await pay(owner, { jobId: other.id })).status).toBe(200);
    expect(fake.sent().at(-1)!.values).toEqual([customer.name, 'S-2', STAGE_UPDATES.confirmed]);
  } finally {
    fake.close();
  }
});

test('the owner hears of low stock once, and again after it was filled up', async () => {
  const fake = await fakeWhatsApp();
  try {
    const owner = await withOwner();
    const [board, second] = sampleSettings.materials;
    const count = (materialId: string, sheets: number) => owner('POST', '/api/stock/moves', { id: crypto.randomUUID(), materialId, kind: 'counted', sheets, note: '' });
    const level = (who: Browser, materialId: string, warnBelow: unknown) => who('PUT', `/api/stock/levels/${materialId}`, { warnBelow });
    await count(board!.id, 10);
    await count(second!.id, 2);
    expect((await level(owner, board!.id, 5)).status).toBe(200);
    // Low already, which the owner sees right there
    expect((await level(owner, second!.id, 5)).status).toBe(200);
    for (const wrong of [0, 1.5, 'x']) expect((await level(owner, board!.id, wrong)).status).toBe(400);
    expect((await level(owner, 'x', 5)).status).toBe(404);
    expect((await level(await withStaff(owner, ['stock']), board!.id, 1)).status).toBe(403);
    expect((await options(owner, { stockAlerts: true })).body.error).toMatch('mobile number');
    expect((await options(owner, { stockAlerts: true, ownerPhone: '98220 12345' })).status).toBe(200);

    await count(board!.id, 5);
    expect(fake.sent()).toHaveLength(0);
    // Two people at the same moment
    await Promise.all([count(board!.id, 4), count(board!.id, 3)]);
    expect(fake.sent()).toHaveLength(1);
    expect(fake.sent()[0]).toMatchObject({ to: '919822012345', name: 'sf_low_stock' });
    await count(board!.id, 1);
    expect(fake.sent()).toHaveLength(1);
    await count(board!.id, 8);

    // Trouble with WhatsApp: the stock is right, and the next change tells it.
    fake.fail(190);
    expect((await count(board!.id, 1)).status).toBe(200);
    fake.fail(null);
    await count(board!.id, 0);
    expect(fake.sent().at(-1)!.values).toEqual([expect.stringMatching(/, 0 sheets left$/)]);
    const { sheets } = (await owner<Stock>('GET', '/api/stock')).body;
    expect(sheets.find((s) => s.materialId === board!.id)).toMatchObject({ sheets: 0, warnBelow: 5 });
    expect((await owner<SentMessage>('POST', '/api/messages/test', {})).body.status).toBe('sent');

    // A backup has the numbers, the choices and the messages.
    const before = await messages(owner);
    const file = await makeBackup(db);
    await startEmpty();
    await restore(db, readBackup(file));
    const again = browser();
    await again('POST', '/api/login', { username: 'owner', password: PASSWORD });
    expect(await messages(again)).toEqual(before);
    expect((await level(again, board!.id, null)).status).toBe(200);
  } finally {
    fake.close();
  }
});

test('Meta tells what arrived, and nobody else can', async () => {
  const fake = await fakeWhatsApp();
  try {
    const owner = await withOwner();
    await options(owner, { ownerPhone: '98220 12345' });
    await owner('POST', '/api/messages/test', {});
    const meta = browser();
    const tell = (value: object, secret = 'shh') => {
      const body = { entry: [{ changes: [{ value }] }] };
      return meta('POST', '/api/whatsapp', body, { 'x-hub-signature-256': `sha256=${createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex')}` });
    };
    const status = async () => (await messages(owner)).messages.find((m) => m.kind === 'test')!.status;
    const about = (state: string, more = {}) => ({ statuses: [{ id: 'wamid.1', status: state, ...more }] });
    expect((await tell(about('read'), 'wrong')).status).toBe(403);
    expect((await meta('POST', '/api/whatsapp', {})).status).toBe(403);
    expect(await status()).toBe('sent');
    expect((await tell(about('read'))).status).toBe(200);
    // Late, and from another app
    await tell(about('delivered'));
    expect((await tell({ statuses: [{ id: 'wamid.other', status: 'read' }] })).status).toBe(200);
    expect(await status()).toBe('read');

    const reply = { contacts: [{ wa_id: '919822012345', profile: { name: 'Meena' } }], messages: [{ id: 'r1', from: '919822012345', type: 'text', text: { body: 'When?' } }] };
    await tell(reply);
    await tell(reply);
    const { messages: list, thisMonth } = await messages(owner);
    expect(list.filter((m) => m.kind === 'reply')).toEqual([expect.objectContaining({ name: 'Meena', phone: '+919822012345', text: 'When?', status: 'received' })]);
    expect(thisMonth).toBe(1);

    const ask = (token: string) => app.request(`/api/whatsapp?hub.mode=subscribe&hub.challenge=42&hub.verify_token=${token}`);
    expect(await (await ask(fake.whatsApp.verifyToken!)).text()).toBe('42');
    expect((await ask('undefined')).status).toBe(403);
  } finally {
    fake.close();
  }
});

test('without WhatsApp, everything works as before', async () => {
  expect(openWhatsApp({ WHATSAPP_TOKEN: 'x' })).toBeNull();
  const owner = await withOwner();
  await options(owner, { stages: ['confirmed'], stockAlerts: true, ownerPhone: '98220 12345' });
  expect((await owner<StartData>('GET', '/api/start')).body.whatsApp).toBeUndefined();
  expect((await owner<WorkJob>('PUT', `/api/work/${sampleOrder.id}`, { stage: 'confirmed', dueOn: null, note: '' })).body.stage).toBe('confirmed');
  const bill = (await issue(owner, 'bill', 1)).body;
  expect((await owner<{ error: string }>('POST', `/api/documents/${bill.id}/send`, { id: crypto.randomUUID() })).body.error).toMatch('isn’t connected');
  expect((await app.request('/api/whatsapp?hub.verify_token=null')).status).toBe(403);
  expect((await messages(owner)).messages).toEqual([]);
});

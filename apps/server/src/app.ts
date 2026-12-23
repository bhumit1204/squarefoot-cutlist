import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  priceJob, type CatalogueItem, type Customer, type MaterialUsage, type Order, type PricingMode, type SessionInfo,
  type Settings, type StartData, type User,
} from '@squarefoot/core';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { copyDb, inTransaction, type Db } from './db';
import { cancelBill, issueDocument, listDocuments, readDocument } from './documents';
import { checkPassword, hashPassword, hashToken, MIN_PASSWORD, newToken } from './passwords';
import { Problem } from './problem';
import {
  addUser, changeUser, deleteCatalogueItem, deleteCustomer, fillDb, findUser, hasUsers, isOrder, listCatalogue, listCustomers, listJobs,
  listUsers, orderFor, readJob, readSettings, saveCatalogueItem, saveCustomer, saveJob, saveSettings, settingsFor, withRates,
  type ImportData,
} from './store';

const COOKIE = 'squarefoot';
const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30;
/** Per login name and computer. */
const TRIES = { count: 8, ms: 15 * 60 * 1000 };
const MAX_BODY = 20 * 1024 * 1024;

export interface AppOptions {
  /** True if the request comes from the computer that runs the server. */
  isLocal: (c: Context) => boolean;
  /** The computer the request comes from. */
  addressOf: (c: Context) => string;
}

type Env = { Variables: { user: User } };

export function createApp(db: Db, { isLocal, addressOf }: AppOptions) {
  const app = new Hono<Env>();
  const failures = new Map<string, { count: number; until: number }>();
  /** Checked when the login name doesn't exist, so that it takes just as long. */
  const nobody = hashPassword(randomUUID());

  app.onError((error, c) => {
    if (error instanceof Problem) return c.json({ error: error.message, code: error.code }, error.status);
    if (error instanceof SyntaxError) return c.json({ error: 'The request isn’t valid' }, 400);
    console.error(error);
    return c.json({ error: 'Something went wrong on the server. Its window shows the details.' }, 500);
  });
  app.notFound((c) => c.json({ error: 'Not found' }, 404));
  app.use('/api/*', bodyLimit({ maxSize: MAX_BODY, onError: (c) => c.json({ error: 'That is too large to save' }, 400) }));
  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    // Other websites can't make this browser change anything here.
    if (c.req.method !== 'GET') {
      const origin = c.req.header('origin');
      if (origin && new URL(origin).host !== c.req.header('host')) throw new Problem(403, 'This request came from another website');
      if (!c.req.header('content-type')?.startsWith('application/json')) throw new Problem(400, 'The request isn’t valid');
    }
    await next();
  });

  const currentUser = (c: Context): User | null => {
    const token = getCookie(c, COOKIE);
    if (!token) return null;
    const session = db.prepare('SELECT userId FROM sessions WHERE tokenHash = ? AND expiresAt > ?')
      .get(hashToken(token), new Date().toISOString());
    const found = session && findUser(db, { id: session.userId as string });
    if (!found?.active) return null;
    const { password: _, ...user } = found;
    return user;
  };
  const logIn = (c: Context, user: User) => {
    const token = newToken();
    const expires = new Date(Date.now() + SESSION_DAYS * DAY_MS);
    db.prepare('DELETE FROM sessions WHERE expiresAt < ?').run(new Date().toISOString());
    db.prepare('INSERT INTO sessions (tokenHash, userId, expiresAt) VALUES (?, ?, ?)').run(hashToken(token), user.id, expires.toISOString());
    setCookie(c, COOKIE, token, {
      httpOnly: true, sameSite: 'Strict', path: '/', expires, secure: new URL(c.req.url).protocol === 'https:',
    });
  };
  const checkNew = (password: unknown): string => {
    if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > 200) {
      throw new Problem(400, `A password needs at least ${MIN_PASSWORD} characters`);
    }
    return password;
  };

  // Without being logged in

  app.get('/api/session', (c) =>
    c.json({ user: currentUser(c), needsSetup: !hasUsers(db), canSetUp: isLocal(c) } satisfies SessionInfo));

  app.post('/api/setup', async (c) => {
    if (!isLocal(c)) throw new Problem(403, 'Do this on the computer that runs the app');
    const input = await c.req.json<{ name: unknown; username: unknown; password: unknown; data?: ImportData }>();
    const password = await hashPassword(checkNew(input.password));
    if (hasUsers(db)) throw new Problem(400, 'The owner already exists. Log in instead.');
    const owner = addUser(db, { ...input, role: 'owner' }, password);
    try {
      fillDb(db, owner, input.data);
    } catch (error) {
      // Start again from nothing, so that it can be tried without the old data.
      inTransaction(db, () => ['jobs', 'customers', 'settings', 'users'].forEach((table) => db.exec(`DELETE FROM ${table}`)));
      throw error;
    }
    logIn(c, owner);
    return c.json({ ok: true });
  });

  app.post('/api/login', async (c) => {
    const { username, password } = await c.req.json<{ username: unknown; password: unknown }>();
    if (typeof username !== 'string' || typeof password !== 'string') throw new Problem(400, 'Enter your login name and password');
    const name = username.trim().toLowerCase();
    const key = `${name} ${addressOf(c)}`;
    const time = Date.now();
    for (const [other, { until }] of failures) if (until < time) failures.delete(other);
    const before = failures.get(key);
    if (before && before.count >= TRIES.count) throw new Problem(429, 'Too many tries. Wait 15 minutes, or ask the owner for a new password.');
    // Counted before checking, so that many tries at once don't get through.
    failures.set(key, { count: (before?.count ?? 0) + 1, until: time + TRIES.ms });
    const user = findUser(db, { username: name });
    const isRight = await checkPassword(password.slice(0, 200), user?.password ?? (await nobody));
    if (!user || !isRight || !user.active) throw new Problem(401, 'The login name or password isn’t right');
    failures.delete(key);
    logIn(c, user);
    return c.json({ ok: true });
  });

  app.post('/api/logout', (c) => {
    const token = getCookie(c, COOKIE);
    if (token) db.prepare('DELETE FROM sessions WHERE tokenHash = ?').run(hashToken(token));
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  // For everyone who is logged in

  app.use('/api/*', async (c, next) => {
    const user = currentUser(c);
    if (!user) throw new Problem(401, 'Log in again', 'login');
    c.set('user', user);
    await next();
  });

  app.get('/api/start', (c) => {
    const user = c.get('user');
    const { settings, version } = readSettings(db);
    return c.json({
      user, settings: settingsFor(db, user, settings), settingsVersion: version, customers: listCustomers(db), jobs: listJobs(db),
      catalogue: listCatalogue(db),
    } satisfies StartData);
  });

  app.post('/api/password', async (c) => {
    const { current, password } = await c.req.json<{ current: unknown; password: unknown }>();
    const user = c.get('user');
    if (typeof current !== 'string' || !(await checkPassword(current, findUser(db, { id: user.id })!.password))) {
      throw new Problem(400, 'Your current password isn’t right');
    }
    changeUser(db, user.id, {}, await hashPassword(checkNew(password)));
    logIn(c, user);
    return c.json({ ok: true });
  });

  app.put('/api/customers/:id', async (c) => {
    saveCustomer(db, { ...(await c.req.json<Customer>()), id: c.req.param('id') });
    return c.json({ ok: true });
  });
  app.delete('/api/customers/:id', (c) => {
    deleteCustomer(db, c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/jobs/:id', (c) => {
    const job = readJob(db, c.req.param('id'));
    if (!job) throw new Problem(404, 'This job doesn’t exist');
    return c.json({ order: orderFor(db, c.get('user'), job.order), version: job.version });
  });
  app.put('/api/jobs/:id', async (c) => {
    const { order, version } = await c.req.json<{ order: Order; version: number }>();
    return c.json(saveJob(db, c.get('user'), { ...order, id: c.req.param('id') }, version));
  });

  /** The price for staff, whose browser doesn't have the rates to work it out. */
  app.post('/api/price', async (c) => {
    const input = await c.req.json<{ order: Order; perMaterial: MaterialUsage[]; pricing: PricingMode; stateCode: string }>();
    if (!isOrder(input.order) || !Array.isArray(input.perMaterial)) throw new Problem(400, 'The job isn’t complete');
    const order = withRates(db, c.get('user'), input.order, readJob(db, input.order.id)?.order);
    const { amounts, noRate } = priceJob(
      order, { sheets: [], unplaced: [], perMaterial: input.perMaterial }, { stateCode: input.stateCode }, input.pricing,
    );
    return c.json({ amounts, noRate });
  });

  app.get('/api/documents', (c) => c.json(listDocuments(db)));
  app.get('/api/documents/:id', (c) => c.json(readDocument(db, c.get('user'), c.req.param('id'))));
  app.post('/api/documents', async (c) => c.json(issueDocument(db, c.get('user'), await c.req.json(), new Date())));
  app.post('/api/documents/:id/cancel', async (c) => {
    const { reason } = await c.req.json<{ reason: unknown }>();
    return c.json(cancelBill(db, c.get('user'), c.req.param('id'), reason, new Date()));
  });

  // Only for the owner

  const ownerOnly = async (c: Context<Env>, next: () => Promise<void>) => {
    if (c.get('user').role !== 'owner') throw new Problem(403, 'Only the owner can do this');
    await next();
  };
  for (const path of ['/api/settings', '/api/users', '/api/users/*', '/api/catalogue/*', '/api/backup']) app.use(path, ownerOnly);

  app.put('/api/settings', async (c) => {
    const { settings, version } = await c.req.json<{ settings: Settings; version: number }>();
    return c.json({ version: saveSettings(db, settings, version) });
  });

  app.get('/api/users', (c) => c.json(listUsers(db)));
  app.post('/api/users', async (c) => {
    const input = await c.req.json<{ name: unknown; username: unknown; role: unknown; password: unknown }>();
    return c.json(addUser(db, input, await hashPassword(checkNew(input.password))));
  });
  app.patch('/api/users/:id', async (c) => {
    const { password, ...changes } = await c.req.json<{ name?: unknown; role?: unknown; active?: unknown; password?: unknown }>();
    const hash = password === undefined ? undefined : await hashPassword(checkNew(password));
    const user = changeUser(db, c.req.param('id'), changes, hash);
    // The owner's own new password shouldn't log them out.
    if (hash && user.id === c.get('user').id) logIn(c, user);
    return c.json(user);
  });

  app.put('/api/catalogue/:id', async (c) => {
    saveCatalogueItem(db, { ...(await c.req.json<CatalogueItem>()), id: c.req.param('id') });
    return c.json({ ok: true });
  });
  app.delete('/api/catalogue/:id', (c) => {
    deleteCatalogueItem(db, c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/backup', (c) => {
    const file = join(tmpdir(), `squarefoot-${randomUUID()}.db`);
    try {
      copyDb(db, file);
      const name = `squarefoot-${new Date().toISOString().slice(0, 10)}.db`;
      return c.body(readFileSync(file), 200, {
        'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${name}"`,
      });
    } finally {
      rmSync(file, { force: true });
    }
  });

  return app;
}


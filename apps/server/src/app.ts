import { randomUUID } from 'node:crypto';
import {
  can, indianDate, JOB_RIGHTS, priceJob, type CatalogueItem, type Customer, type MaterialUsage, type Order, type PricingMode, type Right,
  type SessionInfo, type Settings, type StartData, type User,
} from '@squarefoot/core';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { stream } from 'hono/streaming';
import { createMiddleware } from 'hono/factory';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { makeBackup } from './backup';
import type { Db } from './db';
import { cancelBill, issueDocument, listDocuments, readDocument } from './documents';
import { checkPassword, hashPassword, hashToken, MIN_PASSWORD, newToken } from './passwords';
import { Problem } from './problem';
import {
  addUser, changeUser, customersFor, deleteCatalogueItem, deleteCustomer, fillDb, findUser, hasUsers, isOrder, listCatalogue, listCustomers, listJobs,
  listUsers, orderFor, readJob, readSettings, saveCatalogueItem, saveCustomer, saveJob, saveSettings, settingsFor, withRates,
  type ImportData,
} from './store';

const COOKIE = 'squarefoot';
const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30;
/** Wrong passwords for one login name from one computer, and for all names from one computer. */
const TRIES = { forName: 8, forComputer: 40, ms: 15 * 60 * 1000 };
const BACKUP_PART = 256 * 1024;
const MAX_BODY = 20 * 1024 * 1024;

export interface AppOptions {
  /** True if the request comes from the computer that runs the server. */
  isLocal: (c: Context) => boolean;
  /** The computer the request comes from. */
  addressOf: (c: Context) => string;
  /** On the internet, the login only goes over HTTPS. */
  secure: boolean;
}

type Env = { Variables: { user: User } };

export function createApp(db: Db, { isLocal, addressOf, secure }: AppOptions) {
  const app = new Hono<Env>();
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

  const currentUser = async (c: Context): Promise<User | null> => {
    const token = getCookie(c, COOKIE);
    if (!token) return null;
    const [session] = await db.query<{ userId: string }>(
      'SELECT "userId" FROM squarefoot.sessions WHERE "tokenHash" = $1 AND "expiresAt" > $2', [hashToken(token), new Date().toISOString()],
    );
    const found = session && (await findUser(db, { id: session.userId }));
    if (!found?.active) return null;
    const { password: _, ...user } = found;
    return user;
  };
  const logIn = async (c: Context, user: User) => {
    const token = newToken();
    const expires = new Date(Date.now() + SESSION_DAYS * DAY_MS);
    await db.query('DELETE FROM squarefoot.sessions WHERE "expiresAt" < $1', [new Date().toISOString()]);
    await db.query('INSERT INTO squarefoot.sessions ("tokenHash", "userId", "expiresAt") VALUES ($1, $2, $3)', [hashToken(token), user.id, expires.toISOString()]);
    setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Strict', path: '/', expires, secure });
  };
  /** Counts a try, and gives how many there are in these 15 minutes. */
  const countTry = async (key: string): Promise<number> => {
    const time = Date.now();
    const [row] = await db.query<{ count: number }>(
      `INSERT INTO squarefoot.tries AS t (key, count, until) VALUES ($1, 1, $2)
       ON CONFLICT (key) DO UPDATE SET count = CASE WHEN t.until < $3 THEN 1 ELSE t.count + 1 END,
         until = CASE WHEN t.until < $3 THEN excluded.until ELSE t.until END
       RETURNING count`,
      [key, time + TRIES.ms, time],
    );
    return row!.count;
  };
  const checkNew = (password: unknown): string => {
    if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > 200) {
      throw new Problem(400, `A password needs at least ${MIN_PASSWORD} characters`);
    }
    return password;
  };

  // Without being logged in

  app.get('/api/session', async (c) =>
    c.json({ user: await currentUser(c), needsSetup: !(await hasUsers(db)), canSetUp: isLocal(c) } satisfies SessionInfo));

  app.post('/api/setup', async (c) => {
    if (!isLocal(c)) throw new Problem(403, 'Do this on the computer that runs the app');
    const input = await c.req.json<{ name: unknown; username: unknown; password: unknown; data?: ImportData }>();
    const password = await hashPassword(checkNew(input.password));
    const owner = await db.transaction(async (tx) => {
      if (await hasUsers(tx)) throw new Problem(400, 'The owner already exists. Log in instead.');
      const user = await addUser(tx, { ...input, role: 'owner' }, password);
      await fillDb(tx, user, input.data);
      return user;
    });
    await logIn(c, owner);
    return c.json({ ok: true });
  });

  app.post('/api/login', async (c) => {
    const { username, password } = await c.req.json<{ username: unknown; password: unknown }>();
    if (typeof username !== 'string' || typeof password !== 'string') throw new Problem(400, 'Enter your user ID and password');
    const name = username.trim().toLowerCase();
    const [byName, byComputer] = [`${name.slice(0, 40)} ${addressOf(c)}`, addressOf(c)];
    // Counted before checking, so that many tries at once don't get through.
    if ((await countTry(byName)) > TRIES.forName || (await countTry(byComputer)) > TRIES.forComputer) {
      throw new Problem(429, 'Too many tries. Wait 15 minutes, or ask the owner for a new password.');
    }
    const user = await findUser(db, { username: name });
    const isRight = await checkPassword(password.slice(0, 200), user?.password ?? (await nobody));
    if (!user || !isRight || !user.active) throw new Problem(401, 'The user ID or password isn’t right');
    await db.query('DELETE FROM squarefoot.tries WHERE key IN ($1, $2) OR until < $3', [byName, byComputer, Date.now()]);
    await logIn(c, user);
    return c.json({ ok: true });
  });

  app.post('/api/logout', async (c) => {
    const token = getCookie(c, COOKIE);
    if (token) await db.query('DELETE FROM squarefoot.sessions WHERE "tokenHash" = $1', [hashToken(token)]);
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  // For everyone who is logged in

  app.use('/api/*', async (c, next) => {
    const user = await currentUser(c);
    if (!user) throw new Problem(401, 'Log in again', 'login');
    c.set('user', user);
    await next();
  });

  app.get('/api/start', async (c) => {
    const user = c.get('user');
    const [{ settings, version }, customers, jobs, catalogue] =
      await Promise.all([readSettings(db), listCustomers(db), listJobs(db), listCatalogue(db)]);
    return c.json({
      user, settings: await settingsFor(db, user, settings), settingsVersion: version,
      // Only what their work needs
      customers: can(user, ...JOB_RIGHTS) ? customersFor(user, customers) : [],
      jobs: can(user, ...JOB_RIGHTS) ? jobs : [],
      catalogue: can(user, 'jobs', 'products') ? catalogue : [],
    } satisfies StartData);
  });

  app.post('/api/password', async (c) => {
    const { current, password } = await c.req.json<{ current: unknown; password: unknown }>();
    const user = c.get('user');
    if (typeof current !== 'string' || !(await checkPassword(current, (await findUser(db, { id: user.id }))!.password))) {
      throw new Problem(400, 'Your current password isn’t right');
    }
    await changeUser(db, user.id, {}, await hashPassword(checkNew(password)));
    await logIn(c, user);
    return c.json({ ok: true });
  });

  /** For someone with at least one of these rights. */
  const needs = (...anyOf: Right[]) => createMiddleware<Env>(async (c, next) => {
    if (!can(c.get('user'), ...anyOf)) throw new Problem(403, 'You don’t have the right to do this');
    await next();
  });

  // A bill can need the customer's state or address.
  app.put('/api/customers/:id', needs('jobs', 'bills'), async (c) => {
    await saveCustomer(db, { ...(await c.req.json<Customer>()), id: c.req.param('id') });
    return c.json({ ok: true });
  });
  app.delete('/api/customers/:id', needs('jobs'), async (c) => {
    await deleteCustomer(db, c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/jobs/:id', needs(...JOB_RIGHTS), async (c) => {
    const job = await readJob(db, c.req.param('id'));
    if (!job) throw new Problem(404, 'This job doesn’t exist');
    return c.json({ order: await orderFor(db, c.get('user'), job.order), version: job.version });
  });
  app.put('/api/jobs/:id', needs('jobs', 'cutting'), async (c) => {
    const { order, version } = await c.req.json<{ order: Order; version: number }>();
    return c.json(await saveJob(db, c.get('user'), { ...order, id: c.req.param('id') }, version));
  });

  /** The price for staff, whose browser doesn't have the rates to work it out. */
  app.post('/api/price', needs('quotations', 'bills'), async (c) => {
    const input = await c.req.json<{ order: Order; perMaterial: MaterialUsage[]; pricing: PricingMode; stateCode: string }>();
    if (!isOrder(input.order) || !Array.isArray(input.perMaterial)) throw new Problem(400, 'The job isn’t complete');
    const order = await withRates(db, c.get('user'), input.order, (await readJob(db, input.order.id))?.order);
    const { amounts, noRate } = priceJob(
      order, { sheets: [], unplaced: [], perMaterial: input.perMaterial }, { stateCode: input.stateCode }, input.pricing,
    );
    return c.json({ amounts, noRate });
  });

  app.get('/api/documents', async (c) => c.json(await listDocuments(db, c.get('user'))));
  app.get('/api/documents/:id', async (c) => c.json(await readDocument(db, c.get('user'), c.req.param('id'))));
  app.post('/api/documents', async (c) => c.json(await issueDocument(db, c.get('user'), await c.req.json(), new Date())));
  app.post('/api/documents/:id/cancel', needs('cancelBills'), async (c) => {
    const { reason } = await c.req.json<{ reason: unknown }>();
    return c.json(await cancelBill(db, c.get('user'), c.req.param('id'), reason, new Date()));
  });

  // Only for the owner

  const ownerOnly = async (c: Context<Env>, next: () => Promise<void>) => {
    if (c.get('user').role !== 'owner') throw new Problem(403, 'Only the owner can do this');
    await next();
  };
  for (const path of ['/api/settings', '/api/users', '/api/users/*', '/api/catalogue/*', '/api/backup']) app.use(path, ownerOnly);

  app.put('/api/settings', async (c) => {
    const { settings, version } = await c.req.json<{ settings: Settings; version: number }>();
    return c.json({ version: await saveSettings(db, settings, version) });
  });

  app.get('/api/users', async (c) => c.json(await listUsers(db)));
  app.post('/api/users', async (c) => {
    const input = await c.req.json<{ name: unknown; username?: unknown; role: unknown; rights?: unknown; password: unknown }>();
    return c.json(await addUser(db, input, await hashPassword(checkNew(input.password))));
  });
  app.patch('/api/users/:id', async (c) => {
    const { password, ...changes } = await c.req.json<{ name?: unknown; role?: unknown; rights?: unknown; active?: unknown; password?: unknown }>();
    const hash = password === undefined ? undefined : await hashPassword(checkNew(password));
    const user = await changeUser(db, c.req.param('id'), changes, hash);
    // The owner's own new password shouldn't log them out.
    if (hash && user.id === c.get('user').id) await logIn(c, user);
    return c.json(user);
  });

  app.put('/api/catalogue/:id', async (c) => {
    await saveCatalogueItem(db, { ...(await c.req.json<CatalogueItem>()), id: c.req.param('id') });
    return c.json({ ok: true });
  });
  app.delete('/api/catalogue/:id', async (c) => {
    await deleteCatalogueItem(db, c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/backup', async (c) => {
    const file = await makeBackup(db);
    c.header('Content-Type', 'application/gzip');
    c.header('Content-Disposition', `attachment; filename="squarefoot-${indianDate(new Date())}.json.gz"`);
    // In parts, as Vercel doesn't send large answers in one go.
    return stream(c, async (to) => {
      for (let at = 0; at < file.length; at += BACKUP_PART) await to.write(file.subarray(at, at + BACKUP_PART));
    });
  });

  return app;
}


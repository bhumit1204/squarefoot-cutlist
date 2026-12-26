import { getRequestListener } from '@hono/node-server';
import type { Hono } from 'hono';
import { createApp } from './app';
import { connectPostgres, migrate } from './db';
import { openNotify, reportError } from './errorReports';
import { openFiles } from './files';
import { openWhatsApp } from './whatsapp';

/** The server on Vercel. It has no computer of its own, so everything is in Supabase. */
async function start() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is missing. Add it on Vercel under Settings, Environment Variables, then redeploy.');
  const db = connectPostgres(url);
  await migrate(db);
  return createApp(db, {
    // The owner is made from the office computer, so that nobody on the internet can be first.
    isLocal: () => false,
    // Vercel sets this itself, so a visitor can't make one up.
    addressOf: (c) => c.req.header('x-real-ip') ?? '',
    secure: true,
    files: openFiles(process.env),
    notify: openNotify(process.env),
    whatsApp: openWhatsApp(process.env),
    nightSecret: process.env.CRON_SECRET,
  });
}

let app: Promise<Pick<Hono, 'fetch'>> | undefined;

export default getRequestListener(async (request) => {
  app ??= start();
  try {
    return await (await app).fetch(request);
  } catch (error) {
    // Try again with the next request.
    app = undefined;
    const { code, message } = error as Error & { code?: string };
    console.error('The server could not start:', code ?? message);
    await reportError(null, openNotify(process.env), error, 'start of the server');
    return Response.json({ error: 'The database can’t be reached. The log on Vercel shows why.' }, { status: 500 });
  }
});

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { bundleServer } from './bundle';
import { SECURITY_HEADERS } from './src/headers';

/**
 * Puts the built web app and the server in .vercel/output, in the layout Vercel describes at
 * https://vercel.com/docs/build-output-api. Run by `pnpm build:vercel`, after the web app is built.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const OUTPUT = join(ROOT, '.vercel/output');
const FUNCTION = join(OUTPUT, 'functions/api.func');
const writeJson = (file: string, content: unknown) => writeFileSync(file, JSON.stringify(content, null, 2));

rmSync(OUTPUT, { recursive: true, force: true });
mkdirSync(FUNCTION, { recursive: true });
cpSync(join(ROOT, 'apps/web/dist'), join(OUTPUT, 'static'), { recursive: true });
await bundleServer(join(import.meta.dirname, 'src/vercel.ts'), FUNCTION);
writeJson(join(FUNCTION, '.vc-config.json'), {
  runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, supportsResponseStreaming: true,
  // Mumbai, next to the database
  regions: ['bom1'], maxDuration: 60,
});
writeJson(join(OUTPUT, 'config.json'), {
  version: 3,
  // At 2 at night in India: a backup, and PDFs that still have to be stored
  crons: [{ path: '/api/night', schedule: '30 20 * * *' }],
  routes: [
    { src: '/(.*)', headers: SECURITY_HEADERS, continue: true },
    { src: '/assets/(.*)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '/api/(.*)', dest: '/api' },
    { handle: 'filesystem' },
  ],
});
console.log('Ready for Vercel in .vercel/output');

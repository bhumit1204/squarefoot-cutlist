import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { build } from 'esbuild';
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
// For the PDFs of bills
cpSync(join(import.meta.dirname, 'fonts'), join(FUNCTION, 'fonts'), { recursive: true });

const { metafile } = await build({
  entryPoints: [join(import.meta.dirname, 'src/vercel.ts')], outfile: join(FUNCTION, 'index.mjs'),
  metafile: true, bundle: true, platform: 'node', target: 'node22', format: 'esm',
  // Only for the built-in database, which isn't used there
  external: ['@electric-sql/pglite'],
  // Some packages still ask for `require`
  banner: { js: "import { createRequire as requireFrom } from 'node:module'; const require = requireFrom(import.meta.url);" },
});
// The PDF code reads this file from its own folder, which is the bundle's now.
const properties = Object.keys(metafile.inputs).find((file) => file.includes('/unicode-properties/'));
if (!properties) throw new Error('The data for PDFs was not found');
cpSync(resolve(dirname(properties), 'data.trie'), join(FUNCTION, 'data.trie'));
writeJson(join(FUNCTION, '.vc-config.json'), {
  runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, supportsResponseStreaming: true,
  // Mumbai, next to the database
  regions: ['bom1'], maxDuration: 60,
});
writeJson(join(OUTPUT, 'config.json'), {
  version: 3,
  routes: [
    { src: '/(.*)', headers: SECURITY_HEADERS, continue: true },
    { src: '/assets/(.*)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '/api/(.*)', dest: '/api' },
    { handle: 'filesystem' },
  ],
});
console.log('Ready for Vercel in .vercel/output');

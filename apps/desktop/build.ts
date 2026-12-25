import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOGO } from '@squarefoot/core';
import { build } from 'esbuild';
import { bundleServer } from '../server/bundle';

/** Makes the desktop app in the build folder. The web app must be built first, which `pnpm desktop` does. */
const BUILD = join(import.meta.dirname, 'build');
rmSync(BUILD, { recursive: true, force: true });
mkdirSync(BUILD);

await Promise.all([
  // open.ts finds the .env file, the data and the web app from here, so this folder has to stay three levels deep.
  bundleServer(join(import.meta.dirname, '../server/src/desktop.ts'), BUILD),
  build({
    entryPoints: ['main', 'preload', 'choosePreload'].map((name) => join(import.meta.dirname, `src/${name}.ts`)),
    outdir: BUILD, outExtension: { '.js': '.cjs' }, bundle: true, platform: 'node', target: 'node22', format: 'cjs', external: ['electron'],
  }),
]);

const logo = `<svg viewBox="0 0 ${LOGO.width} ${LOGO.fullHeight}" fill-rule="evenodd" role="img" aria-label="SquareFoot Innovations"><path d="${LOGO.mark}${LOGO.name}${LOGO.tagline}" /></svg>`;
writeFileSync(join(BUILD, 'choose.html'), readFileSync(join(import.meta.dirname, 'src/choose.html'), 'utf8').replace('<!-- logo -->', logo));

/** Shown while the database is being opened. */
writeFileSync(join(BUILD, 'loading.html'), `<!doctype html>
<meta charset="utf-8" />
<title>SquareFoot Innovations</title>
<style>
  body { display: grid; place-content: center; justify-items: center; gap: 24px; height: 100vh; margin: 0; background: #efebe3; color: #5c5a54; font: 14px system-ui, sans-serif; }
  svg { width: 260px; fill: ${LOGO.colour}; }
</style>
${logo}
<p role="status">Opening…</p>
`);

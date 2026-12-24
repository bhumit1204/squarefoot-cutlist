import { cpSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { build } from 'esbuild';

/** Makes one file of the server, index.mjs, with the files it reads for PDFs next to it. For Vercel and the desktop app. */
export async function bundleServer(entry: string, folder: string): Promise<void> {
  cpSync(join(import.meta.dirname, 'fonts'), join(folder, 'fonts'), { recursive: true });
  const { metafile } = await build({
    entryPoints: [entry], outfile: join(folder, 'index.mjs'),
    metafile: true, bundle: true, platform: 'node', target: 'node22', format: 'esm',
    // The built-in database has files of its own. It isn't used on Vercel.
    external: ['@electric-sql/pglite'],
    // Some packages still ask for `require`
    banner: { js: "import { createRequire as requireFrom } from 'node:module'; const require = requireFrom(import.meta.url);" },
  });
  // The PDF code reads this file from its own folder, which is the bundle's now.
  const properties = Object.keys(metafile.inputs).find((file) => file.includes('/unicode-properties/'));
  if (!properties) throw new Error('The data for PDFs was not found');
  cpSync(resolve(dirname(properties), 'data.trie'), join(folder, 'data.trie'));
}

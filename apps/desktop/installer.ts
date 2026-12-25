import { cpSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Arch, build, Platform } from 'electron-builder';

/**
 * Makes the installer for Windows in the release folder. Run by `pnpm installer`, after the build.
 * `--folder` makes only the unpacked app for the computer this runs on, to test it.
 */
const HERE = import.meta.dirname;
const RELEASE = join(HERE, 'release');
const APP = join(RELEASE, 'app');
const SERVER = join(RELEASE, 'server');
const NAME = 'SquareFoot Innovations';
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as { version: string };
const { version } = read(join(HERE, 'package.json'));

// The window. Not in a folder named build, which electron-builder leaves out.
rmSync(RELEASE, { recursive: true, force: true });
mkdirSync(APP, { recursive: true });
for (const file of ['main.cjs', 'preload.cjs', 'choosePreload.cjs', 'loading.html', 'choose.html']) cpSync(join(HERE, 'build', file), join(APP, 'code', file));
cpSync(join(HERE, 'icon.png'), join(APP, 'icon.png'));
writeFileSync(join(APP, 'package.json'), JSON.stringify({ name: 'squarefoot', version, description: NAME, author: NAME, main: 'code/main.cjs' }, null, 2));

// The server with its pages and database, for those who work on one computer
for (const file of ['index.mjs', 'data.trie', 'fonts']) cpSync(join(HERE, 'build', file), join(SERVER, file), { recursive: true });
cpSync(resolve(HERE, '../web/dist'), join(SERVER, 'web'), { recursive: true });
cpSync(realpathSync(join(HERE, 'node_modules/@electric-sql/pglite')), join(SERVER, 'node_modules/@electric-sql/pglite'), { recursive: true, dereference: true });

const isFolder = process.argv.includes('--folder');
await build({
  targets: isFolder ? Platform.current().createTarget('dir') : Platform.WINDOWS.createTarget('nsis', Arch.x64),
  publish: 'never',
  projectDir: APP,
  config: {
    appId: 'in.squarefoot.cutlist', productName: NAME,
    electronVersion: read(join(HERE, 'node_modules/electron/package.json')).version,
    directories: { app: APP, output: join(RELEASE, 'out') },
    npmRebuild: false, publish: null,
    // node_modules is only taken along when it is named itself.
    extraResources: [{ from: SERVER, to: 'server' }, { from: join(SERVER, 'node_modules'), to: 'server/node_modules' }],
    // The older tools can't be unpacked on Windows without administrator rights.
    toolsets: { winCodeSign: '1.1.0' },
    win: { icon: join(HERE, 'icon.png') },
    linux: { icon: join(HERE, 'icon.png'), category: 'Office' },
    // One click, for this Windows user only, so it needs no administrator. Removing the app keeps the data.
    nsis: { oneClick: true, perMachine: false, deleteAppDataOnUninstall: false, artifactName: 'SquareFoot-Setup-${version}.exe', shortcutName: NAME },
  },
});
console.log(`\nReady: ${join(RELEASE, 'out')}`);

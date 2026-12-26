import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, net, session, shell, utilityProcess, type MessageBoxSyncOptions, type UtilityProcess } from 'electron';
import { readPlace, savePlace, toOrigin } from './place';

const NAME = 'SquareFoot Innovations';
/** Always the same, as the browser part remembers the login by address. Not one that `pnpm start` or `pnpm dev` uses. */
const PORT = Number(process.env.SQUAREFOOT_DESKTOP_PORT ?? 8790);
const LOCAL = `http://localhost:${PORT}`;
const ICON = join(__dirname, '../icon.png');
/** To close the database. After that, the server is stopped anyway. */
const PATIENCE_MS = 5000;
/** Installed, it has its own place for data and asks where the office's data is. Started with `pnpm desktop`, it uses this project's. */
const isInstalled = app.isPackaged;
const placeFile = () => join(app.getPath('userData'), 'place.json');

let win: BrowserWindow | null = null;
let server: UtilityProcess | null = null;
let isClosing = false;
/** Where the pages come from: this computer, or the address of the office. */
let address = LOCAL;

/** Resolves when the app can be opened. If the server stops by itself, this says why and ends the program. */
function startServer(): Promise<void> {
  return new Promise((ready) => {
    let errors = '';
    const folder = isInstalled ? join(process.resourcesPath, 'server') : __dirname;
    const home = app.getPath('userData');
    server = utilityProcess.fork(join(folder, 'index.mjs'), [String(PORT)], {
      stdio: 'pipe', serviceName: 'SquareFoot server',
      env: { ...process.env, ...(isInstalled && { SQUAREFOOT_HOME: home, SQUAREFOOT_WEB: join(folder, 'web') }) },
    });
    server.stdout?.on('data', (text: Buffer) => process.stdout.write(text));
    server.stderr?.on('data', (text: Buffer) => {
      process.stderr.write(text);
      errors = (errors + String(text)).slice(-1500);
    });
    server.once('message', () => ready());
    server.once('exit', () => {
      server = null;
      if (isClosing) return;
      dialog.showErrorBox(`${NAME} can’t go on`, errors.trim() || 'It stopped without a reason. Please open it again.');
      app.exit(1);
    });
  });
}

/** After the last window is closed. Lets the server close the database first. */
app.on('will-quit', (event) => {
  if (!server) return;
  event.preventDefault();
  if (isClosing) return;
  isClosing = true;
  const timer = setTimeout(() => server?.kill(), PATIENCE_MS);
  server.once('exit', () => {
    clearTimeout(timer);
    app.quit();
  });
  server.postMessage('close');
});
app.on('window-all-closed', () => app.quit());

/** Every window stays on this app, whatever is clicked. */
app.on('web-contents-created', (_, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    // Messages to customers open in WhatsApp or the browser. Nothing else does.
    if (URL.canParse(url) && new URL(url).origin === 'https://wa.me') void shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event) => {
    if (new URL(event.url).origin !== address) event.preventDefault();
  });
});

function openWindow(preload: 'preload' | 'choosePreload') {
  win = new BrowserWindow({
    title: NAME, icon: ICON, width: 1440, height: 900, minWidth: 390, minHeight: 500, show: false,
    backgroundColor: '#efebe3', autoHideMenuBar: true,
    // Checking the spelling would fetch a dictionary from Google, and mark names and sizes as wrong.
    webPreferences: { preload: join(__dirname, `${preload}.cjs`), spellcheck: false },
  });
  win.once('ready-to-show', () => {
    win?.maximize();
    win?.show();
  });
  const opened = win;
  opened.on('closed', () => {
    if (win !== opened) return;
    win = null;
    if (!isChoosingAgain) return;
    rmSync(placeFile(), { force: true });
    app.relaunch();
  });
  // The page stops this only while a change isn't saved yet.
  win.webContents.on('will-prevent-unload', (event) => {
    if (ask('Some changes aren’t saved yet. Close and lose them?', 'Close and lose them')) event.preventDefault();
    else isChoosingAgain = false;
  });
  return opened;
}

/** 'Change where the data is' was clicked. The place is forgotten once the window did close. */
let isChoosingAgain = false;

function ask(message: string, yes = 'OK'): boolean {
  const options: MessageBoxSyncOptions = { type: 'question', title: NAME, message, buttons: [yes, 'Cancel'], defaultId: 0, cancelId: 1, noLink: true };
  return (win ? dialog.showMessageBoxSync(win, options) : dialog.showMessageBoxSync(options)) === 0;
}
ipcMain.on('confirm', (event, question) => {
  event.returnValue = event.sender === win?.webContents && ask(String(question));
});

/** Makes the pages as they come out of the printer, and shows them in a window with a print button. */
async function printPreview() {
  if (!win) return;
  const folder = mkdtempSync(join(tmpdir(), 'squarefoot-'));
  const remove = () => rmSync(folder, { recursive: true, force: true });
  try {
    const file = join(folder, 'Print.pdf');
    writeFileSync(file, await win.webContents.printToPDF({ preferCSSPageSize: true }));
    const preview = new BrowserWindow({ title: 'Print', icon: ICON, parent: win, width: 1000, height: 860, autoHideMenuBar: true, webPreferences: { plugins: true, spellcheck: false } });
    preview.removeMenu();
    // The file has names and amounts of customers, so it doesn't stay.
    preview.on('closed', remove);
    await preview.loadFile(file);
  } catch (error) {
    remove();
    dialog.showErrorBox('This can’t be printed', (error as Error).message);
  }
}
ipcMain.on('print', (event) => {
  if (event.sender === win?.webContents) void printPreview();
});

const changePlace = {
  label: 'Change where the data is…',
  click: () => {
    if (!ask('Open the app from another place? Nothing is deleted. It asks for the place when it opens again.', 'Choose again')) return;
    isChoosingAgain = true;
    win?.close();
  },
};
Menu.setApplicationMenu(Menu.buildFromTemplate([
  {
    label: 'File',
    submenu: [
      { label: 'Print', accelerator: 'CmdOrCtrl+P', click: () => void printPreview() }, ...(isInstalled ? [changePlace] : []),
      { type: 'separator' }, { role: 'quit' },
    ],
  },
  { role: 'editMenu' },
  {
    label: 'View',
    submenu: [{ role: 'reload' }, { type: 'separator' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { type: 'separator' }, { role: 'togglefullscreen' }],
  },
  { label: 'Help', submenu: [{ label: `Version ${app.getVersion()}`, enabled: false }] },
]));

/** The address after any redirect, if the app answers there. */
async function findApp(typed: string): Promise<string> {
  const origin = toOrigin(typed);
  const response = await net.fetch(`${origin}/api/session`, { signal: AbortSignal.timeout(PATIENCE_MS * 2) }).catch(() => null);
  const reply = (await response?.json().catch(() => null)) as { needsSetup?: boolean } | null | undefined;
  if (typeof reply?.needsSetup !== 'boolean') throw new Error('The app doesn’t answer at this address. Check it, and the internet connection');
  return toOrigin(response!.url || origin);
}

/** The first time, and after 'Change where the data is'. The window is closed once the app was found. */
function choosePlace(): Promise<void> {
  const chooser = openWindow('choosePreload');
  void chooser.loadFile(join(__dirname, 'choose.html'));
  return new Promise((done) => {
    ipcMain.handle('place', async (event, typed: string | null) => {
      if (event.sender !== chooser.webContents) return null;
      try {
        savePlace(placeFile(), { address: typed === null ? null : await findApp(String(typed)) });
      } catch (error) {
        return (error as Error).message;
      }
      ipcMain.removeHandler('place');
      done();
      return null;
    });
  });
}

async function start() {
  await app.whenReady();
  // The app needs no camera, location, notifications and so on.
  session.defaultSession.setPermissionRequestHandler((_, __, answer) => answer(false));
  if (isInstalled && !readPlace(placeFile())) await choosePlace();
  const chooser = win;
  const opened = openWindow('preload');
  chooser?.destroy();
  void opened.loadFile(join(__dirname, 'loading.html'));

  const chosen = isInstalled ? readPlace(placeFile())?.address : null;
  if (chosen) address = chosen;
  else await startServer();
  // Until it works, as the internet can be away for a moment.
  while (!opened.isDestroyed()) {
    try {
      return await opened.loadURL(address);
    } catch (error) {
      if (opened.isDestroyed()) return;
      console.error((error as Error).message);
      if (!ask(`SquareFoot can’t be reached at ${address}. Check the internet connection.`, 'Try again')) return opened.close();
    }
  }
}

// 3D views on computers without a usable graphics card. They are slower there. Only our own pages are shown.
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
// Trying it from the project stays apart from the installed app.
app.setName(isInstalled ? NAME : `${NAME} (project)`);
app.setAppUserModelId('in.squarefoot.cutlist');
// Opening it twice shows the window that is there.
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  void start();
} else {
  app.quit();
}

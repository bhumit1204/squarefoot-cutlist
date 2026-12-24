import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, session, utilityProcess, type MessageBoxSyncOptions, type UtilityProcess } from 'electron';

const NAME = 'SquareFoot Innovations';
/** Always the same, as the browser part remembers the login by address. Not one that `pnpm start` or `pnpm dev` uses. */
const PORT = Number(process.env.SQUAREFOOT_DESKTOP_PORT ?? 8790);
const ADDRESS = `http://localhost:${PORT}`;
const ICON = join(__dirname, '../icon.png');
/** To close the database. After that, the server is stopped anyway. */
const PATIENCE_MS = 5000;

let win: BrowserWindow | null = null;
let server: UtilityProcess | null = null;
let isClosing = false;

/** Resolves when the app can be opened. If the server stops by itself, this says why and ends the program. */
function startServer(): Promise<void> {
  return new Promise((ready) => {
    let errors = '';
    server = utilityProcess.fork(join(__dirname, 'index.mjs'), [String(PORT)], { stdio: 'pipe', serviceName: 'SquareFoot server' });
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
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event) => {
    if (new URL(event.url).origin !== ADDRESS) event.preventDefault();
  });
});

function openWindow() {
  win = new BrowserWindow({
    title: NAME, icon: ICON, width: 1440, height: 900, minWidth: 390, minHeight: 500, show: false,
    backgroundColor: '#efebe3', autoHideMenuBar: true,
    // Checking the spelling would fetch a dictionary from Google, and mark names and sizes as wrong.
    webPreferences: { preload: join(__dirname, 'preload.cjs'), spellcheck: false },
  });
  win.once('ready-to-show', () => {
    win?.maximize();
    win?.show();
  });
  win.on('closed', () => (win = null));
  // The page stops this only while a change isn't saved yet.
  win.webContents.on('will-prevent-unload', (event) => {
    if (ask('Some changes aren’t saved yet. Close and lose them?', 'Close and lose them')) event.preventDefault();
  });
  return win;
}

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

Menu.setApplicationMenu(Menu.buildFromTemplate([
  { label: 'File', submenu: [{ label: 'Print', accelerator: 'CmdOrCtrl+P', click: () => void printPreview() }, { type: 'separator' }, { role: 'quit' }] },
  { role: 'editMenu' },
  {
    label: 'View',
    submenu: [{ role: 'reload' }, { type: 'separator' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { type: 'separator' }, { role: 'togglefullscreen' }],
  },
]));

async function start() {
  await app.whenReady();
  // The app needs no camera, location, notifications and so on.
  session.defaultSession.setPermissionRequestHandler((_, __, answer) => answer(false));
  const opened = openWindow();
  void opened.loadFile(join(__dirname, 'loading.html'));
  await startServer();
  if (!opened.isDestroyed()) await opened.loadURL(ADDRESS);
}

// 3D views on computers without a usable graphics card. They are slower there. Only our own pages are shown.
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
app.setName(NAME);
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

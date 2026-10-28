// Plumb — thin Mac shell. Loads <Plumb folder>/app/plumb.html and reloads when it changes.
const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');

// Plumb folder = the folder that contains Plumb.app
const ROOT = path.resolve(process.execPath, '..', '..', '..', '..');
const DIRS = { app: path.join(ROOT, 'app'), projects: path.join(ROOT, 'Projects'), library: path.join(ROOT, 'Library'), exports: path.join(ROOT, 'Exports') };
for (const d of Object.values(DIRS)) { try { fs.mkdirSync(d, { recursive: true }); } catch (e) {} }
const PAGE = path.join(DIRS.app, 'plumb.html');
const RECOVERY = path.join(DIRS.projects, '.recovery.plumb');
app.setName('Plumb');

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, title: 'Plumb', backgroundColor: '#f4f3ef',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false, spellcheck: false },
  });
  if (fs.existsSync(PAGE)) win.loadFile(PAGE);
  else win.loadURL('data:text/html,' + encodeURIComponent(`<body style="font:15px system-ui;padding:40px">Plumb couldn't find <code>${PAGE}</code>.</body>`));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.on('closed', () => { win = null; });
}

// live updates: reload when app/plumb.html is replaced
let timer = null, lastM = 0;
function watch() {
  const check = () => {
    let m = 0; try { m = fs.statSync(PAGE).mtimeMs; } catch (e) { return; }
    if (lastM && m !== lastM) {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (!win) return;
        // ask the page to flush its recovery copy, then reload
        try { await win.webContents.executeJavaScript('window.plumb && window.plumb.ui && window.plumb.ui.autosave && window.plumb.ui.autosave(true)', true); } catch (e) {}
        setTimeout(() => win && win.loadFile(PAGE), 300);
      }, 800);
    }
    lastM = m;
  };
  check();
  try { fs.watch(DIRS.app, () => check()); } catch (e) {}
  setInterval(check, 3000); // fallback in case fs events are missed
}

// ---- native bridge ----
const writeAtomic = (p, data) => { const t = p + '.tmp'; fs.writeFileSync(t, data); fs.renameSync(t, p); };
const safe = (s) => String(s || 'Untitled').replace(/[\/\\:*?"<>|]+/g, '-').trim() || 'Untitled';

ipcMain.handle('saveProject', async (e, json, name, p) => {
  if (!p) {
    const r = await dialog.showSaveDialog(win, { title: 'Save project', defaultPath: path.join(DIRS.projects, safe(name).replace(/\.plumb$/i, '') + '.plumb'), filters: [{ name: 'Plumb project', extensions: ['plumb'] }] });
    if (r.canceled || !r.filePath) return null;
    p = r.filePath;
  }
  writeAtomic(p, json);
  return { path: p, name: path.basename(p) };
});
ipcMain.handle('openProject', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Open project', defaultPath: DIRS.projects, properties: ['openFile'], filters: [{ name: 'Plumb project', extensions: ['plumb', 'json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0];
  return { text: fs.readFileSync(p, 'utf8'), name: path.basename(p), path: p };
});
ipcMain.handle('saveFile', async (e, filename, bytes, kind) => {
  const ext = path.extname(filename).slice(1);
  const r = await dialog.showSaveDialog(win, { title: 'Export', defaultPath: path.join(DIRS.exports, safe(filename)), filters: ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : [] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(bytes));
  return { path: r.filePath, name: path.basename(r.filePath) };
});
ipcMain.handle('writeRecovery', async (e, json, p) => { writeAtomic(RECOVERY, JSON.stringify({ path: p || null, text: json })); return true; });
ipcMain.on('readRecoverySync', (e) => {
  try { const o = JSON.parse(fs.readFileSync(RECOVERY, 'utf8')); e.returnValue = o && o.text ? o : null; } catch (err) { e.returnValue = null; }
});
ipcMain.on('setTitle', (e, name, p) => { if (win) { win.setTitle(name ? `${name} — Plumb` : 'Plumb'); win.setRepresentedFilename(p || ''); } });
ipcMain.handle('showFolder', async (e, which) => { shell.openPath(DIRS[which] || ROOT); return true; });
ipcMain.handle('readLibrary', async (e, file) => { try { return fs.readFileSync(path.join(DIRS.library, path.basename(file)), 'utf8'); } catch (err) { return null; } });
ipcMain.handle('writeLibrary', async (e, file, text) => { writeAtomic(path.join(DIRS.library, path.basename(file)), text); return true; });
ipcMain.handle('paths', async () => ({ root: ROOT, ...DIRS }));

// ---- menus ----
function menu() {
  const send = (cmd) => () => win && win.webContents.executeJavaScript(`window.plumb && window.plumb.ui && window.plumb.ui.menuCommand && window.plumb.ui.menuCommand(${JSON.stringify(cmd)})`, true).catch(() => {});
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    { label: 'File', submenu: [
      { label: 'New', accelerator: 'Cmd+N', click: send('new') },
      { label: 'Open…', accelerator: 'Cmd+O', click: send('open') },
      { type: 'separator' },
      { label: 'Save', accelerator: 'Cmd+S', click: send('save') },
      { label: 'Save As…', accelerator: 'Shift+Cmd+S', click: send('saveas') },
      { type: 'separator' },
      { label: 'Show Plumb Folder', click: () => shell.openPath(ROOT) },
      { type: 'separator' }, { role: 'close' },
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ label: 'Reload', accelerator: 'Cmd+R', click: () => win && win.loadFile(PAGE) }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ]));
}

app.whenReady().then(() => { menu(); createWindow(); watch(); });
app.on('activate', () => { if (!win) createWindow(); });
app.on('window-all-closed', () => app.quit());

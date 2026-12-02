// Plumb — thin Mac shell. Loads <Plumb folder>/app/plumb.html and reloads when it changes.
const { app, BrowserWindow, ipcMain, dialog, Menu, shell, safeStorage, Tray, nativeImage } = require('electron');
const { makeCrewBridge } = require('./crew.js');
const { makeStudioStore, TRAY_PNG } = require('./studio.js');
const path = require('path');
const fs = require('fs');

// Plumb folder = the folder that contains Plumb.app
const ROOT = path.resolve(process.execPath, '..', '..', '..', '..');
const DIRS = { app: path.join(ROOT, 'app'), projects: path.join(ROOT, 'Projects'), library: path.join(ROOT, 'Library'), exports: path.join(ROOT, 'Exports'), backups: path.join(ROOT, 'Backups') };
for (const d of Object.values(DIRS)) { try { fs.mkdirSync(d, { recursive: true }); } catch (e) {} }
const PAGE = path.join(DIRS.app, 'plumb.html');
const SETTINGS = path.join(ROOT, 'Settings'); // crew key (encrypted) lives here
const RECOVERY = path.join(DIRS.projects, '.recovery.plumb');
const STUDIO = path.join(ROOT, 'Studio'); // company data: crew threads, members, spend
app.setName('Plumb');

let win = null;
// .plumb files opened from Finder (double-click, Open With, dropped on the Dock icon). macOS can send these
// before the window or page exists, so they wait until the page says it's listening.
const openQueue = []; let pageListening = false;
function readProjectFile(p) { try { return { text: fs.readFileSync(p, 'utf8'), name: path.basename(p), path: p }; } catch (err) { return { error: `Couldn’t open ${path.basename(p)}: ${err.message}` }; } }
function flushOpens() { if (!win || !pageListening) return; while (openQueue.length) win.webContents.send('openFile', readProjectFile(openQueue.shift())); }
app.on('open-file', (e, p) => { e.preventDefault(); openQueue.push(p); if (app.isReady()) { showWin(); flushOpens(); } });
ipcMain.on('openFileListening', () => { pageListening = true; flushOpens(); });
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, title: 'Plumb', backgroundColor: '#f4f3ef',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false, spellcheck: false, backgroundThrottling: false },
  });
  if (fs.existsSync(PAGE)) win.loadFile(PAGE);
  else win.loadURL('data:text/html,' + encodeURIComponent(`<body style="font:15px system-ui;padding:40px">Plumb couldn't find <code>${PAGE}</code>.</body>`));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  // with "keep the crew running" on, closing the window only hides it; the crew carries on and the menu bar icon brings it back
  win.on('close', (e) => { if (keepRunning() && !quitting) { e.preventDefault(); win.hide(); showTray(); } });
  win.webContents.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) pageListening = false; });
  win.on('closed', () => { win = null; pageListening = false; });
}

// ---- keep running in the menu bar (a setting, stored in Settings/shell.json) ----
let quitting = false, tray = null;
const SHELL = path.join(SETTINGS, 'shell.json');
const shellPrefs = () => { try { return JSON.parse(fs.readFileSync(SHELL, 'utf8')); } catch (e) { return {}; } };
const keepRunning = () => !!shellPrefs().keepRunning;
const showWin = () => { if (!win) createWindow(); else { win.show(); win.focus(); } };
function showTray() {
  if (tray) return;
  const img = nativeImage.createFromDataURL(TRAY_PNG); img.setTemplateImage(true);
  tray = new Tray(img.resize({ width: 18, height: 18 }));
  tray.setToolTip('Plumb: the crew is still running');
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Plumb', click: showWin }, { type: 'separator' }, { label: 'Quit Plumb', click: () => { quitting = true; app.quit(); } }]));
  tray.on('click', showWin);
}
app.on('before-quit', () => { quitting = true; });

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

// ---- automatic backups ----
// Backups/<project>/<project> 2026-10-28 14.05.33.plumb
//  - every save first copies the version being replaced
//  - while you work, the autosaved working copy is snapshotted every 10 minutes
// Each project keeps its 20 newest backups, plus the newest one of each day for 30 days.
const KEEP_RECENT = 20, KEEP_DAYS = 30, SNAP_EVERY = 10 * 60 * 1000;
const stamp = (d = new Date()) => { const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}`; };
const projectName = (p, name) => safe(p ? path.basename(p).replace(/\.(plumb|json)$/i, '') : (name || 'Unsaved work').replace(/\.(plumb|json)$/i, ''));
function backupDir(p, name) { const d = path.join(DIRS.backups, projectName(p, name)); fs.mkdirSync(d, { recursive: true }); return d; }
function writeBackup(p, name, text, note = '') {
  try {
    const d = backupDir(p, name); const base = `${projectName(p, name)} ${stamp()}${note ? ' ' + note : ''}`; let f = path.join(d, base + '.plumb');
    for (let i = 2; fs.existsSync(f); i++) f = path.join(d, `${base} (${i}).plumb`);
    writeAtomic(f, text); prune(d); return f;
  } catch (err) { console.error('backup failed', err); return null; }
}
function prune(d) {
  let files = []; try { files = fs.readdirSync(d).filter((f) => f.endsWith('.plumb')).map((f) => ({ f, t: fs.statSync(path.join(d, f)).mtimeMs })); } catch (e) { return; }
  files.sort((a, b) => b.t - a.t);
  const keep = new Set(files.slice(0, KEEP_RECENT).map((x) => x.f)); const days = new Set(); const cutoff = Date.now() - KEEP_DAYS * 864e5;
  for (const x of files) { const day = new Date(x.t).toDateString(); if (x.t >= cutoff && !days.has(day)) { days.add(day); keep.add(x.f); } }
  for (const x of files) if (!keep.has(x.f)) { try { fs.unlinkSync(path.join(d, x.f)); } catch (e) { /* leave it */ } }
}
const lastSnap = new Map();

ipcMain.handle('saveProject', async (e, json, name, p) => {
  if (!p) {
    const r = await dialog.showSaveDialog(win, { title: 'Save project', defaultPath: path.join(DIRS.projects, safe(name).replace(/\.plumb$/i, '') + '.plumb'), filters: [{ name: 'Plumb project', extensions: ['plumb'] }] });
    if (r.canceled || !r.filePath) return null;
    p = r.filePath;
  }
  // keep the version this save replaces
  try { if (fs.existsSync(p)) { const old = fs.readFileSync(p, 'utf8'); if (old !== json) writeBackup(p, name, old); } } catch (err) { console.error(err); }
  writeAtomic(p, json); lastSnap.set(p, Date.now());
  return { path: p, name: path.basename(p) };
});
// rename the open project's file in place (its name inside the file too), and move its backups along
ipcMain.handle('renameProject', async (e, p, name) => {
  try {
    if (!p || !fs.existsSync(p)) return { error: 'The project file has moved or been deleted, so it can’t be renamed. Use Save As to save it again.' };
    const base = safe(name).replace(/\.(plumb|json)$/i, ''); const ext = path.extname(p) || '.plumb';
    const np = path.join(path.dirname(p), base + ext);
    if (np !== p && fs.existsSync(np) && np.toLowerCase() !== p.toLowerCase()) return { error: `There’s already a file called “${base + ext}” in that folder.` };
    try { const j = JSON.parse(fs.readFileSync(p, 'utf8')); j.settings = { ...(j.settings || {}), name: String(name) }; writeAtomic(p, JSON.stringify(j)); } catch (err) { /* not readable as a project: rename the file anyway */ }
    if (np !== p) fs.renameSync(p, np);
    try { const ob = path.join(DIRS.backups, projectName(p)), nb = path.join(DIRS.backups, projectName(np)); if (ob !== nb && fs.existsSync(ob) && !fs.existsSync(nb)) fs.renameSync(ob, nb); } catch (err) { /* backups stay where they are */ }
    if (lastSnap.has(p)) { lastSnap.set(np, lastSnap.get(p)); lastSnap.delete(p); }
    return { path: np, name: path.basename(np) };
  } catch (err) { return { error: `Couldn’t rename the file: ${err.message}` }; }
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
ipcMain.handle('writeRecovery', async (e, json, p) => {
  writeAtomic(RECOVERY, JSON.stringify({ path: p || null, text: json }));
  // snapshot the working copy now and then, so unsaved work has backups too
  const key = p || '(unsaved)'; const now = Date.now();
  if (!lastSnap.has(key)) lastSnap.set(key, now);
  else if (now - lastSnap.get(key) >= SNAP_EVERY) { lastSnap.set(key, now); let nm = null; try { nm = JSON.parse(json)?.settings?.name || null; } catch (err) { /* ignore */ } writeBackup(p, nm, json, 'autosave'); }
  return true;
});
ipcMain.on('readRecoverySync', (e) => {
  try { const o = JSON.parse(fs.readFileSync(RECOVERY, 'utf8')); e.returnValue = o && o.text ? o : null; } catch (err) { e.returnValue = null; }
});
ipcMain.on('setTitle', (e, name, p) => { if (win) { win.setTitle(name ? `${name} — Plumb` : 'Plumb'); win.setRepresentedFilename(p || ''); } });
ipcMain.handle('showFolder', async (e, which) => { shell.openPath(DIRS[which] || ROOT); return true; });
ipcMain.handle('readLibrary', async (e, file) => { try { return fs.readFileSync(path.join(DIRS.library, path.basename(file)), 'utf8'); } catch (err) { return null; } });
ipcMain.handle('writeLibrary', async (e, file, text) => { writeAtomic(path.join(DIRS.library, path.basename(file)), text); return true; });
ipcMain.handle('paths', async () => ({ root: ROOT, ...DIRS }));

// ---- the AI crew: the API key stays here, encrypted; the page only sends requests ----
let crew = null;
const crewBridge = () => crew || (crew = makeCrewBridge({ safeStorage, fs, path, dir: SETTINGS }));
// every handler answers with { ok: false, error } instead of throwing, so the page can always say what went wrong
const safely = (fn) => async (...a) => { try { return await fn(...a); } catch (err) { return { ok: false, status: 0, error: `Plumb hit an error: ${err.message}` }; } };
ipcMain.handle('crewStatus', safely(async () => crewBridge().status()));
ipcMain.handle('crewSetKey', safely(async (e, key) => crewBridge().setKey(key)));
ipcMain.handle('crewClearKey', safely(async () => crewBridge().clearKey()));
ipcMain.handle('crewRequest', safely(async (e, body) => crewBridge().request(body)));

// ---- company data in the Studio folder ----
const studio = makeStudioStore({ fs, path, dir: STUDIO });
ipcMain.handle('studioRead', safely(async (e, name) => ({ ok: true, text: studio.read(name) })));
ipcMain.handle('studioWrite', safely(async (e, name, text) => ({ ok: studio.write(name, String(text)) })));
ipcMain.handle('shellGet', safely(async () => ({ ok: true, keepRunning: keepRunning() })));
ipcMain.handle('shellSetKeepRunning', safely(async (e, on) => {
  const p = { ...shellPrefs(), keepRunning: !!on }; fs.mkdirSync(SETTINGS, { recursive: true }); writeAtomic(SHELL, JSON.stringify(p));
  if (!on && tray) { tray.destroy(); tray = null; }
  return { ok: true, keepRunning: !!on };
}));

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
      { label: 'Rename…', click: send('rename') },
      { type: 'separator' },
      { label: 'Show Plumb Folder', click: () => shell.openPath(ROOT) },
      { label: 'Show Backups', click: () => { fs.mkdirSync(DIRS.backups, { recursive: true }); shell.openPath(DIRS.backups); } },
      { type: 'separator' }, { role: 'close' },
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ label: 'Reload', accelerator: 'Cmd+R', click: () => win && win.loadFile(PAGE) }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ]));
}

for (const a of process.argv.slice(1)) if (/\.plumb$/i.test(a) && fs.existsSync(a)) openQueue.push(path.resolve(a));
app.whenReady().then(() => { menu(); createWindow(); watch(); });
app.on('activate', () => showWin());
app.on('window-all-closed', () => app.quit());

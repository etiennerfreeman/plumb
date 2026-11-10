// The Mac shell's automatic backups, run against a fake Electron in a temporary Plumb folder.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module, { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const MAIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../electron/main.js');
let root, handlers, realExec, realLoad, realNow, now;

before(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'plumb-'));
  realExec = process.execPath; process.execPath = path.join(root, 'Plumb.app', 'Contents', 'MacOS', 'Plumb');
  handlers = {};
  const fake = {
    app: { setName() {}, whenReady: () => new Promise(() => {}), on() {} },
    BrowserWindow: class {}, Menu: { setApplicationMenu() {}, buildFromTemplate: () => ({}) }, shell: { openPath() {}, openExternal() {} },
    dialog: { showSaveDialog: async () => ({ canceled: true }), showOpenDialog: async () => ({ canceled: true }) },
    ipcMain: { handle: (k, fn) => { handlers[k] = fn; }, on: (k, fn) => { handlers[k] = fn; } },
  };
  realLoad = Module._load; Module._load = function (req, ...rest) { return req === 'electron' ? fake : realLoad.call(this, req, ...rest); };
  realNow = Date.now; now = realNow(); Date.now = () => now;
  createRequire(import.meta.url)(MAIN);
});
after(() => { Module._load = realLoad; process.execPath = realExec; Date.now = realNow; fs.rmSync(root, { recursive: true, force: true }); });

const backups = (name) => { const d = path.join(root, 'Backups', name); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.plumb')).sort() : []; };
const file = (s) => JSON.stringify({ app: 'plumb', format: 2, settings: { name: 'Deck' }, n: s });

test('saving over a project keeps the previous version as a backup', async () => {
  const p = path.join(root, 'Projects', 'Deck.plumb');
  await handlers.saveProject(null, file(1), 'Deck', p);
  assert.equal(backups('Deck').length, 0, 'nothing to back up on the first save');
  await handlers.saveProject(null, file(2), 'Deck', p);
  const b = backups('Deck'); assert.equal(b.length, 1);
  assert.equal(fs.readFileSync(path.join(root, 'Backups', 'Deck', b[0]), 'utf8'), file(1));
  assert.equal(fs.readFileSync(p, 'utf8'), file(2));
});

test('saving without changes does not add a backup', async () => {
  const p = path.join(root, 'Projects', 'Deck.plumb'); const n = backups('Deck').length;
  await handlers.saveProject(null, file(2), 'Deck', p);
  assert.equal(backups('Deck').length, n);
});

test('old backups are pruned to the 20 newest (plus one per day)', async () => {
  const p = path.join(root, 'Projects', 'Busy.plumb');
  for (let i = 0; i < 30; i++) { now += 1500; await handlers.saveProject(null, file(i), 'Busy', p); }
  const b = backups('Busy'); assert.ok(b.length <= 21 && b.length >= 20, `kept ${b.length}`);
});

test('unsaved work gets an autosave backup every 10 minutes', async () => {
  await handlers.writeRecovery(null, file('a'), null);
  assert.equal(backups('Deck').filter((f) => f.includes('autosave')).length, 0, 'not on the first autosave');
  now += 11 * 60 * 1000; await handlers.writeRecovery(null, file('b'), null);
  const auto = backups('Deck').filter((f) => f.includes('autosave')); assert.equal(auto.length, 1);
  assert.ok(fs.existsSync(path.join(root, 'Projects', '.recovery.plumb')), 'the recovery copy is still written');
});

test('rename: the file, the name inside it, and its backups folder move together', async () => {
  const p = path.join(root, 'Projects', 'Smith.plumb');
  await handlers.saveProject(null, file('one'), 'Smith', p); await handlers.saveProject(null, file('two'), 'Smith', p);
  assert.equal(backups('Smith').length, 1);
  const r = await handlers.renameProject(null, p, 'Smith Residence');
  assert.equal(r.path, path.join(root, 'Projects', 'Smith Residence.plumb'));
  assert.equal(fs.existsSync(p), false);
  const j = JSON.parse(fs.readFileSync(r.path, 'utf8'));
  assert.equal(j.settings.name, 'Smith Residence'); assert.equal(j.n, 'two', 'contents kept');
  assert.equal(backups('Smith').length, 0); assert.equal(backups('Smith Residence').length, 1, 'backups follow');
  // a name with characters a file can't have, and a name that's taken
  const q = (await handlers.renameProject(null, r.path, 'Smith: Phase 2/3')).path;
  assert.equal(path.basename(q), 'Smith- Phase 2-3.plumb');
  assert.equal(JSON.parse(fs.readFileSync(q, 'utf8')).settings.name, 'Smith: Phase 2/3');
  fs.writeFileSync(path.join(root, 'Projects', 'Taken.plumb'), file('x'));
  assert.match((await handlers.renameProject(null, q, 'Taken')).error, /already a file called “Taken.plumb”/);
  assert.equal(fs.existsSync(q), true, 'nothing moved');
  assert.match((await handlers.renameProject(null, path.join(root, 'Projects', 'Gone.plumb'), 'X')).error, /moved or been deleted/);
});

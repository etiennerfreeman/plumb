// The Studio folder on the Mac: company data the page can read and write, only inside that folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const { makeStudioStore } = createRequire(import.meta.url)('../../electron/studio.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'plumb-studio-'));

test('reads and writes plain names inside the Studio folder, keeping the last versions', () => {
  const dir = tmp(); let t = 0; const s = makeStudioStore({ fs, path, dir, now: () => new Date(Date.UTC(2026, 10, 30, 0, 0, t++)) });
  assert.equal(s.read('crew/threads.json'), null);
  for (let i = 0; i < 14; i++) s.write('crew/threads.json', JSON.stringify({ n: i }));
  assert.deepEqual(JSON.parse(s.read('crew/threads.json')), { n: 13 });
  const b = fs.readdirSync(path.join(dir, '.backups', 'crew__threads.json'));
  assert.equal(b.length, 10, 'the newest 10 earlier versions');
  s.write('crew/threads.json', JSON.stringify({ n: 13 })); // unchanged: no extra backup
  assert.equal(fs.readdirSync(path.join(dir, '.backups', 'crew__threads.json')).length, 10);
});

test('names that could reach outside the folder are refused', () => {
  const s = makeStudioStore({ fs, path, dir: tmp() });
  for (const bad of ['../x.json', '/etc/passwd', 'a/../../b.json', '.backups/x.json', 'crew/.hidden.json', 'x.sh', 'a/b/c/d.json', '']) assert.throws(() => s.write(bad, '{}'), /Not a Studio file name/, bad);
  assert.throws(() => s.read('../Settings/crew-key.bin'), /Not a Studio file name/);
});

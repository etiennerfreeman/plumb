// The Mac side of the crew: the API key is stored encrypted and never returned to the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { makeCrewBridge, API_URL } = require('../../electron/crew.js');

const KEY = 'sk-ant-api03-' + 'x'.repeat(40);
// stand-in for Electron's safeStorage: reversible, but never stores the key as plain text
const fakeSafe = (available = true) => ({
  isEncryptionAvailable: () => available,
  encryptString: (s) => Buffer.from(s.split('').reverse().join(''), 'utf8').map((b) => b ^ 0x5a),
  decryptString: (b) => Buffer.from(b).map((x) => x ^ 0x5a).toString('utf8').split('').reverse().join(''),
});
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'plumb-crew-'));

test('a key is saved encrypted and the page can only learn whether one is set', () => {
  const dir = tmp(); const b = makeCrewBridge({ safeStorage: fakeSafe(), fs, path, dir });
  assert.deepEqual(b.status(), { encryption: true, set: false });
  assert.equal(b.setKey(KEY).ok, true);
  assert.deepEqual(b.status(), { encryption: true, set: true });
  const raw = fs.readFileSync(path.join(dir, 'crew-key.bin'));
  assert.ok(!raw.toString('utf8').includes('sk-ant'), 'not stored as plain text');
  assert.ok(!JSON.stringify(b.status()).includes('sk-ant'));
  b.clearKey(); assert.equal(b.status().set, false);
});

test('bad keys and missing encryption are refused', () => {
  assert.equal(makeCrewBridge({ safeStorage: fakeSafe(), fs, path, dir: tmp() }).setKey('hello').ok, false);
  const d = tmp(); assert.equal(makeCrewBridge({ safeStorage: fakeSafe(false), fs, path, dir: d }).setKey(KEY).ok, false);
  assert.equal(fs.existsSync(path.join(d, 'crew-key.bin')), false);
});

test('requests go only to the Messages API, with the key added on this side', async () => {
  const dir = tmp(); let sent = null;
  const fetch = async (url, init) => { sent = { url, init }; return { ok: true, status: 200, json: async () => ({ content: [], usage: { input_tokens: 1, output_tokens: 1 } }) }; };
  const b = makeCrewBridge({ safeStorage: fakeSafe(), fs, path, dir, fetch });
  assert.match((await b.request({ model: 'claude-sonnet-5-5', messages: [{ role: 'user', content: 'hi' }] })).error, /No Claude API key/);
  b.setKey(KEY);
  const r = await b.request({ model: 'claude-sonnet-5-5', max_tokens: 999999, messages: [{ role: 'user', content: 'hi' }], tools: [], system: 's', url: 'https://evil.example', headers: { x: 1 } });
  assert.equal(r.ok, true);
  assert.equal(sent.url, API_URL);
  assert.equal(sent.init.headers['x-api-key'], KEY);
  const body = JSON.parse(sent.init.body);
  assert.deepEqual(Object.keys(body).sort(), ['max_tokens', 'messages', 'model', 'system', 'tools']);
  assert.equal(body.max_tokens, 16000);
  assert.ok(!JSON.stringify(r).includes(KEY), 'the key is never in the reply');
  assert.match((await b.request({ model: 'gpt-x', messages: [{ role: 'user', content: 'hi' }] })).error, /Unknown model/);
});

test('API errors come back as plain messages', async () => {
  const dir = tmp();
  const b = makeCrewBridge({ safeStorage: fakeSafe(), fs, path, dir, fetch: async () => ({ ok: false, status: 401, json: async () => ({ error: { message: 'invalid x-api-key' } }) }) });
  b.setKey(KEY);
  const r = await b.request({ model: 'claude-sonnet-5-5', messages: [{ role: 'user', content: 'hi' }] });
  assert.deepEqual(r, { ok: false, status: 401, error: 'invalid x-api-key' });
  const c = makeCrewBridge({ safeStorage: fakeSafe(), fs, path, dir, fetch: async () => { throw new Error('offline'); } });
  assert.match((await c.request({ model: 'claude-sonnet-5-5', messages: [{ role: 'user', content: 'hi' }] })).error, /Couldn’t reach Claude: offline/);
});

test('key checks: real formats pass, admin keys and fragments are refused with a reason', () => {
  const b = () => makeCrewBridge({ safeStorage: fakeSafe(), fs, path, dir: tmp() });
  assert.equal(b().setKey('sk-ant-api04-AbC.def~123_456-' + 'z'.repeat(60)).ok, true, 'a newer key format with other characters');
  assert.equal(b().setKey('  ' + KEY + '\n').ok, true, 'pasted with spaces around it');
  assert.match(b().setKey('sk-ant-admin01-' + 'x'.repeat(40)).error, /Admin key/);
  assert.match(b().setKey('sk-ant-api03-abc').error, /incomplete/);
  assert.match(b().setKey('sk-ant-api03-' + 'x'.repeat(20) + ' ' + 'y'.repeat(20)).error, /incomplete/);
});

test('if the Keychain refuses, saving says so instead of failing silently', () => {
  const safe = { ...fakeSafe(), encryptString: () => { throw new Error('Keychain access denied'); } };
  const dir = tmp(); const r = makeCrewBridge({ safeStorage: safe, fs, path, dir }).setKey(KEY);
  assert.equal(r.ok, false); assert.match(r.error, /Keychain access denied[\s\S]*Allow/);
  assert.equal(fs.existsSync(path.join(dir, 'crew-key.bin')), false);
});

test('thinking and effort pass through only in the allowed forms', async () => {
  const dir = tmp(); let sent = null;
  const fetch = async (url, init) => { sent = JSON.parse(init.body); return { ok: true, status: 200, json: async () => ({ content: [] }) }; };
  const b = makeCrewBridge({ safeStorage: fakeSafe(), fs, path, dir, fetch }); b.setKey(KEY);
  const m = [{ role: 'user', content: 'hi' }];
  await b.request({ model: 'claude-sonnet-5-5', messages: m, thinking: { type: 'adaptive', display: 'summarized', extra: 1 }, output_config: { effort: 'low', other: 2 } });
  assert.deepEqual(sent.thinking, { type: 'adaptive', display: 'summarized' });
  assert.deepEqual(sent.output_config, { effort: 'low' });
  await b.request({ model: 'claude-sonnet-5-5', messages: m, thinking: { type: 'enabled', budget_tokens: 99999 }, output_config: { effort: 'max' } });
  assert.equal(sent.thinking, undefined, 'a manual budget is not passed on');
  assert.equal(sent.output_config, undefined);
});

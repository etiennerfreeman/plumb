// Sharing: the database setup script (in a throwaway Postgres), the link format, and what a share contains.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as THREE from 'three';
import { Model } from '../../src/model.js';

globalThis.localStorage ??= { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } };
globalThis.window ??= globalThis;
const S = await import('../../src/share.js');

test('Supabase setup script: only the functions get in, edit key guards writes', () => {
  const out = execFileSync('sh', [new URL('../sql/run.sh', import.meta.url).pathname], { encoding: 'utf8' });
  if (out.startsWith('SKIP')) return;
  for (const line of ['publish1=1', 'publish2=2', 'get=Deck:{"a":2}:2', 'version=2', 'still={"a":2}', 'comment=Raise this rail', 'comments=1', 'resolved=true', 'own=Mine to delete', 'own_left=1', 'chat1=false', 'chat2=true', 'chat3=false', 'chats=Hello|Hi Ann|I am the designer', 'after=0', 'after_comments=0', 'after_chat=0']) assert.ok(out.includes(line), `expected ${line} in\n${out}`);
});

test('links carry the share id, and the server address and public key when the viewer was not built with them', () => {
  const c = { url: 'https://abc.supabase.co', key: 'pub_key', viewer: 'https://plumb-viewer.netlify.app/#old' };
  const link = S.shareLink('tok123', c);
  assert.equal(link, 'https://plumb-viewer.netlify.app/#share=tok123&sb=https%3A%2F%2Fabc.supabase.co&k=pub_key');
  assert.deepEqual(S.linkParams(new URL(link).hash), { id: 'tok123', url: 'https://abc.supabase.co', key: 'pub_key' });
  assert.equal(S.linkParams('#nothing=1'), null);
});

test('a share holds one model and what it needs to draw, not sheets, prices or other models', () => {
  const m = new Model(); const mesh = m.root.mesh; const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
  const ids = [V(0, 0), V(10, 0), V(10, 5), V(0, 5)].map((p) => mesh.newVert(p)); mesh.pushPull(mesh.addFace(ids, [], {}, V(0, 0, -1)), -3);
  m.settings.name = 'Willzer deck'; m.settings.rates = { secret: 99 }; m.doc = { pages: [{ items: [] }] };
  m.drawings.push({ id: 'dwA', name: 'Unplaced', sheets: [], ents: [] });
  m.addModel('Other option');
  const p = S.sharePayload(m);
  assert.equal(p.app, 'plumb'); assert.equal(p.doc, null); assert.equal(p.models.length, 1);
  assert.deepEqual(p.drawings, [], 'drawings not placed in the model stay out');
  assert.equal(p.settings.rates, undefined, 'no prices');
  const n = new Model(); n.load(JSON.parse(JSON.stringify(p)));
  assert.equal(n.root.mesh.f.size, 6, 'the viewer gets the geometry');
});

test('the Supabase client calls the database functions with the public key', async () => {
  const calls = []; const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, o) => { calls.push({ url, headers: o.headers, body: JSON.parse(o.body) }); const fn = url.split('/').pop(); return new Response(JSON.stringify(fn === 'plumb_publish' ? 3 : fn === 'plumb_get_share' ? [{ id: 'x', data: '{}', version: 3 }] : []), { status: 200 }); };
  try {
    const b = new S.SupabaseShares({ url: 'https://abc.supabase.co/', key: 'pub' });
    assert.equal(await b.publish('id1', 'key1', 'T', '{}'), 3);
    assert.equal((await b.get('id1')).version, 3);
    assert.equal(calls[0].url, 'https://abc.supabase.co/rest/v1/rpc/plumb_publish');
    assert.deepEqual(calls[0].body, { p_id: 'id1', p_key: 'key1', p_title: 'T', p_data: '{}' });
    assert.equal(calls[0].headers.apikey, 'pub');
  } finally { globalThis.fetch = realFetch; }
});

test('keeping the sharing server awake: one tiny request every 12 hours, and it notices when the server stops answering', async () => {
  const calls = []; let up = true;
  globalThis.fetch = async (url, o) => { calls.push({ url, body: o.body }); if (!up) throw new TypeError('Failed to fetch'); return { ok: true, status: 200, text: async () => 'null' }; };
  localStorage.removeItem(S.PING_KEY);
  const c = { url: 'https://abc.supabase.co', key: 'pub', viewer: 'https://v/' }; const t0 = Date.UTC(2026, 11, 1);
  assert.deepEqual(await S.keepSharingAwake({ url: 'memory', key: 'local' }, t0), { skipped: 'not set up' });
  assert.deepEqual(await S.keepSharingAwake({}, t0), { skipped: 'not set up' });
  let r = await S.keepSharingAwake(c, t0); assert.equal(r.ok, true); assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://abc.supabase.co/rest/v1/rpc/plumb_share_version'); assert.equal(calls[0].body, '{"p_id":"keepalive"}');
  assert.deepEqual(await S.keepSharingAwake(c, t0 + 3600e3), { skipped: 'recent' }); assert.equal(calls.length, 1, 'not again within 12 hours');
  up = false; r = await S.keepSharingAwake(c, t0 + 13 * 3600e3); assert.equal(r.ok, false); assert.equal(r.wasOk, true, 'it just stopped answering');
  r = await S.keepSharingAwake(c, t0 + 13.5 * 3600e3); assert.equal(r.ok, false); assert.equal(r.wasOk, false, 'tries again each hour while down, without telling again');
  up = true; r = await S.keepSharingAwake(c, t0 + 14 * 3600e3); assert.equal(r.ok, true); assert.equal(r.wasOk, false, 'back up');
  // a different server address asks straight away
  r = await S.keepSharingAwake({ ...c, url: 'https://other.supabase.co' }, t0 + 14.1 * 3600e3); assert.equal(r.ok, true); assert.equal(calls.at(-1).url.startsWith('https://other'), true);
  delete globalThis.fetch;
});

// Sharing a model as a read-and-comment link.
//
// A share lives in a Supabase project (the owner's): the model as last published, a version number, and the
// reviewers' comments. Everything goes through a few database functions (see docs/supabase-setup.sql), so the
// public key in a link can only read one share by its unguessable id, add comments to it, and nothing else;
// publishing, resolving and deleting need the owner's edit key, which never leaves the owner's computer.
// Changes reach open viewers at once over Supabase Realtime (broadcast), with a slow poll as a fallback.

const CONFIG_KEY = 'plumb-share-config';
const KEYS_KEY = 'plumb-share-keys';
const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private window */ } } };

// { url, key, viewer }: the Supabase project URL and public (anon) key, and the web address of the hosted viewer
export function shareConfig() { try { return { ...(window.PLUMB_SHARE || {}), ...JSON.parse(ls.get(CONFIG_KEY) || '{}') }; } catch (e) { return {}; } }
export function saveShareConfig(c) { ls.set(CONFIG_KEY, JSON.stringify(c)); }
export const shareReady = (c = shareConfig()) => !!(c.url && c.key && (c.viewer || c.url === 'memory'));

// the owner's edit keys, by share id (kept on this computer, not in the project file that may be sent around)
export function editKeyFor(id) { try { return JSON.parse(ls.get(KEYS_KEY) || '{}')[id] || null; } catch (e) { return null; } }
function rememberKey(id, key) { let m = {}; try { m = JSON.parse(ls.get(KEYS_KEY) || '{}'); } catch (e) { /* start over */ } m[id] = key; ls.set(KEYS_KEY, JSON.stringify(m)); }

const token = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''); };

// the link a reviewer opens; carries the Supabase address and public key when the viewer page wasn't built with them
export function shareLink(id, c = shareConfig()) {
  const base = (c.viewer || '').replace(/#.*$/, '');
  const baked = window.PLUMB_SHARE && window.PLUMB_SHARE.url === c.url;
  return `${base}#share=${id}${baked ? '' : `&sb=${encodeURIComponent(c.url)}&k=${encodeURIComponent(c.key)}`}`;
}
// what a viewer page was opened with: { id, url, key } or null
export function linkParams(hash = location.hash) {
  const q = new URLSearchParams(String(hash).replace(/^#/, '')); const id = q.get('share'); if (!id) return null;
  const c = window.PLUMB_SHARE || {};
  return { id, url: q.get('sb') || c.url, key: q.get('k') || c.key };
}

// ---------- the model a share shows ----------
// One model of the project, with what it needs to draw (materials, plants, placed drawings and their symbols).
// Sheets, other models, estimates and prices stay out.
export function sharePayload(model, modelId = model.activeModel) {
  const full = model.serialize(); let geo;
  if (modelId === model.activeModel) geo = { defs: full.defs, guides: full.guides, dims: full.dims, scenes: full.scenes, sections: full.sections, activeSection: full.activeSection };
  else geo = model.modelEntry(modelId)?.geo; if (!geo) throw new Error('no such model');
  const entry = model.modelEntry(modelId); const used = new Set((geo.defs || []).filter((d) => d.kind === 'drawing').map((d) => d.drawing));
  const drawings = (full.drawings || []).filter((d) => used.has(d.id));
  return {
    app: 'plumb', format: full.format, ...geo,
    materials: full.materials, plants: full.plants, drawings, symbols: full.symbols,
    settings: { name: entry?.name || full.settings.name, project: full.settings.name, units: full.settings.units, precision: full.settings.precision, site: full.settings.site },
    models: [{ id: 'm1', name: entry?.name || 'Model', geo: null, thumb: null }], activeModel: 'm1', doc: null,
  };
}

// ---------- backends ----------
export class SupabaseShares {
  constructor({ url, key }) { this.url = url.replace(/\/+$/, ''); this.key = key; }
  async rpc(fn, args) {
    const r = await fetch(`${this.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch (e) { j = text; }
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || `Sharing server said ${r.status}`);
    return j;
  }
  async get(id) { const r = await this.rpc('plumb_get_share', { p_id: id }); return Array.isArray(r) ? r[0] || null : r; }
  async version(id) { const r = await this.rpc('plumb_share_version', { p_id: id }); return r == null ? null : +r; }
  async publish(id, editKey, title, data) { return +(await this.rpc('plumb_publish', { p_id: id, p_key: editKey, p_title: title, p_data: data })); }
  async unshare(id, editKey) { await this.rpc('plumb_unshare', { p_id: id, p_key: editKey }); }
  async comments(id) { return (await this.rpc('plumb_comments', { p_id: id })) || []; }
  async addComment(id, c) {
    const args = { p_id: id, p_author: c.author, p_body: c.body, p_anchor: c.anchor, p_label: c.label };
    try { return await this.rpc('plumb_add_comment', { ...args, p_token: c.token || null }); } catch (e) {
      if (/could not find the function|p_token/i.test(e.message)) return this.rpc('plumb_add_comment', args); // database set up before own-comment deleting
      throw e;
    }
  }
  async deleteOwnComment(id, cid, token) {
    try { await this.rpc('plumb_delete_own_comment', { p_id: id, p_comment: cid, p_token: token }); } catch (e) {
      throw new Error(/could not find the function/i.test(e.message) ? 'The sharing database needs the latest update before comments can be deleted.' : e.message);
    }
  }
  async resolve(id, editKey, cid, resolved) { await this.rpc('plumb_resolve_comment', { p_id: id, p_key: editKey, p_comment: cid, p_resolved: resolved }); }
  async deleteComment(id, editKey, cid) { await this.rpc('plumb_delete_comment', { p_id: id, p_key: editKey, p_comment: cid }); }
  async chat(id) { return (await this.rpc('plumb_chat', { p_id: id })) || []; }
  async addChat(id, m, editKey = null) { return this.rpc('plumb_add_chat', { p_id: id, p_author: m.author, p_body: m.body, p_key: editKey || null }); }
  // live: Supabase Realtime broadcast on "plumb-<id>", plus a 20 s version poll in case the socket drops.
  // Returns an unsubscribe function with .send(event, payload) for messages to everyone else on the share.
  subscribe(id, on) {
    let ws = null, hb = null, closed = false, ref = 1, joined = false, joinRef = null, joinWait = null; const topic = `realtime:plumb-${id}`; const queue = [];
    const raw = (o) => { try { ws.send(JSON.stringify(o)); } catch (e) { /* reconnects below */ } };
    const ready = () => { if (joined) return; joined = true; clearTimeout(joinWait); while (queue.length) raw(queue.shift()); on('joined', {}); };
    const open = () => {
      if (closed) return;
      try { ws = new WebSocket(`${this.url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(this.key)}&vsn=1.0.0`); } catch (e) { return; }
      ws.onopen = () => {
        joinRef = String(ref++); raw({ topic, event: 'phx_join', payload: { config: { broadcast: { self: false } } }, ref: joinRef });
        joinWait = setTimeout(ready, 2000); // in case the join reply looks different than expected
        hb = setInterval(() => raw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(ref++) }), 25000);
      };
      ws.onmessage = (m) => {
        try {
          const j = JSON.parse(m.data);
          if (j.event === 'phx_reply' && j.ref === joinRef) { if (j.payload?.status === 'ok') ready(); return; }
          if (j.event === 'broadcast' && j.payload?.event) on(j.payload.event, j.payload.payload || {});
        } catch (e) { /* not ours */ }
      };
      ws.onclose = () => { clearInterval(hb); clearTimeout(joinWait); joined = false; if (!closed) setTimeout(open, 4000); };
    };
    open();
    const send = (event, payload) => {
      const o = { topic, event: 'broadcast', payload: { type: 'broadcast', event, payload }, ref: String(ref++) };
      if (joined && ws?.readyState === 1) raw(o); else if (queue.length < 30) queue.push(o);
    };
    this._send = send;
    const poll = setInterval(() => on('poll', {}), 20000);
    return Object.assign(() => { closed = true; clearInterval(poll); clearInterval(hb); clearTimeout(joinWait); if (this._send === send) this._send = null; try { ws?.close(); } catch (e) { /* gone */ } }, { send });
  }
  notify(id, event, payload = {}) { if (this._send) { this._send(event, payload); return; } const s = this.subscribe(id, () => {}); s.send(event, payload); setTimeout(s, 3000); }
}

// Stand-in that keeps shares in this browser (localStorage) and tells other tabs over BroadcastChannel.
// Used by the tests, and to try sharing out on one computer before Supabase is set up (config url "memory").
export class MemoryShares {
  constructor() { this.bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('plumb-memory-shares') : null; }
  _get(k, d) { try { return JSON.parse(ls.get('plumb-mem:' + k)) ?? d; } catch (e) { return d; } }
  _set(k, v) { ls.set('plumb-mem:' + k, JSON.stringify(v)); }
  async get(id) { return this._get('share:' + id, null); }
  async version(id) { return this.get(id).then((s) => (s ? s.version : null)); }
  async publish(id, editKey, title, data) {
    const s = this._get('share:' + id, null); if (s && s.key !== editKey) throw new Error('wrong edit key');
    const n = { id, key: editKey, title, data, version: (s?.version || 0) + 1, updated_at: new Date().toISOString() }; this._set('share:' + id, n); return n.version;
  }
  async unshare(id, editKey) { const s = await this.get(id); if (s && s.key === editKey) { this._set('share:' + id, null); this._set('comments:' + id, []); this._set('chat:' + id, []); } }
  async comments(id) { return this._get('comments:' + id, []); }
  async addComment(id, c) { if (!(await this.get(id))) throw new Error('share not found'); const list = this._get('comments:' + id, []); const n = { id: token(10), share_id: id, author: c.author, body: c.body, anchor: c.anchor, label: c.label, resolved: false, created_at: new Date().toISOString(), author_hash: c.token ? await tokenHash(c.token) : null }; list.push(n); this._set('comments:' + id, list); return n; }
  async resolve(id, editKey, cid, resolved) { const s = await this.get(id); if (!s || s.key !== editKey) throw new Error('wrong edit key'); const list = this._get('comments:' + id, []); for (const c of list) if (c.id === cid) c.resolved = resolved; this._set('comments:' + id, list); }
  async deleteComment(id, editKey, cid) { const s = await this.get(id); if (!s || s.key !== editKey) throw new Error('wrong edit key'); this._set('comments:' + id, this._get('comments:' + id, []).filter((c) => c.id !== cid)); }
  async deleteOwnComment(id, cid, tok) {
    const h = tok && tok.length >= 16 ? await tokenHash(tok) : null; const list = this._get('comments:' + id, []);
    if (!h || !list.some((c) => c.id === cid && c.author_hash === h)) throw new Error('you can only delete your own comments');
    this._set('comments:' + id, list.filter((c) => c.id !== cid));
  }
  async chat(id) { return this._get('chat:' + id, []); }
  async addChat(id, m, editKey = null) { const s = await this.get(id); if (!s) throw new Error('share not found'); const list = this._get('chat:' + id, []); const n = { id: token(10), share_id: id, author: m.author, body: m.body, owner: !!editKey && s.key === editKey, created_at: new Date().toISOString() }; list.push(n); this._set('chat:' + id, list); return n; }
  subscribe(id, on) {
    // each subscription gets its own channel object, so it hears the other pages (and other subscriptions here) but not itself
    const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('plumb-memory-shares') : null;
    bc?.addEventListener('message', (m) => { if (m.data?.id === id) on(m.data.event, m.data.payload || {}); });
    const poll = setInterval(() => on('poll', {}), 3000); setTimeout(() => on('joined', {}), 0);
    return Object.assign(() => { clearInterval(poll); bc?.close(); }, { send: (event, payload = {}) => bc?.postMessage({ id, event, payload }) });
  }
  notify(id, event, payload = {}) { this.bc?.postMessage({ id, event, payload }); }
}

export function backendFor(c) { if (!c?.url) return null; return c.url === 'memory' ? new MemoryShares() : new SupabaseShares(c); }

// ---------- keeping the sharing server awake ----------
// Supabase pauses a free project after about a week without activity, and share links then show an empty model.
// While Plumb is open on the designer's computer it asks the server one tiny question every 12 hours
// (the version of a share that doesn't exist), which counts as activity. Returns what happened, for the caller to report.
export const PING_KEY = 'plumb-share-ping';
const PING_EVERY = 12 * 3600e3;
export async function keepSharingAwake(c = shareConfig(), now = Date.now()) {
  if (!c.url || !c.key || c.url === 'memory') return { skipped: 'not set up' };
  let last = {}; try { last = JSON.parse(ls.get(PING_KEY) || '{}'); } catch (e) { /* none */ }
  if (last.url === c.url && last.ok && now - last.at < PING_EVERY) return { skipped: 'recent' };
  let ok = true, error = null;
  try { await backendFor(c).version('keepalive'); } catch (e) { ok = false; error = e.message || String(e); }
  ls.set(PING_KEY, JSON.stringify({ url: c.url, at: now, ok, error }));
  return { ok, error, wasOk: last.url === c.url ? last.ok !== false : true };
}

// ---------- reviewer side ----------
// a private token that proves which comments this browser wrote (only its hash is stored with a comment)
export function viewerToken() {
  let t = ls.get('plumb-viewer-token'); if (!t || t.length < 24) { t = token(32); ls.set('plumb-viewer-token', t); } return t;
}
export async function tokenHash(t) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); }

// ---------- owner side ----------
export async function createShare(backend, title, data) {
  const id = token(22), key = token(32);
  const version = await backend.publish(id, key, title, data); rememberKey(id, key);
  return { id, version };
}

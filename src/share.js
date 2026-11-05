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
  async addComment(id, c) { return this.rpc('plumb_add_comment', { p_id: id, p_author: c.author, p_body: c.body, p_anchor: c.anchor, p_label: c.label }); }
  async resolve(id, editKey, cid, resolved) { await this.rpc('plumb_resolve_comment', { p_id: id, p_key: editKey, p_comment: cid, p_resolved: resolved }); }
  async deleteComment(id, editKey, cid) { await this.rpc('plumb_delete_comment', { p_id: id, p_key: editKey, p_comment: cid }); }
  // live: Supabase Realtime broadcast on "plumb-<id>", plus a 20 s version poll in case the socket drops
  subscribe(id, on) {
    let ws = null, hb = null, closed = false, ref = 1; const topic = `realtime:plumb-${id}`;
    const open = () => {
      if (closed) return;
      try { ws = new WebSocket(`${this.url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(this.key)}&vsn=1.0.0`); } catch (e) { return; }
      ws.onopen = () => { ws.send(JSON.stringify({ topic, event: 'phx_join', payload: { config: { broadcast: { self: false } } }, ref: String(ref++) })); hb = setInterval(() => { try { ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(ref++) })); } catch (e) { /* reconnects below */ } }, 25000); };
      ws.onmessage = (m) => { try { const j = JSON.parse(m.data); if (j.event === 'broadcast' && j.payload?.event) on(j.payload.event, j.payload.payload || {}); } catch (e) { /* not ours */ } };
      ws.onclose = () => { clearInterval(hb); if (!closed) setTimeout(open, 4000); };
    };
    open();
    this._send = (event, payload) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic, event: 'broadcast', payload: { type: 'broadcast', event, payload }, ref: String(ref++) })); };
    const poll = setInterval(() => on('poll', {}), 20000);
    return () => { closed = true; clearInterval(poll); clearInterval(hb); try { ws?.close(); } catch (e) { /* gone */ } };
  }
  notify(id, event, payload = {}) { this._send?.(event, payload); if (!this._send) { const s = this.subscribe(id, () => {}); setTimeout(() => { this._send?.(event, payload); setTimeout(s, 1500); }, 1500); } }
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
  async unshare(id, editKey) { const s = await this.get(id); if (s && s.key === editKey) { this._set('share:' + id, null); this._set('comments:' + id, []); } }
  async comments(id) { return this._get('comments:' + id, []); }
  async addComment(id, c) { if (!(await this.get(id))) throw new Error('share not found'); const list = this._get('comments:' + id, []); const n = { id: token(10), share_id: id, author: c.author, body: c.body, anchor: c.anchor, label: c.label, resolved: false, created_at: new Date().toISOString() }; list.push(n); this._set('comments:' + id, list); return n; }
  async resolve(id, editKey, cid, resolved) { const s = await this.get(id); if (!s || s.key !== editKey) throw new Error('wrong edit key'); const list = this._get('comments:' + id, []); for (const c of list) if (c.id === cid) c.resolved = resolved; this._set('comments:' + id, list); }
  async deleteComment(id, editKey, cid) { const s = await this.get(id); if (!s || s.key !== editKey) throw new Error('wrong edit key'); this._set('comments:' + id, this._get('comments:' + id, []).filter((c) => c.id !== cid)); }
  subscribe(id, on) { const f = (m) => { if (m.data?.id === id) on(m.data.event, m.data.payload || {}); }; this.bc?.addEventListener('message', f); const poll = setInterval(() => on('poll', {}), 3000); return () => { clearInterval(poll); this.bc?.removeEventListener('message', f); }; }
  notify(id, event, payload = {}) { this.bc?.postMessage({ id, event, payload }); }
}

export function backendFor(c) { if (!c?.url) return null; return c.url === 'memory' ? new MemoryShares() : new SupabaseShares(c); }

// ---------- owner side ----------
export async function createShare(backend, title, data) {
  const id = token(22), key = token(32);
  const version = await backend.publish(id, key, title, data); rememberKey(id, key);
  return { id, version };
}

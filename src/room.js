// Being together in a shared model: who is here and where each person is looking from (floating cameras),
// a chat, and notifications when someone comments. Used by the designer (role "owner") and by reviewers.
// Presence and chat travel over the share's live channel; chat messages are also kept in the database
// (plumb_chat) so people who arrive later see the conversation.

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rand = (n = 12) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''); };
const time = (t) => new Date(t || Date.now()).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const COLORS = ['#1d63ff', '#16a34a', '#c026d3', '#0891b2', '#65a30d', '#dc2626', '#4f46e5', '#0d9488'];
export const colorFor = (cid) => { let h = 7; for (const ch of String(cid)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
export const initials = (n) => String(n || '').trim().split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';
const keep = (el) => el.addEventListener('keydown', (e) => e.stopPropagation());

export const OWNER_NAME_KEY = 'plumb-share-name';
export const VIEWER_NAME_KEY = 'plumb-viewer-name';
export const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
export const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private window */ } };

const GONE_AFTER = 16000; // a person who hasn't been heard from this long has left

export class Room {
  // backend: SupabaseShares or MemoryShares; name(): the display name; editKey(): the owner's key (null for reviewers)
  constructor({ app, ui, backend, id, role, name, editKey, onEvent, notices }) {
    Object.assign(this, { app, ui, b: backend, id, role, nameFn: name, editKeyFn: editKey || (() => null), onEvent, notices });
    this.cid = rand(12); this.peers = new Map(); this.chat = []; this.mine = new Set(); this.unread = 0; this.loaded = false; this.saved = true; this.lastCam = '';
    const sub = this.b.subscribe(this.id, (ev, p) => this.on(ev, p));
    this.unsub = sub; this.send = sub.send || ((e, p) => this.b.notify(this.id, e, p));
    this.tCam = setInterval(() => this.camTick(), 200);
    this.tBeat = setInterval(() => { this.announce(); this.expire(); }, 5000);
    this.onHide = () => this.send('bye', { cid: this.cid }); addEventListener('pagehide', this.onHide);
    this.mountChat(); this.announce(); this.loadChat();
  }
  get name() { return this.nameFn() || (this.role === 'owner' ? 'Designer' : 'Guest'); }
  stop() {
    this.send('bye', { cid: this.cid }); this.unsub(); clearInterval(this.tCam); clearInterval(this.tBeat); removeEventListener('pagehide', this.onHide);
    this.stopped = true; this.peers.clear(); this.renderPeers(); $('chat').hidden = true; document.body.classList.remove('in-room', 'chat-open');
  }

  // ---------- presence ----------
  cam() { const v = this.app.view; return { ...v.getPose(), fov: v.persp.fov }; }
  camTick() { const c = JSON.stringify(this.cam()); if (c !== this.lastCam) { this.lastCam = c; this.announce(); } }
  announce() { if (!this.stopped) this.send('peer', { cid: this.cid, name: this.name, role: this.role, cam: this.cam() }); }
  on(ev, p = {}) {
    if (this.stopped) return;
    if (ev === 'joined') { this.announce(); return; }
    if (ev === 'peer') {
      if (!p.cid || p.cid === this.cid) return;
      const known = this.peers.has(p.cid); this.peers.set(p.cid, { ...p, color: colorFor(p.cid), seen: Date.now() });
      if (!known) { this.announce(); if (this.role === 'owner' && p.role !== 'owner') this.ui.toast(`${p.name || 'Someone'} is looking at your model`, 3500); }
      this.renderPeers(); return;
    }
    if (ev === 'bye') { if (this.peers.delete(p.cid)) this.renderPeers(); return; }
    if (ev === 'chat') { this.addMsg(p.msg); return; }
    if (ev === 'poll') this.loadChat();
    this.onEvent?.(ev, p);
  }
  expire() { const now = Date.now(); let ch = false; for (const [k, p] of this.peers) if (now - p.seen > GONE_AFTER) { this.peers.delete(k); ch = true; } if (ch) this.renderPeers(); }
  watchers() { return [...this.peers.values()].filter((p) => p.role !== 'owner'); }
  renderPeers() {
    const list = [...this.peers.values()];
    this.app.view.setPeers?.(list);
    document.body.classList.toggle('watched', this.role === 'owner' && this.watchers().length > 0);
    const el = $('peers'); if (!el) return;
    el.hidden = !list.length;
    const n = this.watchers().length;
    el.innerHTML = list.map((p) => `<button class="peer" data-cid="${esc(p.cid)}" style="--c:${p.color}" title="${esc(p.name || 'Guest')}${p.role === 'owner' ? ' (designer)' : ''}: click to see from their camera">${esc(initials(p.name))}</button>`).join('')
      + (this.role === 'owner' && n ? `<span class="peers-n">${n} watching</span>` : '');
    el.querySelectorAll('.peer').forEach((b) => b.onclick = () => this.lookFrom(b.dataset.cid));
  }
  lookFrom(cid) {
    const p = this.peers.get(cid); if (!p?.cam) return;
    if (this.app.mode !== 'model') this.ui.setMode('model');
    this.app.view.setPose(p.cam, true);
  }

  // ---------- chat ----------
  async loadChat() {
    try { const list = await this.b.chat(this.id); this.saved = true; for (const m of list || []) this.addMsg(m, !this.loaded); } catch (e) { this.saved = false; }
    this.loaded = true; this.renderChat();
  }
  addMsg(m, quiet = false) {
    if (!m?.id || this.chat.some((x) => x.id === m.id)) return;
    this.chat.push(m); this.chat.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    if (!quiet && !this.mine.has(m.id) && !this.isOpen()) this.unread++;
    this.renderChat();
  }
  async post(body) {
    body = body.trim().slice(0, 2000); if (!body) return;
    let m;
    try { const r = await this.b.addChat(this.id, { author: this.name, body }, this.editKeyFn()); m = Array.isArray(r) ? r[0] : r; this.saved = true; } catch (e) { m = null; this.saved = /share not found/.test(e.message) ? this.saved : false; }
    if (!m?.id) m = { id: 'live-' + rand(10), author: this.name, body, owner: this.role === 'owner', created_at: new Date().toISOString() };
    this.mine.add(m.id); this.addMsg(m, true); this.send('chat', { msg: m });
  }
  isOpen() { return document.body.classList.contains('chat-open'); }
  setOpen(on) { document.body.classList.toggle('chat-open', on); $('chat-panel').hidden = !on; if (on) { this.unread = 0; setTimeout(() => (this.needName() ? $('chat-name') : $('chat-input')).focus(), 20); } this.renderChat(); }
  needName() { return this.role !== 'owner' && !this.nameFn(); }
  mountChat() {
    document.body.classList.add('in-room'); $('chat').hidden = false;
    if (this._mounted) return; this._mounted = true;
    keep($('chat-input')); keep($('chat-name'));
    $('chat-pill').onclick = () => this.setOpen(!this.isOpen());
    $('chat-close').onclick = () => this.setOpen(false);
    $('chat-form').onsubmit = (e) => {
      e.preventDefault();
      if (this.needName()) { const n = $('chat-name').value.trim(); if (!n) { $('chat-name').focus(); return; } lsSet(VIEWER_NAME_KEY, n); this.announce(); }
      const i = $('chat-input'); const t = i.value; i.value = ''; this.post(t); this.renderChat();
    };
  }
  renderChat() {
    if (this.stopped) return;
    const b = $('chat-badge'); b.textContent = this.unread; b.hidden = !this.unread;
    $('chat-name').hidden = !this.needName();
    $('chat-note').textContent = this.saved ? '' : 'Not kept after everyone leaves (run the chat update in Supabase)';
    if (!this.isOpen()) return;
    const list = $('chat-list');
    list.innerHTML = this.chat.length ? this.chat.map((m) => {
      const me = this.mine.has(m.id) || (this.role === 'owner' && m.owner);
      return `<div class="chat-msg ${me ? 'me' : ''} ${m.owner ? 'owner' : ''}"><div class="chat-who">${esc(me ? 'You' : (m.author || 'Guest'))}${m.owner && !me ? ' <span class="chat-tag">Designer</span>' : ''} · ${esc(time(m.created_at))}</div><div class="chat-body">${esc(m.body)}</div></div>`;
    }).join('') : `<div class="empty">${this.role === 'owner' ? 'Messages with the people looking at this model show up here.' : 'Say hello to the designer.'}</div>`;
    list.scrollTop = list.scrollHeight;
  }
}

// ---------- notifications (new comments) ----------
export class Notices {
  constructor(ui, { system = false } = {}) {
    this.ui = ui; this.list = []; this.unread = 0; this.system = system;
    $('notif-btn').onclick = (e) => { e.stopPropagation(); this.togglePanel(); };
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#notif-panel,#notif-btn')) $('notif-panel').hidden = true; });
  }
  // { title, body, action: { label, run } }
  push(n) {
    n = { id: rand(8), at: Date.now(), ...n }; this.list.unshift(n); this.list.length = Math.min(this.list.length, 50); this.unread++;
    this.renderBell(); const card = this.card(n); card.classList.add('pop'); $('notif-stack').prepend(card);
    while ($('notif-stack').children.length > 3) $('notif-stack').lastChild.remove();
    let timer = setTimeout(() => card.remove(), 12000);
    card.addEventListener('pointerenter', () => clearTimeout(timer)); card.addEventListener('pointerleave', () => { if (!card.classList.contains('open')) timer = setTimeout(() => card.remove(), 5000); });
    if (this.system && (document.hidden || !document.hasFocus())) this.osNotify(n);
    return n;
  }
  osNotify(n) {
    try {
      if (typeof Notification === 'undefined') return;
      const show = () => { const sn = new Notification(n.title, { body: n.body, silent: false }); sn.onclick = () => { window.focus(); n.action?.run(); }; };
      if (Notification.permission === 'granted') show(); else if (Notification.permission !== 'denied') Notification.requestPermission().then((p) => { if (p === 'granted') show(); });
    } catch (e) { /* not available here */ }
  }
  card(n, inPanel = false) {
    const el = document.createElement('div'); el.className = 'notif'; el.dataset.notice = n.id;
    el.innerHTML = `<div class="notif-t"><span>${esc(n.title)}</span><i>${esc(time(n.at))}</i></div><div class="notif-b">${esc(n.body)}</div>
      <div class="notif-x">${n.action ? `<button class="btn primary" data-go>${esc(n.action.label)}</button>` : ''}<button class="btn" data-dismiss>${inPanel ? 'Close' : 'Dismiss'}</button></div>`;
    el.onclick = (e) => {
      if (e.target.closest('[data-go]')) { n.action.run(); n.read = true; el.remove(); $('notif-panel').hidden = true; this.markRead(); return; }
      if (e.target.closest('[data-dismiss]')) { if (inPanel) $('notif-panel').hidden = true; else el.remove(); return; }
      el.classList.toggle('open'); this.markRead();
    };
    return el;
  }
  markRead() { this.unread = 0; this.renderBell(); }
  renderBell() { const b = $('notif-badge'); b.textContent = this.unread; b.hidden = !this.unread; $('notif-btn').hidden = !this.list.length; }
  togglePanel() {
    const p = $('notif-panel'); if (!p.hidden) { p.hidden = true; return; }
    p.innerHTML = '<div class="notif-head">Notifications</div>'; for (const n of this.list) p.appendChild(this.card(n, true));
    p.hidden = false; this.markRead();
  }
}

// bring the camera to a comment: the spot it points at and its note, keeping the current direction of view
export function flyToComment(app, ui, c) {
  if (app.mode !== 'model') ui.setMode('model');
  const V3 = app.view.camera.position.constructor;
  const a = new V3().fromArray(c.anchor), l = new V3().fromArray(c.label);
  const center = a.clone().lerp(l, 0.35); const r = Math.max(a.distanceTo(l) * 1.3, app.view.modelRadius() * 0.18, 12);
  app.view.flyTo(center, r);
}

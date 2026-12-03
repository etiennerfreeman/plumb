// Share button (owner) and the read-and-comment viewer a share link opens.
import { units } from './units.js';
import { FORMAT } from './fileformat.js';
import { shareConfig, saveShareConfig, shareReady, backendFor, createShare, editKeyFor, shareLink, sharePayload, viewerToken, tokenHash, keepSharingAwake } from './share.js';
import { Room, Notices, flyToComment, lsGet, lsSet, OWNER_NAME_KEY, VIEWER_NAME_KEY } from './room.js';
import { viewerOnboarding, viewerHelp } from './onboarding.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const when = (t) => { if (!t) return ''; const d = new Date(t); return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
const VIEWER_TOOLS = ['select', 'orbit', 'pan', 'zoom', 'tape', 'dimension', 'comment'];
// recognising the designer's own dimensions and guides in a reviewer's copy (they survive undo, unlike flags)
const num = (v) => v.toArray().map((n) => n.toFixed(4)).join(',');
const annoSig = { dim: (d) => `${num(d.a)}|${num(d.b)}|${num(d.off)}`, guide: (g) => `${g.type}|${num(g.p)}|${g.d ? num(g.d) : ''}` };

// ---------------- owner side ----------------
export class Sharing {
  constructor(app, ui) {
    this.app = app; this.ui = ui; this.comments = []; this.showComments = true; this.status = ''; this.last = new Map(); // id → what was last published
    // live: publish a few seconds after each change; otherwise on every save
    const changed = app.changed.bind(app);
    app.changed = (...a) => { changed(...a); if (!app.viewer) this.changedSoon(); };
    const save = ui.save.bind(ui);
    ui.save = async (...a) => { const r = await save(...a); if (!app.viewer) this.publishAll('save'); return r; };
    this.notices = new Notices(ui, { system: true });
    this.watch();
    // keep the sharing server from being paused (checked a minute after opening, then every hour; it asks at most every 12 hours)
    this.awakeTimer = setTimeout(() => { this.keepAwake(); this.awakeTimer = setInterval(() => this.keepAwake(), 3600e3); }, 60e3);
  }
  get shares() { return (this.app.model.settings.shares = this.app.model.settings.shares || {}); }
  async keepAwake() {
    if (this.app.viewer) return null;
    const r = await keepSharingAwake();
    // tell the designer once when it stops answering (most likely paused), and once when it's back
    if (r.ok === false && r.wasOk) this.ui.toast('Plumb’s sharing server isn’t answering, so share links show an empty model. If Supabase paused it, open your project at supabase.com and click Restore project.', 12000);
    else if (r.ok && r.wasOk === false) this.ui.toast('The sharing server is answering again. Share links work.', 5000);
    return r;
  }
  current() { const s = this.app.model.settings.shares?.[this.app.model.activeModel]; return s && editKeyFor(s.id) ? s : null; }
  backend() { const c = shareConfig(); const k = JSON.stringify(c); if (k !== this._bk) { this._bk = k; this._b = backendFor(c); } return this._b; }
  openCount() { return this.comments.filter((c) => !c.resolved).length; }

  // follow the current model's share: its comments, shown in the model and listed in the panel
  watch() {
    const s = this.current(); const id = s?.id || null;
    if (id === this.watching) return; this.room?.stop(); this.room = null; this.watching = id; this.comments = []; this.known = null; this.render();
    if (!id) return;
    const b = this.backend(); if (!b) return;
    // who's looking, where from, and the chat; comments arrive as events on the same channel
    this.room = new Room({ app: this.app, ui: this.ui, backend: b, id, role: 'owner', name: () => lsGet(OWNER_NAME_KEY), editKey: () => editKeyFor(id), onEvent: (ev) => { if (ev === 'comment' || ev === 'poll') this.loadComments(); } });
    this.loadComments();
  }
  async loadComments() {
    const s = this.current(); if (!s) return;
    try { this.comments = await this.backend().comments(s.id); } catch (e) { /* offline: keep what we have */ }
    if (this.known) for (const c of this.comments) if (!this.known.has(c.id)) this.noticeFor(c);
    this.known = new Set(this.comments.map((c) => c.id));
    this.render();
  }
  render() {
    // the highlighted comment stays highlighted when the list refreshes (a poll or a new comment)
    this.app.view.setComments(this.showComments ? this.comments : [], { onClick: (c) => this.focusComment(c), onContext: (c, e) => this.noteMenu(c, e), active: this.comments.some((c) => c.id === this.active) ? this.active : null });
    const n = this.openCount(); const badge = $('share-badge'); if (badge) { badge.textContent = n; badge.hidden = !n; }
    renderCommentsPanel(this, false);
  }
  // a new comment: a notification that can take the camera to it
  noticeFor(c) {
    const n = this.comments.indexOf(c) + 1;
    this.notices.push({ title: `${c.author || 'Someone'} commented (#${n})`, body: c.body, action: { label: 'Show in model', run: () => { this.showComments = true; flyToComment(this.app, this.ui, c); this.focusComment(c); } } });
  }
  focusComment(c) { this.active = c.id; this.app.view.setComments(this.showComments ? this.comments : [], { onClick: (x) => this.focusComment(x), onContext: (x, e) => this.noteMenu(x, e), active: c.id }); }
  noteMenu(c, e) { this.ui.menu(e.clientX, e.clientY, [{ label: c.resolved ? 'Reopen comment' : 'Resolve comment', run: () => this.resolve(c) }, { label: 'Delete comment', run: () => this.remove(c) }]); }
  async resolve(c) { const s = this.current(); const b = this.backend(); try { await b.resolve(s.id, editKeyFor(s.id), c.id, !c.resolved); this.room?.send('comment', {}); } catch (e) { this.ui.toast(e.message, 4000); } this.loadComments(); }
  async remove(c) { const s = this.current(); const b = this.backend(); try { await b.deleteComment(s.id, editKeyFor(s.id), c.id); this.room?.send('comment', {}); } catch (e) { this.ui.toast(e.message, 4000); } this.loadComments(); }

  changedSoon() {
    this.watch();
    const s = this.current(); if (!s?.live) return;
    clearTimeout(this._t); this._t = setTimeout(() => this.publish(s, 'live'), 2500);
  }
  async publishAll(why) { for (const [mid, s] of Object.entries(this.shares)) if (editKeyFor(s.id)) await this.publish(s, why, mid); }
  async publish(s, why = 'manual', modelId = this.app.model.activeModel) {
    const b = this.backend(); if (!b) return;
    const json = JSON.stringify(sharePayload(this.app.model, modelId));
    if (json === this.last.get(s.id) && why !== 'manual') return;
    try {
      const v = await b.publish(s.id, editKeyFor(s.id), this.title(modelId), json);
      this.last.set(s.id, json); s.version = v; s.published = new Date().toISOString(); b.notify(s.id, 'update', { version: v });
      this.status = `Shared version ${v} · ${when(s.published)}`; this.refreshDialog();
      if (why === 'save') this.ui.toast('Saved, and the shared link now shows this version.', 2500);
    } catch (e) { this.status = `Couldn’t update the shared link: ${e.message}`; this.refreshDialog(); if (why !== 'live') this.ui.toast(this.status, 5000); }
  }
  title(modelId) { const m = this.app.model; const mname = m.modelEntry(modelId)?.name; const p = m.settings.name || 'Untitled'; return mname && mname !== 'Model' && mname !== p ? `${p} — ${mname}` : p; }

  // ---------- the Share dialog ----------
  open() {
    if (!shareReady()) { this.setup(); return; }
    const app = this.app; const s = this.current(); const mname = app.model.modelEntry()?.name || 'this model';
    this.ui.modal(`<h2>Share “${esc(mname)}”</h2><div id="sh-body"></div>`, (m, close) => { this.dlg = { m, close }; this.refreshDialog(); });
    void s;
  }
  refreshDialog() {
    const d = this.dlg; if (!d || !d.m.isConnected) { this.dlg = null; return; }
    const s = this.current(); const body = d.m.querySelector('#sh-body');
    const nameHook = () => { const i = body.querySelector('#sh-name'); if (!i) return; i.addEventListener('keydown', (e) => e.stopPropagation()); i.onchange = () => { lsSet(OWNER_NAME_KEY, i.value.trim()); this.room?.announce(); }; };
    queueMicrotask(nameHook);
    if (!s) {
      body.innerHTML = `<p class="empty">Anyone with the link can look around this model, measure it and leave comments on it. They can’t change it. Sheets, drawings, prices and your other models aren’t shared.</p>
        <label class="check"><input type="checkbox" id="sh-live" checked> Live: show my changes as I make them (otherwise the link shows the last saved version)</label>
        <div class="kv"><span class="k">Your name</span><input type="text" id="sh-name" placeholder="Shown to people you share with" value="${esc(lsGet(OWNER_NAME_KEY))}"></div>
        <div class="row" style="justify-content:flex-end"><button class="btn" data-setup>Sharing setup…</button><button class="btn" data-x>Cancel</button><button class="btn primary" data-create>Create link</button></div>`;
      body.querySelector('[data-x]').onclick = d.close; body.querySelector('[data-setup]').onclick = () => { d.close(); this.setup(); };
      body.querySelector('[data-create]').onclick = async (e) => {
        e.target.disabled = true; e.target.textContent = 'Sharing…';
        try {
          const json = JSON.stringify(sharePayload(this.app.model));
          const r = await createShare(this.backend(), this.title(this.app.model.activeModel), json);
          this.shares[this.app.model.activeModel] = { id: r.id, live: body.querySelector('#sh-live').checked, version: r.version, published: new Date().toISOString() }; this.last.set(r.id, json);
          this.status = `Shared version ${r.version} · ${when(new Date())}`; this.ui.autosave(true);
          this.watch(); this.refreshDialog(); this.copy();
        } catch (err) { e.target.disabled = false; e.target.textContent = 'Create link'; this.ui.toast(`Couldn’t share: ${err.message}`, 6000); }
      };
      return;
    }
    const link = shareLink(s.id);
    body.innerHTML = `<div class="row" style="flex-wrap:nowrap"><input type="text" id="sh-link" readonly value="${esc(link)}" style="flex:1;min-width:0"><button class="btn primary" data-copy>Copy link</button></div>
      <p class="empty">Anyone with this link can look around, measure and comment. They can’t change the model.</p>
      <label class="check"><input type="checkbox" id="sh-live" ${s.live ? 'checked' : ''}> Live: show my changes as I make them</label>
      <p class="empty" id="sh-status">${esc(this.status || (s.version ? `Shared version ${s.version}${s.published ? ' · ' + when(s.published) : ''}` : ''))}${s.live ? '' : ' Saving (⌘S) updates the link.'}</p>
      <label class="check"><input type="checkbox" id="sh-show" ${this.showComments ? 'checked' : ''}> Show comments in the model (${this.openCount()} open)</label>
      <div class="kv"><span class="k">Your name</span><input type="text" id="sh-name" placeholder="Shown to people you share with" value="${esc(lsGet(OWNER_NAME_KEY))}"></div>
      <p class="empty">${this.room?.watchers().length ? `Looking now: ${this.room.watchers().map((p) => esc(p.name || 'Guest')).join(', ')}` : 'Nobody is looking right now.'}</p>
      <div class="row" style="justify-content:space-between"><button class="btn" data-stop>Stop sharing</button><span><button class="btn" data-now>Update link now</button> <button class="btn" data-x>Done</button></span></div>`;
    const q = (sel) => body.querySelector(sel);
    q('[data-x]').onclick = d.close; q('[data-copy]').onclick = () => this.copy();
    q('#sh-link').onfocus = (e) => e.target.select();
    q('#sh-live').onchange = (e) => { s.live = e.target.checked; this.ui.autosave(); if (s.live) this.publish(s, 'manual'); this.refreshDialog(); };
    q('#sh-show').onchange = (e) => { this.showComments = e.target.checked; this.render(); };
    q('[data-now]').onclick = () => this.publish(s, 'manual');
    q('[data-stop]').onclick = () => this.ui.confirm('Stop sharing?', 'The link stops working for everyone, and its comments are deleted.', 'Stop sharing', async () => {
      try { await this.backend().unshare(s.id, editKeyFor(s.id)); } catch (e) { this.ui.toast(`Couldn’t reach the sharing server: ${e.message}`, 5000); return; }
      delete this.shares[this.app.model.activeModel]; this.ui.autosave(); this.watch(); this.refreshDialog(); this.ui.toast('Sharing stopped.');
    });
  }
  async copy() {
    const s = this.current(); if (!s) return; const link = shareLink(s.id);
    try { await navigator.clipboard.writeText(link); this.ui.toast('Link copied. Paste it in an email or message.', 3000); } catch (e) { this.dlg?.m.querySelector('#sh-link')?.select(); this.ui.toast('Press ⌘C to copy the selected link.', 3000); }
  }
  setup() {
    const c = shareConfig();
    this.ui.modal(`<h2>Sharing setup</h2>
      <p class="empty">Shared models and their comments are kept in your own free Supabase project. Run <b>docs/supabase-setup.sql</b> in its SQL editor once, then paste its details here (Project Settings → API).</p>
      <div class="kv"><span class="k">Project URL</span><input type="text" id="cf-url" placeholder="https://xxxx.supabase.co" value="${esc(c.url && c.url !== 'memory' ? c.url : '')}">
      <span class="k">Public key</span><input type="text" id="cf-key" placeholder="anon public key" value="${esc(c.url !== 'memory' ? c.key || '' : '')}">
      <span class="k">Viewer address</span><input type="text" id="cf-viewer" placeholder="https://your-plumb-viewer.netlify.app/" value="${esc(c.viewer || '')}"></div>
      <p class="empty">The viewer address is where the Plumb viewer page is hosted (the file dist/viewer/index.html).</p>
      <div class="row" style="justify-content:space-between"><button class="btn" data-demo ${window.plumbNative ? 'hidden' : ''} title="Keep shares in this browser only, to try the viewer out">Try on this computer</button><span><button class="btn" data-x>Cancel</button> <button class="btn primary" data-ok>Save</button></span></div>`, (m, close) => {
      m.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
      m.querySelector('[data-x]').onclick = close;
      m.querySelector('[data-demo]').onclick = () => { saveShareConfig({ url: 'memory', key: 'local', viewer: location.href.split('#')[0] }); close(); this.watch(); this.open(); };
      m.querySelector('[data-ok]').onclick = () => {
        const url = m.querySelector('#cf-url').value.trim(), key = m.querySelector('#cf-key').value.trim(), viewer = m.querySelector('#cf-viewer').value.trim();
        if (!/^https:\/\/.+/.test(url) || !key || !/^https?:\/\/.+/.test(viewer)) { this.ui.toast('Fill in all three: the project URL and viewer address start with https://', 4000); return; }
        saveShareConfig({ url, key, viewer }); close(); this.watch(); this.open();
      };
    });
  }
}

// ---------------- comments panel (owner and viewer) ----------------
function renderCommentsPanel(ctl, viewer) {
  const el = $('comments'); const sec = $('sec-comments'); if (!el || !sec) return;
  const list = ctl.comments; sec.hidden = !viewer && !ctl.current();
  $('comments-title').textContent = `Comments${list.filter((c) => !c.resolved).length ? ` (${list.filter((c) => !c.resolved).length})` : ''}`;
  if (!list.length) { el.innerHTML = `<div class="empty">${viewer ? 'No comments yet. Pick the Comment tool (N), click a part, then click where your note should go.' : 'No comments yet. Reviewers add them from the shared link.'}</div>`; return; }
  el.innerHTML = list.map((c, i) => `<div class="cm-row ${c.resolved ? 'done' : ''}" data-c="${esc(c.id)}"><b>${i + 1}</b><div><div>${esc(c.body)}</div><div class="empty">${esc(c.author || 'Anonymous')} · ${esc(when(c.created_at))}${c.resolved ? ' · resolved' : ''}</div>
    ${viewer ? (ctl.isMine(c) ? `<div class="row"><button class="btn" data-mine="${esc(c.id)}" title="Delete your comment">Delete</button></div>` : '') : `<div class="row"><button class="btn" data-res="${esc(c.id)}">${c.resolved ? 'Reopen' : 'Resolve'}</button><button class="btn" data-del="${esc(c.id)}">Delete</button></div>`}</div></div>`).join('');
  el.querySelectorAll('.cm-row').forEach((r) => r.addEventListener('click', (e) => { if (e.target.closest('button')) return; const c = list.find((x) => x.id === r.dataset.c); if (c) ctl.focusComment(c); }));
  const byId = (id) => list.find((y) => y.id === id);
  if (!viewer) {
    el.querySelectorAll('[data-res]').forEach((x) => x.onclick = () => ctl.resolve(byId(x.dataset.res)));
    el.querySelectorAll('[data-del]').forEach((x) => x.onclick = () => ctl.remove(byId(x.dataset.del)));
  } else el.querySelectorAll('[data-mine]').forEach((x) => x.onclick = () => ctl.removeMine(byId(x.dataset.mine)));
}

// ---------------- viewer (a share link) ----------------
export async function bootViewer(app, ui, params) {
  document.body.classList.add('viewer'); app.viewer = true;
  const b = backendFor({ url: params.url, key: params.key });
  const v = { app, ui, comments: [], version: 0, mine: new Set(), known: null, focusComment: (c) => { app.view.setComments(v.comments, { active: c.id, onClick: (x) => v.focusComment(x), onContext: (x, e) => v.noteMenu(x, e) }); }, current: () => null };
  v.notices = new Notices(ui);
  const myToken = viewerToken(); try { v.myHash = await tokenHash(myToken); } catch (e) { v.myHash = null; }
  v.isMine = (c) => v.mine.has(c.id) || (!!v.myHash && c.author_hash === v.myHash);
  v.noteMenu = (c, e) => ui.menu(e.clientX, e.clientY, v.isMine(c) ? [{ label: 'Delete my comment', run: () => v.removeMine(c) }] : [{ label: 'Only its author can delete this comment', disabled: true, run: () => {} }]);
  v.removeMine = (c) => ui.confirm('Delete your comment?', `“${c.body.length > 80 ? c.body.slice(0, 80) + '…' : c.body}” will be removed for everyone.`, 'Delete', async () => {
    try { await b.deleteOwnComment(params.id, c.id, myToken); v.room?.send('comment', {}); ui.toast('Comment deleted', 2000); } catch (e) { ui.toast(`Couldn’t delete: ${e.message}`, 5000); }
    loadComments();
  });
  app.viewerPublished = (kind, x) => !!v.pubSig?.[kind]?.has(annoSig[kind](x));
  window.plumbViewer = v;
  const msg = (t) => { $('doc-name').textContent = t; };
  if (!b) { msg('This share link is incomplete'); return v; }
  // the toolbar keeps looking around, measuring and commenting
  ui.buildTools(VIEWER_TOOLS); app.setTool('orbit');
  const loadComments = async () => {
    try { v.comments = await b.comments(params.id); } catch (e) { /* keep */ }
    if (v.known) v.comments.forEach((c, i) => { if (!v.known.has(c.id) && !v.isMine(c)) v.notices.push({ title: `${c.author || 'Someone'} commented (#${i + 1})`, body: c.body, action: { label: 'Show in model', run: () => { flyToComment(app, ui, c); v.focusComment(c); } } }); });
    v.known = new Set(v.comments.map((c) => c.id));
    app.view.setComments(v.comments, { onClick: (c) => v.focusComment(c), onContext: (c, e) => v.noteMenu(c, e) }); renderCommentsPanel(v, true); };
  const load = async (first) => {
    let s; try { s = await b.get(params.id); } catch (e) { if (first) { msg('Couldn’t reach the sharing server'); ui.toast('This shared model can’t be loaded right now: its sharing server isn’t answering. Let the designer know; it may need to be restarted.', 15000); } return; }
    if (!s) { app.model.reset(); app.model.settings.name = 'This link is no longer shared'; app.reloadFromModel(); msg('This link is no longer shared'); v.version = -1; v.room?.stop(); return; }
    if (s.version === v.version) return;
    const pose = first ? null : app.view.getPose();
    const hidden = new Set(); if (!first) app.model.walk((i) => { if (i.hidden && !v.pubHidden?.has(i.id)) hidden.add(i.id); });
    const dims = first ? [] : app.model.dims.filter((d) => !app.viewerPublished('dim', d)); const guides = first ? [] : app.model.guides.filter((g) => !app.viewerPublished('guide', g));
    // a viewer page older than the designer's Plumb still shows the model (it's read-only, so nothing can be lost);
    // newer parts it doesn't know are skipped, and it says so once
    const data = JSON.parse(s.data);
    if (data.format > FORMAT) { data.format = FORMAT; if (!v.warnedOld) { v.warnedOld = true; setTimeout(() => ui.toast('This viewer page is older than the designer’s Plumb. If something looks missing, ask them to update the viewer.', 8000), 1200); } }
    app.model.load(data); units.format = app.model.settings.units || units.format; units.precision = app.model.settings.precision || units.precision; v.pubHidden = new Set(); app.model.walk((i) => { if (i.hidden) v.pubHidden.add(i.id); });
    v.pubSig = { dim: new Set(app.model.dims.map(annoSig.dim)), guide: new Set(app.model.guides.map(annoSig.guide)) };
    app.model.walk((i) => { if (hidden.has(i.id)) i.hidden = true; }); app.model.dims.push(...dims); app.model.guides.push(...guides);
    app.ctxPath = []; app.clearSel(false); app.reloadFromModel();
    if (pose) app.view.setPose(pose, false); else { app.view.setView('iso'); app.view.zoomExtents(); }
    app.model.settings.name = s.title || 'Shared model'; msg(s.title || 'Shared model'); document.title = `${s.title || 'Shared model'} — Plumb`;
    if (!first) ui.toast('Updated to the latest version', 2000);
    v.version = s.version; $('viewer-ver').textContent = `Updated ${when(s.updated_at)}`;
  };
  await load(true); await loadComments();
  if (v.version !== -1) v.room = new Room({ app, ui, backend: b, id: params.id, role: 'viewer', name: () => lsGet(VIEWER_NAME_KEY), onEvent: async (ev) => { if (ev === 'update') load(false); if (ev === 'poll') { let ver = null; try { ver = await b.version(params.id); } catch (e) { /* offline */ } if (ver == null ? v.version > 0 : ver !== v.version) load(false); } if (ev === 'comment' || ev === 'poll') loadComments(); } });
  // the name first (everyone sees it), then the welcome slides and tour the first time
  const getName = () => lsGet(VIEWER_NAME_KEY); const setName = (n) => { lsSet(VIEWER_NAME_KEY, n); v.room?.announce(); v.room?.renderChat(); };
  app.viewerHelp = () => viewerHelp(ui, app, { title: app.model.settings.name, getName, setName });
  if (v.version > 0) v.onboarding = viewerOnboarding({ app, getName, setName, title: app.model.settings.name });
  // the Comment tool hands over the two points; ask for the note
  app.onComment = ({ anchor, label }) => {
    const name = lsGet(VIEWER_NAME_KEY);
    ui.modal(`<h2>Add a comment</h2><textarea id="cm-body" rows="4" style="width:100%;box-sizing:border-box" placeholder="What should change here?"></textarea>
      <div class="kv"><span class="k">Your name</span><input type="text" id="cm-name" value="${esc(name)}" placeholder="So the designer knows who wrote it"></div>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Post comment</button></div>`, (m, close) => {
      m.querySelectorAll('input,textarea').forEach((i) => i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) m.querySelector('[data-ok]').click(); }));
      m.querySelector('[data-x]').onclick = close; setTimeout(() => { if (!m.contains(document.activeElement) || document.activeElement === m) m.querySelector('#cm-body').focus(); }, 30); // never pulls focus away from a box being typed in
      m.querySelector('[data-ok]').onclick = async () => {
        const body = m.querySelector('#cm-body').value.trim(); const author = m.querySelector('#cm-name').value.trim(); if (!body) return;
        lsSet(VIEWER_NAME_KEY, author); v.room?.announce();
        try { const r = await b.addComment(params.id, { author, body, anchor, label, token: myToken }); const cid = (Array.isArray(r) ? r[0] : r)?.id; if (cid) v.mine.add(cid); (v.room?.send || ((e) => b.notify(params.id, e)))('comment', {}); close(); loadComments(); ui.toast('Comment posted', 2000); } catch (e) { ui.toast(`Couldn’t post: ${e.message}`, 5000); }
      };
    });
  };
  return v;
}
export { VIEWER_TOOLS };

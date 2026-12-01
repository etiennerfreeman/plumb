// The company crew, talking: the Founder chats with each crew member one to one or on the Floor, and crew
// members ask each other questions. No UI here (see crewRoomUI.js), so it can be tested on its own.
//
// - Members are company data (src/studio/members.js); each one's instructions are the company charter, the
//   engineering notes and their own handover (docs/company/, or newer copies in Studio/company/).
// - They talk only: their one tool asks another crew member a question. They can't change projects or code.
// - Spending: a daily budget (default $5) of which conversations the crew starts on its own may use part
//   (default $2). Asking each other is limited to 3 questions per exchange. One switch pauses everyone.
// - Everything is company data in the Studio folder (Studio/crew/room.json), never in a project.
import { costOf, DEFAULT_MODEL, MODELS, usd as fmtUsd } from './pricing.js';
import { crewTransport, crewKeyStatus } from './crew.js';
import { MEMBERS, FOUNDER, member, memberByMention } from './members.js';
import { native } from '../io.js';
import charterDoc from '../../docs/company/company-charter.md';
import notesDoc from '../../docs/company/engineering-notes.md';
import cooDoc from '../../docs/company/crew/coo.md';
import cdoDoc from '../../docs/company/crew/cdo.md';
import ddDoc from '../../docs/company/crew/design-director.md';
import uxsDoc from '../../docs/company/crew/uiux-studio.md';
import uxpDoc from '../../docs/company/crew/uiux-plumb.md';
import dvsDoc from '../../docs/company/crew/dev-studio.md';
import dvpDoc from '../../docs/company/crew/dev-plumb.md';

export const ROOM_FORMAT = 1;
const FILE = 'crew/room.json';
const BUILT_IN = { 'company-charter': charterDoc, 'engineering-notes': notesDoc, coo: cooDoc, cdo: cdoDoc, 'design-director': ddDoc, 'uiux-studio': uxsDoc, 'uiux-plumb': uxpDoc, 'dev-studio': dvsDoc, 'dev-plumb': dvpDoc };
export const DEFAULTS = { model: DEFAULT_MODEL, dayCap: 5, crewCap: 2, freeTalk: true, paused: false, maxAsks: 3, everyMin: 20 };
const MAX_TOKENS = 6000;
const CALL_TIMEOUT_MS = 200000; // a call that hasn't answered by now (a dropped connection, a sleeping Mac) counts as failed

export class CrewPaused extends Error {}
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const clip = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));

// ---------- storage: the Studio folder on the Mac, browser storage elsewhere (tests) ----------
export const studioStore = {
  async read(name) {
    if (native?.studio) { const r = await native.studio.read(name); if (r && r.ok === false) throw new Error(r.error); return r?.text ?? null; }
    try { return localStorage.getItem('plumb-studio:' + name); } catch (e) { return null; }
  },
  async write(name, text) {
    if (native?.studio) { const r = await native.studio.write(name, text); if (r && r.ok === false) throw new Error(r.error); return; }
    try { localStorage.setItem('plumb-studio:' + name, text); } catch (e) { /* storage blocked */ }
  },
};

// the company docs a member is briefed with: a newer copy in Studio/company/ wins over the built-in one
async function doc(key) {
  try { const t = await studioStore.read(`company/${key}.md`); if (t && t.trim()) return t; } catch (e) { /* use the built-in copy */ }
  return BUILT_IN[key] || '';
}

export const threadId = { dm: (m) => `dm:${m}`, floor: 'floor', pair: (a, b) => `pair:${[a, b].sort().join('+')}` };
export function threadTitle(id) {
  if (id === 'floor') return 'Floor';
  if (id.startsWith('dm:')) return member(id.slice(3))?.name || id;
  if (id.startsWith('pair:')) return id.slice(5).split('+').map((m) => member(m)?.short || m).join(' ↔ ');
  return id;
}

export class CrewRoom {
  constructor({ transport, store = studioStore, now = () => new Date() } = {}) {
    this._transport = transport || null; this.store = store; this.now = now;
    this.data = { format: ROOM_FORMAT, settings: { ...DEFAULTS }, threads: {}, log: [], spend: {}, rotation: 0 };
    this.busy = new Set(); this.listeners = new Set(); this.loaded = false;
    // the Founder's conversations and the crew's own time run separately, so your messages never wait behind theirs
    this.queues = { founder: Promise.resolve(), crew: Promise.resolve() };
    this.pending = new Map(); // thread → the reply job waiting to start there (more messages join it)
    this.jobs = new Set(); // running jobs, each with a cancel switch
  }
  async load() {
    try {
      const t = await this.store.read(FILE);
      if (t) { const j = JSON.parse(t); if (j.format > ROOM_FORMAT) throw new Error('This crew data is from a newer Plumb.'); this.data = { ...this.data, ...j, settings: { ...DEFAULTS, ...(j.settings || {}) } }; }
    } catch (e) { this.loadError = e.message; }
    this.loaded = true; this.emit(); return this;
  }
  save() { clearTimeout(this._st); this._st = setTimeout(() => this.saveNow(), 250); }
  async saveNow() { clearTimeout(this._st); if (this.loadError) return; await this.store.write(FILE, JSON.stringify(this.data)); }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const fn of this.listeners) { try { fn(this); } catch (e) { /* a view's problem */ } } }

  // how replies reach Claude: given, or the Mac app's bridge (or a test stand-in) found when needed
  get transport() { return this._transport || crewTransport(); }
  set transport(t) { this._transport = t; }
  get settings() { return this.data.settings; }
  setSettings(p) { Object.assign(this.data.settings, p); this.save(); this.emit(); }
  thread(id) { return (this.data.threads[id] ||= { id, messages: [] }); }
  threads() { return Object.values(this.data.threads); }

  // ---------- spending ----------
  spentToday() { const d = this.data.spend[today(this.now())] || {}; return { founder: d.founder || 0, crew: d.crew || 0, total: (d.founder || 0) + (d.crew || 0) }; }
  addSpend(origin, usdAmt) { const k = today(this.now()); const d = (this.data.spend[k] ||= { founder: 0, crew: 0 }); d[origin] = (d[origin] || 0) + usdAmt; }
  // why a call may not happen now, or null
  blocked(origin) {
    const s = this.settings, sp = this.spentToday();
    if (s.paused) return 'The crew is paused.';
    if (sp.total >= s.dayCap) return `The crew has reached today’s ${fmtUsd(s.dayCap)} budget and is paused until tomorrow.`;
    if (origin === 'crew' && sp.crew >= s.crewCap) return `The crew has used its ${fmtUsd(s.crewCap)} for talking among themselves today.`;
    if (!this.transport) return 'The crew works in the Plumb Mac app, with your Claude API key.';
    return null;
  }
  logEvent(e) { this.data.log.push({ id: uid(), at: this.now().toISOString(), ...e }); if (this.data.log.length > 2000) this.data.log.splice(0, this.data.log.length - 2000); }
  // at: where in the thread it goes (a reply goes right after the messages it read, before any that came in meanwhile)
  post(tid, msg, at) { const m = { id: uid(), at: this.now().toISOString(), ...msg }; const list = this.thread(tid).messages; if (at != null && at < list.length) list.splice(at, 0, m); else list.push(m); this.save(); this.emit(); return m; }

  // ---------- the Founder talks ----------
  // returns the messages posted in reply
  send(tid, text) {
    text = String(text || '').trim(); if (!text) return Promise.resolve([]);
    const m = this.post(tid, { from: FOUNDER.id, text });
    this.logEvent({ kind: 'message', thread: tid, from: FOUNDER.id, text: clip(text, 300), origin: 'founder' });
    let who;
    if (tid.startsWith('dm:')) who = [tid.slice(3)];
    else if (tid === 'floor') { who = memberByMention(text); if (!who.length) who = ['coo']; }
    else return Promise.resolve([m]);
    return this.replyIn(tid, who);
  }
  // answer the Founder in a thread. Messages sent while a reply is still waiting to start join that reply,
  // so three quick messages get one answer that has read all three.
  replyIn(tid, who) {
    if (this.pending.has(tid)) return this.pending.get(tid);
    const job = this.enqueue('founder', async () => {
      this.pending.delete(tid);
      const out = []; const ctx = this.newJob({ origin: 'founder', asks: 0, depth: 0 }); ctx.cancel.tid = tid;
      try { for (const id of who) { if (ctx.cancel.stopped) break; out.push(await this.reply(id, tid, ctx)); } } finally { this.jobs.delete(ctx.cancel); this.emit(); }
      return out;
    });
    this.pending.set(tid, job); this.emit(); return job;
  }
  // the Founder asks for a reply to messages that didn't get one (after a stop, an error or a restart)
  replyNow(tid) {
    const t = this.thread(tid); const last = t.messages.filter((m) => m.from !== 'system').at(-1);
    let who = tid.startsWith('dm:') ? [tid.slice(3)] : tid === 'floor' ? memberByMention(last?.text) : [];
    if (tid === 'floor' && !who.length) who = ['coo'];
    return who.length ? this.replyIn(tid, who) : Promise.resolve([]);
  }
  // is there a message from the Founder here that nobody is answering?
  unanswered(tid) {
    if (this.pending.has(tid) || [...this.jobs].some((j) => j.tid === tid)) return false;
    const last = this.thread(tid).messages.filter((m) => m.kind !== 'notice').at(-1);
    return !!last && (last.from === FOUNDER.id || last.kind === 'error');
  }
  enqueue(lane, fn) { const p = this.queues[lane].then(fn, fn); this.queues[lane] = p.catch(() => {}); return p; }
  newJob(ctx) { const cancel = { stopped: false }; cancel.wait = new Promise((ok) => { cancel.stop = () => { cancel.stopped = true; ok({ ok: false, error: 'Stopped by you.', stopped: true }); }; }); this.jobs.add(cancel); return { ...ctx, cancel }; }
  // "Stop": every running reply ends now; nothing more is spent on them
  stopAll() { for (const j of this.jobs) j.stop(); this.jobs.clear(); this.emit(); }
  // one call to Claude, which always ends: an answer, an error, a timeout, or the Founder pressing Stop
  call(body, ctx) {
    let timer; const timeout = new Promise((ok) => { timer = setTimeout(() => ok({ ok: false, error: 'Claude didn’t answer in time (the connection may have dropped). Try again.' }), this.callTimeout || CALL_TIMEOUT_MS); });
    const tx = Promise.resolve().then(() => this.transport(body)).catch((e) => ({ ok: false, error: e.message || String(e) }));
    return Promise.race([tx, timeout, ctx.cancel?.wait].filter(Boolean)).finally(() => clearTimeout(timer));
  }

  // ---------- one crew member answers in a thread (with questions to others along the way) ----------
  async reply(id, tid, ctx) {
    const who = member(id); if (!who) throw new Error(`No crew member ${id}`);
    const stop = this.blocked(ctx.origin);
    if (stop) { const m = this.post(tid, { from: 'system', text: stop, kind: 'notice' }); this.logEvent({ kind: 'blocked', thread: tid, from: id, text: stop, origin: ctx.origin }); return m; }
    const system = await this.systemFor(who, tid);
    const seen = this.thread(tid).messages.length; // what this reply has read
    const messages = this.historyFor(id, tid, ctx.prompt);
    const model = this.settings.models?.[id] || this.settings.model;
    let spent = 0; const thinking = []; let text = ''; let turns = 0;
    this.busy.add(id); (this.since ||= new Map()).set(id, Date.now()); this.emit();
    try {
      while (turns++ < 6) {
        const stopNow = this.blocked(ctx.origin); if (stopNow) { text ||= `(Stopped: ${stopNow})`; break; }
        const res = await this.call({ model, max_tokens: MAX_TOKENS, system, messages, tools: [ASK_TOOL], thinking: { type: 'adaptive', display: 'summarized' } }, ctx);
        if (res?.stopped) { const m = this.post(tid, { from: 'system', text: `${who.short} stopped.`, kind: 'error' }); this.logEvent({ kind: 'error', thread: tid, from: id, text: 'Stopped by you', origin: ctx.origin }); return m; }
        if (!res || !res.ok) { const err = res?.error || 'No answer from Claude.'; const m = this.post(tid, { from: 'system', text: `${who.short} couldn’t answer: ${err}`, kind: 'error' }); this.logEvent({ kind: 'error', thread: tid, from: id, text: err, origin: ctx.origin }); return m; }
        const body = res.body || {}; const c = costOf(model, body.usage);
        if (c) { spent += c.usd; this.addSpend(ctx.origin, c.usd); }
        const content = Array.isArray(body.content) ? body.content : [];
        for (const b of content) if (b.type === 'thinking' && b.thinking) thinking.push(b.thinking);
        const said = content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
        const uses = content.filter((b) => b.type === 'tool_use');
        if (!uses.length) { text = said; break; }
        // keep the whole assistant turn (thinking included, unchanged) for the tool round trip
        messages.push({ role: 'assistant', content });
        const results = [];
        for (const u of uses) results.push({ type: 'tool_result', tool_use_id: u.id, ...(await this.ask(id, u.input || {}, ctx)) });
        messages.push({ role: 'user', content: results });
      }
    } finally { this.busy.delete(id); this.emit(); }
    const m = this.post(tid, { from: id, text: text || '(No reply.)', thinking: thinking.join('\n\n'), usd: spent, model, origin: ctx.origin }, seen);
    if (!tid.startsWith('own:')) this.logEvent({ kind: 'message', thread: tid, from: id, text: clip(m.text, 300), usd: spent, origin: ctx.origin });
    return m;
  }

  // a crew member asks another one a question (their one tool); the answer goes back as the tool result
  async ask(fromId, input, ctx) {
    const key = String(input.to || '').trim().toLowerCase(); const to = member(key) || member(memberByMention('@' + key)[0]);
    const q = String(input.question || '').trim();
    if (!to || to.id === fromId) return { content: `Unknown crew member “${input.to}”. Use one of: ${MEMBERS.filter((m) => m.id !== fromId).map((m) => m.id).join(', ')}.`, is_error: true };
    if (!q) return { content: 'The question is empty.', is_error: true };
    if (ctx.asks >= this.settings.maxAsks) return { content: `You’ve reached the limit of ${this.settings.maxAsks} questions to other crew members in this exchange. Answer with what you have.`, is_error: true };
    if (ctx.depth >= 2) return { content: 'Questions can only be passed on once. Answer with what you have.', is_error: true };
    ctx.asks++;
    const pt = threadId.pair(fromId, to.id);
    this.post(pt, { from: fromId, text: q, origin: ctx.origin });
    this.logEvent({ kind: 'ask', thread: pt, from: fromId, to: to.id, text: clip(q, 300), origin: ctx.origin });
    const ans = await this.reply(to.id, pt, { ...ctx, depth: ctx.depth + 1 });
    if (ans.from !== to.id) return { content: `${to.short} couldn’t answer: ${ans.text}`, is_error: true };
    return { content: ans.text };
  }

  // ---------- what a member sees ----------
  async systemFor(who, tid) {
    const [charter, notes, own] = await Promise.all([doc('company-charter'), doc('engineering-notes'), doc(who.doc)]);
    const shared = `You are a member of Undisclosed Society's company crew, running inside the company's HQ app (Plumb) on the Founder's Claude API key. Below are the company charter and the engineering notes every crew member works from.\n\n<company_charter>\n${charter}\n</company_charter>\n\n<engineering_notes>\n${notes}\n</engineering_notes>`;
    const roster = MEMBERS.map((m) => `- ${m.id}: ${m.name}`).join('\n');
    const recent = this.recentFor(who.id, tid);
    const role = `You are the in-app ${who.name}. Your handover, written by your own chat, is below; speak from it and from your role.\n\n<your_handover>\n${own}\n</your_handover>\n\nThe crew (ids for ask_crew_member):\n${roster}\nThe Founder is Etienne.\n\nHow you work here:\n- You talk only. You can't change projects, files or code. Anything you agree is a proposal until the Founder decides and it's written into the project docs (charter rule 2 and rule 6).\n- Speak for yourself only (charter rule 4). If you need another member's view, ask them with ask_crew_member; never write their answer for them.\n- Be brief and plain: a few sentences or a short list, like a message to a colleague. No headings unless asked.\n- When the Founder gives an instruction that affects your area, reply first with Feedback or No concerns (charter rule 3).\n- Messages from others reach you as \"Name: text\".${recent ? `\n\nRecent crew conversations you were part of (for context):\n${recent}` : ''}`;
    return [{ type: 'text', text: shared, cache_control: { type: 'ephemeral' } }, { type: 'text', text: role }];
  }
  recentFor(id, exceptTid) {
    const items = [];
    for (const t of this.threads()) {
      if (t.id === exceptTid) continue;
      const mine = t.id === 'floor' || t.id === threadId.dm(id) || (t.id.startsWith('pair:') && t.id.slice(5).split('+').includes(id));
      if (!mine) continue;
      for (const m of t.messages.slice(-6)) if (m.from !== 'system') items.push({ at: m.at, line: `[${threadTitle(t.id)}] ${nameOf(m.from)}: ${clip(m.text, 400)}` });
    }
    return items.sort((a, b) => a.at.localeCompare(b.at)).slice(-10).map((x) => x.line).join('\n');
  }
  // the thread as this member sees it: their own words are "assistant", everyone else's are "user" lines
  historyFor(id, tid, extra) {
    const out = [];
    const push = (role, text) => { const last = out[out.length - 1]; if (last && last.role === role) last.content += `\n\n${text}`; else out.push({ role, content: text }); };
    for (const m of this.thread(tid).messages.slice(-40)) {
      if (m.from === 'system') continue;
      if (m.from === id) push('assistant', m.text); else push('user', `${nameOf(m.from)}: ${m.text}`);
    }
    if (extra) push('user', extra);
    while (out.length && out[0].role !== 'user') out.shift();
    if (!out.length || out[out.length - 1].role !== 'user') push('user', '(Your turn.)');
    return out;
  }

  // ---------- the crew's own time: one member at a time, when nobody is waiting ----------
  ownTime() {
    if (!this.settings.freeTalk || this.blocked('crew') || this.busy.size || this.ownBusy) return Promise.resolve(null);
    const m = MEMBERS[this.data.rotation++ % MEMBERS.length]; this.save(); this.ownBusy = true;
    return this.enqueue('crew', async () => { try {
      if (this.blocked('crew')) return null;
      const st = await crewKeyStatus(); if (st && !st.set) return null; // no API key yet: nothing to do
      const tid = `own:${m.id}`;
      const prompt = 'This is your own time; nobody is waiting on you. If something in your handover (open questions, what you need from others) or a recent conversation needs another crew member\'s input, ask them with ask_crew_member, then reply with one or two sentences for the Founder\'s activity log on what you learned or agreed. If nothing is worth asking right now, reply with exactly PASS.';
      const ctx = this.newJob({ origin: 'crew', asks: 0, depth: 0, prompt }); ctx.cancel.tid = tid;
      let r; try { r = await this.reply(m.id, tid, ctx); } finally { this.jobs.delete(ctx.cancel); }
      // own-time notes go to the activity log, not into a chat with the Founder
      delete this.data.threads[tid];
      if (r.from === m.id) { const passed = /^PASS\b/i.test(r.text.trim()); this.logEvent({ kind: passed ? 'pass' : 'own-time', from: m.id, text: passed ? 'Nothing to raise.' : clip(r.text, 400), usd: r.usd, origin: 'crew' }); }
      this.save(); this.emit(); return r;
    } finally { this.ownBusy = false; } });
  }
  startClock() { this.stopClock(); this._clock = setInterval(() => this.ownTime(), Math.max(1, this.settings.everyMin) * 60000); }
  stopClock() { clearInterval(this._clock); }
}

export const nameOf = (id) => (id === FOUNDER.id ? FOUNDER.name : member(id)?.short || id);

const ASK_TOOL = {
  name: 'ask_crew_member',
  description: 'Ask another member of the company crew a question and get their answer. Use it when you need their view or their area\'s facts; they answer from their own role. Keep questions short and specific.',
  input_schema: { type: 'object', properties: { to: { type: 'string', description: 'The crew member\'s id, e.g. coo, cdo, design-director, uiux-studio, uiux-plumb, dev-studio, dev-plumb' }, question: { type: 'string' } }, required: ['to', 'question'] },
};
export { MODELS };

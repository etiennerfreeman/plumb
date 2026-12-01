// The Crew window: chat with the company crew one to one or on the Floor, read what they say to each other,
// see each reply's thinking, and follow everything in the activity log with what it cost.
// A plain first version: the floor design comes later, and this moves onto it.
import { CrewRoom, threadId, threadTitle, nameOf } from './crewRoom.js';
import { MEMBERS, FOUNDER, member } from './members.js';
import { MODELS, usd } from './pricing.js';
import { crewKeyStatus } from './crew.js';
import { openCrewSettings, mdLite } from './desk.js';
import { native } from '../io.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const time = (iso) => { const d = new Date(iso); const same = d.toDateString() === new Date().toDateString(); return d.toLocaleString(undefined, same ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
const mark = (id) => (id === FOUNDER.id ? 'E' : member(id)?.mark || '?');
const ORIGIN = { founder: 'with you', crew: 'on their own' };

let room = null;
// the crew lives for the whole session (it can talk on its own while the window is closed)
export async function startCrew(app) {
  if (room) return room;
  room = new CrewRoom(); app.crewRoom = room; await room.load();
  if (room.transport) room.startClock();
  return room;
}

export async function openCrew(ui, at) {
  const app = ui.app; const r = await startCrew(app);
  let view = at || ui._crewView || threadId.floor; let keyOk = null; let draft = {};
  crewKeyStatus().then((st) => { keyOk = st ? !!st.set : false; draw(); });
  const back = document.createElement('div'); back.className = 'crew-back'; back.innerHTML = '<div class="crew-win" role="dialog" aria-modal="true" aria-label="Crew"></div>';
  const win = back.querySelector('.crew-win');
  document.body.appendChild(back); document.body.classList.add('crew-open');
  const close = () => { off(); back.remove(); document.body.classList.remove('crew-open'); };
  back.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' && !e.target.closest('textarea')) close(); });
  back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });

  function side() {
    const pairs = r.threads().filter((t) => t.id.startsWith('pair:') && t.messages.length).sort((a, b) => (b.messages.at(-1)?.at || '').localeCompare(a.messages.at(-1)?.at || ''));
    const item = (id, label, sub, mk, busy) => `<button class="crew-item ${view === id ? 'on' : ''}" data-view="${esc(id)}">${mk ? `<span class="crew-mark">${esc(mk)}</span>` : ''}<span class="crew-label"><b>${esc(label)}</b>${sub ? `<i>${esc(sub)}</i>` : ''}</span>${busy ? '<span class="crew-busy" title="Thinking">●</span>' : ''}</button>`;
    return `<nav class="crew-side">
      ${item('floor', 'Floor', 'Everyone. @mention who should answer', '#')}
      <h3>Crew</h3>${MEMBERS.map((m) => item(threadId.dm(m.id), m.short, m.title, m.mark, r.busy.has(m.id))).join('')}
      <h3>Between crew</h3>${pairs.length ? pairs.map((t) => item(t.id, threadTitle(t.id), `${t.messages.length} message${t.messages.length === 1 ? '' : 's'} · ${time(t.messages.at(-1).at)}`)).join('') : '<p class="crew-none">Nothing yet. When crew members ask each other something, it shows here.</p>'}
      <h3>Log</h3>${item('activity', 'Activity', 'Everything, with what it cost')}
    </nav>`;
  }
  function msgHtml(m) {
    if (m.from === 'system') return `<div class="crew-note ${m.kind === 'error' ? 'bad' : ''}">${esc(m.text)}</div>`;
    const me = m.from === FOUNDER.id;
    return `<div class="crew-msg ${me ? 'me' : ''}"><span class="crew-mark">${esc(mark(m.from))}</span><div class="crew-bub">
      <div class="crew-who"><b>${esc(me ? 'You' : member(m.from)?.name || m.from)}</b>${me ? '' : '<span class="crew-tag">in-app crew</span>'}<span>${esc(time(m.at))}</span>${m.usd ? `<span>${esc(usd(m.usd))}${m.origin === 'crew' ? ' · on their own' : ''}</span>` : ''}</div>
      ${m.thinking ? `<details class="crew-think"><summary>Thinking</summary><div>${mdLite(m.thinking)}</div></details>` : ''}
      <div class="crew-text">${mdLite(m.text)}</div></div></div>`;
  }
  function main() {
    if (view === 'activity') {
      const log = [...r.data.log].reverse();
      const line = (e) => {
        const who = esc(nameOf(e.from)); const to = e.to ? ` → ${esc(nameOf(e.to))}` : '';
        const what = { message: e.from === FOUNDER.id ? `You${to} in ${esc(threadTitle(e.thread))}` : `${who} in ${esc(threadTitle(e.thread))}`, ask: `${who} asked ${esc(nameOf(e.to))}`, 'own-time': `${who}, on their own`, pass: `${who} checked in: nothing to raise`, blocked: `${who} didn’t answer`, error: `${who}: error` }[e.kind] || e.kind;
        return `<li class="crew-log ${e.kind}" ${e.thread && !e.thread.startsWith('own:') ? `data-view="${esc(e.thread)}"` : ''}><div><b>${what}</b><span>${esc(time(e.at))}${e.usd ? ` · ${esc(usd(e.usd))}` : ''}${e.origin ? ` · ${ORIGIN[e.origin]}` : ''}</span></div>${e.text && e.kind !== 'pass' ? `<p>${esc(String(e.text).replace(/\*\*/g, ''))}</p>` : ''}</li>`;
      };
      return `<section class="crew-main"><header><h2>Activity</h2><p>Every message and question, newest first. Click one to open its conversation.</p></header><ol class="crew-logs">${log.length ? log.map(line).join('') : '<li class="crew-none">Nothing yet.</li>'}</ol></section>`;
    }
    const t = r.thread(view); const pair = view.startsWith('pair:'); const dm = view.startsWith('dm:');
    const who = dm ? member(view.slice(3)) : null;
    const typing = [...r.busy].filter((id) => (dm ? id === who.id : pair ? view.slice(5).split('+').includes(id) : true));
    const head = view === 'floor' ? `<h2>Floor</h2><p>Everyone can read this. Start with @COO, @CDO, @Design Director, @UX Studio, @UX Plumb, @Dev Studio, @Dev Plumb or @everyone; with no @, the COO answers and brings others in.</p>`
      : pair ? `<h2>${esc(threadTitle(view))}</h2><p>Between crew members. You can read along; to join in, message either of them directly.</p>`
      : `<h2>${esc(who.name)}</h2><p>${esc(who.title)}. In-app crew: briefed from their handover, the charter and the engineering notes. Talk only; anything agreed is a proposal until you decide.</p>`;
    const empty = view === 'floor' ? 'Say something to the crew.' : pair ? 'Nothing yet.' : `Say hello to ${who.short}.`;
    // who's working on this conversation, for how long, and a way to stop them; or a way to ask again
    const status = () => {
      if (typing.length) {
        const mins = Math.floor((Date.now() - Math.min(...typing.map((id) => r.since?.get(id) || Date.now()))) / 60000);
        return `<div class="crew-typing"><span>${typing.map((id) => esc(member(id).short)).join(', ')} ${typing.length > 1 ? 'are' : 'is'} thinking…${mins >= 1 ? ` (${mins} min)` : ''}</span><button class="btn" data-stop title="Stop every reply in progress; nothing more is spent on them">Stop</button></div>`;
      }
      if (r.pending.has(view)) return '<div class="crew-typing"><span>Waiting to answer…</span><button class="btn" data-stop>Stop</button></div>';
      if (!pair && r.unanswered(view)) return `<div class="crew-retry"><button class="btn" data-again>${view === 'floor' ? 'Ask for a reply' : `Ask ${esc(who.short)} to reply`}</button></div>`;
      return '';
    };
    const compose = pair ? '' : `<form class="crew-compose"><textarea rows="2" placeholder="${esc(view === 'floor' ? 'Message the Floor…' : `Message ${who.short}…`)}" aria-label="Message">${esc(draft[view] || '')}</textarea><button class="btn primary" type="submit">Send</button></form>`;
    return `<section class="crew-main"><header>${head}</header><div class="crew-msgs">${t.messages.length ? t.messages.map(msgHtml).join('') : `<p class="crew-none">${empty}</p>`}${status()}</div>${compose}</section>`;
  }
  function top() {
    const s = r.settings, sp = r.spentToday();
    const pct = (a, b) => Math.min(100, Math.round((a / b) * 100));
    return `<header class="crew-top"><h1>Crew</h1>
      <div class="crew-budget" title="Today’s spending on your Claude API key"><span>Today <b>${esc(usd(sp.total))}</b> of ${esc(usd(s.dayCap))}</span><i class="crew-bar"><i style="width:${pct(sp.total, s.dayCap)}%"></i></i><span>On their own <b>${esc(usd(sp.crew))}</b> of ${esc(usd(s.crewCap))}</span></div>
      <label class="crew-switch" title="Pause stops every crew member, including replies to you"><input type="checkbox" id="crew-pause" ${s.paused ? 'checked' : ''}><span></span>Pause crew</label>
      <button class="btn" id="crew-settings">Settings</button><button class="crew-x" data-close aria-label="Close" title="Close (Esc)">×</button></header>
      ${keyOk === false ? `<div class="crew-banner">${native?.crew ? 'Add your Claude API key to start talking with the crew.' : 'The crew works in the Plumb Mac app, with your Claude API key.'} ${native?.crew ? '<button class="btn" id="crew-key">Add API key</button>' : ''}</div>` : ''}
      ${r.loadError ? `<div class="crew-banner bad">${esc(r.loadError)}</div>` : ''}`;
  }
  function draw() {
    const scroll = win.querySelector('.crew-msgs, .crew-logs'); const atEnd = !scroll || scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 40;
    const ta = win.querySelector('.crew-compose textarea'); if (ta) draft[view] = ta.value;
    const focused = document.activeElement === ta;
    win.innerHTML = top() + `<div class="crew-body">${side()}${main()}</div>`;
    ui._crewView = view;
    const box = win.querySelector('.crew-msgs'); if (box && atEnd) box.scrollTop = box.scrollHeight;
    win.querySelector('[data-close]').onclick = close;
    win.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; draw(); win.querySelector('.crew-compose textarea')?.focus(); }));
    win.querySelector('#crew-pause').onchange = (e) => r.setSettings({ paused: e.target.checked });
    win.querySelector('#crew-settings').onclick = () => settings(ui, r);
    win.querySelector('#crew-key')?.addEventListener('click', () => openCrewSettings(ui, async () => { const st = await crewKeyStatus(); keyOk = st ? !!st.set : false; if (r.transport) r.startClock(); draw(); }));
    win.querySelector('[data-stop]')?.addEventListener('click', () => r.stopAll());
    win.querySelector('[data-again]')?.addEventListener('click', () => r.replyNow(view).catch((err) => ui.toast(err.message, 5000)));
    const form = win.querySelector('.crew-compose');
    if (form) {
      const t = form.querySelector('textarea'); if (focused) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
      t.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
      form.onsubmit = (e) => { e.preventDefault(); const text = t.value.trim(); if (!text) return; draft[view] = ''; t.value = ''; r.send(view, text).catch((err) => ui.toast(err.message, 5000)); };
    }
  }
  const off0 = r.on(() => draw()); const tick = setInterval(() => { if (r.busy.size) draw(); }, 30000); const off = () => { off0(); clearInterval(tick); };
  draw(); setTimeout(() => win.querySelector('.crew-compose textarea')?.focus(), 30);
  return { close, room: r };
}

function settings(ui, r) {
  const s = r.settings;
  ui.modal(`<div class="ps-modal crew-settings"><h2>Crew settings</h2>
    <div class="field"><label for="cr-model">Model</label><select id="cr-model">${Object.entries(MODELS).map(([id, mm]) => `<option value="${id}" ${id === s.model ? 'selected' : ''}>${esc(mm.name)} · $${mm.input} in / $${mm.output} out per million tokens · ${esc(mm.note)}</option>`).join('')}</select></div>
    <div class="field"><label for="cr-day">Daily budget, all crew talk (USD)</label><input type="number" id="cr-day" min="0.5" max="100" step="0.5" value="${s.dayCap}"></div>
    <div class="field"><label for="cr-own">Of that, for talking among themselves (USD)</label><input type="number" id="cr-own" min="0" max="100" step="0.5" value="${s.crewCap}"></div>
    <label class="check"><input type="checkbox" id="cr-free" ${s.freeTalk ? 'checked' : ''}> Let the crew talk among themselves when nobody is waiting (one member checks in every ${s.everyMin} minutes)</label>
    ${native?.shell ? '<label class="check"><input type="checkbox" id="cr-keep"> Keep the crew running in the menu bar when the Plumb window is closed</label>' : ''}
    <p class="ps-hint">Crew talk is recorded as company overhead, never billed to a project. Members can ask each other at most ${s.maxAsks} questions per exchange. Your API key is set in the Project space’s Crew settings.</p>
    <div class="row" style="justify-content:space-between"><button class="btn" id="cr-key">API key…</button><button class="btn primary" data-x>Done</button></div></div>`, (m, close) => {
    m.querySelectorAll('input,select').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
    const keep = m.querySelector('#cr-keep');
    if (keep) native.shell.get().then((x) => { keep.checked = !!x?.keepRunning; });
    m.querySelector('#cr-key').onclick = () => { close(); openCrewSettings(ui); };
    m.querySelector('[data-x]').onclick = async () => {
      const day = Number(m.querySelector('#cr-day').value), own = Number(m.querySelector('#cr-own').value);
      r.setSettings({ model: m.querySelector('#cr-model').value, freeTalk: m.querySelector('#cr-free').checked, ...(day > 0 ? { dayCap: day } : {}), ...(own >= 0 ? { crewCap: Math.min(own, day > 0 ? day : s.dayCap) } : {}) });
      if (keep) { const x = await native.shell.setKeepRunning(keep.checked); if (x && x.ok === false) ui.toast(x.error, 5000); }
      close();
    };
  });
}

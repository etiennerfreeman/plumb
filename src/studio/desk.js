// The Project space: the desk card (Etienne's approval inbox) and the project's other Studio work.
// It only reads and changes tasks through ./tasks.js, the same rules any crew member works under.
import { waitingForEtienne, fromLine, approve, revise, addNote, crewOn, setCrew, actorName, ROOMS, ETIENNE, TaskError } from './tasks.js';
import { findInvoice, invoiceTotal, lineAmount, money, traceLine, SOURCE_SPACE, sourcedHours } from './invoices.js';
import { addSampleTasks } from './sample.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const time = (s) => new Date(s).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const STATUS_WORDS = { drafting: 'Drafting', 'waiting-for-etienne': 'Waiting on you', approved: 'Approved', revise: 'Sent back to revise', done: 'Done' };
const LOG_WORDS = { created: 'started it', note: 'added a note', gated: 'marked it for approval', ungated: 'removed the approval gate' };
const logLine = (e) => (e.action === 'status' ? (e.to === 'waiting-for-etienne' ? 'put it on your desk' : e.to === 'approved' ? 'approved it' : e.to === 'revise' ? 'sent it back' : e.to === 'done' ? 'finished it' : `moved it to ${e.to}`) : LOG_WORDS[e.action] || e.action);

export function devMode() { try { return localStorage.getItem('plumb-dev') === '1'; } catch (e) { return false; } }
export function toggleDevMode(ui) {
  const on = !devMode(); try { localStorage.setItem('plumb-dev', on ? '1' : '0'); } catch (e) { /* storage blocked */ }
  ui.toast(on ? 'Developer mode on' : 'Developer mode off'); if (ui.app.mode === 'project') renderProject(ui);
}

// per-card UI state that survives re-renders (an open Revise field or note thread)
const open = new Map(); // task id → 'revise' | 'talk'

export function renderProject(ui) {
  const app = ui.app; const m = app.model; const el = document.getElementById('project-space'); if (!el) return;
  const waiting = waitingForEtienne(m.tasks);
  const others = (m.tasks || []).filter((t) => t.status !== 'waiting-for-etienne').sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  const on = crewOn(m.settings);
  el.innerHTML = `<div class="ps-wrap">
    <header class="ps-head">
      <div><h1>${esc(m.settings.name || 'Untitled')}</h1><p class="ps-sub">Project</p></div>
      <label class="ps-crew" title="${on ? 'Crew members can work on this project.' : 'Crew members won’t work on this project. Nothing is deleted or hidden.'}"><input type="checkbox" id="ps-crew" ${on ? 'checked' : ''}><span class="ps-switch" aria-hidden="true"></span>AI crew ${on ? 'on' : 'off'}</label>
    </header>
    <section class="ps-desk" aria-labelledby="ps-desk-h">
      ${waiting.length ? `<h2 id="ps-desk-h" class="ps-waiting"><span class="ps-dot" aria-hidden="true"></span>Waiting on you</h2>` : '<h2 id="ps-desk-h">Your desk</h2><p class="ps-empty">Nothing is waiting on you.</p>'}
      ${waiting.map((t) => card(app, t)).join('')}
    </section>
    ${others.length ? `<section class="ps-others" aria-labelledby="ps-oth-h"><h2 id="ps-oth-h">Other work on this project</h2>${others.map((t) => row(t)).join('')}</section>` : ''}
    ${devMode() ? '<section class="ps-dev"><h2>Developer</h2><button class="ps-btn" id="ps-sample">Add sample desk tasks</button><span class="ps-hint">A concept approval and an hourly invoice, so the desk can be tried with no AI connected.</span></section>' : ''}
  </div>`;
  bind(ui, el);
}

function card(app, t) {
  const mode = open.get(t.id);
  return `<article class="ps-card" data-task="${esc(t.id)}" aria-label="${esc(t.title)}">
    <p class="ps-from">${esc(fromLine(t))}</p>
    <h3>${esc(t.title)}</h3>
    ${t.note ? `<p class="ps-note">${esc(t.note)}</p>` : ''}
    ${preview(app, t)}
    <div class="ps-actions">
      <button class="ps-btn primary" data-act="approve">Approve</button>
      <button class="ps-btn${mode === 'revise' ? ' on' : ''}" data-act="revise" aria-expanded="${mode === 'revise'}">Revise</button>
      <button class="ps-btn${mode === 'talk' ? ' on' : ''}" data-act="talk" aria-expanded="${mode === 'talk'}">Talk it through</button>
    </div>
    ${mode === 'revise' ? `<div class="ps-inline"><label for="ps-rv-${esc(t.id)}">What should change?</label><textarea id="ps-rv-${esc(t.id)}" rows="2" data-field="revise" placeholder="e.g. Go warmer on the planting"></textarea><div class="ps-row"><button class="ps-btn" data-act="cancel">Cancel</button><button class="ps-btn primary" data-act="send-revise">Send back</button></div></div>` : ''}
    ${mode === 'talk' ? `<div class="ps-inline ps-thread">${(t.thread || []).map((n) => `<div class="ps-msg"><span class="ps-who">${esc(actorName(n.by))} · ${esc(time(n.at))}</span>${esc(n.text)}</div>`).join('') || '<p class="ps-hint">Notes stay on this task. Talking with the crew member directly comes later.</p>'}<label for="ps-tk-${esc(t.id)}" class="ps-sr">Note</label><textarea id="ps-tk-${esc(t.id)}" rows="2" data-field="talk" placeholder="Add a note"></textarea><div class="ps-row"><button class="ps-btn" data-act="cancel">Close</button><button class="ps-btn primary" data-act="send-note">Add note</button></div></div>` : ''}
  </article>`;
}

function preview(app, t) {
  const l = t.link; if (!l) return '';
  const m = app.model;
  if (l.type === 'invoice') {
    const inv = findInvoice(m, l.id);
    if (!inv) return '<div class="ps-prev"><p class="ps-hint">The invoice this task points to isn’t in the project.</p></div>';
    return `<div class="ps-prev ps-inv"><div class="ps-prev-h"><span>Invoice ${esc(inv.number)} · hourly</span><button class="ps-link" data-open="invoice" data-id="${esc(inv.id)}">Open</button></div>
      <ul>${inv.lines.map((ln) => `<li><button class="ps-line" data-line="${esc(ln.id)}" data-inv="${esc(inv.id)}" title="Open in ${esc(SOURCE_SPACE[ln.source?.type] || '')}"><span>${esc(traceLine(ln))}</span><span class="ps-amt">${money(lineAmount(ln))}</span></button></li>`).join('')}</ul>
      <div class="ps-total"><span>Total</span><span>${money(invoiceTotal(inv))}</span></div></div>`;
  }
  if (l.type === 'model') {
    const e = m.models.find((x) => x.id === l.id);
    if (!e) return '<div class="ps-prev"><p class="ps-hint">The model this task points to was deleted.</p></div>';
    return `<button class="ps-prev ps-open" data-open="model" data-id="${esc(e.id)}">${e.thumb ? `<img src="${e.thumb}" alt="">` : '<div class="ps-ph" aria-hidden="true"></div>'}<span>${esc(e.name)} · open in Models</span></button>`;
  }
  if (l.type === 'drawing') {
    const d = (m.drawings || []).find((x) => x.id === l.id);
    return `<button class="ps-prev ps-open" data-open="drawing" data-id="${esc(l.id)}"><div class="ps-ph" aria-hidden="true"></div><span>${esc(d ? d.name : l.label || 'Drawing')} · open in Drawings</span></button>`;
  }
  if (l.type === 'sheet') {
    const p = (m.doc?.pages || []).find((x) => x.id === l.id);
    return `<button class="ps-prev ps-open" data-open="sheet" data-id="${esc(l.id)}"><div class="ps-ph" aria-hidden="true"></div><span>${esc(p ? p.name : l.label || 'Sheet')} · open in Sheets</span></button>`;
  }
  return '';
}

function row(t) {
  return `<details class="ps-task"><summary><span class="ps-t">${esc(t.title)}</span><span class="ps-meta">${esc(ROOMS[t.room]?.name || t.room)} · ${esc(STATUS_WORDS[t.status] || t.status)}</span></summary>
    <ol class="ps-log">${t.log.map((e) => `<li><span class="ps-who">${esc(time(e.at))}</span>${esc(actorName(e.by))} ${esc(logLine(e))}${e.note ? `: “${esc(e.note)}”` : ''}</li>`).join('')}</ol>
    ${(t.thread || []).length ? `<div class="ps-thread">${t.thread.map((n) => `<div class="ps-msg"><span class="ps-who">${esc(actorName(n.by))} · ${esc(time(n.at))}</span>${esc(n.text)}</div>`).join('')}</div>` : ''}</details>`;
}

function saved(ui) { ui.autosave(); }

function bind(ui, el) {
  const app = ui.app; const m = app.model;
  const crew = el.querySelector('#ps-crew');
  if (crew) crew.onchange = () => { setCrew(m.settings, crew.checked); saved(ui); renderProject(ui); ui.toast(crew.checked ? 'AI crew on for this project' : 'AI crew off. All work stays on the project.'); };
  const sample = el.querySelector('#ps-sample');
  if (sample) sample.onclick = () => { addSampleTasks(m); saved(ui); renderProject(ui); ui.toast('Added a concept approval and an hourly invoice'); };
  el.querySelectorAll('textarea').forEach((ta) => { ta.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) ta.closest('.ps-inline')?.querySelector('.ps-btn.primary')?.click(); if (e.key === 'Escape') { open.delete(ta.closest('[data-task]').dataset.task); renderProject(ui); } }; });
  el.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => {
    const id = b.closest('[data-task]').dataset.task; const t = m.tasks.find((x) => x.id === id); if (!t) return;
    const act = b.dataset.act;
    try {
      if (act === 'approve') { approve(t); open.delete(id); saved(ui); renderProject(ui); ui.toast(`Approved “${t.title}”`); return; }
      if (act === 'revise' || act === 'talk') { open.set(id, open.get(id) === act ? null : act); renderProject(ui); el.querySelector(`[data-task="${CSS.escape(id)}"] textarea`)?.focus(); return; }
      if (act === 'cancel') { open.delete(id); renderProject(ui); return; }
      if (act === 'send-revise') { const v = el.querySelector(`[data-task="${CSS.escape(id)}"] [data-field="revise"]`).value; revise(t, v); open.delete(id); saved(ui); renderProject(ui); ui.toast(`Sent back to ${ROOMS[t.room]?.name || 'the crew'}`); return; }
      if (act === 'send-note') { const v = el.querySelector(`[data-task="${CSS.escape(id)}"] [data-field="talk"]`).value; addNote(t, ETIENNE, v); saved(ui); renderProject(ui); el.querySelector(`[data-task="${CSS.escape(id)}"] textarea`)?.focus(); return; }
    } catch (err) { if (err instanceof TaskError) ui.toast(err.message); else throw err; }
  });
  el.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => openLinked(ui, b.dataset.open, b.dataset.id));
  el.querySelectorAll('[data-line]').forEach((b) => b.onclick = () => {
    const inv = findInvoice(m, b.dataset.inv); const ln = inv?.lines.find((x) => x.id === b.dataset.line); if (ln) openSource(ui, ln, inv);
  });
}

// open a task's linked item in its own space
export function openLinked(ui, type, id) {
  const app = ui.app; const m = app.model;
  if (type === 'model') { ui.setMode('model'); if (id && id !== m.activeModel) app.switchModel(id); return; }
  if (type === 'drawing') { if (!(m.drawings || []).some((d) => d.id === id)) { ui.toast('That drawing isn’t in the project any more.'); return; } ui.setMode('drawings', id); return; }
  if (type === 'sheet') {
    const i = (m.doc?.pages || []).findIndex((p) => p.id === id); if (i < 0) { ui.toast('That sheet isn’t in the project any more.'); return; }
    app.sheets.pageIdx = i; ui.setMode('sheets'); app.sheets.refresh?.(); return;
  }
  if (type === 'invoice') { const inv = findInvoice(m, id); if (inv) showInvoice(ui, inv); }
}

// follow an invoice line back to where it came from
export function openSource(ui, ln, inv) {
  const app = ui.app; const s = ln.source || {};
  if (s.type === 'timesheet') { showTimesheet(ui, ln); return; }
  if (s.type === 'model') {
    openLinked(ui, 'model', s.model);
    const root = app.model.root; const hit = s.name && root.insts.find((i) => i.name === s.name || app.model.def(i.def)?.name === s.name);
    if (hit) { app.clearSel(false); app.sel.insts.add(hit.id); ui.refresh(); ui.toast(`${s.name} selected in Models`); }
    else if (s.name) ui.toast(`Opened the model. There’s no group named “${s.name}” in it yet.`);
    return;
  }
  if (s.type === 'drawing' || s.type === 'sheet') { openLinked(ui, s.type, s.id); return; }
  ui.toast(`“${ln.label}” has no source to open.`);
}

function showTimesheet(ui, ln) {
  const ids = new Set(ln.source.entries || []); const rows = (ui.app.model.timesheet || []).filter((e) => ids.has(e.id));
  const sum = sourcedHours(ln, ui.app.model.timesheet);
  ui.modal(`<div class="ps-modal"><h2>Timesheet · ${esc(ln.label)}</h2>
    ${rows.length ? `<table class="ps-table"><thead><tr><th>Date</th><th>Who</th><th>Work</th><th class="num">Hours</th></tr></thead><tbody>${rows.map((e) => `<tr><td>${esc(e.date)}</td><td>${esc(actorName(e.who))}</td><td>${esc(e.note)}</td><td class="num">${e.hours}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${sum}</td></tr></tfoot></table>` : '<p>The timesheet entries for this line are missing.</p>'}
    ${rows.length && sum !== Number(ln.qty) ? `<p class="ps-warn">The invoice bills ${ln.qty} h but the timesheet has ${sum} h.</p>` : ''}
    <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Close</button></div></div>`, (mm, close) => { mm.querySelector('[data-x]').onclick = close; mm.querySelector('[data-x]').focus(); });
}

function showInvoice(ui, inv) {
  ui.modal(`<div class="ps-modal"><h2>Invoice ${esc(inv.number)}</h2><p>${esc(inv.client || '')} · hourly · ${esc(time(inv.created))}</p>
    <table class="ps-table"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th><th>From</th></tr></thead><tbody>${inv.lines.map((l) => `<tr><td>${esc(l.label)}</td><td class="num">${l.qty} ${esc(l.unit || '')}</td><td class="num">${money(l.rate)}</td><td class="num">${money(lineAmount(l))}</td><td><button class="linkbtn" data-line="${esc(l.id)}">${esc(SOURCE_SPACE[l.source?.type] || '—')}</button></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${money(invoiceTotal(inv))}</td><td></td></tr></tfoot></table>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Close</button></div></div>`, (mm, close) => {
    mm.querySelector('[data-x]').onclick = close;
    mm.querySelectorAll('[data-line]').forEach((b) => b.onclick = () => { close(); openSource(ui, inv.lines.find((l) => l.id === b.dataset.line), inv); });
  });
}

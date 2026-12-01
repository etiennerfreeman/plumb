// The Project space: the desk card (Etienne's approval inbox) and the project's other Studio work.
// It only reads and changes tasks through ./tasks.js, the same rules any crew member works under.
import { waitingForEtienne, fromLine, approve, revise, addNote, crewOn, setCrew, actorName, ROOMS, ETIENNE, TaskError, taskCost, crewCost } from './tasks.js';
import { findInvoice, invoiceTotal, lineAmount, money, traceLine, SOURCE_SPACE, sourcedHours } from './invoices.js';
import { addSampleTasks } from './sample.js';
import { crewKeyStatus, crewTransport, crewPrefs, setCrewPrefs } from './crew.js';
import { MODELS, usd } from './pricing.js';
import { newSiteBriefTask, runSiteBrief, ROLE as SITE_ANALYST } from './siteAnalyst.js';
import { getPlant } from '../drawings/plants.js';
import { native } from '../io.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const time = (s) => new Date(s).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const STATUS_WORDS = { drafting: 'Drafting', 'waiting-for-etienne': 'Waiting on you', approved: 'Approved', revise: 'Sent back to revise', done: 'Done' };
const LOG_WORDS = { created: 'started it', note: 'added a note', gated: 'marked it for approval', ungated: 'removed the approval gate', draft: 'wrote a draft' };
const RUN_WORDS = { finished: 'worked on it', paused: 'paused at the spending cap', failed: 'couldn’t finish', stopped: 'stopped without handing anything in' };
const logLine = (e) => (e.action === 'run' ? `${RUN_WORDS[e.outcome] || 'worked on it'} · ${usd(e.usd || 0)} API cost` : e.action === 'status' ? (e.to === 'waiting-for-etienne' ? 'put it on your desk' : e.to === 'approved' ? 'approved it' : e.to === 'revise' ? 'sent it back' : e.to === 'done' ? 'finished it' : `moved it to ${e.to}`) : LOG_WORDS[e.action] || e.action);

// File › Add sample desk tasks (shown in the Project space): try the desk with no AI connected
export function addSamplesToDesk(ui) { addSampleTasks(ui.app.model); ui.autosave(); renderProject(ui); ui.toast('Added a concept approval and an hourly invoice'); }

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
      <div class="ps-crewbox"><label class="ps-crew" title="${on ? 'Crew members can work on this project.' : 'Crew members won’t work on this project. Nothing is deleted or hidden.'}"><input type="checkbox" id="ps-crew" ${on ? 'checked' : ''}><span class="ps-switch" aria-hidden="true"></span>AI crew ${on ? 'on' : 'off'}</label><button class="ps-link" id="ps-crew-settings">Crew settings</button></div>
    </header>
    ${crewCost(m.tasks) > 0 ? `<p class="ps-costline">Crew API cost on this project: ${usd(crewCost(m.tasks))} · a cost of the job, not billed</p>` : ''}
    <section class="ps-desk" aria-labelledby="ps-desk-h">
      ${waiting.length ? `<h2 id="ps-desk-h" class="ps-waiting"><span class="ps-dot" aria-hidden="true"></span>Waiting on you</h2>` : '<h2 id="ps-desk-h">Your desk</h2><p class="ps-empty">Nothing is waiting on you.</p>'}
      ${waiting.map((t) => card(app, t)).join('')}
    </section>
    ${on ? askCrew(m) : ''}
    ${others.length ? `<section class="ps-others" aria-labelledby="ps-oth-h"><h2 id="ps-oth-h">Other work on this project</h2>${others.map((t) => row(t)).join('')}</section>` : ''}
  </div>`;
  bind(ui, el);
  refreshKeyStatus(ui);
}

// ---- the crew ----
let keyStatus; // undefined = not asked yet; null = no crew here (web); { set, encryption }
const running = new Set(); // task ids a crew member is working on right now
async function refreshKeyStatus(ui) {
  const st = await crewKeyStatus(); const was = JSON.stringify(keyStatus);
  keyStatus = st; if (JSON.stringify(st) !== was && ui.app.mode === 'project') renderProject(ui);
}

function askCrew(m) {
  if (keyStatus === undefined) return '';
  let body;
  if (keyStatus === null) body = '<p class="ps-hint">The crew works in the Plumb Mac app.</p>';
  else if (!keyStatus.set) body = '<p class="ps-hint">Add your Claude API key to put the crew to work. The crew’s API use is billed to your key.</p><button class="ps-btn" data-crew-settings>Add API key</button>';
  else {
    const busy = (m.tasks || []).some((t) => running.has(t.id));
    body = busy ? '<p class="ps-working"><span class="ps-pulse" aria-hidden="true"></span>The Site Analyst is working on the site brief…</p>'
      : `<button class="ps-btn" id="ps-ask-brief">Site Analyst · write a site brief</button><span class="ps-hint">Reads the site from this project and lists what’s missing. ${esc(MODELS[crewPrefs().model].name)}, stops at ${usd(crewPrefs().cap)}.</span>`;
  }
  return `<section class="ps-ask" aria-labelledby="ps-ask-h"><h2 id="ps-ask-h">Ask the crew</h2><div class="ps-ask-row">${body}</div></section>`;
}

// put a crew member to work on a task, then save and redraw
export async function runCrew(ui, task) {
  const app = ui.app; const model = app.model;
  if (running.has(task.id)) return;
  if (!crewOn(model.settings)) { ui.toast('The AI crew is off for this project.'); return; }
  if (!crewTransport()) { ui.toast('The crew works in the Plumb Mac app.'); return; }
  running.add(task.id); renderProject(ui);
  let r;
  try { r = await runSiteBrief(model, task, { plantName: (id) => getPlant(model, id)?.name || id }); }
  catch (err) { r = { outcome: 'failed', error: err.message }; if (!(err instanceof TaskError)) console.error(err); }
  finally { running.delete(task.id); }
  if (app.model !== model || !model.tasks.includes(task)) { ui.toast('The Site Analyst finished, but that project was closed. Open it and run it again.', 6000); return; }
  ui.autosave(); if (app.mode === 'project') renderProject(ui);
  const msg = { finished: 'The site brief is on your desk', paused: `The Site Analyst paused at the ${usd(crewPrefs().cap)} cap`, failed: `The Site Analyst couldn’t finish${r.error ? `: ${r.error}` : ''}`, stopped: 'The Site Analyst stopped without handing anything in' }[r.outcome];
  ui.toast(msg || 'The Site Analyst stopped', r.outcome === 'finished' ? 3000 : 6000);
}

// from anywhere (the Crew window too): find out first whether a key is saved
export async function openCrewSettings(ui, onDone) { if (keyStatus === undefined) await refreshKeyStatus(ui); crewSettings(ui, onDone); }
function crewSettings(ui, onDone) {
  const p = crewPrefs(); const mac = keyStatus !== null && !!native?.crew;
  const keyPart = !mac ? '<p class="ps-hint">The crew runs in the Plumb Mac app, where your API key can be stored securely.</p>'
    : `<div class="field"><label for="cs-key">Claude API key</label>
       <p class="ps-hint">${keyStatus?.set ? 'A key is saved, encrypted on this Mac (macOS Keychain). Plumb never shows it again.' : 'Create a key in your Claude Console account (API keys), then paste it here. It’s stored encrypted on this Mac (macOS Keychain) and never shown again.'}</p>
       <input type="password" id="cs-key" autocomplete="off" spellcheck="false" placeholder="${keyStatus?.set ? 'Paste a new key to replace it' : 'sk-ant-…'}">
       <div class="row"><button class="btn primary" id="cs-save">Save key</button>${keyStatus?.set ? '<button class="btn" id="cs-clear">Remove key</button>' : ''}</div>
       <p class="cs-msg" id="cs-msg" role="status" aria-live="polite"></p></div>`;
  ui.modal(`<div class="ps-modal"><h2>Crew settings</h2>${keyPart}
    <div class="field"><label for="cs-model">Model</label><select id="cs-model">${Object.entries(MODELS).map(([id, mm]) => `<option value="${id}" ${id === p.model ? 'selected' : ''}>${esc(mm.name)} · $${mm.input} in / $${mm.output} out per million tokens · ${esc(mm.note)}</option>`).join('')}</select></div>
    <div class="field"><label for="cs-cap">Most one job may spend before it pauses (USD)</label><input type="number" id="cs-cap" min="0.1" max="50" step="0.5" value="${p.cap}"></div>
    <p class="ps-hint">API use is recorded on each job as a cost, next to your hours. It’s never added to an invoice.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Done</button></div></div>`, (mm, close) => {
    const done = () => { const cap = Number(mm.querySelector('#cs-cap').value); setCrewPrefs({ model: mm.querySelector('#cs-model').value, ...(cap > 0 ? { cap } : {}) }); close(); if (ui.app.mode === 'project') renderProject(ui); onDone?.(); };
    mm.querySelector('[data-x]').onclick = done;
    mm.querySelector('#cs-model').onchange = () => setCrewPrefs({ model: mm.querySelector('#cs-model').value });
    mm.querySelector('#cs-cap').onchange = () => { const cap = Number(mm.querySelector('#cs-cap').value); if (cap > 0) setCrewPrefs({ cap }); };
    mm.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
    const save = mm.querySelector('#cs-save');
    // results show in the window itself, so a failure can never be silent
    const msg = (text, kind) => { const el = mm.querySelector('#cs-msg'); if (el) { el.textContent = text; el.className = `cs-msg ${kind || ''}`; } };
    const keyField = mm.querySelector('#cs-key');
    if (keyField) keyField.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } });
    if (save) save.onclick = async () => {
      const key = keyField.value.trim();
      if (!key) { msg('Paste your API key first.', 'bad'); keyField.focus(); return; }
      save.disabled = true; msg('Saving…');
      let r;
      try { r = await native.crew.setKey(key); } catch (err) { r = { ok: false, error: `Plumb couldn’t save the key: ${err?.message || err}` }; }
      save.disabled = false;
      if (!r?.ok) { msg(r?.error || 'Plumb couldn’t save the key.', 'bad'); return; }
      keyField.value = '';
      keyStatus = undefined; await refreshKeyStatus(ui);
      if (!keyStatus?.set) { msg('The key was saved but Plumb can’t read it back. Try again, and tell Claude if this keeps happening.', 'bad'); return; }
      msg('Key saved. The crew is ready.', 'good'); ui.toast('API key saved');
      const head = mm.querySelector('.field .ps-hint'); if (head) head.textContent = 'A key is saved, encrypted on this Mac (macOS Keychain). Plumb never shows it again.';
    };
    const clear = mm.querySelector('#cs-clear');
    if (clear) clear.onclick = async () => {
      try { await native.crew.clearKey(); } catch (err) { msg(`Plumb couldn’t remove the key: ${err?.message || err}`, 'bad'); return; }
      ui.toast('API key removed'); close(); keyStatus = undefined; await refreshKeyStatus(ui);
    };
    (mm.querySelector('#cs-key') || mm.querySelector('#cs-model')).focus();
  });
}

// a light Markdown reader for crew drafts: ## headings, - bullets, **bold**, paragraphs
export function mdLite(text) {
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const out = []; let list = null; let para = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } if (list) { out.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join('')}</ul>`); list = null; } };
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const h = line.match(/^#{1,4}\s+(.*)$/); if (h) { flush(); out.push(`<h4>${inline(h[1])}</h4>`); continue; }
    const b = line.match(/^[-*•]\s+(.*)$/); if (b) { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } (list ||= []).push(b[1]); continue; }
    if (list) flush(); para.push(line);
  }
  flush(); return out.join('');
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
  if (t.draft?.type === 'site-brief') {
    const d = t.draft;
    return `<div class="ps-prev ps-brief">${mdLite(d.text)}
      ${d.gaps?.length ? `<h4>Missing before design</h4><ul>${d.gaps.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
      ${d.questions?.length ? `<h4>Questions for you</h4><ul>${d.questions.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
      ${taskCost(t) > 0 ? `<p class="ps-hint">API cost so far ${usd(taskCost(t))}</p>` : ''}</div>`;
  }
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
  const busy = running.has(t.id);
  const again = !busy && t.assignee === SITE_ANALYST && (t.status === 'drafting' || t.status === 'revise') && keyStatus?.set;
  return `<details class="ps-task" data-task="${esc(t.id)}"><summary><span class="ps-t">${esc(t.title)}</span><span class="ps-meta">${esc(ROOMS[t.room]?.name || t.room)} · ${busy ? 'Working…' : esc(STATUS_WORDS[t.status] || t.status)}${taskCost(t) > 0 ? ` · ${usd(taskCost(t))}` : ''}</span></summary>
    ${again ? '<div class="ps-row" style="justify-content:flex-start;margin-bottom:10px"><button class="ps-btn" data-run-again>Run the Site Analyst again</button></div>' : ''}
    <ol class="ps-log">${t.log.map((e) => `<li><span class="ps-who">${esc(time(e.at))}</span>${esc(actorName(e.by))} ${esc(logLine(e))}${e.note ? `: “${esc(e.note)}”` : ''}</li>`).join('')}</ol>
    ${(t.thread || []).length ? `<div class="ps-thread">${t.thread.map((n) => `<div class="ps-msg"><span class="ps-who">${esc(actorName(n.by))} · ${esc(time(n.at))}</span>${esc(n.text)}</div>`).join('')}</div>` : ''}</details>`;
}

function saved(ui) { ui.autosave(); }

function bind(ui, el) {
  const app = ui.app; const m = app.model;
  const crew = el.querySelector('#ps-crew');
  if (crew) crew.onchange = () => { setCrew(m.settings, crew.checked); saved(ui); renderProject(ui); ui.toast(crew.checked ? 'AI crew on for this project' : 'AI crew off. All work stays on the project.'); };
  el.querySelectorAll('#ps-crew-settings, [data-crew-settings]').forEach((b) => b.onclick = () => crewSettings(ui));
  const ask = el.querySelector('#ps-ask-brief');
  if (ask) ask.onclick = () => { const t = newSiteBriefTask(m); m.tasks.push(t); ui.autosave(); runCrew(ui, t); };
  el.querySelectorAll('[data-run-again]').forEach((b) => b.onclick = () => { const t = m.tasks.find((x) => x.id === b.closest('[data-task]').dataset.task); if (t) runCrew(ui, t); });
  el.querySelectorAll('textarea').forEach((ta) => { ta.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) ta.closest('.ps-inline')?.querySelector('.ps-btn.primary')?.click(); if (e.key === 'Escape') { open.delete(ta.closest('[data-task]').dataset.task); renderProject(ui); } }; });
  el.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => {
    const id = b.closest('[data-task]').dataset.task; const t = m.tasks.find((x) => x.id === id); if (!t) return;
    const act = b.dataset.act;
    try {
      if (act === 'approve') { approve(t); open.delete(id); saved(ui); renderProject(ui); ui.toast(`Approved “${t.title}”`); return; }
      if (act === 'revise' || act === 'talk') { open.set(id, open.get(id) === act ? null : act); renderProject(ui); el.querySelector(`[data-task="${CSS.escape(id)}"] textarea`)?.focus(); return; }
      if (act === 'cancel') { open.delete(id); renderProject(ui); return; }
      if (act === 'send-revise') { const v = el.querySelector(`[data-task="${CSS.escape(id)}"] [data-field="revise"]`).value; revise(t, v); open.delete(id); saved(ui); renderProject(ui); ui.toast(`Sent back to ${ROOMS[t.room]?.name || 'the crew'}`);
        if (t.assignee === SITE_ANALYST && crewOn(m.settings) && keyStatus?.set) runCrew(ui, t); // the Site Analyst picks it straight back up
        return; }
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

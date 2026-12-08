// Callouts in drawings (detail tags for now; section and elevation marks to come): linking one to a view on a sheet,
// placing a new view for it, and jumping to the view it points to. A callout stores the sheet item id of its view
// (e.target); the numbers in its bubble are looked up from the sheets every time it's drawn, so they never go stale.
import * as G from './drawings/geom.js';
import { contentBox, SCALES, vtypeName } from './sheets/doc.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sheetNo = (page, i) => String(page.number || '').trim() || String(i + 1);

// every view and drawing placed on a sheet, typed ones first
export function allViews(model) {
  const out = [];
  (model.doc?.pages || []).forEach((page, i) => page.items.forEach((it) => {
    if (it.type !== 'view' && it.type !== 'drawing') return;
    out.push({ id: it.id, it, page, idx: i, num: it.vtype ? String(it.vnum || '?') : null, sheet: sheetNo(page, i), name: it.caption || (it.type === 'drawing' ? 'Drawing' : 'View'), type: it.vtype || '' });
  }));
  return out;
}
// what a callout's bubble shows for a target: { num, sheet }, or null when the view is gone
export function resolveTarget(model, id) {
  if (!id) return null; const v = allViews(model).find((x) => x.id === id); if (!v) return null;
  return { num: v.num ?? '?', sheet: v.sheet };
}
const label = (v) => `${v.num ? `${v.num} / ${v.sheet}` : `(no number) ${v.sheet}`}  ${v.name}${v.type ? ` · ${vtypeName(v.type)}` : ''}`;

// pick the view a callout points to, leave it unlinked, or place a new view for it
export function linkDialog(ui, app, ent, { fresh = false, onDone = null } = {}) {
  if (ent.kind === 'elevation') { elevLinkDialog(ui, app, ent, { fresh, onDone }); return; }
  const section = ent.kind === 'section'; const what = section ? 'section mark' : 'detail tag';
  const views = allViews(app.model).filter((v) => v.type).sort((a, b) => (section ? (b.type === 'section') - (a.type === 'section') : 0)); const pages = app.model.doc?.pages || [];
  const pre = ent.target || (section && fresh ? views.find((v) => v.type === 'section')?.id : '') || '';
  ui.modal(`<h2>${fresh ? `${section ? 'Section mark' : 'Detail tag'} placed` : `Link ${what}`}</h2>
    <div class="kv"><span class="k">Points to</span><select id="co-to">
      <option value="">Nothing yet (shows ?)</option>
      ${views.map((v) => `<option value="${esc(v.id)}" ${v.id === pre ? 'selected' : ''}>${esc(label(v))}</option>`).join('')}
      ${section ? '' : '<option value="_place">Place a new detail view on a sheet…</option>'}</select></div>
    <div class="kv" id="co-page-row" hidden><span class="k">On sheet</span><select id="co-page">${pages.map((p, i) => `<option value="${i}">${esc(`${sheetNo(p, i)}  ${p.name}`)}</option>`).join('')}<option value="_new">New sheet</option></select></div>
    <div class="empty">${views.length ? 'Only views with a drawing type are listed. Give a view a type in Sheets to see it here.' : section ? 'No views have a drawing type yet: click your section view in Sheets and set its Drawing type to Section, then link this mark (double-click it).' : 'No views have a drawing type yet. Place a new detail view, or give a view a type in Sheets.'} The bubble’s numbers keep up when views or sheets are renumbered.</div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-x>${fresh ? 'Later' : 'Cancel'}</button><button class="btn primary" data-ok>OK</button></div>`, (m, close) => {
    const to = m.querySelector('#co-to'); const row = m.querySelector('#co-page-row');
    to.onchange = () => { row.hidden = to.value !== '_place'; };
    if (!views.length && fresh && !section) { to.value = '_place'; row.hidden = false; }
    m.querySelector('[data-x]').onclick = () => { close(); onDone?.(); };
    m.querySelector('[data-ok]').onclick = () => {
      const v = to.value; close();
      if (v === '_place') { placeDetailView(ui, app, ent, m.querySelector('#co-page').value); return; }
      setTarget(app, ent, v || null); onDone?.();
    };
  });
}
// an elevation mark: one choice per pointer (elevation views first, each pointer offered the next one not yet used)
const COMPASS = (a) => ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'][Math.round((((a * 180) / Math.PI + 360) % 360) / 45) % 8];
function elevLinkDialog(ui, app, ent, { fresh, onDone }) {
  const views = allViews(app.model).filter((v) => v.type).sort((a, b) => (b.type === 'elevation') - (a.type === 'elevation'));
  const elevs = views.filter((v) => v.type === 'elevation'); const used = new Set(); const pre = (ent.arrows || []).map((a) => {
    if (a.target) { used.add(a.target); return a.target; } if (!fresh) return ''; const v = elevs.find((x) => !used.has(x.id)); if (v) used.add(v.id); return v?.id || ''; });
  ui.modal(`<h2>${fresh ? 'Elevation mark placed' : 'Link elevation mark'}</h2>
    <div class="kv">${(ent.arrows || []).map((a, i) => `<span class="k">Looking ${COMPASS(a.ang)}</span><select data-arrow="${i}"><option value="">Nothing yet (shows ?)</option>${views.map((v) => `<option value="${esc(v.id)}" ${v.id === pre[i] ? 'selected' : ''}>${esc(label(v))}</option>`).join('')}</select>`).join('')}</div>
    <div class="empty">${views.length ? 'Only views with a drawing type are listed (elevations first). Give a view a type in Sheets to see it here.' : 'No views have a drawing type yet: set each elevation’s Drawing type in Sheets, then link this mark (double-click it).'}</div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-x>${fresh ? 'Later' : 'Cancel'}</button><button class="btn primary" data-ok>OK</button></div>`, (m, close) => {
    m.querySelector('[data-x]').onclick = () => { close(); onDone?.(); };
    m.querySelector('[data-ok]').onclick = () => { const vals = [...m.querySelectorAll('[data-arrow]')].map((x) => x.value || null); close(); setTargets(app, ent, vals); onDone?.(); };
  });
}
function setTargets(app, ent, vals) {
  const dw = (app.model.drawings || []).find((d) => d.ents.some((x) => x.id === ent.id)); if (!dw) return; const e = dw.ents.find((x) => x.id === ent.id);
  app.begin('Link elevation mark'); e.arrows = (e.arrows || []).map((a, i) => { const c = { ...a }; if (vals[i]) c.target = vals[i]; else delete c.target; return c; });
  afterDrawingChange(app, dw);
}
// the views a callout points to (an elevation mark can point to several)
export const targetsOf = (e) => (e.kind === 'elevation' ? (e.arrows || []).map((a) => a.target).filter(Boolean) : e.target ? [e.target] : []);
// double-click: go to its view; with several, choose; with none, link it
export function openCallout(ui, app, e, x, y) {
  const ts = targetsOf(e); const live = ts.filter((id) => allViews(app.model).some((v) => v.id === id));
  if (!live.length) { linkDialog(ui, app, e); return; }
  if (live.length === 1) { goToView(ui, app, live[0]); return; }
  const views = allViews(app.model); ui.menu(x, y, live.map((id) => { const v = views.find((q) => q.id === id); return { label: `Go to ${label(v)}`, run: () => goToView(ui, app, id) }; }));
}
// an elevation mark drawn on a sheet over a drawing: c and pointer clicks in paper inches, stored in the drawing
export function elevationFromSheet(app, it, c, angs) {
  const dw = (app.model.drawings || []).find((d) => d.id === it.drawingId); if (!dw) return null; const S = it.scale || dw.scale || 48;
  const hid = new Set(it.hidden || []); const act = dw.sheets.find((s) => s.id === dw.active && !s.hidden && !hid.has(s.id)) || dw.sheets.find((s) => !s.hidden && !hid.has(s.id)) || dw.sheets[0];
  const e = { id: G.eid(), t: 'callout', kind: 'elevation', c: { x: it.cx + (c.x - (it.x + it.w / 2)) * S, y: it.cy - (c.y - (it.y + it.h / 2)) * S }, arrows: angs.map((ang) => ({ ang })), sheet: act.id, pen: null, ...(it.dgroup ? { grp: it.dgroup } : {}) };
  app.begin('Elevation mark'); dw.ents.push(e); afterDrawingChange(app, dw); return e;
}
// pointers snap to the nearest 45° (hold Shift for any angle); a, ang in the drawing's coordinates
export const snapAng = (ang, free) => (free ? ang : Math.round(ang / (Math.PI / 4)) * (Math.PI / 4));

// works from Drawings or Sheets: finds the drawing the callout is in
function setTarget(app, ent, id) {
  const dw = (app.model.drawings || []).find((d) => d.ents.some((x) => x.id === ent.id)); if (!dw) return; const e = dw.ents.find((x) => x.id === ent.id);
  app.begin(ent.kind === 'section' ? 'Link section mark' : 'Link detail tag'); if (id) e.target = id; else delete e.target;
  afterDrawingChange(app, dw);
}
export function afterDrawingChange(app, dw) {
  const def = [...app.model.defs.values()].find((d) => d.kind === 'drawing' && d.drawing === dw.id); if (def) app.model.touch(def);
  app.ui.autosave(); if (app.mode === 'drawings') { app.drawings.draw(); app.drawings.refreshPanels(); } else if (app.mode === 'sheets') app.sheets.render(true);
}

// a section mark drawn on a sheet, over a drawing: it's stored in that drawing (so it moves with it and shows in every
// view of that part of it), at the drawing's own coordinates. p1, p2: the cut, in paper inches; side: ±1
export function sectionFromSheet(app, it, p1, p2, side) {
  const dw = (app.model.drawings || []).find((d) => d.id === it.drawingId); if (!dw) return null; const S = it.scale || dw.scale || 48;
  const toDw = (p) => ({ x: it.cx + (p.x - (it.x + it.w / 2)) * S, y: it.cy - (p.y - (it.y + it.h / 2)) * S });
  const hid = new Set(it.hidden || []); const act = dw.sheets.find((s) => s.id === dw.active && !s.hidden && !hid.has(s.id)) || dw.sheets.find((s) => !s.hidden && !hid.has(s.id)) || dw.sheets[0];
  const e = { id: G.eid(), t: 'callout', kind: 'section', p1: toDw(p1), p2: toDw(p2), side, depth: null, sheet: act.id, pen: null, ...(it.dgroup ? { grp: it.dgroup } : {}) };
  app.begin('Section mark'); dw.ents.push(e); afterDrawingChange(app, dw); return e;
}

// a new drawing view on a sheet, centred on the tagged area at a larger scale, typed Detail and numbered; then linked
export function placeDetailView(ui, app, ent, pageChoice) {
  const ed = app.drawings; const dw = ed.dw; const S = app.sheets; S.ensureDoc?.();
  if (pageChoice === '_new') { S.addPage(); } else S.pageIdx = +pageChoice || 0;
  const page = S.page(); const cb = contentBox(S.doc, page);
  const box = 3.5; const need = (ent.r * 2 * 1.3) / box; // model inches per paper inch that fits the area
  const scales = SCALES.filter((s) => s.v > 0).map((s) => s.v).sort((a, b) => a - b);
  const scale = [...scales].reverse().find((v) => v <= need) || scales[0];
  const n = page.items.filter((i) => i.type === 'drawing' || i.type === 'view').length;
  const it = { id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type: 'drawing', x: cb.x + 0.4 + (n % 3) * (box + 0.5), y: cb.y + 0.4 + Math.floor(n / 3) * (box + 1), w: box, h: box, drawingId: dw.id, scale, cx: ent.c.x, cy: ent.c.y, hidden: [], frame: true, caption: 'Detail', vtype: 'detail', vnum: S.nextVnum(page, null) };
  S.begin('Place detail view'); page.items.push(it); S.done(true);
  setTarget(app, ent, it.id);
  ui.toast(`Detail ${it.vnum} placed on sheet ${sheetNo(page, S.pageIdx)}. Double-click the tag to go there.`, 5000);
}

// open the sheet with the view a callout points to, and show it
export function goToView(ui, app, id) {
  const v = allViews(app.model).find((x) => x.id === id); if (!v) { ui.toast('That view isn’t on any sheet any more. Link the tag to another view.', 4000); return false; }
  ui.setMode('sheets'); const S = app.sheets; S.pageIdx = v.idx; S.adjust = null; S.sel = new Set([v.id]); S.render(true); S.renderPanel?.();
  setTimeout(() => S.svg?.querySelector('.ov rect')?.scrollIntoView?.({ block: 'center', inline: 'center' }), 60);
  return true;
}

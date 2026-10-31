// One "Send to" button for Models and Drawings: a model view or a drawing can go to Drawings, a Model or Sheets.
import { elevationCaption } from './compass.js';
import * as THREE from 'three';
import * as G from './drawings/geom.js';
import { contentBox } from './sheets/doc.js';
import { serializeTree, importTree } from './components.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function sendMenu(ui, app, x, y) {
  const m = app.model; const others = m.models.filter((x) => x.id !== m.activeModel);
  if (app.mode === 'drawings') {
    const dw = app.drawings.dw; const dws = (m.drawings || []).filter((d) => d.id !== dw?.id);
    ui.menu(x, y, [
      { label: 'Model: place this drawing in 3D', run: () => drawingToModel(ui, app) },
      { label: 'Sheets: put this drawing on a sheet…', run: () => drawingToSheets(ui, app) },
      { label: dws.length ? 'Another drawing: copy its line work…' : 'Another drawing (make a second drawing first)', disabled: !dws.length, run: () => drawingToDrawing(ui, app) },
    ]);
    return;
  }
  ui.menu(x, y, [
    { label: 'Drawing: trace this view…', run: () => ui.viewToDrawing() },
    { label: 'Sheets: this view as a viewport…', run: () => viewToSheets(ui, app) },
    { label: others.length ? 'Another model: place a copy of this one…' : 'Another model (make a second model first)', disabled: !others.length, run: () => modelToModel(ui, app) },
  ]);
}

// a small "where to?" card
function pick(ui, title, label, options, ok, extra, cb) {
  ui.modal(`<h2>${esc(title)}</h2><div class="kv"><span class="k">${esc(label)}</span><select id="st-to">${options.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></div>${extra || ''}
    <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>${esc(ok)}</button></div>`, (mm, close) => {
    mm.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
    mm.querySelector('[data-x]').onclick = close;
    mm.querySelector('[data-ok]').onclick = () => { const v = mm.querySelector('#st-to').value; const r = cb(v, mm); if (r !== false) close(); };
    mm.querySelector('[data-ok]').focus();
  });
}
const pageOptions = (app) => { const S = app.sheets; S.ensureDoc?.(); return [{ id: '_new', name: 'New sheet' }, ...(S.doc?.pages || []).map((p, i) => ({ id: String(i), name: `${p.number} ${p.name}` }))]; };
function goToPage(app, v, name) {
  const S = app.sheets;
  if (v === '_new') { S.addPage(); const p = S.page(); if (name) p.name = name; } else S.pageIdx = +v;
  return S.page();
}

// ---------- from Models ----------
function viewToSheets(ui, app) {
  const v = app.view;
  pick(ui, 'Send this view to Sheets', 'Sheet', pageOptions(app), 'Place view', `
    <label class="check"><input type="checkbox" id="st-cap" checked> Caption it</label>
    <div class="empty">The viewport keeps this camera, style (${esc(v.style)}) and ${v.shadows ? 'shadows' : 'no shadows'}. On the sheet, double-click it to orbit, pan and zoom, and change its style, shadows and scale in the panel.</div>`, (to, mm) => {
    const cap = mm.querySelector('#st-cap').checked; const pose = v._saved?.pose || v.getPose(); const name = elevationCaption(app.model.settings, pose) || app.model.modelEntry()?.name || 'View';
    ui.setMode('sheets'); const S = app.sheets; const page = goToPage(app, to, name);
    const cb = contentBox(S.doc, page); const W = Math.min(cb.w - 0.6, 10), H = Math.min(cb.h - 1, W * (v.h / v.w || 0.66));
    const it = S.newView(cb.x + (cb.w - W) / 2, cb.y + 0.3, W, H);
    Object.assign(it, { sceneId: null, linked: false, cam: JSON.parse(JSON.stringify(v._saved?.pose || v.getPose())), style: v._saved?.style || v.style, shadows: !!(v._saved ? v._saved.shadows : v.shadows), sunTime: v._saved?.sunTime ?? v.sunTime, sunMonth: v._saved?.sunMonth ?? v.sunMonth, section: app.model.activeSection || null, caption: cap ? name : '' });
    S.begin('Send view to sheet'); page.items.push(it); S.sel = new Set([it.id]); S.done(true); S.renderPanel?.();
    ui.toast(`View placed on “${page.name}”. Double-click it to orbit or pan; style and shadows are in the panel.`, 5000);
  });
}

function modelToModel(ui, app) {
  const m = app.model; const src = m.modelEntry(); const others = m.models.filter((x) => x.id !== m.activeModel);
  pick(ui, `Place “${src.name}” in another model`, 'Into', others.map((o) => ({ id: o.id, name: o.name })), 'Place copy',
    '<div class="empty">A copy of everything in this model goes into the other one as a single component at the origin, ready to move. Shadows and other per-object settings are in Entity Info.</div>', (to) => {
      const data = serializeTree(m, m.root, new THREE.Matrix4(), src.name);
      app.switchModel(to);
      app.begin('Place model');
      const def = importTree(app.model, data, null, src.name); def.lib = undefined;
      const inst = app.model.newInst(def.id, new THREE.Matrix4()); app.model.root.insts.push(inst);
      app.clearSel(false); app.sel.insts.add(inst.id); app.changed(null); app.selChanged();
      ui.setMode('model'); ui.toast(`“${src.name}” placed in “${app.model.modelEntry().name}”. Move it into position.`, 5000);
    });
}

// ---------- from Drawings ----------
function drawingToModel(ui, app) {
  const m = app.model; const id = app.drawings.dw.id;
  const go = (to) => { ui.setMode('model'); if (to && to !== m.activeModel) app.switchModel(to); app.startPlaceDrawing(id); };
  if (m.models.length < 2) { go(null); return; }
  pick(ui, 'Place this drawing in a model', 'Model', [m.modelEntry(), ...m.models.filter((x) => x.id !== m.activeModel)].map((o) => ({ id: o.id, name: o.name })), 'Place',
    '<div class="empty">Click in the model to set it down. Select it afterwards to pick its style (line work or marker plan), shadows and which sheets show.</div>', (to) => { go(to); });
}

function drawingToSheets(ui, app) {
  const dw = app.drawings.dw;
  pick(ui, 'Put this drawing on a sheet', 'Sheet', pageOptions(app), 'Place drawing', `
    <div class="kv"><span class="k">Style</span><select id="st-style"><option value="line">Line work (vector)</option><option value="marker">Marker plan (rendered)</option></select></div>
    <div class="empty">It's fitted at a standard scale. Change scale, style, shadows and shown sheets in the panel.</div>`, (to, mm) => {
    const style = mm.querySelector('#st-style').value;
    ui.setMode('sheets'); const S = app.sheets; const page = goToPage(app, to, dw.name);
    const cb = contentBox(S.doc, page); const it = { id: 'w' + Date.now().toString(36), type: 'drawing', x: cb.x + 0.3, y: cb.y + 0.3, w: cb.w - 0.6, h: cb.h - 1, drawingId: dw.id, scale: dw.scale || 48, cx: 0, cy: 0, hidden: [], frame: false, caption: dw.name, style };
    S.begin('Send drawing to sheet'); S.fitDrawingScale(it); S.centerDrawing(it); page.items.push(it); S.sel = new Set([it.id]); S.done(true); S.renderPanel?.();
    ui.toast(`“${dw.name}” placed on “${page.name}”.`, 4000);
  });
}

function drawingToDrawing(ui, app) {
  const ed = app.drawings; const dw = ed.dw; const dws = (app.model.drawings || []).filter((d) => d.id !== dw.id);
  const selN = ed.sel.size;
  pick(ui, 'Copy line work to another drawing', 'Into', dws.map((d) => ({ id: d.id, name: d.name })), 'Copy',
    `${selN ? `<label class="check"><input type="checkbox" id="st-sel" checked> Only the ${selN} selected object${selN > 1 ? 's' : ''}</label>` : ''}<div class="empty">Each sheet comes along as its own sheet in the other drawing, in the same place, so the two line up.</div>`, (to, mm) => {
      const target = dws.find((d) => d.id === to); const only = selN && mm.querySelector('#st-sel')?.checked;
      const ents = dw.ents.filter((e) => (only ? ed.sel.has(e.id) : true));
      app.begin('Copy to drawing'); const map = new Map();
      for (const e of ents) {
        if (!map.has(e.sheet)) { const src = dw.sheets.find((s) => s.id === e.sheet) || { name: 'Sheet' }; const s = { ...JSON.parse(JSON.stringify(src)), id: G.eid(), name: `${src.name} (from ${dw.name})` }; target.sheets.push(s); map.set(e.sheet, s.id); }
        target.ents.push({ ...G.cloneEnt(e), id: G.eid(), sheet: map.get(e.sheet) });
      }
      ui.autosave(); ed.setDrawing(target.id); ed.zoomExtents();
      ui.toast(`Copied ${ents.length} object${ents.length === 1 ? '' : 's'} into “${target.name}”.`, 4000);
    });
}

// Import a DWG/DXF as a drawing, and export a drawing as DXF.
import { readCAD } from './load.js';
import { normalize, guessUnits, convert, extents, buildDrawing, UNIT_IN, UNIT_NAMES } from './import.js';
import { drawingDXF } from './export.js';
import { formatLength } from '../units.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const VERSIONS = { AC1009: 'R12', AC1012: 'R13', AC1014: 'R14', AC1015: '2000', AC1018: '2004', AC1021: '2007', AC1024: '2010', AC1027: '2013', AC1032: '2018' };
const NAMES = { LINE: 'lines', LWPOLYLINE: 'polylines', POLYLINE2D: 'polylines', POLYLINE3D: '3D polylines', ARC: 'arcs', CIRCLE: 'circles', TEXT: 'text', MTEXT: 'text', ATTRIB: 'attributes', INSERT: 'blocks', HATCH: 'hatches', DIMENSION: 'dimensions', SPLINE: 'splines', ELLIPSE: 'ellipses', SOLID: 'solids', MULTILEADER: 'leaders', LEADER: 'leaders', VIEWPORT: 'viewports', POINT: 'points', IMAGE: 'images (linked files)', '3DSOLID': '3D solids', REGION: 'regions', WIPEOUT: 'wipeouts', OLE2FRAME: 'OLE objects', MESH: 'meshes' };

export function pickCADFile(ui, app) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.dwg,.dxf';
  i.onchange = () => { const f = i.files?.[0]; if (f) importCADFile(ui, app, f); };
  i.click();
}

export async function importCADFile(ui, app, file) {
  const closeWait = ui.modal(`<h2>Reading ${esc(file.name)}…</h2><div class="empty">${/\.dwg$/i.test(file.name) ? 'Starting the DWG reader. Large files can take a few seconds.' : 'Reading the DXF.'}</div>`, () => {});
  let R;
  try { await new Promise((r) => setTimeout(r, 30)); R = await readCAD(file.name, await file.arrayBuffer()); }
  catch (err) { closeWait(); console.error(err); ui.toast(`Couldn’t open ${file.name}: ${err.message}`, 7000); return; }
  closeWait();
  importDialog(ui, app, file.name, R);
}

function importDialog(ui, app, fileName, R) {
  const N = normalize(R.raw, R.kind);
  const counts = new Map(); for (const e of N.ents) counts.set(e.layer || '0', (counts.get(e.layer || '0') || 0) + 1);
  const layerNames = [...N.layers.keys()].filter((n) => counts.get(n)); for (const n of counts.keys()) if (!layerNames.includes(n)) layerNames.push(n);
  let units = guessUnits(N);
  // extents measured once in raw units (inches = 1)
  const probe = convert(N, { units: 1 }); const ex = extents(probe.ents, probe.syms);
  const far = ex && Math.max(Math.abs(ex.core.x0), Math.abs(ex.core.y0)) * (UNIT_IN[units] || 1) > 5000 * 12;
  const name = fileName.replace(/\.(dwg|dxf)$/i, '');
  const ver = VERSIONS[R.version] ? `AutoCAD ${VERSIONS[R.version]} ${R.kind.toUpperCase()}` : R.kind.toUpperCase();
  ui.modal(`<h2>Import ${esc(fileName)}</h2>
    <div class="empty">${ver} · ${N.ents.length.toLocaleString()} objects in model space · ${layerNames.length} layers${N.layouts.length ? ` · ${N.layouts.length} layout${N.layouts.length > 1 ? 's' : ''} (title sheets) left out` : ''}</div>
    <div class="kv"><span class="k">Name</span><input type="text" id="cad-name" value="${esc(name)}">
      <span class="k">Drawing units</span><select id="cad-units">${UNIT_NAMES.map(([k, n]) => `<option value="${k}" ${k === units ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <span class="k">Size</span><span class="v" id="cad-size"></span>
      <span class="k"></span><label class="check"><input type="checkbox" id="cad-recenter" ${far ? 'checked' : ''}> Move it near the origin${far ? ' (it sits far out, like survey coordinates)' : ''}</label></div>
    <div class="row" style="justify-content:space-between"><span class="matgroup">Layers → sheets</span><span class="row"><button class="btn sm" id="cad-all">All</button><button class="btn sm" id="cad-none">None</button></span></div>
    <div class="list cad-layers">${layerNames.map((n) => { const L = N.layers.get(n) || {}; const off = L.off || L.frozen || /^defpoints$/i.test(n); return `<label class="li cad-layer"><input type="checkbox" data-layer="${esc(n)}" checked><span class="nm">${esc(n)}</span>${off ? '<span class="tag" title="Off or frozen in the file. It comes in as a hidden sheet.">hidden</span>' : ''}<span class="ct">${counts.get(n).toLocaleString()}</span></label>`; }).join('')}</div>
    <div class="empty">Each layer becomes a clear sheet you can hide, lock or restack. Blocks become symbols, and straight dimensions become Plumb dimensions that update when you edit.</div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Import</button></div>`, (m, close) => {
    m.classList.add('wide');
    const size = () => {
      const u = UNIT_IN[units] || 1; const el = m.querySelector('#cad-size');
      if (!ex) { el.textContent = 'Empty'; return; }
      const w = (ex.core.x1 - ex.core.x0) * u, h = (ex.core.y1 - ex.core.y0) * u;
      el.textContent = `about ${formatLength(w)} × ${formatLength(h)}`;
      el.title = 'Most objects fit in this area. Check that it looks right for the drawing; if not, change the units.';
    };
    size();
    m.querySelector('#cad-units').onchange = (e) => { units = +e.target.value; size(); };
    m.querySelector('#cad-name').addEventListener('keydown', (e) => e.stopPropagation());
    m.querySelector('#cad-all').onclick = () => m.querySelectorAll('[data-layer]').forEach((c) => (c.checked = true));
    m.querySelector('#cad-none').onclick = () => m.querySelectorAll('[data-layer]').forEach((c) => (c.checked = false));
    m.querySelector('[data-x]').onclick = close;
    m.querySelector('[data-ok]').onclick = () => {
      const keep = new Set([...m.querySelectorAll('[data-layer]')].filter((c) => c.checked).map((c) => c.dataset.layer));
      if (!keep.size) { ui.toast('Pick at least one layer.'); return; }
      const btn = m.querySelector('[data-ok]'); btn.disabled = true; btn.textContent = 'Importing…';
      setTimeout(() => {
        try {
          const nm = m.querySelector('#cad-name').value.trim() || name;
          const r = buildDrawing(N, nm, { units, layers: keep, recenter: m.querySelector('#cad-recenter').checked });
          r.dw.cad.file = fileName;
          app.begin('Import CAD'); const model = app.model; model.drawings = model.drawings || []; model.drawings.push(r.dw); Object.assign(model.symbols, r.syms);
          close(); ui.autosave();
          if (app.mode === 'drawings') { app.drawings.setDrawing(r.dw.id); } else ui.setMode('drawings', r.dw.id);
          app.drawings.zoomExtents(); app.drawings.refreshPanels();
          const made = r.dw.ents.length;
          const sk = Object.entries(r.stats.skipped).filter(([t]) => t !== 'ATTDEF').map(([t, n]) => `${n} ${NAMES[t] || t.toLowerCase()}`);
          ui.toast(`Imported ${made.toLocaleString()} objects on ${r.dw.sheets.length} sheet${r.dw.sheets.length > 1 ? 's' : ''}${r.off.x || r.off.y ? ', moved near the origin' : ''}.${sk.length ? ` Left out: ${sk.join(', ')}.` : ''}`, 8000);
        } catch (err) { console.error(err); btn.disabled = false; btn.textContent = 'Import'; ui.toast('The import failed: ' + err.message, 7000); }
      }, 30);
    };
  });
}

export function exportDXF(ui, app) {
  const d = app.drawings; const dw = d?.dw; if (!dw) { ui.toast('Open a drawing to export it.'); return; }
  const text = drawingDXF(dw, app.model.symbols || {});
  ui.deliverText(`${dw.name || 'drawing'}.dxf`, text, 'dxf');
}

// handy from the console (and for tests)
if (typeof window !== 'undefined') window.plumbCAD = { drawingDXF, readCAD, normalize, buildDrawing };

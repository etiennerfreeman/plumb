// DOM user interface: tool palette, tray panels, status bar, measurements box, menus.
import { sideName } from './compass.js';
import { FORMAT, NewerFileError } from './fileformat.js';
import * as THREE from 'three';
import { sendMenu } from './sendto.js';
import { pickCADFile, importCADFile, exportDXF } from './cad/ui.js';
import { renderSitePanel, refreshMap } from './siteUI.js';
import { STYLES } from './view.js';
import { axisInfo } from './infer.js';
import { formatLength, formatArea, units, UNIT_FORMATS, parseLength } from './units.js';
import { COMMANDS, BUILTINS } from './drawings/commands.js';
import { textureCanvas, COLOR_SWATCHES } from './textures.js';
import { buildSample } from './sample.js';
import { scaleLabel as scaleLabelOf } from './sheets/doc.js';
import { makeSectionDrawing, makeViewDrawing, viewFrame, guessViewName } from './section.js';
import { getPlant } from './drawings/plants.js';
import { renderPlantBrowser } from './drawings/plantbrowser.js';
import { renderComponentsPanel } from './compPanel.js';
import { onLibrary } from './library.js';
import { openEstimate } from './estimateUI.js';
import { renderProject, addSamplesToDesk } from './studio/desk.js';
import { welcome, playIntro, openTutorial } from './onboarding.js';
import { openCrew } from './studio/crewRoomUI.js';
import { FEATURES } from './features.js';
import { dropImages, isImage } from './imagedrop.js';
import { exportOBJ, exportSTL, exportGLB, exportPNG, deliver, native } from './io.js';

const ic = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
export const ICONS = {
  plant: ic('<circle cx="12" cy="10" r="6.5"/><path d="M12 10v11M8.5 7.5 12 10l3.5-2.5M9 13l3 1.5 3-1.5"/>'),
  select: ic('<path d="M6 3.5 18.5 12l-5.6 1.2L10 19z" fill="currentColor" fill-opacity=".12"/>'),
  eraser: ic('<path d="m4.5 15.5 9-9 6 6-6.5 6.5H8z"/><path d="m9.5 10.5 6 6"/><path d="M13 19h7"/>'),
  paint: ic('<path d="m4 11 7-7 8 8-7 7z"/><path d="M4 11h15"/><path d="M20.5 15.5s1.5 2 1.5 3a1.5 1.5 0 0 1-3 0c0-1 1.5-3 1.5-3z" fill="currentColor"/>'),
  line: ic('<path d="M4 20 5 16 16.5 4.5l3 3L8 19z"/><path d="m14.5 6.5 3 3"/>'),
  arc: ic('<path d="M4 18A9 9 0 0 1 20 18"/><circle cx="4" cy="18" r="1.4" fill="currentColor"/><circle cx="20" cy="18" r="1.4" fill="currentColor"/>'),
  rect: ic('<rect x="4" y="6" width="16" height="12" rx=".5"/><circle cx="4" cy="6" r="1.3" fill="currentColor"/><circle cx="20" cy="18" r="1.3" fill="currentColor"/>'),
  circle: ic('<circle cx="12" cy="12" r="8"/><path d="M12 12h8"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>'),
  pushpull: ic('<path d="M4 14l4-3h12l-4 3z"/><path d="M4 14v6h12v-6M16 20l4-3v-6"/><path d="M12 11V3M9 6l3-3 3 3"/>'),
  offset: ic('<rect x="3.5" y="4.5" width="17" height="15" rx=".5"/><rect x="7.5" y="8.5" width="9" height="7" rx=".5" stroke-dasharray="2 2"/>'),
  followme: ic('<path d="M4 20h9a7 7 0 0 0 7-7V4"/><path d="M2.5 15.5h3v3h-3z" fill="currentColor" fill-opacity=".25"/><path d="m17 7 3-3 3 3"/>'),
  move: ic('<path d="M12 3v18M3 12h18"/><path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>'),
  rotate: ic('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>'),
  scale: ic('<rect x="3.5" y="10.5" width="10" height="10"/><path d="M3.5 4.5v2M3.5 3.5h3M10 3.5h3M17 3.5h3.5v3.5M20.5 10v3"/><path d="m11 13 8-8M14 5h5v5"/>'),
  comment: ic('<path d="M4 5.5h16v10H10l-4.5 4v-4H4z"/><path d="M8 9.5h8M8 12h5"/>'),
  tape: ic('<path d="M4 8.5A4.5 4.5 0 0 1 8.5 4h3a4.5 4.5 0 0 1 0 9H8.5"/><circle cx="9.5" cy="8.5" r="1.6"/><path d="M8.5 13H21v4H8.5z"/><path d="M12 13v2M15 13v2M18 13v2"/>'),
  dimension: ic('<path d="M4 7v10M20 7v10M4 12h16"/><path d="m6 14 3-4M15 14l3-4"/>'),
  section: ic('<path d="M4 7l8-4 8 4v10l-8 4-8-4z" stroke-dasharray="2.5 2"/><path d="M12 3v18"/><path d="m15 9 4-1-1 4"/>'),
  orbit: ic('<ellipse cx="12" cy="12" rx="9" ry="4"/><path d="M12 3a4 9 0 0 1 0 18"/><path d="m17 6 2.6 1.8L20 4.6"/>'),
  pan: ic('<path d="M7.5 12.5V6.8a1.4 1.4 0 0 1 2.8 0v4.7V4.9a1.4 1.4 0 0 1 2.8 0v6.6V6a1.4 1.4 0 0 1 2.8 0v6.5-3a1.4 1.4 0 0 1 2.8 0V15a6 6 0 0 1-6 6h-1.4a6 6 0 0 1-4.6-2.2L4.3 15.6a1.5 1.5 0 0 1 2.3-1.9z"/>'),
  zoom: ic('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8M8 10.5h5M10.5 8v5"/>'),
};
const TOOLS = [
  ['Select', [['select', 'Select', 'Space'], ['eraser', 'Eraser', 'E'], ['paint', 'Paint Bucket', 'B']]],
  ['Draw', [['line', 'Line', 'L'], ['arc', 'Arc', 'A'], ['rect', 'Rectangle', 'R'], ['circle', 'Circle', 'C']]],
  ['Edit', [['pushpull', 'Push/Pull', 'P'], ['offset', 'Offset', 'F'], ['followme', 'Follow Me', ''], ['move', 'Move', 'M'], ['rotate', 'Rotate', 'Q'], ['scale', 'Scale', 'S']]],
  ['Landscape', [['plant', 'Plant', 'K']]],
  ['Measure', [['tape', 'Tape Measure', 'T'], ['dimension', 'Dimension', 'D'], ['section', 'Section Plane', '']]],
  ['Camera', [['orbit', 'Orbit', 'O'], ['pan', 'Pan', 'H'], ['zoom', 'Zoom', 'Z']]],
];

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class UI {
  constructor() {
    this.viewportEl = $('view');
    this.vcbBuffer = '';
    this.buildTools();
  }

  init() {
    const app = this.app;
    $('tools').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) app.setTool(b.dataset.tool); });
    { const dn = $('doc-name'); dn.title = 'Click to rename this project'; dn.addEventListener('click', () => this.startRename()); }
    document.querySelectorAll('.top, .menubar').forEach((bar) => bar.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.mode) { this.setMode(b.dataset.mode); return; }
      if (b.dataset.view) app.view.setView(b.dataset.view);
      if (b.dataset.proj) { app.view.setProjection(b.dataset.proj === 'ortho'); this.refresh(); }
      if (b.dataset.cmd) this.cmd(b.dataset.cmd, b);
    }));
    // the side panels, folded away or not, as they were last time (the same in every space)
    this.panels = (() => { try { return { left: true, right: true, ...JSON.parse(localStorage.getItem('plumb-panels') || '{}') }; } catch (e) { return { left: true, right: true }; } })();
    this.showPanels();
    // switched-off parts (features.js): their buttons go, their code stays
    if (!FEATURES.projectSpace) document.querySelectorAll('[data-mode="project"]').forEach((b) => b.remove());
    if (!FEATURES.crew) document.querySelectorAll('[data-cmd="crew"]').forEach((b) => b.remove());
    document.querySelector('.view-corner').addEventListener('click', (e) => { const b = e.target.closest('[data-cmd]'); if (b) this.cmd(b.dataset.cmd, b); });
    $('ctx-close').addEventListener('click', () => (app.dwEdit ? app.exitDrawing() : app.exitContext()));
    const vi = $('vcb-input');
    vi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.vcbBuffer = vi.value; this.vcbSubmit(); } if (e.key === 'Escape') { vi.blur(); this.vcbClear(); } e.stopPropagation(); });
    vi.addEventListener('input', () => { this.vcbBuffer = vi.value; });
    $('file-open').addEventListener('change', (e) => this.readFile(e.target.files[0]));
    $('file-tex').addEventListener('change', (e) => this.readTexture(e.target.files[0]));
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.menu')) this.closeMenus(); });
    if (window.innerWidth < 760) { this.panels.right = false; this.showPanels(); } // small screens start with the panel folded
    this.toolChanged('select');
    // drop a DWG or DXF anywhere to import it
    window.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.items || [])].some((i) => i.kind === 'file')) e.preventDefault(); });
    window.addEventListener('drop', (e) => {
      const fs = [...(e.dataTransfer?.files || [])]; if (!fs.length) return; e.preventDefault();
      if (app.viewer) return;
      const f = fs.find((x) => /\.(dwg|dxf)$/i.test(x.name)); if (f) { importCADFile(this, app, f); return; }
      if (fs.some(isImage)) { if (app.mode === 'project') { this.toast('Open Drawings, Models or Sheets, then drop the image there.'); return; } dropImages(this, app, fs, e); return; }
      this.toast('Drop an image, or a .dwg or .dxf file, to bring it in.');
    });
    onLibrary(() => { this._libVer = (this._libVer || 0) + 1; this.renderModelPlants(); if (app.mode === 'drawings') app.drawings?.panelPlants?.(); });
    this.refresh();
  }
  deliverText(name, text, kind) { return deliver(this, name, text, kind); }
  openEstimate(scope, onClose) { openEstimate(this, this.app, scope, onClose); }

  buildTools(only = null) {
    let h = '';
    const groups = only ? [...TOOLS.map(([g, items]) => [g, items.filter(([id]) => only.includes(id))]), ['Review', [['comment', 'Comment', 'N']]]].filter(([, items]) => items.length) : TOOLS;
    for (const [grp, items] of groups) {
      h += `<div class="grp">${grp}</div>`;
      for (const [id, name, key] of items) h += `<button class="tool" data-tool="${id}" title="${name}${key ? ' (' + key + ')' : ''}" aria-label="${name}">${ICONS[id]}${key && key.length === 1 ? `<kbd>${key}</kbd>` : ''}</button>`;
    }
    $('tools').innerHTML = h;
  }

  // when an axis is locked, the cursor and the active tool button take that axis's color
  lockChanged() {
    const app = this.app; if (!app?.view) return; const key = app.lock || app.shiftLock; const cv = app.view.renderer.domElement;
    document.body.dataset.lock = key || '';
    const ax = key && axisInfo(key);
    if (!ax) { cv.style.cursor = ''; document.body.style.removeProperty('--lock'); return; }
    const col = '#' + new THREE.Color(ax.color).getHexString();
    document.body.style.setProperty('--lock', col);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="25" height="25" viewBox="0 0 25 25"><g stroke-linecap="round"><path d="M12.5 1v8M12.5 16v8M1 12.5h8M16 12.5h8" stroke="#fff" stroke-width="4"/><path d="M12.5 1v8M12.5 16v8M1 12.5h8M16 12.5h8" stroke="${col}" stroke-width="2"/><circle cx="12.5" cy="12.5" r="2.4" fill="${col}" stroke="#fff" stroke-width="1"/></g></svg>`;
    cv.style.cursor = `url("data:image/svg+xml,${encodeURIComponent(svg)}") 12 12, crosshair`;
  }
  toolChanged(name) {
    document.querySelectorAll('.tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === name));
    this.viewportEl.dataset.tool = name;
    if (name === 'plant' || name === 'libplace') { const sec = $('sec-plants'); const want = name === 'plant' ? 'plants' : 'objects'; this._cst = this._cst || { tab: want, q: '', cat: '' }; if ((sec && !sec.open) || this._cst.tab !== want) { if (sec) sec.open = true; this._cst.tab = want; this._mpKey = null; this.renderModelPlants(); } }
    this.vcbClear(); this.marker(null); this.tip(null);
    this.status();
  }

  status() {
    const t = this.app.tool;
    $('hint').textContent = t.status();
    $('vcb-label').textContent = t.vcbLabel();
  }

  // ---------- measurements box ----------
  vcbShow(text) { if (!this.vcbBuffer) $('vcb-input').value = text; }
  vcbType(ch) { this.vcbBuffer += ch; $('vcb-input').value = this.vcbBuffer; $('vcb').classList.remove('err'); }
  vcbBack() { this.vcbBuffer = this.vcbBuffer.slice(0, -1); $('vcb-input').value = this.vcbBuffer; }
  vcbClear() { this.vcbBuffer = ''; $('vcb-input').value = ''; $('vcb').classList.remove('err'); }
  vcbSubmit() {
    const t = this.vcbBuffer.trim(); this.vcbBuffer = '';
    const ok = t && this.app.tool.vcb(t);
    if (!ok) { $('vcb').classList.add('err'); this.toast(t ? `“${t}” didn’t apply here. Try a length like 8' or 2' 6".` : 'Type a value first.'); }
    else { $('vcb').classList.remove('err'); $('vcb-input').blur(); }
    this.status();
  }

  // ---------- viewport overlays ----------
  marker(inf) {
    const m = $('marker');
    if (!inf || inf.type === 'ground') { m.hidden = true; this.tip(null); return; }
    const s = this.app.view.toScreen(inf.p);
    m.hidden = false; m.style.left = s.x + 'px'; m.style.top = s.y + 'px'; m.style.color = inf.color || '#333';
    m.className = 'marker ' + (inf.type || '');
    if (inf.label) this.tip(inf.label, { x: s.x, y: s.y }); else this.tip(null);
  }
  tip(text, at) {
    const t = $('tip');
    if (!text) { t.hidden = true; return; }
    t.hidden = false; t.textContent = text; t.style.left = (at.x + 14) + 'px'; t.style.top = (at.y + 12) + 'px';
  }
  selLasso(pts, cross) {
    const s = $('sellasso'); if (!pts) { s.setAttribute('hidden', ''); return; }
    s.removeAttribute('hidden'); s.classList.toggle('cross', !!cross); s.querySelector('path').setAttribute('d', 'M' + pts.map((p) => `${p.x} ${p.y}`).join('L') + 'Z');
  }
  selBox(a, b) {
    const s = $('selbox'); if (!a) { s.hidden = true; return; }
    s.hidden = false; s.classList.toggle('cross', b.x < a.x);
    Object.assign(s.style, { left: Math.min(a.x, b.x) + 'px', top: Math.min(a.y, b.y) + 'px', width: Math.abs(b.x - a.x) + 'px', height: Math.abs(b.y - a.y) + 'px' });
  }
  toast(msg, ms = 2600) {
    const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; $('toasts').appendChild(el);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
    setTimeout(() => el.remove(), ms);
  }

  // ---------- menus ----------
  closeMenus() { const ms = document.querySelectorAll('.menu'); ms.forEach((m) => m.remove()); return ms.length > 0; }
  menu(x, y, items) {
    this.closeMenus();
    const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu');
    for (const it of items) {
      if (it === '-') { m.appendChild(document.createElement('hr')); continue; }
      const b = document.createElement('button'); b.setAttribute('role', 'menuitem');
      b.innerHTML = `<span>${esc(it.label)}</span>${it.key ? `<kbd>${esc(it.key)}</kbd>` : ''}`;
      b.disabled = !!it.disabled; b.onclick = () => { this.closeMenus(); it.run(); };
      m.appendChild(b);
    }
    document.body.appendChild(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(x, window.innerWidth - r.width - 8)) + 'px';
    m.style.top = Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) + 'px';
  }
  // right-click on a dimension's text or a guide
  annoMenu(x, y, dim, guide) {
    const app = this.app; const items = [];
    if (dim) items.push(app.canRemoveAnno('dim', dim) ? { label: 'Delete dimension', key: '⌫', run: () => app.deleteDim(dim) } : { label: 'The designer’s dimension (can’t delete)', disabled: true, run: () => {} });
    if (guide) items.push(app.canRemoveAnno('guide', guide) ? { label: 'Delete guide', run: () => app.deleteGuide(guide) } : { label: 'The designer’s guide (can’t delete)', disabled: true, run: () => {} });
    if (app.viewer && this.myMeasureCount()) items.push('-', { label: 'Delete all my measurements', run: () => app.deleteMyMeasurements() });
    this.menu(x, y, items);
  }
  myMeasureCount() { const app = this.app; return app.model.dims.filter((d) => app.canRemoveAnno('dim', d)).length + app.model.guides.filter((g) => app.canRemoveAnno('guide', g)).length; }
  contextMenu(x, y, it) {
    const app = this.app; const s = app.sel; const def = app.ctxDef();
    if (app.dwEdit) {
      const t = app.tools.dwedit; const n = app.dwSel.size; const f = t.f;
      this.menu(x, y, [
        { label: 'Move', key: 'M', disabled: !n, run: () => app.setTool('move') }, { label: 'Rotate', key: 'Q', disabled: !n, run: () => app.setTool('rotate') }, { label: 'Scale', key: 'S', disabled: !n, run: () => app.setTool('scale') },
        { label: 'Erase', key: '⌫', disabled: !n, run: () => t.eraseSel() }, '-',
        { label: 'Select All', key: '⌘A', run: () => t.selectAll() },
        { label: 'Open in Drawings', run: () => { const id = f?.dw.id; app.exitDrawing(); if (id) this.setMode('drawings', id); } },
        { label: 'Done editing', key: 'Esc', run: () => app.exitDrawing() },
      ]);
      return;
    }
    const hasInst = s.insts.size > 0; const n = app.selCount();
    if (app.viewer) { const items = [{ label: 'Hide', disabled: !hasInst, run: () => app.hideSelection() }, { label: 'Show all', run: () => app.unhideAll() }, '-', { label: 'Comment here…', run: () => app.setTool('comment') }, { label: 'Zoom extents', run: () => app.view.zoomExtents() }]; if (this.myMeasureCount()) items.push('-', { label: 'Delete all my measurements', run: () => app.deleteMyMeasurements() }); this.menu(x, y, items); return; }
    const one = hasInst && s.insts.size === 1 ? def.insts.find((i) => s.insts.has(i.id)) : null;
    const items = [];
    const oneDef = one && app.model.def(one.def);
    if (one && oneDef.kind === 'drawing' && app.model.drawingOf(oneDef)?.ents.some((x) => x.t === 'image')) items.push({ label: 'Scale image…', run: () => { app.setTool('scaleimage'); app.tools.scaleimage.start(one.id); } });
    if (one && oneDef.kind === 'drawing') { items.push({ label: 'Edit items here', run: () => app.enterDrawing(one.id) }, { label: 'Open in Drawings', run: () => this.setMode('drawings', oneDef.drawing) }, { label: 'Imprint into model', run: () => app.imprint(one.id) }, '-'); }
    else if (one && oneDef.kind === 'plant') { /* plants have nothing to open */ }
    else if (one) items.push({ label: `Edit ${oneDef.kind === 'component' ? 'Component' : 'Group'}`, run: () => app.enterContext(one.id) });
    items.push({ label: 'Make Group', key: 'G', disabled: !n, run: () => app.makeGroup('group') });
    items.push({ label: 'Make Component…', key: '⇧G', disabled: !n, run: () => this.promptComponent() });
    items.push({ label: 'Save to Components library…', disabled: !n, run: () => app.saveSelectionToLibrary() });
    items.push({ label: 'Array…', disabled: !n, run: () => app.setTool('array') });
    if (hasInst) { items.push({ label: 'Explode', run: () => app.explode() }); items.push({ label: 'Make Unique', run: () => app.makeUnique() }); }
    items.push('-');
    if (s.faces.size) items.push({ label: 'Reverse Faces', run: () => app.reverseFaces() });
    if (s.edges.size) { items.push({ label: 'Soften Edges', run: () => app.soften(true) }); items.push({ label: 'Unsoften Edges', run: () => app.soften(false) }); }
    if (it && it.type !== 'inst') items.push({ label: 'Select Connected', run: () => app.selectConnected(it) });
    if (it && it.type === 'edge' && s.edges.size <= 1) items.push({ label: 'Divide', run: () => { app.setTool('divide'); app.tools.divide.start(it.key); } });
    if (hasInst) items.push({ label: 'Hide', run: () => app.hideSelection() });
    items.push({ label: 'Unhide All', run: () => app.unhideAll() });
    items.push('-');
    items.push({ label: 'Copy', key: '⌘C', disabled: !n, run: () => app.copySel() });
    items.push({ label: 'Paste', key: '⌘V', disabled: !app.clipboard, run: () => app.paste() });
    items.push({ label: 'Delete', key: '⌫', disabled: !n, run: () => app.deleteSelection() });
    if (app.ctxPath.length) { items.push('-'); items.push({ label: 'Close Group', key: 'Esc', run: () => app.exitContext() }); }
    this.menu(x, y, items);
  }
  cmd(c, btn) {
    const app = this.app; const r = btn?.getBoundingClientRect();
    if (c === 'undo') app.undo();
    else if (c === 'redo') app.redo();
    else if (c === 'extents') app.view.zoomExtents();
    else if (c === 'estimate') this.openEstimate();
    else if (c === 'share') app.sharing?.open();
    else if (c === 'crew') { if (FEATURES.crew) openCrew(this); }
    else if (c === 'v-hide') app.hideSelection();
    else if (c === 'v-showall') app.unhideAll();
    else if (c === 'view-to-drawing') this.viewToDrawing();
    else if (c === 'send-to') sendMenu(this, app, r.left, r.bottom + 4);
    else if (c === 'help') this.help(true);
    else if (c === 'tray' || c === 'right-panel') this.togglePanel('right');
    else if (c === 'left-panel') this.togglePanel('left');
    else if (c === 'file-menu') this.menu(r.left, r.bottom + 4, [
      { label: 'New', run: () => this.setMode('model') || this.confirm('Start a new project?', 'The current project will be cleared. Save it first if you want to keep it.', 'Start new', () => { app.newModel(); app.filePath = null; this.syncNative(); }) },
      { label: 'Open…', key: '⌘O', run: () => this.open() },
      { label: 'Save', key: '⌘S', run: () => this.save() },
      { label: 'Rename…', run: () => this.startRename() },
      ...(native ? [{ label: 'Save As…', key: '⇧⌘S', run: () => this.save(true) }, { label: 'Show Plumb folder', run: () => native.showFolder() }] : []),
      '-',
      { label: 'Import DWG / DXF…', run: () => pickCADFile(this, app) },
      { label: 'Export drawing as DXF…', disabled: app.mode !== 'drawings', run: () => exportDXF(this, app) },
      '-',
      { label: 'Load sample: backyard deck', run: () => this.setMode('model') || this.confirm('Load the sample?', 'This replaces the current model.', 'Load sample', () => this.loadSample()) },
      ...(app.mode === 'project' ? [{ label: 'Add sample desk tasks', run: () => this.confirm('Add sample desk tasks?', 'Adds a concept approval and an hourly invoice to this project’s desk, plus the timesheet entries the invoice uses. For trying the desk with no AI connected; best on a sample or copy, not a real job.', 'Add samples', () => addSamplesToDesk(this)) }] : []),
    ]);
    else if (c === 'edit-menu' && app.mode === 'drawings') { const d = app.drawings; this.menu(r.left, r.bottom + 4, [
      { label: 'Undo', key: '⌘Z', disabled: !app.model.undoStack.length, run: () => app.undo() },
      { label: 'Redo', key: '⇧⌘Z', disabled: !app.model.redoStack.length, run: () => app.redo() },
      '-',
      { label: 'Copy', key: '⌘C', disabled: !d.sel.size, run: () => d.onKey({ key: 'c', metaKey: true, target: document.body, preventDefault() {} }) },
      { label: 'Paste', key: '⌘V', disabled: !d.clip?.length, run: () => d.run('PASTE') },
      { label: 'Erase', key: '⌫', disabled: !d.sel.size, run: () => d.run('ERASE') },
      { label: 'Select All', key: '⌘A', run: () => d.onKey({ key: 'a', metaKey: true, target: document.body, preventDefault() {} }) },
      '-',
      { label: 'Zoom extents', key: 'Z ↵', run: () => d.zoomExtents() },
      '-',
      { label: 'Snap & tracking settings…', run: () => d.settings('snap') },
    ]); }
    else if (c === 'edit-menu' && app.mode === 'sheets') { const sh = app.sheets; this.menu(r.left, r.bottom + 4, [
      { label: 'Undo', key: '⌘Z', disabled: !app.model.undoStack.length, run: () => app.undo() },
      { label: 'Redo', key: '⇧⌘Z', disabled: !app.model.redoStack.length, run: () => app.redo() },
      '-',
      { label: 'Copy', key: '⌘C', disabled: !sh.sel.size, run: () => sh.copySel() },
      { label: 'Paste', key: '⌘V', disabled: !sh.clip?.length, run: () => sh.paste() },
      { label: 'Duplicate', key: '⌘D', disabled: !sh.sel.size, run: () => sh.duplicateSel() },
      { label: 'Delete', key: '⌫', disabled: !sh.sel.size, run: () => sh.deleteSel() },
      { label: 'Select All', key: '⌘A', run: () => { sh.sel = new Set(sh.items().map((i) => i.id)); sh.render(true); } },
      '-',
      { label: sh.tplMode ? 'Done editing title block' : 'Edit title block', run: () => (sh.tplMode ? sh.exitTpl() : sh.enterTpl()) },
    ]); }
    else if (c === 'edit-menu') this.menu(r.left, r.bottom + 4, [
      { label: 'Undo', key: '⌘Z', disabled: !app.model.undoStack.length, run: () => app.undo() },
      { label: 'Redo', key: '⇧⌘Z', disabled: !app.model.redoStack.length, run: () => app.redo() },
      '-',
      { label: 'Copy', key: '⌘C', disabled: !app.selCount(), run: () => app.copySel() },
      { label: 'Cut', key: '⌘X', disabled: !app.selCount(), run: () => app.copySel(true) },
      { label: 'Paste', key: '⌘V', disabled: !app.clipboard, run: () => app.paste() },
      { label: 'Delete', key: '⌫', disabled: !app.selCount(), run: () => app.deleteSelection() },
      '-',
      { label: 'Select All', key: '⌘A', run: () => app.selectAll() },
      { label: 'Make Group', key: 'G', disabled: !app.selCount(), run: () => app.makeGroup('group') },
      { label: 'Make Component…', key: '⇧G', disabled: !app.selCount(), run: () => this.promptComponent() },
      { label: 'Save to Components library…', disabled: !app.selCount(), run: () => app.saveSelectionToLibrary() },
      { label: 'Unhide All', run: () => app.unhideAll() },
      { label: 'Delete Guides', disabled: !app.model.guides.length, run: () => app.deleteGuides() },
      { label: 'Delete Dimensions', disabled: !app.model.dims.length, run: () => { app.begin('Delete Dimensions'); app.model.dims = []; app.changed(null); } },
      '-',
      { label: 'Snap & tracking settings…', run: () => app.drawings.settings('snap') },
    ]);
    else if (c === 'export-menu') this.menu(r.left, r.bottom + 4, [
      ...(app.mode === 'sheets' ? [{ label: 'Sheets as PDF', run: () => app.sheets.exportPDF() }, { label: 'This sheet as PNG', run: () => app.sheets.exportPNG() }, '-'] : []),
      { label: app.mode !== 'model' ? 'Model view image (PNG, 2×)' : 'Image (PNG, 2×)', disabled: app.mode !== 'model', run: () => this.exportImage(2) },
      { label: 'Image (PNG, 4× for print)', disabled: app.mode !== 'model', run: () => this.exportImage(4) },
      '-',
      ...(app.mode === 'drawings' ? [{ label: 'This drawing as DXF (AutoCAD)', run: () => exportDXF(this, app) }, '-'] : []),
      { label: 'OBJ + textures, meters (.zip)', run: () => this.exportFile('obj') },
      { label: 'glTF binary, meters (.zip)', run: () => this.exportFile('glb') },
      { label: 'STL, millimeters (.zip)', run: () => this.exportFile('stl') },
    ]);
  }

  // ---------- modals ----------
  modal(html, onMount) {
    const back = document.createElement('div'); back.className = 'modal-back';
    back.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
    back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
    const close = () => back.remove();
    back.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    document.body.appendChild(back);
    onMount?.(back.querySelector('.modal'), close);
    return close;
  }
  confirm(title, text, ok, run) {
    this.modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>${esc(ok)}</button></div>`, (m, close) => {
      m.querySelector('[data-x]').onclick = close; m.querySelector('[data-ok]').onclick = () => { close(); run(); }; m.querySelector('[data-ok]').focus();
    });
  }
  promptComponent() {
    if (!this.app.selCount()) { this.toast('Select something to make a component from.'); return; }
    this.modal(`<h2>Make component</h2><p>Copies of a component stay linked: edit one and they all update.</p><input type="text" id="comp-name" placeholder="e.g. 2×4 stud, baluster, planter" autocomplete="off"><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Create</button></div>`, (m, close) => {
      const inp = m.querySelector('#comp-name'); inp.focus();
      const go = () => { close(); this.app.makeGroup('component', inp.value.trim() || null); };
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') close(); };
      m.querySelector('[data-x]').onclick = close; m.querySelector('[data-ok]').onclick = go;
    });
  }
  togglePanel(side, on = !this.panels[side]) { this.panels[side] = on; try { localStorage.setItem('plumb-panels', JSON.stringify(this.panels)); } catch (e) { /* storage blocked */ } this.showPanels(); }
  showPanels() { document.body.classList.toggle('hide-left', !this.panels.left); document.body.classList.toggle('hide-right', !this.panels.right); }
  help(show) {
    if (this.app.viewer) { this.app.viewerHelp?.(); return; }
    const top = `<div class="help-actions"><button class="btn" data-h="video">▶ Intro video</button><button class="btn" data-h="tutorial">Tutorial project &amp; tour</button><button class="btn" data-h="welcome">Welcome screen</button></div>`;
    const wire = (m, close) => {
      m.querySelector('[data-h="video"]').onclick = () => { close(); playIntro(this); };
      m.querySelector('[data-h="welcome"]').onclick = () => { close(); welcome(this.app, this, { force: true }); };
      m.querySelector('[data-h="tutorial"]').onclick = () => { close(); this.confirm('Open the tutorial project?', 'It replaces what’s open now. Save your work first if you want to keep it.', 'Open tutorial', () => openTutorial(this.app, this)); };
    };
    if (this.app.mode === 'drawings') {
      const r3 = [...Object.entries(COMMANDS), ...Object.entries(BUILTINS)].filter(([k]) => k !== 'HELP').map(([k, v]) => [v.label, [k, ...v.alias.slice(0, 2)].join(' · ')]).concat([['Repeat last command', 'Enter or Space'], ['Cancel', 'Esc'], ['Ortho / Polar / Snap', 'F8 / F10 / F3']]);
      this.modal(`${top}<h2>Drawing commands</h2><p>Type a full command name or its short alias, at any time; the command line suggests matches as you type (↑↓ to choose, Tab to complete) and fixes small typos. Points: <code>x,y</code>, <code>@x,y</code>, <code>@len&lt;angle</code>, or just a length to go that far toward the cursor. Lengths take feet and inches (<code>12'6</code>).</p><div class="help">${r3.map(([a, b]) => `<div><span>${a}</span><kbd>${b}</kbd></div>`).join('')}</div><div class="row" style="justify-content:flex-end"><button class="btn primary" data-x>Done</button></div>`, (m, close) => { wire(m, close); m.querySelector('[data-x]').onclick = close; m.querySelector('[data-x]').focus(); });
      return;
    }
    if (this.app.mode === 'sheets') {
      const r2 = [['Select', 'Space'], ['View', 'W'], ['Text', 'T'], ['Label', 'L'], ['Dimension', 'D'], ['Rectangle', 'R'], ['Line', 'N'], ['Image', 'I'], ['Orbit or pan a view', 'double-click it'], ['Edit text', 'double-click it'], ['Edit title block', 'double-click it'], ['Nudge', 'arrow keys (Shift: 1/4″)'], ['Duplicate', '⌘D'], ['Copy / Paste', '⌘C / ⌘V'], ['Zoom', '⌘ + scroll, ⌘= / ⌘−'], ['Fit sheet', '⌘0'], ['Undo / Redo', '⌘Z / ⇧⌘Z'], ['Finish / cancel', 'Esc']];
      this.modal(`${top}<h2>Sheets shortcuts</h2><p>Views stay linked to the model and its scenes, so sheets update when you change the design. Text can include fields such as {Project}, {Client} or {Sheet number}.</p><div class="help">${r2.map(([a, b]) => `<div><span>${a}</span><kbd>${b}</kbd></div>`).join('')}</div><div class="row" style="justify-content:flex-end"><button class="btn primary" data-x>Done</button></div>`, (m, close) => { wire(m, close); m.querySelector('[data-x]').onclick = close; m.querySelector('[data-x]').focus(); });
      return;
    }
    const rows = [['Select', 'Space'], ['Line', 'L'], ['Arc', 'A'], ['Rectangle', 'R'], ['Circle', 'C'], ['Push/Pull', 'P'], ['Offset', 'F'], ['Move', 'M'], ['Rotate', 'Q'], ['Scale', 'S'], ['Tape Measure', 'T'], ['Dimension', 'D'], ['Paint Bucket', 'B'], ['Eraser', 'E'], ['Orbit', 'O or middle-drag'], ['Pan', 'H or Shift+middle-drag'], ['Zoom', 'Z or scroll'], ['Zoom extents', 'Shift+Z'], ['Lock red / green / blue axis', '→ / ← / ↑'], ['Lock current inference', 'hold Shift'], ['Copy while moving', 'Option or Ctrl'], ['Make group', 'G'], ['Make component', 'Shift+G'], ['Undo / Redo', '⌘Z / ⇧⌘Z'], ['Copy / Paste', '⌘C / ⌘V'], ['Delete', 'Delete'], ['Close group', 'Esc'], ['Type a value', 'just type, then Enter']];
    this.modal(`${top}<h2>Keyboard shortcuts</h2><p>Typing a number at any point goes to the Measurements box: <code>8'</code>, <code>2' 6"</code>, <code>3 1/2"</code>, <code>1.2m</code>, <code>8',4'</code> for rectangles, <code>5x</code> or <code>/5</code> after a copy.</p><div class="help">${rows.map(([a, b]) => `<div><span>${a}</span><kbd>${b}</kbd></div>`).join('')}</div><div class="row" style="justify-content:flex-end"><button class="btn primary" data-x>Done</button></div>`, (m, close) => { wire(m, close); m.querySelector('[data-x]').onclick = close; m.querySelector('[data-x]').focus(); });
  }

  // ---------- file operations ----------
  docName() { return this.app.model.settings.name || 'Untitled'; }
  async save(as = false) {
    const json = JSON.stringify(this.app.model.serialize());
    if (native) {
      try {
        const r = await native.saveProject(json, this.docName(), as ? null : this.app.filePath || null);
        if (r && r.path) { this.app.filePath = r.path; this.app.cleanUndo = this.app.model.undoStack?.length || 0; if (!this.app.model.settings.name || this.app.model.settings.name === 'Untitled') this.app.model.settings.name = r.name.replace(/\.plumb$|\.json$/i, ''); this.app.dirty = false; this.refresh(); this.toast(`Saved ${r.name}`); this.syncNative(); }
      } catch (err) { this.toast('Couldn’t save: ' + err.message, 5000); }
      return;
    }
    deliver(this, `${this.docName()}.json`, json, 'json');
  }
  async open() {
    if (native) { try { const r = await native.openProject(); if (r) this.loadText(r.text, r.name, r.path); } catch (err) { this.toast('Couldn’t open: ' + err.message, 5000); } return; }
    $('file-open').value = ''; $('file-open').click();
  }
  // a .plumb file double-clicked in Finder
  openFromFinder(r) {
    if (!r) return; if (r.error) { this.toast(r.error, 6000); return; }
    const app = this.app; const edited = (app.model.undoStack?.length || 0) !== (app.cleanUndo || 0);
    if (r.path && r.path === app.filePath && !edited) { this.toast(`${r.name} is already open.`); return; }
    const go = () => this.loadText(r.text, r.name, r.path);
    if (edited || !app.filePath) this.confirm(`Open ${r.name}?`, app.filePath ? 'The project you have open has changes since it was last saved. Save it first if you want to keep them.' : 'The project you have open hasn’t been saved. Save it first if you want to keep it.', 'Open', go); else go();
  }
  loadText(text, fname, path = null) {
    try {
      const j = JSON.parse(text);
      if (j.app !== 'plumb') throw new Error('not a Plumb file');
      if (j.format > FORMAT) throw new NewerFileError(j.format);
      this.setMode('model');
      this.app.model.load(j); if (!j.settings?.name) this.app.model.settings.name = fname.replace(/\.(json|plumb)$/i, '');
      this.app.filePath = path; this.app.dirty = false; this.app.cleanUndo = this.app.model.undoStack?.length || 0;
      this.app.ctxPath = []; this.app.clearSel(false); this.app.reloadFromModel(); this.app.view.zoomExtents(); this.toast(this.openedMsg(fname)); this.autosave(); this.syncNative();
    } catch (err) { this.toast(err instanceof NewerFileError ? err.message : 'That file isn’t a Plumb project (.plumb or .json saved from Plumb).', 6000); }
  }
  openedMsg(fname) { const from = this.app.model.loadedFrom; return from && from < FORMAT ? `Opened ${fname}. It was saved by an older Plumb; it’s upgraded now, and saving writes the new format.` : `Opened ${fname}`; }
  // rename the project: in the header (click its name) or File → Rename…; in the Mac app the file on disk is renamed too
  startRename() {
    const el = $('doc-name'); if (!el || this.app.viewer || el.querySelector('input')) return;
    if (!el.offsetParent) { this.promptRename(); return; } // the name is hidden on narrow windows
    const old = this.docName(); const i = document.createElement('input'); i.type = 'text'; i.className = 'doc-edit'; i.value = old; i.setAttribute('aria-label', 'Project name');
    el.textContent = ''; el.appendChild(i); i.focus(); i.select();
    let done = false; const finish = (ok) => { if (done) return; done = true; const v = i.value; i.remove(); el.textContent = this.docName(); if (ok) this.rename(v); };
    i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
    i.addEventListener('blur', () => finish(true));
  }
  promptRename() {
    this.modal(`<h2>Rename project</h2><div class="kv"><span class="k">Name</span><input type="text" id="rn-name" value="${esc(this.docName())}"></div><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Rename</button></div>`, (m, close) => {
      const i = m.querySelector('#rn-name'); i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') m.querySelector('[data-ok]').click(); }); setTimeout(() => { i.focus(); i.select(); }, 20);
      m.querySelector('[data-x]').onclick = close; m.querySelector('[data-ok]').onclick = () => { close(); this.rename(i.value); };
    });
  }
  async rename(name) {
    const app = this.app; name = String(name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120);
    if (!name || name === this.docName()) return false;
    let note = '';
    if (native && app.filePath) {
      if (!native.renameProject) note = ' The file on your Mac keeps its old name until you quit and reopen Plumb once.';
      else { const r = await native.renameProject(app.filePath, name); if (!r || r.error) { this.toast(r?.error || 'Couldn’t rename the file.', 5000); return false; } app.filePath = r.path; }
    }
    app.model.settings.name = name; this.refresh(); this.syncNative(); this.autosave(true); app.sharing?.changedSoon?.();
    this.toast(`Renamed to “${name}”.${note}`, note ? 5000 : 2200); return true;
  }
  syncNative() { if (native) native.setTitle?.(this.docName(), this.app.filePath || null); }
  readFile(f) {
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(r.result);
        if (j.app !== 'plumb') throw new Error('not a Plumb file');
        if (j.format > FORMAT) throw new NewerFileError(j.format);
        this.setMode('model');
        this.app.model.load(j); if (!j.settings?.name) this.app.model.settings.name = f.name.replace(/\.(json|plumb)$/i, '');
        this.app.ctxPath = []; this.app.clearSel(false); this.app.reloadFromModel(); this.app.view.zoomExtents(); this.toast(this.openedMsg(f.name)); this.autosave();
      } catch (err) { this.toast(err instanceof NewerFileError ? err.message : 'That file isn’t a Plumb project (.plumb or .json saved from Plumb).', 6000); }
    };
    r.readAsText(f);
  }
  async exportFile(kind) {
    const app = this.app; const name = this.docName();
    this.toast('Preparing export…');
    try {
      let data;
      if (kind === 'obj') data = exportOBJ(app, name, 'm');
      else if (kind === 'stl') data = exportSTL(app, name, 'mm');
      else data = await exportGLB(app, name);
      deliver(this, `${name} ${kind.toUpperCase()}.zip`, new Blob([data]), 'zip');
    } catch (err) { console.error(err); this.toast('Export failed: ' + err.message, 5000); }
  }
  async exportImage(scale) {
    const blob = await exportPNG(this.app, scale);
    deliver(this, `${this.docName()}.png`, blob, 'png');
  }
  fallbackSave(filename, data, kind) {
    if (kind === 'json' && typeof data === 'string') {
      this.modal(`<h2>Save ${esc(filename)}</h2><p>Saving files isn’t available in this view. Copy the model text below and keep it in a .json file; you can open it again with File → Open.</p><textarea readonly>${esc(data)}</textarea><div class="row" style="justify-content:flex-end"><button class="btn" data-copy>Copy</button><button class="btn primary" data-x>Done</button></div>`, (m, close) => {
        const ta = m.querySelector('textarea'); m.querySelector('[data-x]').onclick = close;
        m.querySelector('[data-copy]').onclick = () => { navigator.clipboard?.writeText(data).then(() => this.toast('Copied'), () => { ta.select(); }); };
      });
    } else if (kind === 'png') {
      const url = URL.createObjectURL(data);
      this.modal(`<h2>${esc(filename)}</h2><p>Saving files isn’t available in this view. Right-click (or long-press) the image and choose Save Image.</p><img src="${url}" alt="Rendered view"><div class="row" style="justify-content:flex-end"><button class="btn primary" data-x>Done</button></div>`, (m, close) => { m.querySelector('[data-x]').onclick = close; });
    } else if (kind === 'pdf') this.toast('Saving files isn’t available in this view, so the PDF can’t be downloaded here. Open Plumb in a viewer that allows downloads.', 6000);
    else this.toast('Saving files isn’t available in this view.', 4000);
  }
  readTexture(f) {
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const app = this.app;
      const img = new Image();
      img.onload = () => {
        // keep embedded textures modest in size
        const max = 1024; const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const url = c.toDataURL('image/jpeg', 0.86);
        const g = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let rr = 0, gg = 0, bb = 0, n = 0;
        for (let i = 0; i < g.length; i += 64) { rr += g[i]; gg += g[i + 1]; bb += g[i + 2]; n++; }
        const color = '#' + [rr, gg, bb].map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('');
        app.begin('New material');
        const id = app.model.addMaterial({ name: f.name.replace(/\.[^.]+$/, ''), color, img: url, size: [48, 48 * c.height / c.width], group: 'Custom' });
        app.changed(null); app.setPaint(id); this.toast('Texture added. Set its real-world size under Materials.');
      };
      img.src = r.result;
    };
    r.readAsDataURL(f);
  }
  loadSample() {
    this.app.model.reset(); this.app.ctxPath = []; this.app.clearSel(false);
    buildSample(this.app); this.app.reloadFromModel(); this.app.view.setView('iso'); this.autosave();
  }
  menuCommand(c) {
    if (c === 'save') this.save(); else if (c === 'saveas') this.save(true); else if (c === 'open') this.open(); else if (c === 'rename') this.startRename();
    else if (c === 'new') this.confirm('Start a new project?', 'The current project will be cleared. Save it first if you want to keep it.', 'Start new', () => { this.app.newModel(); this.app.filePath = null; this.syncNative(); });
  }
  autosave(now = false) {
    if (this.app?.viewer) return; // a shared-model viewer never stores anything
    if (this.recoveryBlocked) return; // the working copy on disk is from a newer Plumb: never overwrite it
    if (now) { const json = JSON.stringify(this.app.model.serialize()); if (native) return native.writeRecovery(json, this.app.filePath || null); try { localStorage.setItem('plumb-autosave', json); } catch (e) {} return; }
    clearTimeout(this._th); this._th = setTimeout(() => { if (this.app.mode === 'model' && !this.app.tool.busy) { this.app.captureThumb(); this.renderModelStrip(); } }, 1500);
    clearTimeout(this._as);
    this._as = setTimeout(() => {
      const json = JSON.stringify(this.app.model.serialize());
      if (native) { native.writeRecovery(json, this.app.filePath || null).catch(() => {}); return; }
      try { localStorage.setItem('plumb-autosave', json); } catch (e) { /* storage full or blocked */ }
    }, 1200);
  }

  // ---------- panels ----------
  refresh() {
    const app = this.app; if (!app) return;
    $('doc-name').textContent = this.docName();
    // with a north set, the side views are named by compass: "South" for Front when north is up the green axis
    { const keys = { iso: 1, top: 2, front: 3, right: 4, back: 5, left: 6 }; const st = app.model.settings;
      document.querySelectorAll('[data-view]').forEach((b) => { const v = b.dataset.view; const base = v[0].toUpperCase() + v.slice(1); const side = sideName(st, v); const lbl = side || base; if (b.textContent !== lbl) b.textContent = lbl; b.title = `${side ? `${side} elevation (${base})` : base} (⌘${keys[v]})`; }); }
    document.querySelectorAll('[data-proj]').forEach((b) => b.classList.toggle('on', (b.dataset.proj === 'ortho') === app.view.isOrtho));
    const banner = $('ctx-banner');
    const dwf = app.dwEdit && app.tools.dwedit.f;
    if (dwf) { banner.hidden = false; $('ctx-name').textContent = `Editing drawing: ${dwf.dw.name}`; $('ctx-close').textContent = 'Done'; }
    else if (app.ctxPath.length) { const r = app.model.resolve(app.ctxPath); banner.hidden = false; $('ctx-name').textContent = `Editing: ${r.def.name}`; $('ctx-close').textContent = 'Close'; } else banner.hidden = true;
    this.renderModelStrip(); this.renderModelPlants(); this.renderSite(); this.renderEntity(); this.renderMaterials(); this.renderStyles(); this.renderComponents(); this.renderOutliner(); this.renderScenes(); this.renderSections(); this.renderModelInfo();
    if (app.mode === 'sheets') app.sheets?.refresh(); else if (app.mode === 'drawings') app.drawings?.refresh(); else if (app.mode === 'project') renderProject(this); else this.status();
  }

  // ---------- the models strip (left of the model space) ----------
  renderModelStrip() {
    const el = $('model-strip'); if (!el) return; const app = this.app; const m = app.model;
    el.innerHTML = m.models.map((x) => `<div class="pg ${x.id === m.activeModel ? 'on' : ''}" data-model="${x.id}" title="${esc(x.name)}"><div class="thumb">${x.thumb ? `<img src="${x.thumb}" alt="">` : '<div class="ph"></div>'}</div><span>${esc(x.name)}</span></div>`).join('') + '<button class="btn pg-add" id="md-add">+ New model</button>';
    el.querySelectorAll('[data-model]').forEach((row) => {
      const id = row.dataset.model; const x = m.models.find((q) => q.id === id);
      row.onclick = () => { if (id !== m.activeModel) app.switchModel(id); };
      const rename = () => this.prompt('Rename model', x.name, (v) => { app.begin('Rename model'); x.name = v; app.changed(null); });
      row.ondblclick = rename;
      row.oncontextmenu = (e) => { e.preventDefault(); this.menu(e.clientX, e.clientY, [
        { label: 'Rename…', run: rename },
        { label: 'Duplicate', run: () => app.duplicateModel(id) },
        { label: 'Delete…', disabled: m.models.length < 2, run: () => this.confirm(`Delete “${x.name}”?`, 'Its geometry, scenes and sections go with it. Sheet views of it will be blank. You can undo this.', 'Delete model', () => app.deleteModel(id)) },
      ]); };
    });
    $('md-add').onclick = () => this.prompt('New model', `Model ${m.models.length + 1}`, (v) => app.newModelInProject(v));
  }
  prompt(title, value, fn) {
    this.modal(`<h2>${esc(title)}</h2><input type="text" id="pr-in" value="${esc(value)}"><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>OK</button></div>`, (mm, close) => {
      const inp = mm.querySelector('#pr-in'); inp.focus(); inp.select();
      const go = () => { const v = inp.value.trim(); if (v) { close(); fn(v); } };
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') close(); };
      mm.querySelector('[data-x]').onclick = close; mm.querySelector('[data-ok]').onclick = go;
    });
  }

  setMode(m, arg) {
    if (m === 'project' && !FEATURES.projectSpace) m = 'model'; // switched off for now (features.js)
    const app = this.app; if (app.mode === m) return;
    if (app.tool.busy) app.tool.cancel();
    this.closeMenus();
    const prev = app.mode;
    if (prev === 'sheets') app.sheets.exit();
    if (prev === 'drawings') app.drawings.exit();
    if (prev === 'model') app.captureThumb(); // so the desk can preview the model as it is now
    if (prev === 'project') app.view.endOffscreen();
    document.body.classList.remove('mode-sheets', 'mode-drawings', 'mode-project');
    app.mode = m;
    if (m === 'project') { document.body.classList.add('mode-project'); app.view.beginOffscreen(); renderProject(this); }
    else if (m === 'sheets') { document.body.classList.add('mode-sheets'); app.sheets.enter(); }
    else if (m === 'drawings') { document.body.classList.add('mode-drawings'); app.view.endOffscreen(); app.drawings.enter(arg); }
    else { app.view.endOffscreen(); app.view.resize(); app.view.rebuild(); this.refresh(); this.toolChanged(app.toolName); }
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  }

  renderEntity() {
    const app = this.app; const s = app.sel; const def = app.ctxDef(); const mesh = def.mesh; const el = $('entity');
    if (app.dwEdit) { this.renderDwEdit(el); return; }
    const n = app.selCount();
    if (!n) { el.innerHTML = `<div class="empty">Nothing selected. ${app.ctxPath.length ? 'You are editing inside a group.' : 'Click something with the Select tool.'}</div>`; return; }
    const matName = (id) => (id ? app.model.materials.get(id)?.name || id : 'Default');
    if (n === 1 && s.insts.size === 1) {
      const inst = def.insts.find((i) => s.insts.has(i.id)); const d = app.model.def(inst.def);
      if (d.kind === 'drawing') { this.renderDrawingInst(el, inst, d); return; }
      if (d.kind === 'plant') { this.renderPlantInst(el, inst, d); return; }
      const b = app.instLocalBox(inst); const sz = b.isEmpty() ? new THREE.Vector3() : b.getSize(new THREE.Vector3());
      const sc = new THREE.Vector3(); inst.m.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
      el.innerHTML = `<div class="kv"><span class="k">Type</span><span class="v">${d.kind === 'component' ? 'Component' : 'Group'}</span>
        <span class="k">${d.kind === 'component' ? 'Definition' : 'Name'}</span><input type="text" id="ent-name" value="${esc(d.name)}">
        ${d.kind === 'component' ? `<span class="k">Copies</span><span class="v">${app.model.instCount(d.id)}</span>` : ''}
        <span class="k">Size (W×D×H)</span><span class="v">${formatLength(sz.x * sc.x)} × ${formatLength(sz.y * sc.y)} × ${formatLength(sz.z * sc.z)}</span>
        <span class="k">Material</span><span class="v">${esc(matName(inst.mat))}</span></div>
        ${this.shadowRows(inst)}
        <div class="row"><button class="btn" id="ent-edit">Edit contents</button><button class="btn" id="ent-explode">Explode</button></div>`;
      this.bindShadowRows(el, inst);
      const inp = $('ent-name'); inp.onchange = () => { app.begin('Rename'); d.name = inp.value.trim() || d.name; app.changed(null); };
      inp.onkeydown = (e) => e.stopPropagation();
      $('ent-edit').onclick = () => app.enterContext(inst.id); $('ent-explode').onclick = () => app.explode();
      return;
    }
    if (n === 1 && s.faces.size === 1) {
      const fid = [...s.faces][0]; const f = mesh.f.get(fid); if (!f) { el.innerHTML = ''; return; }
      el.innerHTML = `<div class="kv"><span class="k">Type</span><span class="v">Face</span><span class="k">Area</span><span class="v">${formatArea(mesh.faceArea(f))}</span><span class="k">Edges</span><span class="v">${f.outer.length}${f.holes.length ? ` (+${f.holes.length} hole${f.holes.length > 1 ? 's' : ''})` : ''}</span><span class="k">Front</span><span class="v">${esc(matName(f.mat))}</span><span class="k">Back</span><span class="v">${esc(matName(f.back))}</span></div>`;
      return;
    }
    if (n === 1 && s.edges.size === 1) {
      const k = [...s.edges][0]; const e = mesh.e.get(k); if (!e) { el.innerHTML = ''; return; }
      el.innerHTML = `<div class="kv"><span class="k">Type</span><span class="v">Edge</span><span class="k">Length</span><span class="v">${formatLength(mesh.P(e.a).distanceTo(mesh.P(e.b)))}</span></div><label class="check"><input type="checkbox" id="ent-soft" ${e.soft ? 'checked' : ''}> Soft (hidden, smooths shading)</label>`;
      $('ent-soft').onchange = (ev) => app.soften(ev.target.checked);
      return;
    }
    let area = 0; for (const fid of s.faces) { const f = mesh.f.get(fid); if (f) area += mesh.faceArea(f); }
    let len = 0; for (const k of s.edges) { const e = mesh.e.get(k); if (e) len += mesh.P(e.a).distanceTo(mesh.P(e.b)); }
    const b = app.selWorldBox(); const sz = b.isEmpty() ? null : b.getSize(new THREE.Vector3());
    el.innerHTML = `<div class="kv"><span class="k">Selected</span><span class="v">${[s.faces.size && `${s.faces.size} face${s.faces.size > 1 ? 's' : ''}`, s.edges.size && `${s.edges.size} edge${s.edges.size > 1 ? 's' : ''}`, s.insts.size && `${s.insts.size} group${s.insts.size > 1 ? 's' : ''}`].filter(Boolean).join(', ')}</span>
      ${s.faces.size ? `<span class="k">Total area</span><span class="v">${formatArea(area)}</span>` : ''}
      ${s.edges.size ? `<span class="k">Total length</span><span class="v">${formatLength(len)}</span>` : ''}
      ${sz ? `<span class="k">Bounds</span><span class="v">${formatLength(sz.x)} × ${formatLength(sz.y)} × ${formatLength(sz.z)}</span>` : ''}</div>
      <div class="row"><button class="btn" id="ent-group">Make group</button><button class="btn" id="ent-comp">Make component</button></div>`;
    $('ent-group').onclick = () => app.makeGroup('group'); $('ent-comp').onclick = () => this.promptComponent();
  }

  // Components panel in Models (Plants | Objects)
  renderSite() {
    const el = $('sitepanel'); if (!el) return; const m = this.app.model;
    if (this._siteModel !== m) { this._siteModel = m; if (this._site) { this._site.results = null; if (this._site.map) { this._site.map = false; refreshMap(this, this.app); } } }
    const key = JSON.stringify([m.settings.site || null, this._siteVer || 0, this._site?.season, this._site?.map, !!this._site?.results]);
    if (key !== this._siteKey) { this._siteKey = key; renderSitePanel(this, this.app); }
    // keep the sun map current as the design changes
    if (this._site?.map && this._siteMapVer !== m.version) { this._siteMapVer = m.version; clearTimeout(this._siteMapT); this._siteMapT = setTimeout(() => refreshMap(this, this.app), 400); }
  }
  renderModelPlants() {
    const el = $('mplants'); if (!el) return; const app = this.app; const m = app.model; const st = m.settings;
    const projDefs = [...m.defs.values()].filter((d) => d.kind === 'component' && !d.lib);
    const key = (st.plant || '') + '|' + (m.plants || []).length + '|' + (st.plantInto || '') + '|' + (st.nativesFirst ?? '') + '|' + (this._mpLoad || 0) + '|' + (this._libVer || 0) + '|' + projDefs.map((d) => d.id + d.name).join(',');
    if (this._mpKey === key && el.childElementCount) return; this._mpKey = key;
    this._cst = this._cst || { tab: 'plants', q: '', cat: '' };
    renderComponentsPanel(el, { space: 'models', st: this._cst, ui: this, keep: (this._cpKeep = this._cpKeep || { scroll: 0 }),
      renderPlants: (host) => {
        const cur = getPlant(m, st.plant || 'acer-circinatum');
        this._mpSt = this._mpSt || { q: '', cat: '', natives: false, hideInv: false }; this._mpKeep = this._mpKeep || { scroll: 0 };
        renderPlantBrowser(host, { ui: this, model: m, cur, st: this._mpSt, counts: {}, keep: this._mpKeep, autosave: () => this.autosave(),
          extra: `<div class="row"><button class="btn primary" id="mp-place">Place</button></div>
            <label class="check"><input type="checkbox" id="mp-into" ${st.plantInto !== 'model' ? 'checked' : ''}> Plants placed on a drawing join that drawing</label>
            <div class="empty">Click in the model to place. Plants on a drawing show up on its plan too; anywhere else they’re model objects you can move, rotate and scale.</div>`,
          onPick: (id) => { const tray = $('tray'); const top = tray ? tray.scrollTop : 0; st.plant = id; this.autosave(); this.renderModelPlants(); if (tray) tray.scrollTop = top; if (app.toolName === 'plant') this.status(); else app.setTool('plant'); },
          onDbl: () => app.setTool('plant') });
        $('mp-place').onclick = () => app.setTool('plant');
        $('mp-into').onchange = (e) => { st.plantInto = e.target.checked ? 'drawing' : 'model'; this.autosave(); };
      },
      onItem: (item) => app.placeLibItem(item),
      project: projDefs.map((d) => ({ key: d.id, name: d.name, sub: `${app.model.instCount(d.id)} placed`, def: d, thumb: this.defThumb(d) })),
      onProject: (p) => { app.setTool('place'); app.tools.place.start(p.def.id); },
      onAddToLib: (p) => { const inst = app.ctxDef().insts.find((i) => i.def === p.def.id) || (() => { let f = null; app.model.walk((i) => { if (!f && i.def === p.def.id) f = i; }); return f; })(); if (!inst) { this.toast('Place a copy first, then save it.'); return; } app.clearSel(false); if (app.ctxDef().insts.includes(inst)) { app.sel.insts.add(inst.id); app.saveSelectionToLibrary(); } else this.toast('Select a copy of it and use Save to Components library.'); },
      footer: `<div class="row"><button class="btn" id="cp-save">Save selection…</button><button class="btn" data-cp-import title="Add objects and plants from a library file">Import…</button><button class="btn" data-cp-export title="Save your whole library to a file">Export…</button></div>
        <div class="empty">Model something (a bench, a boulder, a fountain), select it and click Save selection. Plumb adds it here and draws its plan symbol for Drawings.</div>`,
      bindFooter: (root) => { root.querySelector('#cp-save').onclick = () => app.saveSelectionToLibrary(); },
    });
  }
  defThumb(d) {
    this._dthumb = this._dthumb || new Map(); const c = this._dthumb.get(d.id); if (c && c.v === d.version) return c.url;
    let url = ''; try { url = this.app.comps.planThumb(this.app.comps.planEnts(this.app.model, d, new THREE.Matrix4())); } catch (e) { /* no thumb */ }
    this._dthumb.set(d.id, { v: d.version, url }); return url;
  }
  renderPlantInst(el, inst, d) {
    const app = this.app; const pl = getPlant(app.model, d.plant);
    const sc = new THREE.Vector3(); inst.m.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
    el.innerHTML = `<div class="kv"><span class="k">Type</span><span class="v">Plant</span><span class="k">Plant</span><span class="v">${esc(pl.name)}</span><span class="k">Botanical</span><span class="v">${esc(pl.bot || '')}</span>
      <span class="k">Spread</span><input type="text" id="pi-d" value="${esc(formatLength(pl.d * sc.x))}"><span class="k">Height</span><span class="v">${formatLength(pl.h * sc.z)}</span><span class="k">Copies</span><span class="v">${app.model.instCount(d.id)}</span></div>
      ${app.model.settings.plant && app.model.settings.plant !== pl.id ? `<div class="row"><button class="btn" id="pi-swap">Swap to ${esc(getPlant(app.model, app.model.settings.plant).name)}</button></div>` : ''}
      <div class="empty">Move (M), Rotate (Q) and Scale (S) work on plants like any object.</div>`;
    const inp = $('pi-d'); inp.onkeydown = (e) => e.stopPropagation();
    inp.onchange = () => { const L = parseLength(inp.value); if (!L || L <= 0) { this.renderEntity(); return; } app.begin('Resize plant'); const k = L / pl.d / sc.x; const pos = new THREE.Vector3().setFromMatrixPosition(inst.m); inst.m.setPosition(0, 0, 0); inst.m.premultiply(new THREE.Matrix4().makeScale(k, k, k)); inst.m.setPosition(pos); app.changed(null); };
    if ($('pi-swap')) $('pi-swap').onclick = () => { const to = getPlant(app.model, app.model.settings.plant); app.begin('Swap plant'); const nd = app.model.plantDef(to.id, to.name); const k = pl.d / to.d; inst.def = nd.id; const pos = new THREE.Vector3().setFromMatrixPosition(inst.m); inst.m.setPosition(0, 0, 0); inst.m.premultiply(new THREE.Matrix4().makeScale(k, k, k)); inst.m.setPosition(pos); app.changed(null); };
  }
  // Entity Info while editing a placed drawing's items
  renderDwEdit(el) {
    const app = this.app; const t = app.tools.dwedit; const f = t.f; if (!f) { el.innerHTML = ''; return; }
    const ents = t.selEnts(); const plants = ents.filter((e) => e.t === 'plant');
    const NAMES = { line: 'Line', pline: 'Polyline', circle: 'Circle', arc: 'Arc', text: 'Text', dim: 'Dimension', leader: 'Leader', hatch: 'Hatch', plant: 'Plant', image: 'Image', insert: 'Symbol' };
    let h = `<div class="kv"><span class="k">Drawing</span><span class="v">${esc(f.dw.name)}</span><span class="k">Selected</span><span class="v">${ents.length ? ents.length + ' ' + (new Set(ents.map((e) => e.t)).size === 1 ? NAMES[ents[0].t].toLowerCase() + (ents.length > 1 ? 's' : '') : 'items') : 'Nothing'}</span>`;
    if (plants.length && plants.length === ents.length) {
      const ids = new Set(plants.map((e) => e.plant)); const pl = getPlant(app.model, plants[0].plant);
      const ds = new Set(plants.map((e) => Math.round(e.d || getPlant(app.model, e.plant).d)));
      h += `<span class="k">Plant</span><span class="v">${ids.size === 1 ? esc(pl.name) : 'Mixed'}</span><span class="k">Spread</span><input type="text" id="dwe-d" value="${ds.size === 1 ? esc(formatLength([...ds][0])) : ''}" placeholder="Mixed">`;
    }
    h += '</div>';
    const to = app.model.settings.plant; if (plants.length && plants.length === ents.length && to && plants.some((e) => e.plant !== to)) h += `<div class="row"><button class="btn" id="dwe-swap">Swap to ${esc(getPlant(app.model, to).name)}</button></div>`;
    h += `<div class="row"><button class="btn" id="dwe-open">Open in Drawings</button><button class="btn primary" id="dwe-done">Done</button></div>
      <div class="empty">Changes go straight into the drawing. Drag to move, drag a grip to reshape or resize, M / Q / S to move, rotate or scale, Delete to erase. Only sheets shown here and not locked are editable.</div>`;
    el.innerHTML = h;
    $('dwe-done').onclick = () => app.exitDrawing();
    $('dwe-open').onclick = () => { const id = f.dw.id; app.exitDrawing(); this.setMode('drawings', id); };
    const di = $('dwe-d'); if (di) { di.onkeydown = (e) => e.stopPropagation(); di.onchange = () => { const L = parseLength(di.value); if (L && L > 0) t.vcb(di.value); else this.renderEntity(); }; }
    $('dwe-swap')?.addEventListener('click', () => { const id = app.model.settings.plant; t._label = 'Swap plant'; t.replace(new Map(plants.map((e) => [e.id, { ...e, plant: id }]))); });
  }
  // SketchUp-style per-object shadow switches
  shadowRows(inst) {
    const off = !this.app.view.shadows;
    return `<div class="matgroup">Shadows</div><div class="row"><label class="check"><input type="checkbox" data-shc="castShadow" ${inst.castShadow !== false ? 'checked' : ''}> Cast shadows</label><label class="check"><input type="checkbox" data-shc="receiveShadow" ${inst.receiveShadow !== false ? 'checked' : ''}> Receive shadows</label></div>${off ? '<div class="row"><span class="empty" style="flex:1">Shadows are off for the model.</span><button class="btn" data-shon>Turn on</button></div>' : ''}`;
  }
  bindShadowRows(el, inst) {
    const app = this.app;
    el.querySelectorAll('[data-shc]').forEach((c) => c.onchange = () => { app.begin('Shadows'); inst[c.dataset.shc] = c.checked ? undefined : false; app.changed(null); });
    const on = el.querySelector('[data-shon]'); if (on) on.onclick = () => { app.view.shadows = true; app.view.applyStyle(); this.renderStyles(); this.renderEntity(); };
  }
  renderDrawingInst(el, inst, d) {
    const app = this.app; const dw = app.model.drawingOf(d); if (!dw) { el.innerHTML = '<div class="empty">This drawing was deleted.</div>'; return; }
    const hid = new Set(inst.dsheets || []);
    const part = inst.dgroup ? (dw.groups || []).find((g) => g.id === inst.dgroup) : null;
    el.innerHTML = `<div class="kv"><span class="k">Type</span><span class="v">Drawing</span><span class="k">Name</span><span class="v">${esc(dw.name)}</span>${inst.dgroup ? `<span class="k">Shows</span><span class="v">${part ? `Part: ${esc(part.name)}` : 'A part that was ungrouped or erased'}</span>` : ''}<span class="k">Scale</span><span class="v">1:1 (prints at ${esc(scaleLabelOf(dw.scale))})</span>
      <span class="k">Fade</span><input type="range" id="di-fade" min="0" max="0.9" step="0.05" value="${inst.fade || 0}">
      <span class="k">Style</span><div class="seg" role="group" aria-label="Drawing style"><button data-dstyle="line" class="${inst.dstyle !== 'marker' ? 'on' : ''}">Line work</button><button data-dstyle="marker" class="${inst.dstyle === 'marker' ? 'on' : ''}">Marker plan</button></div></div>
      ${dw.ents.some((e) => e.t === 'plant') ? `<label class="check"><input type="checkbox" id="di-p3d" ${inst.plants3d !== false ? 'checked' : ''}> 3D plants</label>` : ''}
      ${this.shadowRows(inst)}
      <div class="matgroup">Sheets shown here</div>
      ${[...dw.sheets].reverse().map((sh) => `<label class="check"><input type="checkbox" data-dsheet="${sh.id}" ${hid.has(sh.id) || sh.hidden ? '' : 'checked'} ${sh.hidden ? 'disabled' : ''}> ${esc(sh.name)}${sh.hidden ? ' (hidden in the drawing)' : ''}</label>`).join('')}
      <label class="check"><input type="checkbox" id="di-anno" ${app.view.opts.drawAnno ? 'checked' : ''}> Show text, dimensions and hatching</label>
      <div class="row"><button class="btn" id="di-here">Edit items here</button><button class="btn" id="di-edit">Open in Drawings</button></div>${inst.dgroup ? '<div class="row"><button class="btn" id="di-whole">Show whole drawing</button></div>' : ''}<div class="row"><button class="btn primary" id="di-imprint">Imprint into model</button></div>
      <div class="empty">Imprint copies the visible lines into the model as edges. Closed shapes become faces you can push/pull.</div>`;
    $('di-fade').oninput = (e) => { if (!this._fadeEdit) { app.begin('Fade drawing'); this._fadeEdit = true; } inst.fade = +e.target.value; app.changed(null, true); };
    $('di-fade').onchange = () => { this._fadeEdit = false; this.autosave(); };
    el.querySelectorAll('[data-dstyle]').forEach((b) => b.onclick = () => { app.begin('Drawing style'); inst.dstyle = b.dataset.dstyle === 'marker' ? 'marker' : undefined; app.changed(null); if (inst.dstyle) this.toast('Marker plan: rendered from the drawing’s hatches and plants. Tune it in Drawings → Presentation.', 4000); });
    const p3 = $('di-p3d'); if (p3) p3.onchange = () => { app.begin('3D plants'); inst.plants3d = p3.checked ? undefined : false; app.changed(null); };
    this.bindShadowRows(el, inst);
    el.querySelectorAll('[data-dsheet]').forEach((c) => c.onchange = () => { app.begin('Drawing sheets'); const set = new Set(inst.dsheets || []); if (c.checked) set.delete(c.dataset.dsheet); else set.add(c.dataset.dsheet); inst.dsheets = [...set]; app.changed(null); });
    $('di-anno').onchange = (e) => { app.view.opts.drawAnno = e.target.checked; app.view.rebuild(); };
    $('di-edit').onclick = () => { this.setMode('drawings', dw.id); if (part) app.drawings.selectPart(part.id); };
    $('di-here').onclick = () => app.enterDrawing(inst.id);
    $('di-imprint').onclick = () => app.imprint(inst.id);
    const wh = $('di-whole'); if (wh) wh.onclick = () => { app.begin('Show whole drawing'); delete inst.dgroup; app.changed(null); this.renderEntity(); };
  }

  swatchStyle(m) {
    if (!m) return 'background:#f3f2ee';
    if (m.img) return `background-image:url(${m.img})`;
    if (m.gen) { if (!this._thumbs) this._thumbs = new Map(); if (!this._thumbs.has(m.id)) { const c = textureCanvas(m); const t = document.createElement('canvas'); t.width = t.height = 64; t.getContext('2d').drawImage(c, 0, 0, 64, 64); this._thumbs.set(m.id, t.toDataURL()); } return `background-image:url(${this._thumbs.get(m.id)})`; }
    return `background:${m.color}`;
  }
  renderMaterials() {
    const app = this.app; const el = $('materials');
    const mats = [...app.model.materials.values()];
    const groups = {}; for (const m of mats) (groups[m.group || 'Colors'] ||= []).push(m);
    const cur = app.model.materials.get(app.paintMat);
    let h = `<div class="row"><button class="sw ${app.paintMat == null ? 'on' : ''}" style="width:28px;background:linear-gradient(135deg,#f3f2ee 50%,#a9b4c8 50%)" data-mat="" data-name="Default (unpainted)"></button><span class="empty" style="flex:1">${cur ? esc(cur.name) : 'Default'} — click a face with the Paint Bucket</span></div>`;
    for (const [g, list] of Object.entries(groups)) {
      h += `<div class="matgroup">${esc(g)}</div><div class="swatches">${list.map((m) => `<button class="sw ${app.paintMat === m.id ? 'on' : ''}" style="${this.swatchStyle(m)}" data-mat="${esc(m.id)}" data-name="${esc(m.name)}" aria-label="${esc(m.name)}"></button>`).join('')}</div>`;
    }
    h += `<div class="matgroup">Colors</div><div class="swatches">${COLOR_SWATCHES.map((c) => `<button class="sw" style="background:${c}" data-color="${c}" data-name="${c}" aria-label="Color ${c}"></button>`).join('')}</div>
      <div class="row"><input type="color" id="mat-color" value="#8fa7b8" aria-label="Pick a color"><button class="btn" id="mat-addcolor">Add color</button><button class="btn" id="mat-tex">Add image texture…</button></div>`;
    if (cur && (cur.gen || cur.img)) h += `<div class="kv"><span class="k">Texture size</span><input type="text" id="mat-size" value="${esc(formatLength(cur.size[0]))}" aria-label="Texture width"></div>`;
    if (cur && !cur.gen && !cur.img) h += `<div class="kv"><span class="k">Color</span><input type="color" id="mat-edit" value="${cur.color}"></div>`;
    if (cur) { const tr = Math.round((1 - (cur.opacity ?? 1)) * 100); h += `<div class="kv"><span class="k">Transparency</span><div class="row" style="flex-wrap:nowrap;gap:8px"><input type="range" id="mat-op" min="0" max="95" step="1" value="${tr}" style="flex:1" aria-label="Transparency"><span class="empty" id="mat-op-v" style="min-width:34px;text-align:right">${tr}%</span></div></div>`; }
    el.innerHTML = h;
    el.querySelectorAll('[data-mat]').forEach((b) => b.onclick = () => app.setPaint(b.dataset.mat || null));
    el.querySelectorAll('[data-color]').forEach((b) => b.onclick = () => { const id = this.addColor(b.dataset.color); app.setPaint(id); });
    $('mat-addcolor').onclick = () => app.setPaint(this.addColor($('mat-color').value));
    $('mat-tex').onclick = () => { $('file-tex').value = ''; $('file-tex').click(); };
    const sz = $('mat-size'); if (sz) { sz.onkeydown = (e) => e.stopPropagation(); sz.onchange = () => { const v = parseLength(sz.value); if (!v || v <= 0) { this.toast('Enter a length like 24" or 4\'.'); return; } const k = cur.size[1] / cur.size[0]; app.begin('Texture size'); cur.size = [v, v * k]; cur.edited = true; app.view.invalidateMaterial(cur.id); app.changed(null); }; }
    const me = $('mat-edit'); if (me) me.onchange = () => { app.begin('Edit material'); cur.color = me.value; cur.edited = true; app.view.invalidateMaterial(cur.id); this._thumbs?.delete(cur.id); app.changed(null); };
    // transparency: live while dragging (one undo step per drag), saved when let go
    const mo = $('mat-op');
    if (mo) {
      let started = false;
      mo.addEventListener('keydown', (e) => e.stopPropagation());
      mo.oninput = () => { if (!started) { started = true; app.begin('Material transparency'); } const op = 1 - +mo.value / 100; cur.opacity = op >= 0.999 ? undefined : op; if (cur.opacity === undefined) delete cur.opacity; cur.edited = true; $('mat-op-v').textContent = `${mo.value}%`; app.view.setMaterialOpacity(cur.id, cur.opacity ?? 1); };
      mo.onchange = () => { started = false; app.view.invalidateMaterial(cur.id); this._thumbs?.delete(cur.id); app.changed(null); };
    }
  }
  addColor(c) {
    const app = this.app;
    for (const m of app.model.materials.values()) if (!m.gen && !m.img && m.color.toLowerCase() === c.toLowerCase() && m.group === 'Colors') return m.id;
    app.begin('New color'); const id = app.model.addMaterial({ name: `Color ${c}`, color: c, group: 'Colors' }); app.changed(null); return id;
  }

  renderStyles() {
    const v = this.app.view; const el = $('styles');
    if (this._stylesVer === v.styleVer && el.childElementCount) return;
    this._stylesVer = v.styleVer;
    const pv = { shaded: 'linear-gradient(160deg,#9fbfd9,#e8eee9 60%,#cfcab9 60%)', mono: 'linear-gradient(160deg,#c9d3db,#eeeeea 60%,#d6d4cc 60%)', sketch: 'repeating-linear-gradient(45deg,#f4f0e6 0 5px,#d9d2c2 5px 6px)', pencil: 'repeating-linear-gradient(-45deg,#f4f0e6 0 4px,#bdb6a8 4px 5px)', hidden: '#ffffff', xray: 'linear-gradient(160deg,rgba(159,191,217,.6),rgba(232,238,233,.6))' };
    const o = v.opts;
    const time = (t) => `${Math.floor(t) % 12 || 12}:${String(Math.round((t % 1) * 60)).padStart(2, '0')} ${t >= 12 ? 'PM' : 'AM'}`;
    el.innerHTML = `<div class="styles">${Object.entries(STYLES).map(([k, s]) => `<button class="style-card ${v.style === k ? 'on' : ''}" data-style="${k}"><i class="pv" style="background:${pv[k]}"></i><span>${s.label}</span></button>`).join('')}</div>
      <label class="check"><input type="checkbox" data-opt="textures" ${o.textures ? 'checked' : ''}> Show textures</label>
      <label class="check"><input type="checkbox" data-opt="profiles" ${o.profiles ? 'checked' : ''}> Profile lines</label>
      <label class="check"><input type="checkbox" data-opt="extensions" ${o.extensions ? 'checked' : ''}> Line extensions (sketch styles)</label>
      <label class="check"><input type="checkbox" data-opt="jitter" ${o.jitter ? 'checked' : ''}> Wobbly strokes (sketch styles)</label>
      <label class="check"><input type="checkbox" data-opt="hatch" ${o.hatch ? 'checked' : ''}> Shade hatching (sketch styles)</label>
      <label class="check"><input type="checkbox" data-opt="ground" ${o.ground ? 'checked' : ''}> Ground</label>
      <label class="check"><input type="checkbox" data-opt="axes" ${o.axes ? 'checked' : ''}> Axes</label>
      <div class="kv"><span class="k">Edge weight</span><input type="range" id="st-ew" min="0.5" max="2.5" step="0.1" value="${o.edgeWidth}"></div>
      <label class="check"><input type="checkbox" id="st-shadow" ${v.shadows ? 'checked' : ''}> Shadows</label>
      <div class="kv"><span class="k">Time</span><input type="range" id="st-time" min="5" max="20" step="0.25" value="${v.sunTime}" aria-label="Time of day"><span class="k">Month</span><input type="range" id="st-month" min="1" max="12" step="1" value="${v.sunMonth}" aria-label="Month"><span class="k"></span><span class="v" id="st-sun">${time(v.sunTime)}, ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][v.sunMonth - 1]}</span></div>`;
    el.querySelectorAll('[data-style]').forEach((b) => b.onclick = () => { v.style = b.dataset.style; v.styleVer = (v.styleVer || 0) + 1; v.applyStyle(); this.renderStyles(); });
    el.querySelectorAll('[data-opt]').forEach((c) => c.onchange = () => { o[c.dataset.opt] = c.checked; v.applyStyle(); });
    $('st-ew').oninput = (e) => { o.edgeWidth = +e.target.value; v.invalidate(true); };
    $('st-shadow').onchange = (e) => { v.shadows = e.target.checked; v.applyStyle(); };
    const sun = () => { $('st-sun').textContent = `${time(v.sunTime)}, ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][v.sunMonth - 1]}`; v.updateSun(); v.renderer.shadowMap.needsUpdate = true; };
    $('st-time').oninput = (e) => { v.sunTime = +e.target.value; sun(); };
    $('st-month').oninput = (e) => { v.sunMonth = +e.target.value; sun(); };
  }

  renderComponents() {
    const app = this.app; const el = $('components'); if (!el) return;
    const comps = [...app.model.defs.values()].filter((d) => d.kind === 'component');
    if (!comps.length) { el.innerHTML = '<div class="empty">No components yet. Select geometry and press Shift+G to make one; its copies stay linked.</div>'; return; }
    el.innerHTML = `<div class="list">${comps.map((d) => `<div class="li" data-def="${d.id}" title="Click to place a copy">${ICONS.pushpull.replace('<svg', '<svg class="ic"')}<span class="nm">${esc(d.name)}</span><span class="ct">${app.model.instCount(d.id)}</span></div>`).join('')}</div><div class="empty">Click a component to place another copy.</div>`;
    el.querySelectorAll('[data-def]').forEach((r) => r.onclick = () => { app.setTool('place'); app.tools.place.start(r.dataset.def); });
  }

  renderOutliner() {
    const app = this.app; const el = $('outliner');
    const rows = [];
    const walk = (def, path, depth) => {
      for (const inst of def.insts) {
        const d = app.model.def(inst.def); const p = [...path, inst.id];
        rows.push({ inst, d, p, depth });
        if (d.insts.length && depth < 6) walk(d, p, depth + 1);
      }
    };
    walk(app.model.root, [], 0);
    if (!rows.length) { el.innerHTML = '<div class="empty">Groups and components appear here.</div>'; return; }
    const ctxKey = app.ctxPath.join('/');
    el.innerHTML = `<div class="list">${rows.slice(0, 400).map((r) => {
      const parentKey = r.p.slice(0, -1).join('/'); const on = parentKey === ctxKey && app.sel.insts.has(r.inst.id);
      return `<div class="li ${on ? 'on' : ''}" data-path="${r.p.join('/')}" style="padding-left:${6 + r.depth * 14}px">${(r.d.kind === 'component' ? ICONS.pushpull : ICONS.rect).replace('<svg', '<svg class="ic"')}<span class="nm">${esc(r.d.name)}</span><button data-hide title="${r.inst.hidden ? 'Show' : 'Hide'}" aria-label="${r.inst.hidden ? 'Show' : 'Hide'}">${r.inst.hidden ? '◌' : '●'}</button></div>`;
    }).join('')}</div>`;
    el.querySelectorAll('[data-path]').forEach((row) => {
      row.onclick = (e) => {
        const p = row.dataset.path.split('/');
        if (e.target.closest('[data-hide]')) { const r = app.model.resolve(p); const inst = r.insts[r.insts.length - 1]; app.begin(inst.hidden ? 'Unhide' : 'Hide'); inst.hidden = !inst.hidden; app.changed(null); return; }
        app.ctxPath = p.slice(0, -1); app.clearSel(false); app.sel.insts.add(p[p.length - 1]); app.view.rebuild(); this.refresh();
      };
    });
  }

  renderScenes() {
    const app = this.app; const el = $('scenes'); const sc = app.model.scenes;
    el.innerHTML = `${sc.length ? `<div class="list">${sc.map((s, i) => `<div class="li" data-scene="${i}"><span class="nm">${esc(s.name)}</span><button data-up="${i}" title="Update to current view" aria-label="Update scene">↻</button><button data-del="${i}" title="Delete scene" aria-label="Delete scene">✕</button></div>`).join('')}</div>` : '<div class="empty">Save camera views and styles to come back to, e.g. for client renderings.</div>'}<div class="row"><button class="btn" id="sc-add">Add scene</button></div>`;
    $('sc-add').onclick = () => { app.begin('Add scene'); sc.push({ id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: `Scene ${sc.length + 1}`, cam: app.view.getPose(), style: app.view.style, shadows: app.view.shadows, sunTime: app.view.sunTime, sunMonth: app.view.sunMonth, section: app.model.activeSection || null }); app.changed(null); };
    el.querySelectorAll('[data-scene]').forEach((r) => r.onclick = (e) => {
      const i = +r.dataset.scene;
      if (e.detail === 2 && e.target.closest('.nm')) { this.renameScene(i); return; }
      if (e.target.closest('[data-del]')) { app.begin('Delete scene'); sc.splice(i, 1); app.changed(null); return; }
      if (e.target.closest('[data-up]')) { app.begin('Update scene'); Object.assign(sc[i], { cam: app.view.getPose(), style: app.view.style, shadows: app.view.shadows, sunTime: app.view.sunTime, sunMonth: app.view.sunMonth, section: app.model.activeSection || null }); app.changed(null); this.toast(`Updated ${sc[i].name}`); return; }
      const s = sc[i]; const v = app.view;
      if (s.style !== v.style || s.shadows !== v.shadows || s.sunTime !== v.sunTime) { v.style = s.style; v.shadows = !!s.shadows; v.sunTime = s.sunTime ?? v.sunTime; v.sunMonth = s.sunMonth ?? v.sunMonth; v.styleVer = (v.styleVer || 0) + 1; v.applyStyle(); this.renderStyles(); }
      if ((s.section || null) !== (app.model.activeSection || null)) { app.model.activeSection = s.section || null; v.updateSection(); this.renderSections(); }
      v.setPose(s.cam);
    });
  }

  renderSections() {
    const app = this.app; const el = $('sections'); if (!el) return; const m = app.model; const list = m.sections || [];
    const act = list.find((x) => x.id === m.activeSection);
    el.innerHTML = `${list.length ? `<div class="list">${list.map((x) => `<div class="li ${x.id === m.activeSection ? 'on' : ''}" data-sec="${x.id}" title="Click to cut with this plane; click again to turn cutting off"><span class="nm">${esc(x.name)}</span><button data-sflip="${x.id}" title="Flip direction" aria-label="Flip">⇄</button><button data-sdel="${x.id}" title="Delete" aria-label="Delete section">✕</button></div>`).join('')}</div>` : '<div class="empty">Cut through the model to see inside it and make section drawings. Use the Section Plane tool and click a face.</div>'}
      ${act ? `<div class="kv"><span class="k">Depth</span><input type="text" id="sec-depth" value="${esc(formatLength(act.depth || 0))}"></div><div class="row"><button class="btn" data-snudge="-1">◀ 1′</button><button class="btn" data-snudge="1">1′ ▶</button><button class="btn primary" id="sec-draw">${m.drawings?.some((d) => d.source?.section === act.id) ? 'Update section drawing' : 'Make section drawing'}</button></div>` : ''}
      <div class="row"><button class="btn" id="sec-tool">Section Plane tool</button></div>
      <label class="check"><input type="checkbox" id="sec-show" ${m.showSectionPlanes !== false ? 'checked' : ''}> Show section planes</label>
      <label class="check"><input type="checkbox" id="sec-fill" ${app.view.showCutFill !== false ? 'checked' : ''}> Fill cut areas</label>`;
    el.querySelectorAll('[data-sec]').forEach((r) => r.onclick = (e) => {
      const id = r.dataset.sec; const sec = list.find((x) => x.id === id);
      if (e.target.closest('[data-sdel]')) { app.begin('Delete section'); m.sections = list.filter((x) => x.id !== id); if (m.activeSection === id) m.activeSection = null; app.changed(null); return; }
      if (e.target.closest('[data-sflip]')) { app.begin('Flip section'); const n = new THREE.Vector3().fromArray(sec.n); const p = new THREE.Vector3().fromArray(sec.p0).addScaledVector(n, -(sec.depth || 0)); sec.n = n.negate().toArray(); sec.p0 = p.toArray(); sec.depth = 0; app.changed(null); return; }
      if (e.detail === 2) { this.renameSection(sec); return; }
      app.begin(m.activeSection === id ? 'Section off' : 'Activate section'); m.activeSection = m.activeSection === id ? null : id; app.changed(null);
    });
    const dep = $('sec-depth'); if (dep) { dep.onkeydown = (e) => e.stopPropagation(); dep.onchange = () => { const v = parseLength(dep.value); if (v == null) { this.toast('Type a distance like 3\' or 18".'); return; } app.begin('Section depth'); act.depth = v; app.changed(null); }; }
    el.querySelectorAll('[data-snudge]').forEach((b) => b.onclick = () => { app.begin('Move section'); act.depth = (act.depth || 0) + 12 * +b.dataset.snudge; app.changed(null); });
    $('sec-draw')?.addEventListener('click', () => this.sectionDrawing(act));
    $('sec-tool').onclick = () => app.setTool('section');
    $('sec-show').onchange = (e) => { m.showSectionPlanes = e.target.checked; app.view.updateSection(); this.autosave(); };
    $('sec-fill').onchange = (e) => { app.view.showCutFill = e.target.checked; app.view.updateSection(); };
  }
  renameSection(sec) {
    this.modal(`<h2>Rename section</h2><input type="text" id="sn-in" value="${esc(sec.name)}"><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Rename</button></div>`, (m, close) => {
      const inp = m.querySelector('#sn-in'); inp.focus(); inp.select();
      const go = () => { const v = inp.value.trim(); if (v) { this.app.begin('Rename section'); sec.name = v; const dw = this.app.model.drawings.find((d) => d.source?.section === sec.id); if (dw) dw.name = v; this.app.changed(null); } close(); };
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') close(); };
      m.querySelector('[data-x]').onclick = close; m.querySelector('[data-ok]').onclick = go;
    });
  }
  viewToDrawing() {
    const app = this.app; const dws = app.model.drawings || []; const f = viewFrame(app.view.camera); const guess = guessViewName(f); const persp = !app.view.isOrtho;
    this.modal(`<h2>Send this view to Drawings</h2>
      <p>Plumb traces the visible edges of the model as seen in this view (hidden lines removed) and puts them on a locked sheet of trace, ready to draw over.${persp ? ' Perspective views come in as a parallel projection along the same direction; switch to Parallel for a matching look.' : ''}</p>
      <div class="seg" role="group" aria-label="What to send" style="width:fit-content"><button data-vdm="lines" class="on">Geometry only</button><button data-vdm="image">Screenshot</button></div>
      <div class="kv"><span class="k">Drawing</span><select id="vd-dw"><option value="">New drawing</option>${dws.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select>
      <span class="k">Sheet name</span><input type="text" id="vd-name" value="${esc(guess)}"></div>
      <label class="check" id="vd-wrow"><input type="checkbox" id="vd-w" checked> Heavier pen for outlines and silhouettes</label>
      <div class="empty" id="vd-help">Geometry only: visible edges as editable line work, hidden lines removed. Screenshot: the view as rendered (style, textures, shadows) placed as an image${persp ? '' : ' at true scale'}.</div>
      <div class="empty">Plans keep model coordinates, so they line up with your site plan. Other views are placed beside what's already in the drawing. Use “Refresh views” in Drawings after changing the model.</div>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Send to Drawings</button></div>`, (m, close) => {
      m.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
      m.querySelector('[data-x]').onclick = close; let mode = 'lines';
      m.querySelectorAll('[data-vdm]').forEach((b) => b.onclick = () => { mode = b.dataset.vdm; m.querySelectorAll('[data-vdm]').forEach((x) => x.classList.toggle('on', x === b)); m.querySelector('#vd-wrow').hidden = mode === 'image'; });
      m.querySelector('[data-ok]').onclick = () => {
        const o = { mode, drawingId: m.querySelector('#vd-dw').value || null, name: m.querySelector('#vd-name').value.trim() || guess, weights: m.querySelector('#vd-w').checked };
        o.drawingName = o.name; close();
        app.begin('View to drawing');
        try {
          const r = makeViewDrawing(app, o); app.changed(null);
          this.toast(r.image ? `${r.name}: screenshot placed in “${r.dw.name}”${persp ? ' (perspective, so not to scale)' : ' at true scale'}. Draw over it on the sheet above.` : `${r.name}: ${r.count} lines sent to “${r.dw.name}”. The view sheet is locked; draw on the sheet above it.`, 5000);
          this.setMode('drawings', r.dw.id);
        } catch (err) { console.error(err); app.model.dropCheckpoint(); this.toast('Couldn’t trace the view: ' + err.message, 6000); }
      };
    });
  }
  sectionDrawing(sec) {
    const app = this.app; app.begin('Section drawing');
    try {
      const r = makeSectionDrawing(app, sec);
      app.changed(null);
      this.toast(r.fresh ? `${r.dw.name} drawing made: ${r.counts.regions} cut areas, ${r.counts.beyond} lines beyond. Opening it in Drawings.` : `${r.dw.name} drawing updated. Your Notes sheet was kept.`, 5000);
      if (r.fresh) this.setMode('drawings', r.dw.id); else this.renderSections();
    } catch (err) { console.error(err); app.model.dropCheckpoint(); this.toast('Couldn’t make the section drawing: ' + err.message, 6000); }
  }

  renameScene(i) {
    const sc = this.app.model.scenes[i]; if (!sc) return;
    this.modal(`<h2>Rename scene</h2><input type="text" id="sc-name" value="${esc(sc.name)}"><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Rename</button></div>`, (m, close) => {
      const inp = m.querySelector('#sc-name'); inp.focus(); inp.select();
      const go = () => { const v = inp.value.trim(); if (v) { this.app.begin('Rename scene'); sc.name = v; this.app.changed(null); } close(); };
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') close(); };
      m.querySelector('[data-x]').onclick = close; m.querySelector('[data-ok]').onclick = go;
    });
  }

  renderModelInfo() {
    const app = this.app; const el = $('modelinfo'); const st = app.model.settings;
    if (el.childElementCount && this._miKey === st.units + st.precision + app.nav + st.name) return;
    this._miKey = st.units + st.precision + app.nav + st.name;
    el.innerHTML = `<div class="kv"><span class="k">Model name</span><input type="text" id="mi-name" value="${esc(st.name || 'Untitled')}">
      <span class="k">Units</span><select id="mi-units">${Object.entries(UNIT_FORMATS).map(([k, u]) => `<option value="${k}" ${st.units === k ? 'selected' : ''}>${u.label}</option>`).join('')}</select>
      <span class="k">Precision</span><select id="mi-prec">${[2, 4, 8, 16, 32, 64].map((p) => `<option value="${p}" ${+st.precision === p ? 'selected' : ''}>1/${p}″</option>`).join('')}</select>
      <span class="k">Scroll wheel</span><div class="seg"><button data-nav="mouse" class="${app.nav === 'mouse' ? 'on' : ''}">Zooms</button><button data-nav="trackpad" class="${app.nav === 'trackpad' ? 'on' : ''}">Orbits</button></div></div>
      <div class="empty">“Orbits” suits a trackpad: two-finger drag orbits, Shift pans, pinch zooms.</div>`;
    const nm = $('mi-name'); nm.onkeydown = (e) => e.stopPropagation(); nm.onchange = () => { st.name = nm.value.trim() || 'Untitled'; this.refresh(); this.autosave(); };
    $('mi-units').onchange = (e) => { st.units = units.format = e.target.value; this.refresh(); this.app.view.invalidate(true); this.autosave(); };
    $('mi-prec').onchange = (e) => { st.precision = units.precision = +e.target.value; this.refresh(); this.app.view.invalidate(true); this.autosave(); };
    el.querySelectorAll('[data-nav]').forEach((b) => b.onclick = () => { app.nav = b.dataset.nav; try { localStorage.setItem('plumb-nav', app.nav); } catch (e) { /* ignore */ } this.renderModelInfo(); });
  }
}

// Drafting settings: object snap modes, object snap tracking and polar tracking (AutoCAD's DSETTINGS, on one card).
const KEY = 'plumb-dsettings';

export const SNAPS = [
  ['end', 'Endpoint'], ['mid', 'Midpoint'], ['cen', 'Center'], ['gcen', 'Geometric center'], ['quad', 'Quadrant'], ['int', 'Intersection'],
  ['ext', 'Extension'], ['ins', 'Insertion'], ['perp', 'Perpendicular'], ['tan', 'Tangent'], ['near', 'Nearest'], ['par', 'Parallel'],
];
export const SNAP_NAME = Object.fromEntries(SNAPS);
export const INCREMENTS = [90, 45, 30, 22.5, 18, 15, 10, 5];

export const DS_DEFAULTS = {
  osnap: true, otrack: true, polar: true, ortho: false,
  snaps: { end: true, mid: true, cen: true, gcen: false, quad: true, int: true, ext: true, ins: true, perp: true, tan: false, near: true, par: false },
  inc: 15, useExtra: false, extra: [], trackAll: true, relative: false, v: 2,
};

export function loadDS() {
  let o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { o = {}; }
  // settings saved before tracking used polar angles by default pick that up once
  if (!o.v) { o.trackAll = true; o.otrack = true; o.v = 2; }
  return { ...DS_DEFAULTS, ...o, snaps: { ...DS_DEFAULTS.snaps, ...(o.snaps || {}) }, extra: Array.isArray(o.extra) ? o.extra : [] };
}
export function saveDS(ds) { try { localStorage.setItem(KEY, JSON.stringify(ds)); } catch { /* private window */ } }

// the polar angles in degrees (absolute), given the last segment's angle for "relative" measuring
export function polarAngles(ds, lastDeg = null) {
  const out = []; const inc = Math.max(1, +ds.inc || 15); const off = ds.relative && lastDeg != null ? lastDeg : 0;
  for (let a = 0; a < 360 - 1e-6; a += inc) out.push({ deg: (((a + off) % 360) + 360) % 360, rel: ds.relative && lastDeg != null ? a : null });
  if (ds.useExtra) for (const x of ds.extra) if (isFinite(+x)) out.push({ deg: ((+x % 360) + 360) % 360, extra: true });
  return out;
}

// the snap marker shapes, shared by the canvas and the settings card
export function markerPath(g, kind, x, y, r) {
  switch (kind) {
    case 'end': g.rect(x - r, y - r, 2 * r, 2 * r); break;
    case 'mid': g.moveTo(x, y - r); g.lineTo(x + r, y + r); g.lineTo(x - r, y + r); g.closePath(); break;
    case 'cen': g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); break;
    case 'gcen': g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); g.moveTo(x - r * 0.6, y - r * 0.6); g.lineTo(x + r * 0.6, y + r * 0.6); g.moveTo(x + r * 0.6, y - r * 0.6); g.lineTo(x - r * 0.6, y + r * 0.6); break;
    case 'quad': g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); break;
    case 'int': g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); break;
    case 'ext': for (const dx of [-r, 0, r]) { g.moveTo(x + dx + 1.2, y); g.arc(x + dx, y, 1.2, 0, Math.PI * 2); } break;
    case 'ins': g.moveTo(x - r, y - r); g.lineTo(x, y - r); g.lineTo(x, y); g.lineTo(x + r, y); g.lineTo(x + r, y + r); g.lineTo(x, y + r); g.lineTo(x, y); g.lineTo(x - r, y); g.closePath(); break;
    case 'perp': g.moveTo(x - r, y - r); g.lineTo(x - r, y + r); g.lineTo(x + r, y + r); g.moveTo(x - r, y); g.lineTo(x, y); g.lineTo(x, y + r); break;
    case 'tan': g.moveTo(x + r * 0.7, y + r * 0.15); g.arc(x, y + r * 0.15, r * 0.7, 0, Math.PI * 2); g.moveTo(x - r, y - r * 0.55); g.lineTo(x + r, y - r * 0.55); break;
    case 'near': g.moveTo(x - r, y - r); g.lineTo(x + r, y - r); g.lineTo(x - r, y + r); g.lineTo(x + r, y + r); g.closePath(); break;
    case 'par': g.moveTo(x - r, y + r * 0.6); g.lineTo(x - r * 0.1, y - r); g.moveTo(x + r * 0.1, y + r); g.lineTo(x + r, y - r * 0.6); break;
  }
}
// the same shapes as small SVGs for the card
const svgPath = (kind) => {
  const ops = []; const g = { moveTo: (x, y) => ops.push(`M${x} ${y}`), lineTo: (x, y) => ops.push(`L${x} ${y}`), closePath: () => ops.push('Z'), rect: (x, y, w, h) => ops.push(`M${x} ${y}h${w}v${h}h${-w}Z`), arc: (cx, cy, r) => ops.push(`M${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}`) };
  markerPath(g, kind, 8, 8, 5.5); return ops.join('');
};
export const snapIcon = (kind) => `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="${svgPath(kind)}" fill="none" stroke="#d98a00" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// the card: changes apply on OK
export function draftingDialog(ui, ed, focus = 'snap') {
  const d = JSON.parse(JSON.stringify(ed.ds)); d.osnap = ed.osnap; d.polar = ed.polar; d.otrack = ed.otrack;
  ui.modal(`<h2>Drafting settings</h2>
    <div class="ds-grid">
      <section class="ds-col" id="ds-snap">
        <label class="check ds-main"><input type="checkbox" id="ds-osnap" ${d.osnap ? 'checked' : ''}> Object snap on <kbd>F3</kbd></label>
        <label class="check ds-main"><input type="checkbox" id="ds-otrack" ${d.otrack ? 'checked' : ''}> Object snap tracking on <kbd>F11</kbd></label>
        <div class="matgroup">Object snap modes</div>
        <div class="ds-snaps">${SNAPS.map(([k, n]) => `<label class="check ds-snap"><input type="checkbox" data-snap="${k}" ${d.snaps[k] ? 'checked' : ''}>${snapIcon(k)}<span>${n}</span></label>`).join('')}</div>
        <div class="row"><button class="btn" id="ds-all">Select all</button><button class="btn" id="ds-none">Clear all</button></div>
        <div class="empty">While a command asks for a point, pause over a snap point until a small green + appears, then move away: dashed tracking lines run from it along the polar angles, perpendicular to the line it’s on (with Perpendicular on) and along the line’s extension (from an end, with Extension on). Where two tracking lines cross, the cursor snaps. Pause on the + again to drop it.</div>
      </section>
      <section class="ds-col" id="ds-polar">
        <label class="check ds-main"><input type="checkbox" id="ds-polaron" ${d.polar ? 'checked' : ''}> Polar tracking on <kbd>F10</kbd></label>
        <div class="matgroup">Polar angle settings</div>
        <div class="kv"><span class="k">Increment angle</span><span class="row" style="flex-wrap:nowrap"><input type="number" id="ds-inc" list="ds-incs" min="1" max="180" step="any" value="${d.inc}" style="width:90px"><datalist id="ds-incs">${INCREMENTS.map((a) => `<option value="${a}">`).join('')}</datalist><span class="empty">°</span></span></div>
        <div class="ds-incs">${INCREMENTS.map((a) => `<button class="chip ${+d.inc === a ? 'on' : ''}" data-inc="${a}">${a}°</button>`).join('')}</div>
        <label class="check"><input type="checkbox" id="ds-useextra" ${d.useExtra ? 'checked' : ''}> Additional angles</label>
        <div class="ds-extra"><div class="list" id="ds-extralist"></div><div class="col"><button class="btn" id="ds-addextra">New</button><button class="btn" id="ds-delextra">Delete</button></div></div>
        <div class="matgroup">Object snap tracking</div>
        <label class="check"><input type="radio" name="ds-track" value="ortho" ${d.trackAll ? '' : 'checked'}> Track orthogonally only</label>
        <label class="check"><input type="radio" name="ds-track" value="all" ${d.trackAll ? 'checked' : ''}> Track using all polar angles</label>
        <div class="matgroup">Polar angle measurement</div>
        <label class="check"><input type="radio" name="ds-meas" value="abs" ${d.relative ? '' : 'checked'}> Absolute</label>
        <label class="check"><input type="radio" name="ds-meas" value="rel" ${d.relative ? 'checked' : ''}> Relative to last segment</label>
      </section>
    </div>
    <div class="row" style="justify-content:space-between"><button class="btn" id="ds-reset">Defaults</button><span class="row"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>OK</button></span></div>`, (m, close) => {
    m.classList.add('wide');
    m.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && i.type !== 'text') m.querySelector('[data-ok]').click(); }));
    let pickExtra = -1;
    const drawExtra = () => {
      const L = m.querySelector('#ds-extralist');
      L.innerHTML = d.extra.length ? d.extra.map((a, i) => `<div class="li ${i === pickExtra ? 'on' : ''}" data-ex="${i}"><input type="number" step="any" value="${esc(a)}" data-exv="${i}" aria-label="Angle"> °</div>`).join('') : '<div class="empty">None yet</div>';
      L.querySelectorAll('[data-ex]').forEach((r) => r.onclick = () => { pickExtra = +r.dataset.ex; L.querySelectorAll('[data-ex]').forEach((x) => x.classList.toggle('on', x === r)); });
      L.querySelectorAll('[data-exv]').forEach((i) => { i.addEventListener('keydown', (e) => e.stopPropagation()); i.onchange = () => { d.extra[+i.dataset.exv] = +i.value || 0; }; });
    };
    drawExtra();
    m.querySelector('#ds-addextra').onclick = () => { d.extra.push(0); d.useExtra = true; m.querySelector('#ds-useextra').checked = true; pickExtra = d.extra.length - 1; drawExtra(); const i = m.querySelector(`[data-exv="${pickExtra}"]`); i?.focus(); i?.select(); };
    m.querySelector('#ds-delextra').onclick = () => { if (pickExtra < 0 && d.extra.length) pickExtra = d.extra.length - 1; if (pickExtra >= 0) { d.extra.splice(pickExtra, 1); pickExtra = -1; drawExtra(); } };
    const inc = m.querySelector('#ds-inc');
    m.querySelectorAll('[data-inc]').forEach((b) => b.onclick = () => { inc.value = b.dataset.inc; m.querySelectorAll('[data-inc]').forEach((x) => x.classList.toggle('on', x === b)); });
    inc.oninput = () => m.querySelectorAll('[data-inc]').forEach((x) => x.classList.toggle('on', +x.dataset.inc === +inc.value));
    m.querySelector('#ds-all').onclick = () => m.querySelectorAll('[data-snap]').forEach((c) => (c.checked = true));
    m.querySelector('#ds-none').onclick = () => m.querySelectorAll('[data-snap]').forEach((c) => (c.checked = false));
    m.querySelector('#ds-reset').onclick = () => {
      m.querySelectorAll('[data-snap]').forEach((c) => (c.checked = DS_DEFAULTS.snaps[c.dataset.snap])); inc.value = DS_DEFAULTS.inc; inc.oninput();
      m.querySelector('#ds-useextra').checked = false; d.extra = []; drawExtra();
      m.querySelector('[name="ds-track"][value="ortho"]').checked = true; m.querySelector('[name="ds-meas"][value="abs"]').checked = true;
    };
    m.querySelector('[data-x]').onclick = close;
    m.querySelector('[data-ok]').onclick = () => {
      for (const c of m.querySelectorAll('[data-snap]')) d.snaps[c.dataset.snap] = c.checked;
      const v = +inc.value; if (!(v > 0 && v <= 180)) { ui.toast('The increment angle needs to be between 0° and 180°.'); inc.focus(); return; }
      d.inc = v; d.useExtra = m.querySelector('#ds-useextra').checked; d.extra = d.extra.map(Number).filter((x) => isFinite(x));
      d.trackAll = m.querySelector('[name="ds-track"]:checked').value === 'all'; d.relative = m.querySelector('[name="ds-meas"]:checked').value === 'rel';
      d.osnap = m.querySelector('#ds-osnap').checked; d.otrack = m.querySelector('#ds-otrack').checked; d.polar = m.querySelector('#ds-polaron').checked;
      ed.applyDS(d); close();
    };
    setTimeout(() => m.querySelector(focus === 'polar' ? '#ds-inc' : '#ds-osnap')?.focus(), 0);
  });
}

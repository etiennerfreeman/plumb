// AutoCAD files (DWG via libredwg, DXF via dxf-json) -> a Plumb drawing.
// Layers become sheets, blocks become symbols, linear dimensions become live Plumb dimensions.
import * as G from '../drawings/geom.js';

const D2R = Math.PI / 180;
// AutoCAD text height is the capital height; Plumb sizes text by the em
export const EM = 1.38;
// DWG stores lineweights as an index into this table (hundredths of a mm); DXF stores the value
const LW = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211];
// drawing units -> inches ($INSUNITS)
export const UNIT_IN = { 1: 1, 2: 12, 21: 12.000024000048, 4: 1 / 25.4, 5: 1 / 2.54, 6: 39.37007874, 10: 36, 3: 63360 };
export const UNIT_NAMES = [[1, 'Inches'], [2, 'Feet'], [21, 'US survey feet'], [4, 'Millimeters'], [5, 'Centimeters'], [6, 'Meters']];

// ---------- AutoCAD color index ----------
const ACI0 = ['#000000', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ffffff', '#808080', '#c0c0c0'];
export function aci(i) {
  if (i == null || i < 0) return null; if (i < 10) return ACI0[i];
  if (i >= 250) { const v = Math.round(51 + (i - 250) * 40.8); return '#' + [v, v, v].map((x) => Math.min(255, x).toString(16).padStart(2, '0')).join(''); }
  const h = Math.floor((i - 10) / 10) * 15, k = (i - 10) % 10; const v = [1, 1, 0.8, 0.8, 0.6, 0.6, 0.5, 0.5, 0.3, 0.3][k]; const s = k % 2 ? 0.5 : 1;
  const f = (n) => { const kk = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(kk, 4 - kk, 1)); };
  return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
const rgbHex = (n) => '#' + (n & 0xffffff).toString(16).padStart(6, '0');

// ---------- normalize the two parsers' output ----------
export function normalize(raw, kind) {
  const H = {}; for (const [k, v] of Object.entries(raw.header || {})) H[k.replace(/^\$/, '')] = v;
  const dwg = kind === 'dwg';
  const lw = (v) => { if (v == null) return null; if (dwg) return v >= 0 && v < LW.length ? LW[v] / 100 : null; return v >= 0 ? v / 100 : null; };
  const layers = new Map();
  for (const l of raw.tables?.LAYER?.entries || []) {
    const ci = l.colorIndex ?? 7;
    layers.set(l.name, { name: l.name, color: l.color != null && dwg && l.color >= 0 ? null : null, aci: Math.abs(ci), off: !!l.off || ci < 0, frozen: !!l.frozen || !!((l.standardFlag || 0) & 1), lt: l.lineType || l.lineTypeName || '', lw: lw(l.lineweight), plot: l.plotFlag !== 0 && l.isPlotting !== false });
  }
  const blocks = new Map(); let msHandle = null; const layouts = [];
  if (dwg) {
    for (const b of raw.tables?.BLOCK_RECORD?.entries || []) {
      if (/^\*model_space$/i.test(b.name)) msHandle = b.handle;
      blocks.set(b.name, { name: b.name, base: b.basePoint || { x: 0, y: 0 }, ents: b.entities || [], xref: !!((b.flags || 0) & 4) });
    }
    for (const l of raw.objects?.LAYOUT || []) if (l.layoutName && l.layoutName !== 'Model') layouts.push(l.layoutName);
  } else {
    for (const b of Object.values(raw.blocks || {})) blocks.set(b.name, { name: b.name, base: b.position || b.basePoint || { x: 0, y: 0 }, ents: b.entities || [], xref: !!((b.type || 0) & 4) });
    for (const r of raw.tables?.BLOCK_RECORD?.entries || []) if (/^\*model_space$/i.test(r.name)) msHandle = r.handle;
    for (const l of raw.objects?.byName?.LAYOUT || []) if (l.layoutName && l.layoutName !== 'Model') layouts.push(l.layoutName);
  }
  let ents = raw.entities || [];
  const ms = ents.filter((e) => (msHandle && e.ownerBlockRecordSoftId ? e.ownerBlockRecordSoftId === msHandle : !e.inPaperSpace && !e.isInPaperSpace && !e.paperSpace));
  const dimstyles = new Map((raw.tables?.DIMSTYLE?.entries || []).map((d) => { const o = {}; for (const [k, v] of Object.entries(d)) o[k.replace(/^\$/, '')] = v; return [d.name, o]; }));
  return { H, dimstyles, layers, blocks, ents: ms, paperEnts: ents.length - ms.length, layouts, angDeg: !dwg, lw, kind };
}

// units: architectural/engineering formats work in inches whatever $INSUNITS says
export function guessUnits(N) {
  const lu = N.H.LUNITS, iu = N.H.INSUNITS;
  if (lu === 3 || lu === 4) return 1;
  if (iu && UNIT_IN[iu]) return iu;
  return N.H.MEASUREMENT === 1 ? 4 : 1;
}

// ---------- text ----------
const SPECIAL = (s) => s.replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoOkK]/g, '').replace(/%%(\d{3})/g, (_, n) => String.fromCharCode(+n)).replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
export function cleanMText(s) {
  if (!s) return '';
  s = String(s).replace(/\\\\/g, '\u0001').replace(/\\\{/g, '\u0002').replace(/\\\}/g, '\u0003');
  s = s.replace(/\\[Pp]/g, '\n').replace(/\\[Nn]/g, '\n').replace(/\\~/g, ' ');
  s = s.replace(/\\S([^;]*?)[\^#/]([^;]*?);/g, '$1/$2');
  s = s.replace(/\\[ACcFfHhQqTtWwpb][^;]*;/g, '').replace(/\\[LlOoKk]/g, '').replace(/[{}]/g, '');
  s = s.replace(/\u0001/g, '\\').replace(/\u0002/g, '{').replace(/\u0003/g, '}');
  return SPECIAL(s).replace(/[ \t]+\n/g, '\n').trim();
}
function wrap(text, width, h) {
  if (!(width > 0)) return text; const per = Math.max(4, Math.floor(width / (h * 0.62)));
  return text.split('\n').map((line) => { const out = []; let cur = ''; for (const w of line.split(' ')) { if ((cur + ' ' + w).trim().length > per && cur) { out.push(cur); cur = w; } else cur = (cur ? cur + ' ' : '') + w; } out.push(cur); return out.join('\n'); }).join('\n');
}

// ---------- curves ----------
function bulgePts(V, closed, W) {
  const out = []; const n = V.length;
  for (let i = 0; i < n; i++) {
    const a = V[i]; out.push(W(a)); const b = V[(i + 1) % n]; if (!closed && i === n - 1) break;
    const bu = a.bulge || 0; if (!bu || Math.abs(bu) < 1e-9) continue;
    const th = 4 * Math.atan(bu); const d = Math.hypot(b.x - a.x, b.y - a.y); if (d < 1e-12) continue;
    const r = d / (2 * Math.sin(Math.abs(th) / 2)); const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const h = r * Math.cos(Math.abs(th) / 2); const nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d; const sg = bu > 0 ? 1 : -1;
    const cx = mx + nx * h * sg, cy = my + ny * h * sg; const a0 = Math.atan2(a.y - cy, a.x - cx);
    const steps = Math.max(2, Math.ceil(Math.abs(th) / (6 * D2R)));
    for (let k = 1; k < steps; k++) { const t = a0 + (th * k) / steps; out.push(W({ x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) })); }
  }
  return out;
}
function deBoor(deg, knots, cps, wts, n) {
  const pts = []; const lo = knots[deg], hi = knots[knots.length - deg - 1];
  for (let s = 0; s <= n; s++) {
    const t = lo + ((hi - lo) * s) / n; let k = deg; while (k < knots.length - deg - 2 && t >= knots[k + 1]) k++;
    const d = []; for (let j = 0; j <= deg; j++) { const p = cps[Math.min(cps.length - 1, j + k - deg)]; const w = wts ? wts[Math.min(cps.length - 1, j + k - deg)] || 1 : 1; d.push({ x: p.x * w, y: p.y * w, w }); }
    for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
      const i = j + k - deg; const den = knots[i + deg - r + 1] - knots[i]; const a = den ? (t - knots[i]) / den : 0;
      d[j] = { x: (1 - a) * d[j - 1].x + a * d[j].x, y: (1 - a) * d[j - 1].y + a * d[j].y, w: (1 - a) * d[j - 1].w + a * d[j].w };
    }
    pts.push({ x: d[deg].x / d[deg].w, y: d[deg].y / d[deg].w });
  }
  return pts;
}
function catmull(P, n = 8) {
  if (P.length < 3) return P; const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || P[i + 1];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push({ x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3), y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3) }); }
  }
  out.push(P[P.length - 1]); return out;
}
function ellipsePts(c, maj, ratio, t0, t1) {
  const R = Math.hypot(maj.x, maj.y), r = R * ratio, rot = Math.atan2(maj.y, maj.x);
  let sw = t1 - t0; if (sw <= 1e-9) sw += Math.PI * 2; const n = Math.max(8, Math.ceil(sw / (5 * D2R))); const out = [];
  for (let i = 0; i <= n; i++) { const t = t0 + (sw * i) / n; const x = R * Math.cos(t), y = r * Math.sin(t); out.push({ x: c.x + x * Math.cos(rot) - y * Math.sin(rot), y: c.y + x * Math.sin(rot) + y * Math.cos(rot) }); }
  return { pts: out, full: sw >= Math.PI * 2 - 1e-6 };
}

// Douglas–Peucker: drop points that don't change the line by more than tol
export function simplify(pts, tol) {
  if (pts.length < 4 || !(tol > 0)) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) {
    const [i, j] = st.pop(); const a = pts[i], b = pts[j]; const dx = b.x - a.x, dy = b.y - a.y; const L = Math.hypot(dx, dy) || 1e-12; let md = -1, mk = -1;
    for (let k = i + 1; k < j; k++) { const d = L > 1e-9 ? Math.abs((pts[k].x - a.x) * dy - (pts[k].y - a.y) * dx) / L : Math.hypot(pts[k].x - a.x, pts[k].y - a.y); if (d > md) { md = d; mk = k; } }
    if (md > tol) { keep[mk] = 1; st.push([i, mk], [mk, j]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const tolFor = (pts) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pts) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; } return Math.min(0.5, Math.max(0.005, Math.hypot(x1 - x0, y1 - y0) / 3000)); };

const ISO_LT = { '02': 'dashed', '03': 'dashed', '07': 'dot' };
export function ltOf(name) {
  if (!name) return null; const n = name.toUpperCase();
  if (n === 'BYLAYER' || n === 'BYBLOCK') return null; if (n === 'CONTINUOUS') return 'solid';
  const iso = n.match(/ISO(\d\d)W/); if (iso) return ISO_LT[iso[1]] || 'center';
  if (/PHANTOM|DIVIDE|BORDER|PROP/.test(n)) return 'phantom'; if (/CENTER|DASHDOT|DOTDASH/.test(n)) return 'center';
  if (/HIDDEN/.test(n)) return 'hidden'; if (/DASH/.test(n)) return 'dashed'; if (/DOT/.test(n)) return 'dot';
  return 'solid';
}
export const penOfMM = (mm) => (mm == null ? null : mm <= 0.13 ? 'xf' : mm <= 0.18 ? 'f' : mm <= 0.25 ? 'm' : mm <= 0.35 ? 'b' : mm <= 0.5 ? 'h' : 'c');
const HATCH_MAP = [[/^SOLID$/, 'solid'], [/GRASS|SWAMP/, 'lawn'], [/CONC/, 'concrete'], [/EARTH/, 'earth'], [/GRAVEL|SAND|ROCK|STONE|AR-SAND/, 'gravel'], [/BRICK|AR-B8|AR-BRSTD|AR-BRELM|AR-HBONE/, 'brick'], [/INSUL/, 'insulation'], [/WOOD|AR-RROOF|AR-PARQ/, 'wood'], [/ANSI37|CROSS|NET|SQUARE|ANSI38/, 'cross'], [/MULCH|DOTS|AR-SAND/, 'mulch']];
const hatchOf = (name) => { const n = (name || '').toUpperCase(); for (const [re, p] of HATCH_MAP) if (re.test(n)) return p; return 'lines'; };

// ---------- conversion ----------
// opts: { units (INSUNITS code), layers: Set of layer names to keep (null = all), recenter (bool) }
export function convert(N, opts = {}) {
  const u = UNIT_IN[opts.units ?? guessUnits(N)] || 1;
  const ang = (v) => (N.angDeg ? (v || 0) * D2R : v || 0);
  const stats = { made: {}, skipped: {}, textH: [] }; const bump = (k, t) => (stats[k][t] = (stats[k][t] || 0) + 1);
  const syms = {}; const symByName = new Map();
  const layerOf = (e) => N.layers.get(e.layer) || null;
  const colorOf = (e) => {
    if (e.color != null && e.color >= 0 && e.colorIndex !== 256 && e.colorIndex !== 0 && (N.kind === 'dxf' || (e.color & 0xff000000) === 0)) return rgbHex(e.color);
    let ci = e.colorIndex ?? 256; if (ci === 256) ci = layerOf(e)?.aci ?? 7; if (ci === 0 || ci === 7) return null; return aci(ci);
  };
  const props = (e, inBlock) => {
    const o = {}; const mm = N.lw(e.lineweight); const pen = penOfMM(mm); if (pen) o.pen = pen;
    const lt = ltOf(e.lineType); if (lt && (lt !== 'solid' || inBlock)) o.lt = lt;
    if (inBlock && !o.lt && e.layer && e.layer !== '0') { const L = layerOf(e); const l2 = ltOf(L?.lt); if (l2 && l2 !== 'solid') o.lt = l2; }
    if (inBlock && !o.pen && e.layer && e.layer !== '0') { const p2 = penOfMM(layerOf(e)?.lw); if (p2) o.pen = p2; }
    return o;
  };
  const flipOf = (e) => (e.extrusionDirection && e.extrusionDirection.z < -0.5 ? -1 : 1);

  // W: raw CAD point -> drawing inches (block-local or top level)
  function ents(list, W, inBlock, out) {
    for (const e of list) {
      if (e.isVisible === false) continue;
      try { conv(e, W, inBlock, out); } catch (err) { bump('skipped', e.type + ' (error)'); }
    }
    return out;
  }
  function blockSym(name) {
    if (symByName.has(name)) return symByName.get(name);
    const b = N.blocks.get(name); if (!b || b.xref) { symByName.set(name, null); return null; }
    const id = 'cad' + Math.random().toString(36).slice(2, 8) + symByName.size.toString(36);
    const s = { id, name: name.startsWith('*') ? `CAD ${name.slice(1)}` : name, ents: [], cad: true }; symByName.set(name, s); syms[id] = s;
    const base = b.base || { x: 0, y: 0 };
    ents(b.ents.filter((e) => e.type !== 'ATTDEF'), (p) => ({ x: (p.x - base.x) * u, y: (p.y - base.y) * u }), true, s.ents);
    return s;
  }
  const S = () => opts.scale || 48;
  function conv(e, W0, inBlock, out) {
    const f = flipOf(e); const W = f < 0 ? (p) => W0({ x: -p.x, y: p.y }) : W0;
    const push = (o) => { out.push({ ...o, ...props(e, inBlock), _layer: e.layer }); bump('made', e.type); };
    switch (e.type) {
      case 'LINE': push({ t: 'line', a: W0(e.startPoint), b: W0(e.endPoint) }); break;
      case 'LWPOLYLINE': case 'POLYLINE2D': case 'POLYLINE3D': case 'POLYLINE': {
        const fl = e.flag || e.flags || 0; if (fl & (16 | 64)) { bump('skipped', 'Polyface mesh'); break; }
        const V = e.vertices || []; if (V.length < 2) break; const closed = !!(fl & 1);
        let pts = e.type === 'POLYLINE3D' ? V.map((v) => W(v)) : bulgePts(V, closed, W); if (pts.length > 12) pts = simplify(pts, tolFor(pts));
        push({ t: 'pline', pts, closed }); break;
      }
      case 'ARC': {
        const c = W(e.center); let a0 = ang(e.startAngle), a1 = ang(e.endAngle); if (f < 0) [a0, a1] = [Math.PI - a1, Math.PI - a0];
        push({ t: 'arc', c, r: e.radius * u, a0, a1 }); break;
      }
      case 'CIRCLE': push({ t: 'circle', c: W(e.center), r: e.radius * u }); break;
      case 'ELLIPSE': {
        const c = e.center; const m = e.majorAxisEndPoint || e.majorAxis; const g = ellipsePts(c, m, e.axisRatio || 1, e.startAngle ?? 0, e.endAngle ?? Math.PI * 2);
        const wp = g.pts.map(W); push({ t: 'pline', pts: simplify(wp, tolFor(wp)), closed: g.full }); break;
      }
      case 'SPLINE': {
        const cps = e.controlPoints || []; const fit = e.fitPoints || [];
        let pts = cps.length > (e.degree || 3) && (e.knots || []).length ? deBoor(e.degree || 3, e.knots, cps, e.weights && e.weights.length === cps.length ? e.weights : null, Math.min(240, cps.length * 6)) : fit.length ? catmull(fit) : cps;
        if (pts.length < 2) break; let wp = pts.map(W); wp = simplify(wp, tolFor(wp)); push({ t: 'pline', pts: wp, closed: !!((e.flag || 0) & 1) }); break;
      }
      case 'TEXT': case 'ATTRIB': {
        const T = e.text && typeof e.text === 'object' ? { ...e.text, text: e.value ?? e.textValue ?? '' } : e; const str = SPECIAL(String(T.text ?? '')); if (!str.trim()) break;
        const h = (T.textHeight || 1) * u; stats.textH.push(h); const ha = T.halign || 0, va = T.valign || 0; const useAlign = (ha || va) && T.endPoint && (T.endPoint.x || T.endPoint.y);
        let p = W(useAlign ? T.endPoint : T.startPoint); const rot = ang(T.rotation) * f;
        const align = ha === 1 || ha === 4 ? 'center' : ha === 2 ? 'right' : 'left';
        const dy = ha === 4 || va === 2 ? -h / 2 : va === 3 ? -h : va === 1 ? h * 0.25 : 0;
        if (dy) p = { x: p.x - Math.sin(rot) * dy, y: p.y + Math.cos(rot) * dy };
        push({ t: 'text', p, text: str, size: (h * EM) / S(), rot, align, font: 'sans' }); break;
      }
      case 'MTEXT': {
        const h = (e.textHeight || e.height || 1) * u; let str = cleanMText(e.text); if (!str) break; stats.textH.push(h);
        str = wrap(str, (e.rectWidth || e.width || 0) * u, h);
        const ap = e.attachmentPoint || 1; const col = (ap - 1) % 3, row = Math.floor((ap - 1) / 3);
        let rot = e.direction && (e.direction.x || e.direction.y) ? Math.atan2(e.direction.y, e.direction.x) : ang(e.rotation); rot *= f;
        const n = str.split('\n').length; const bh = h + (n - 1) * h * EM * 1.45;
        const dy = row === 0 ? -h : row === 1 ? bh / 2 - h : bh - h; const p0 = W(e.insertionPoint);
        const p = { x: p0.x - Math.sin(rot) * dy, y: p0.y + Math.cos(rot) * dy };
        push({ t: 'text', p, text: str, size: (h * EM) / S(), rot, align: ['left', 'center', 'right'][col], font: 'sans' }); break;
      }
      case 'DIMENSION': {
        const kind = (e.dimensionType || 0) & 7; const a = e.subDefinitionPoint1, b = e.subDefinitionPoint2, d = e.definitionPoint;
        const txt = e.text && e.text !== '<>' ? cleanMText(e.text) : '';
        if ((kind === 0 || kind === 1) && a && b && d && f > 0) {
          const r = ang(e.rotationAngle); let k = 'aligned';
          if (kind === 0) { const rr = ((r % Math.PI) + Math.PI) % Math.PI; if (rr < 1e-6 || Math.PI - rr < 1e-6) k = 'h'; else if (Math.abs(rr - Math.PI / 2) < 1e-6) k = 'v'; else k = null; }
          if (k) {
            // text height: from the dimension's own drawn block, else its style
            const blk = e.name && N.blocks.get(e.name); const tx = blk?.ents.find((x) => x.type === 'MTEXT' || x.type === 'TEXT');
            const ds = N.dimstyles?.get(e.styleName); const th = (tx?.textHeight || tx?.height || (ds ? (ds.DIMTXT || 0.18) * (ds.DIMSCALE || 1) : 0)) * u;
            if (th) stats.textH.push(th);
            push({ t: 'dim', a: W(a), b: W(b), p: W(d), kind: k, size: th ? Math.max(1 / 32, (th * EM) / S()) : 3 / 32, ...(txt ? { text: txt } : {}) }); break;
          }
        }
        const s = e.name && blockSym(e.name); if (s) { const o = W0({ x: 0, y: 0 }); push({ t: 'insert', sym: s.id, m: G.mT(o.x, o.y) }); } else bump('skipped', 'DIMENSION');
        break;
      }
      case 'LEADER': { const V = e.vertices || []; if (V.length > 1) push({ t: 'leader', pts: V.map(W), text: '' }); break; }
      case 'MULTILEADER': {
        const ctx = e.contextData || e; const sec = (ctx.leaderSections || e.leaderSections || [])[0];
        const last = sec?.lastLeaderLinePoint; const line = sec?.leaderLines?.[0]?.vertices || [];
        const str = cleanMText(ctx.textContent || e.textContent || ctx.defaultText || '');
        if (last && line.length) {
          const dl = sec.doglegLength || 0; const dv = sec.doglegVector || { x: 1, y: 0 };
          const pts = [...line.map(W), W(last)]; if (dl) pts.push(W({ x: last.x + dv.x * dl, y: last.y + dv.y * dl }));
          push({ t: 'leader', pts, text: str, size: ((ctx.textHeight || e.textHeight || 0.18) * u * EM) / S() });
        } else if (str && (ctx.textAnchor || e.textAnchor)) push({ t: 'text', p: W(ctx.textAnchor || e.textAnchor), text: str, size: ((ctx.textHeight || 0.18) * u * EM) / S(), rot: 0, align: 'left', font: 'sans' });
        break;
      }
      case 'INSERT': {
        const s = blockSym(e.name); if (!s) { bump('skipped', 'External reference'); break; }
        const xs = e.xScale ?? 1, ys = e.yScale ?? 1; const rot = ang(e.rotation);
        const cols = Math.max(1, e.columnCount || 1), rows = Math.max(1, e.rowCount || 1);
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
          const ox = i * (e.columnSpacing || 0), oy = j * (e.rowSpacing || 0); const ip = e.insertionPoint;
          const q = { x: ip.x + ox * Math.cos(rot) - oy * Math.sin(rot), y: ip.y + ox * Math.sin(rot) + oy * Math.cos(rot) };
          const P = W(q); let m = G.mMul(G.mR(rot), G.mS(xs, 0, 0, ys)); if (f < 0) m = G.mMul(G.mS(-1, 0, 0, 1), m);
          m = G.mMul(G.mT(P.x, P.y), m);
          push({ t: 'insert', sym: s.id, m });
        }
        for (const a of e.attribs || e.attributes || []) conv({ ...a, type: 'ATTRIB', layer: a.layer || e.layer }, W0, inBlock, out);
        break;
      }
      case 'HATCH': {
        const loops = [];
        for (const bp of e.boundaryPaths || []) {
          if (bp.vertices && bp.vertices.length) { loops.push(bulgePts(bp.vertices, true, W)); continue; }
          const L = [];
          for (const ed of bp.edges || []) {
            const t = ed.type;
            if (t === 1) { if (!L.length) L.push(W(ed.start)); L.push(W(ed.end)); }
            else if (t === 2) { let a0 = ang(ed.startAngle), a1 = ang(ed.endAngle); const ccw = ed.isCCW ?? ed.isCounterClockwise ?? 1; if (!ccw) [a0, a1] = [-a0, -a1]; let sw = a1 - a0; if (ccw && sw < 0) sw += Math.PI * 2; if (!ccw && sw > 0) sw -= Math.PI * 2; const n = Math.max(2, Math.ceil(Math.abs(sw) / (6 * D2R))); for (let k = 0; k <= n; k++) { const tt = a0 + (sw * k) / n; L.push(W({ x: ed.center.x + ed.radius * Math.cos(tt), y: ed.center.y + ed.radius * Math.sin(tt) })); } }
            else if (t === 3) { const g = ellipsePts(ed.center, ed.majorAxisEndPoint || ed.end, ed.lengthOfMinorAxis ?? ed.axisRatio ?? 1, ang(ed.startAngle), ang(ed.endAngle)); let pp = g.pts; if (ed.isCCW === 0) pp = pp.map((p) => ({ x: p.x, y: 2 * ed.center.y - p.y })); L.push(...pp.map(W)); }
            else if (t === 4) { const cps = ed.controlPoints || []; const pp = cps.length && (ed.knots || []).length ? deBoor(ed.degree || 3, ed.knots, cps, null, cps.length * 6) : cps; L.push(...pp.map(W)); }
          }
          if (L.length > 2) loops.push(L);
        }
        if (!loops.length) { bump('skipped', 'HATCH (no boundary)'); break; }
        const solid = e.solidFill === 1 || /^SOLID$/i.test(e.patternName || '') || e.isGradient || e.gradientFlag;
        const pat = solid ? 'solid' : hatchOf(e.patternName); const o = { t: 'hatch', loops, pat, sc: 1, ang: 0 };
        if (solid) o.color = colorOf(e) || '#1f2326';
        out.push({ ...o, _layer: e.layer }); bump('made', 'HATCH'); break;
      }
      case 'SOLID': case 'TRACE': case '3DFACE': {
        const c = [e.corner1 || e.firstCorner, e.corner2 || e.secondCorner, e.corner4 || e.fourthCorner, e.corner3 || e.thirdCorner].filter(Boolean);
        const pts = (e.type === '3DFACE' ? [c[0], c[1], c[3], c[2]] : c).filter((p, i, a) => !i || Math.hypot(p.x - a[i - 1].x, p.y - a[i - 1].y) > 1e-12).map(W);
        if (pts.length < 3) break;
        if (e.type === '3DFACE') push({ t: 'pline', pts, closed: true }); else { out.push({ t: 'hatch', loops: [pts], pat: 'solid', color: colorOf(e) || '#1f2326', sc: 1, ang: 0, _layer: e.layer }); bump('made', e.type); }
        break;
      }
      default: bump('skipped', e.type);
    }
  }

  const out = ents(N.ents.filter((e) => !opts.layers || opts.layers.has(e.layer)), (p) => ({ x: p.x * u, y: p.y * u }), false, []);
  return { ents: out, syms, stats, u };
}

// robust extents of top-level objects (ignores a few stray far-off objects)
export function extents(list, syms) {
  const xs = [], ys = [];
  for (const e of list) { const b = G.entBox(e, syms, 48); if (isFinite(b.x0) && isFinite(b.x1)) { xs.push(b.x0, b.x1); ys.push(b.y0, b.y1); } }
  if (!xs.length) return null; xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
  const q = (A, t) => A[Math.min(A.length - 1, Math.max(0, Math.round((A.length - 1) * t)))];
  const full = { x0: xs[0], x1: xs[xs.length - 1], y0: ys[0], y1: ys[ys.length - 1] };
  const core = { x0: q(xs, 0.01), x1: q(xs, 0.99), y0: q(ys, 0.01), y1: q(ys, 0.99) };
  return { full, core };
}
const SCALES = [12, 16, 24, 32, 48, 64, 96, 120, 192, 240, 360, 480, 600, 720, 960, 1200, 2400, 4800];
export const pickScale = (w) => SCALES.find((s) => w / s <= 30) || SCALES[SCALES.length - 1];

// the finished drawing
export function buildDrawing(N, name, opts = {}) {
  const r0 = convert(N, { ...opts, scale: 48 });
  const ex = extents(r0.ents, r0.syms); const w = ex ? Math.max(ex.core.x1 - ex.core.x0, ex.core.y1 - ex.core.y0) : 1200;
  // CAD text is drawn to print about 3/32″–1/8″ tall, so the lettering tells us the intended scale
  const th = r0.stats.textH.filter((h) => h > 0).sort((a, b) => a - b);
  const scale = th.length ? SCALES.reduce((best, s) => (Math.abs(Math.log(th[th.length >> 1] / 0.1 / s)) < Math.abs(Math.log(th[th.length >> 1] / 0.1 / best)) ? s : best), 48) : pickScale(w);
  const r = scale === 48 ? r0 : convert(N, { ...opts, scale });
  const dw = G.newDrawing(name); dw.scale = scale; dw.sheets = [];
  const sheetOf = new Map();
  const order = [...N.layers.keys()]; const used = [...new Set(r.ents.map((e) => e._layer || '0'))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  for (const ln of used) {
    const L = N.layers.get(ln) || { name: ln }; const s = { id: G.eid(), name: ln, tint: 'clear', pen: penOfMM(L.lw) || 'f', lt: ltOf(L.lt) || 'solid', cad: true }; if (L.aci && L.aci !== 7 && L.aci < 256) s.cadColor = L.aci;
    if (L.off || L.frozen || /^defpoints$/i.test(ln)) s.hidden = true;
    dw.sheets.push(s); sheetOf.set(ln, s.id);
  }
  if (!dw.sheets.length) dw.sheets.push({ id: G.eid(), name: 'Base', tint: 'white', pen: 'm', lt: 'solid' });
  const vis = dw.sheets.filter((s) => !s.hidden); dw.active = (vis[vis.length - 1] || dw.sheets[0]).id;
  let off = { x: 0, y: 0 };
  if (opts.recenter && ex) off = { x: Math.round(ex.core.x0 / 12) * 12, y: Math.round(ex.core.y0 / 12) * 12 };
  const T = G.mT(-off.x, -off.y);
  for (const e of r.ents) { const ln = e._layer || '0'; delete e._layer; const ee = off.x || off.y ? G.xform(e, T) : e; ee.id = G.eid(); ee.sheet = sheetOf.get(ln) || dw.sheets[0].id; dw.ents.push(ee); }
  for (const s of Object.values(r.syms)) for (const e of s.ents) delete e._layer;
  dw.textSize = 3 / 32; dw.font = 'sans';
  dw.cad = { file: name, units: opts.units, u: r.u, origin: { x: off.x / r.u, y: off.y / r.u } };
  return { dw, syms: r.syms, stats: r.stats, ext: ex, off };
}

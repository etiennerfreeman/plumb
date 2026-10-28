// "Marker plan" presentation rendering of a drawing: layered marker color, white-paper highlights,
// cast shadows, scribbled ink canopy edges and loose ink linework. Pure Canvas 2D, deterministic per entity.
import { drawList, penById, LTYPES, textLines, plantR } from './geom.js';
import { FONT_STACK } from '../sheets/doc.js';
import { paintImages } from './render.js';
import { plantChar, planClumps } from './plants.js';
export { plantChar };

export const MARKER_DEFAULTS = { light: 'nw', shadow: 1, loose: 1, color: 1 };
export const LIGHTS = { nw: 'Upper left', ne: 'Upper right', sw: 'Lower left', se: 'Lower right' };
const INK = '#20241f';

// ---------- small helpers ----------
function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hex2rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgb2hsl([r, g, b]) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, s, l]; }
function hsl(h, s, l) { return `hsl(${((h % 1) + 1) % 1 * 360} ${Math.max(0, Math.min(100, s * 100))}% ${Math.max(0, Math.min(100, l * 100))}%)`; }
// marker palette from a plant's color: pale base, saturated mid, deep shade
function palette(color, k = 1, evergreen = false) {
  const [h0, s0] = rgb2hsl(hex2rgb(color || '#6d8b3a'));
  const green = h0 > 0.12 && h0 < 0.5 && s0 > 0.22; // pull clear greens toward the fresh yellow-green markers designers use
  const h = green ? h0 * 0.75 + 0.24 * 0.25 : h0;
  const s = Math.min(1, (s0 < 0.22 ? s0 * 1.3 + 0.08 : s0 * 0.6 + 0.45) * k); const dl = evergreen ? -0.06 : 0;
  return { light: hsl(h + (green ? -0.02 : 0), s * 0.85, 0.8 + dl * 0.5), mid: hsl(h, s, 0.56 + dl), deep: hsl(h + (green ? 0.03 : 0), s * 0.9, 0.36 + dl), dark: hsl(h + (green ? 0.05 : 0), s * 0.8, 0.2), hi: hsl(h - 0.04, s * 0.7, 0.92) };
}
const GROUND = {
  lawn: { c: '#d6e8a2', c2: '#bcd77f', tex: null }, mulch: { c: '#c9b18c', c2: '#a98f69', tex: 'curls', tc: '#5b4630' },
  gravel: { c: '#ddd8cb', c2: '#c9c2b2', tex: 'dots', tc: '#6d6658' }, concrete: { c: '#dedfdb', c2: '#cfd0cb', tex: 'dots', tc: '#8a8c86' },
  earth: { c: '#d3bd97', c2: '#bea47a', tex: 'dots', tc: '#6b5638' }, wood: { c: '#d6b48c', c2: '#c39a6c', tex: 'lines' }, lumber: { c: '#d6b48c', c2: '#c39a6c', tex: 'lines' },
  lines: { c: '#d9bc96', c2: '#c7a278', tex: 'lines' }, cross: { c: '#d8d3c6', c2: '#c7c0b0', tex: 'lines' }, brick: { c: '#c98a6c', c2: '#b06e52', tex: 'lines' },
  solid: null, insulation: null,
};

// ---------- marker primitives ----------
function pathPoly(g, pts) { pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); }
// one marker layer inside the current clip: an even wash with the faint stroke boundaries and
// occasional overlap bands that real chisel markers leave
function markerStrokes(g, box, color, o) {
  const r = o.r; const ang = o.ang ?? -0.62; const w = o.w; const A = o.alpha ?? 0.55;
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2; const half = Math.hypot(box.x1 - box.x0, box.y1 - box.y0) / 2 + w;
  const ux = Math.cos(ang), uy = Math.sin(ang), vx = -uy, vy = ux;
  g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.strokeStyle = color;
  g.globalAlpha = A; g.fillRect(box.x0 - 2, box.y0 - 2, box.x1 - box.x0 + 4, box.y1 - box.y0 + 4);
  if (o.flat) { g.restore(); return; }
  g.lineCap = 'butt';
  for (let t = -half; t <= half; t += w * (0.75 + r() * 0.35)) {
    const px = cx + vx * t, py = cy + vy * t; const a = ang + (r() - 0.5) * 0.04; const ax = Math.cos(a), ay = Math.sin(a);
    if (r() < (o.band ?? 0.3)) { g.globalAlpha = A * (0.25 + r() * 0.2); g.lineWidth = w * (0.15 + r() * 0.3); }
    else { g.globalAlpha = A * 0.35; g.lineWidth = Math.max(0.5, w * 0.05); }
    g.beginPath(); g.moveTo(px - ax * half, py - ay * half); g.lineTo(px + ax * half, py + ay * half); g.stroke();
  }
  g.restore();
}
// wobbly closed outline around a center (for canopies and shadows)
function blob(c, R, r, n = 28, amp = 0.06) {
  n = Math.max(n, Math.min(72, Math.round(R * 0.6)));
  const ph = r() * 6.28, ph2 = r() * 6.28, out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const k = 1 + amp * Math.sin(a * 3 + ph) + amp * 0.6 * Math.sin(a * 5 + ph2) + amp * 0.35 * Math.sin(a * 9 + ph * 2) + (r() - 0.5) * amp * 0.15; out.push({ x: c.x + Math.cos(a) * R * k, y: c.y + Math.sin(a) * R * k }); }
  return out;
}
const boxOf = (pts) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); } return { x0, y0, x1, y1 }; };
// loopy scribble following an outline (ink canopy edge): irregular curls in broken runs
function scribble(g, c, R, from, to, r, o) {
  const loop = o.loop; let a = from;
  while (a < to) {
    const runLen = Math.min(to - a, (loop * (6 + r() * 10)) / R); const end = a + runLen;
    const n = Math.max(3, Math.round((runLen * R) / (loop * (1.1 + r() * 0.5))));
    g.beginPath(); const steps = n * 9;
    for (let i = 0; i <= steps; i++) {
      const u = i / 9; const aa = a + (runLen * u) / n;
      const rr = R * (1 + (o.out ?? 0.01) + Math.sin(aa * 7 + o.ph) * 0.025);
      const bx = c.x + Math.cos(aa) * rr, by = c.y + Math.sin(aa) * rr; const w = u * Math.PI * 2;
      const lr = loop * (0.55 + 0.6 * Math.abs(Math.sin(u * 2.3 + o.ph)) + 0.25 * Math.sin(u * 5.1));
      const x = bx + Math.cos(w + aa) * lr * 0.8, y = by + Math.sin(w + aa) * lr;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
    a = end + (loop * (1.5 + r() * 5)) / R; // a gap before the next run
  }
}

// ---------- main entry ----------
// g: 2D context; map: { x(p), y(p), k } where k = px per drawing inch; S = drawing inches per paper inch
export function renderMarker(g, dw, syms, S, map, o = {}) {
  const set = { ...MARKER_DEFAULTS, ...(dw.marker || {}), ...(o.settings || {}) };
  const list = drawList(dw, syms, S, { hidden: o.hidden });
  const ppi = map.k * S; // px per paper inch
  const P = (p) => ({ x: map.x(p), y: map.y(p) });
  const L = { nw: [-1, -1], ne: [1, -1], sw: [-1, 1], se: [1, 1] }[set.light] || [-1, -1];
  const lz = Math.hypot(L[0], L[1]); const light = { x: L[0] / lz, y: L[1] / lz }; const shade = { x: -light.x, y: -light.y }; // screen space
  const loose = set.loose; const W = o.W, H = o.H;
  const visBox = { x0: -50, y0: -50, x1: W + 50, y1: H + 50 }; const onScreen = (b) => !(b.x1 < visBox.x0 || b.x0 > visBox.x1 || b.y1 < visBox.y0 || b.y0 > visBox.y1);
  if (o.paper !== false) { g.fillStyle = o.paper || '#fdfdfb'; g.fillRect(0, 0, W, H); }
  if (list.images.length) paintImages(g, list.images, { s: (p) => P(p) }, map.k);

  // 1. ground: hatched regions become marker fields
  for (const hz of list.hatches) {
    const spec = hz.color ? { c: hz.color, c2: hz.color } : GROUND[hz.pat] === undefined ? { c: '#dcd8cc', c2: '#cbc6b8' } : GROUND[hz.pat]; if (!spec) continue;
    const loops = hz.loops.map((l) => l.map(P)); const b = boxOf(loops.flat()); if (!onScreen(b)) continue;
    const r = rng(hashStr(hz.id || b.x0)); const mis = ppi * 0.012 * loose; const ox = (r() - 0.5) * 2 * mis, oy = (r() - 0.5) * 2 * mis;
    g.save(); g.beginPath(); for (const l of loops) pathPoly(g, l.map((p) => ({ x: p.x + ox, y: p.y + oy }))); g.clip('evenodd');
    markerStrokes(g, b, spec.c, { r, w: ppi * 0.24, alpha: Math.min(1, 0.7 * set.color), ang: -0.62 + (r() - 0.5) * 0.2, band: 0.25 });
    if (spec.tex === 'dots' || spec.tex === 'curls') {
      g.fillStyle = spec.tc; g.strokeStyle = spec.tc; g.lineWidth = Math.max(0.6, ppi * 0.006); g.globalAlpha = 0.7;
      const area = (b.x1 - b.x0) * (b.y1 - b.y0); const n = Math.min(4000, Math.round(area / (ppi * ppi) * (spec.tex === 'dots' ? 90 : 14)));
      for (let i = 0; i < n; i++) {
        const x = b.x0 + r() * (b.x1 - b.x0), y = b.y0 + r() * (b.y1 - b.y0);
        if (spec.tex === 'dots') { const s = ppi * (0.006 + r() * 0.01); g.fillRect(x, y, s, s); }
        else { const s = ppi * 0.03; g.beginPath(); g.arc(x, y, s, r() * 6, r() * 6 + 4.2); g.stroke(); }
      }
      g.globalAlpha = 1;
    }
    g.restore();
  }
  // 2. raised things cast short shadows: closed outlines drawn with bold or heavier pens
  const shadowCol = 'rgba(96,110,118,1)';
  const raised = list.strokes.filter((s) => !s.plant && !s.anno && !s.hatch && s.pts.length > 3 && penById(s.pen).rank >= 3 && (!s.lt || s.lt === 'solid') && Math.hypot(s.pts[0].x - s.pts[s.pts.length - 1].x, s.pts[0].y - s.pts[s.pts.length - 1].y) < 1e-6);
  for (const s of raised) {
    const pts = s.pts.map(P); const b = boxOf(pts); if (!onScreen(b)) continue;
    const off = Math.min(ppi * 0.12, (b.x1 - b.x0 + b.y1 - b.y0) * 0.06) * set.shadow; const r = rng(hashStr(pts.length + b.x0));
    const sh = pts.map((p) => ({ x: p.x + shade.x * off, y: p.y + shade.y * off }));
    g.save(); g.beginPath(); pathPoly(g, sh); g.clip(); g.beginPath(); g.rect(-1e5, -1e5, 2e5, 2e5); pathPoly(g, pts); g.clip('evenodd');
    markerStrokes(g, boxOf(sh), shadowCol, { r, w: ppi * 0.16, alpha: 0.42, ang: -0.62 }); g.restore();
  }
  // 3. ink linework (loose): everything except plants, hatch texture and annotation
  const inkW = (pen) => Math.max(0.55, (penById(pen).mm / 25.4) * ppi);
  g.save(); g.strokeStyle = INK; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of list.strokes) {
    if (s.plant || s.anno) continue;
    const pts = s.pts.map(P); const b = boxOf(pts); if (!onScreen(b)) continue;
    const r = rng(hashStr(pts.length * 31 + Math.round(b.x0 * 7) + Math.round(b.y0 * 13)));
    const pat = LTYPES[s.lt]?.d; if (pat) g.setLineDash(pat.map((d) => (d / S) * ppi)); else g.setLineDash([]);
    g.lineWidth = inkW(s.pen) * (0.85 + r() * 0.3); g.globalAlpha = 0.92;
    const jit = ppi * 0.004 * loose;
    g.beginPath();
    if (!s.curve && pts.length >= 2) {
      // straight runs with overshoot at the ends, like a designer's fineliner
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], c = pts[i + 1]; const L = Math.hypot(c.x - a.x, c.y - a.y); if (L < 0.5) continue;
        const ux = (c.x - a.x) / L, uy = (c.y - a.y) / L; const ov = Math.min(L * 0.15, ppi * 0.05 * loose) * (0.5 + r());
        const bow = (r() - 0.5) * jit * 2;
        g.moveTo(a.x - ux * ov + (r() - 0.5) * jit, a.y - uy * ov + (r() - 0.5) * jit);
        g.quadraticCurveTo((a.x + c.x) / 2 - uy * bow, (a.y + c.y) / 2 + ux * bow, c.x + ux * ov + (r() - 0.5) * jit, c.y + uy * ov + (r() - 0.5) * jit);
      }
    } else pts.forEach((p, i) => (i ? g.lineTo(p.x + (r() - 0.5) * jit, p.y + (r() - 0.5) * jit) : g.moveTo(p.x, p.y)));
    g.stroke();
  }
  g.setLineDash([]); g.restore();
  // wood / paving texture lines from hatches, light
  g.save(); g.strokeStyle = '#6b5a45'; g.globalAlpha = 0.35; g.lineWidth = Math.max(0.5, ppi * 0.004); g.beginPath();
  for (const s of list.strokes) { if (!s.hatch || !['wood', 'lumber', 'lines', 'brick', 'cross'].includes(s.pat)) continue; const a = P(s.pts[0]), c = P(s.pts[1]); g.moveTo(a.x, a.y); g.lineTo(c.x, c.y); }
  g.stroke(); g.restore();

  // 4. plants: shadows first (all), then canopies small to large
  const plants = list.plants.map((pl) => ({ ...pl, c: P(pl.p), R: (pl.d / 2) * map.k })).filter((pl) => pl.R > 0.8 && onScreen({ x0: pl.c.x - pl.R * 2, y0: pl.c.y - pl.R * 2, x1: pl.c.x + pl.R * 2, y1: pl.c.y + pl.R * 2 }));
  for (const pl of plants) { pl.ch = plantChar(pl.plant); pl.cl = canopyClumps(pl); }
  for (const pl of plants) {
    if (pl.plant.form === 'groundcover') continue;
    const r = rng(hashStr('s' + pl.id)); const hgt = (pl.h || pl.d) * map.k;
    const off = Math.min(pl.R * 1.1, pl.R * 0.25 + hgt * 0.12) * set.shadow; if (off < 0.5) continue;
    g.save(); g.beginPath();
    for (const k of pl.cl) pathPoly(g, blob({ x: k.x + shade.x * off, y: k.y + shade.y * off }, k.r, r, 18, 0.05));
    g.clip(); const b = boxOf(pl.cl.map((k) => ({ x: k.x + shade.x * off, y: k.y + shade.y * off }))); b.x0 -= pl.R; b.y0 -= pl.R; b.x1 += pl.R; b.y1 += pl.R;
    markerStrokes(g, b, shadowCol, { r, w: Math.max(2, Math.min(ppi * 0.16, pl.R * 0.5)), alpha: 0.4, ang: -0.62 }); g.restore();
  }
  plants.sort((a, b) => (a.h || 0) - (b.h || 0) || a.R - b.R);
  for (const pl of plants) drawCanopy(g, pl, { light, shade, ppi, set, loose, paper: o.paper || '#fdfdfb' });

  // 5. annotation on top: dims, leaders, text
  g.save(); g.strokeStyle = INK; g.fillStyle = INK; g.lineCap = 'round';
  for (const s of list.strokes) { if (!s.anno || s.hatch) continue; g.lineWidth = inkW(s.pen); g.beginPath(); s.pts.forEach((p, i) => { const q = P(p); i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); }); g.stroke(); }
  for (const f of list.fills) { if (!f.anno || f.color !== '#1f2326') continue; g.beginPath(); for (const l of f.loops) pathPoly(g, l.map(P)); g.fill(); }
  for (const t of list.texts) {
    const px = t.size * ppi; if (px < 1.6) continue; const q = P(t.p);
    g.save(); g.translate(q.x, q.y); g.rotate(-(t.rot || 0)); g.font = `400 ${px}px ${FONT_STACK(t.font || 'sans')}`; g.textAlign = t.align || 'left'; g.textBaseline = 'alphabetic';
    textLines(t).forEach((line, i) => g.fillText(line, 0, i * px * 1.45)); g.restore();
  }
  g.restore();
}

const multiHi = (h) => (h === 'mound' ? 0.22 : h === 'column' ? 0.3 : 0.2);
// ---------- plant character: how each species reads from above ----------
export const HABITS = { mound: 'Mounded / round', layered: 'Layered, open tiers', vase: 'Vase / multi-stem', open: 'Open and airy', weeping: 'Weeping', column: 'Columnar', tiered: 'Conifer', fronds: 'Palm', clump: 'Grass clump', fern: 'Fern', rosette: 'Rosette (agave)', mat: 'Groundcover mat' };
export const TEXTURES = { fine: 'Fine', medium: 'Medium', coarse: 'Coarse', needle: 'Needles' };
// canopy as overlapping clumps (screen px); each clump is shaded like its own little dome
function canopyClumps(pl) {
  const R = pl.R; const rot = -(pl.rot || 0); const cr = Math.cos(rot), sr = Math.sin(rot);
  // marker plans read better with fewer, larger clumps: keep the ones that shape the outline
  let src = planClumps(pl.plant);
  if (src.length > 14) src = src.slice().sort((p, q) => q.r - p.r).slice(0, 14);
  const out = src.map((k) => ({ x: pl.c.x + (k.x * cr - k.y * sr) * R, y: pl.c.y + (k.x * sr + k.y * cr) * R, r: k.r * R }));
  if (pl.ch.habit === 'layered') out.sort((p, q) => Math.hypot(q.x - pl.c.x, q.y - pl.c.y) - Math.hypot(p.x - pl.c.x, p.y - pl.c.y));
  return out;
}

function shadeDome(g, k, pal, light, w, r, o = {}) {
  const R = k.r; const c = k; const out = o.outline || blob(c, R, r, 22, o.amp ?? 0.06); const ob = boxOf(out);
  const hc = { x: c.x + light.x * R * 0.32, y: c.y + light.y * R * 0.32 }; const hiR = R * (o.hi ?? (0.36 + r() * 0.1));
  g.save(); g.beginPath(); pathPoly(g, out); if (hiR > 0) pathPoly(g, blob(hc, hiR, r, 14, 0.12)); g.clip('evenodd');
  markerStrokes(g, ob, pal.light, { r, w, alpha: 0.75, ang: -0.62 + (r() - 0.5) * 0.5 }); g.restore();
  if (hiR > 0) { g.save(); g.beginPath(); pathPoly(g, blob(hc, hiR * 1.05, r, 14, 0.12)); g.clip(); markerStrokes(g, ob, pal.hi, { r, w, alpha: 0.35, flat: true }); g.restore(); }
  const cut1 = blob({ x: c.x + light.x * R * 0.5, y: c.y + light.y * R * 0.5 }, R * (o.midR ?? 0.82), r, 18, 0.1);
  g.save(); g.beginPath(); pathPoly(g, out); g.clip(); g.beginPath(); g.rect(-1e5, -1e5, 2e5, 2e5); pathPoly(g, cut1); g.clip('evenodd');
  markerStrokes(g, ob, pal.mid, { r, w: w * 0.8, alpha: 0.8, ang: -0.62 + (r() - 0.5) * 0.6 }); g.restore();
  const cut2 = blob({ x: c.x + light.x * R * 0.28, y: c.y + light.y * R * 0.28 }, R * 0.96, r, 18, 0.08);
  g.save(); g.beginPath(); pathPoly(g, out); g.clip(); g.beginPath(); g.rect(-1e5, -1e5, 2e5, 2e5); pathPoly(g, cut2); g.clip('evenodd');
  markerStrokes(g, ob, pal.deep, { r, w: w * 0.6, alpha: 0.85, flat: R < 6 }); g.restore();
  return out;
}

// ink texture on the shade side of a clump
function texture(g, k, tex, shadeAng, r, o) {
  const { inkW, loop, pal } = o; const R = k.r;
  if (tex === 'needle') {
    g.strokeStyle = pal.dark; g.lineWidth = inkW * 0.8; const n = Math.max(8, Math.round(R / 1.4));
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.2; const d0 = R * (0.55 + r() * 0.2); g.beginPath(); g.moveTo(k.x + Math.cos(a) * d0, k.y + Math.sin(a) * d0); g.lineTo(k.x + Math.cos(a) * R * 1.02, k.y + Math.sin(a) * R * 1.02); g.stroke(); }
    return;
  }
  const span = Math.PI * (o.span ?? (0.45 + r() * 0.2));
  if (tex === 'fine') {
    // tiny scallops along the edge, stipple inside the shade
    g.strokeStyle = INK; g.lineWidth = inkW * 0.75; scribble(g, k, R, shadeAng - span, shadeAng + span, r, { loop: loop * 0.45, ph: r() * 6 });
    g.fillStyle = pal.dark; const n = Math.round(Math.min(40, R * 0.8));
    for (let i = 0; i < n; i++) { const a = shadeAng + (r() - 0.5) * 2.4, d = R * (0.3 + r() * 0.62); g.fillRect(k.x + Math.cos(a) * d, k.y + Math.sin(a) * d, inkW * 1.2, inkW * 1.2); }
    return;
  }
  const big = tex === 'coarse' ? 1.6 : 1;
  g.strokeStyle = INK; g.lineWidth = inkW * (tex === 'coarse' ? 1.2 : 1.05); scribble(g, k, R, shadeAng - span, shadeAng + span, r, { loop: loop * big, ph: r() * 6 });
  const nIn = Math.round((tex === 'coarse' ? 1 : 2) + Math.min(5, R / 14)); g.lineWidth = inkW * 0.8; g.strokeStyle = pal.dark;
  for (let i = 0; i < nIn; i++) { const a = shadeAng + (r() - 0.5) * 2.2, d = R * (0.35 + r() * 0.45); const s2 = loop * big * (0.8 + r() * 0.6); g.beginPath(); g.arc(k.x + Math.cos(a) * d, k.y + Math.sin(a) * d, s2, r() * 6, r() * 6 + 4.5); g.stroke(); }
}

function drawCanopy(g, pl, { light, shade, ppi, set, loose, paper }) {
  const r = rng(hashStr(pl.id || pl.c.x)); const R = pl.R; const c = pl.c; const ch = pl.ch;
  const pal = palette(pl.plant.color, set.color, ch.evergreen); const habit = ch.habit;
  const w = Math.max(1.5, Math.min(ppi * 0.2, R * 0.55)); const inkW = Math.max(0.5, ppi * 0.0075);
  const loop = Math.max(1, Math.min(R * 0.08, ppi * 0.05)) * (0.8 + loose * 0.2);
  const shadeAng = Math.atan2(shade.y, shade.x);
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  if (habit === 'clump' || habit === 'rosette') {
    const out = blob(c, R * 0.9, r, 18, 0.08); g.save(); g.beginPath(); pathPoly(g, out); g.clip(); markerStrokes(g, boxOf(out), pal.light, { r, w, alpha: 0.7 }); g.restore();
    if (habit === 'rosette') {
      // thick pointed leaves radiating from the center
      const n = 9 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.3; const L = R * (0.75 + r() * 0.3); const wd = R * 0.16; const ux = Math.cos(a), uy = Math.sin(a);
        const leaf = [{ x: c.x - uy * wd * 0.5, y: c.y + ux * wd * 0.5 }, { x: c.x + ux * L * 0.5 - uy * wd, y: c.y + uy * L * 0.5 + ux * wd }, { x: c.x + ux * L, y: c.y + uy * L }, { x: c.x + ux * L * 0.5 + uy * wd, y: c.y + uy * L * 0.5 - ux * wd }, { x: c.x + uy * wd * 0.5, y: c.y - ux * wd * 0.5 }];
        const lit = ux * light.x + uy * light.y > 0;
        g.save(); g.beginPath(); pathPoly(g, leaf); g.clip(); markerStrokes(g, boxOf(leaf), lit ? pal.mid : pal.deep, { r, w: wd, alpha: 0.85, flat: true }); g.restore();
        g.strokeStyle = INK; g.lineWidth = inkW; g.beginPath(); pathPoly(g, leaf); g.stroke();
      }
    } else {
      const n = Math.max(12, Math.min(34, Math.round(R / 1.1)));
      g.lineWidth = inkW;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.4; const L = R * (0.7 + r() * 0.4); const bend = (r() - 0.5) * 0.7;
        g.strokeStyle = i % 3 ? pal.dark : pal.deep;
        g.beginPath(); g.moveTo(c.x + (r() - 0.5) * R * 0.15, c.y + (r() - 0.5) * R * 0.15); g.quadraticCurveTo(c.x + Math.cos(a + bend) * L * 0.6, c.y + Math.sin(a + bend) * L * 0.6, c.x + Math.cos(a) * L, c.y + Math.sin(a) * L); g.stroke();
      }
    }
    bloom(g, pl, pal, light, r, inkW, loop); g.restore(); return;
  }
  if (habit === 'mat') {
    const out = blob(c, R, r, 20, 0.12); g.save(); g.beginPath(); pathPoly(g, out); g.clip(); markerStrokes(g, boxOf(out), pal.mid, { r, w, alpha: 0.5 }); g.restore();
    g.strokeStyle = pal.dark; g.lineWidth = inkW; for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = r() * R * 0.75; g.beginPath(); g.arc(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, R * 0.1, r() * 6, r() * 6 + 4); g.stroke(); }
    bloom(g, pl, pal, light, r, inkW, loop); g.restore(); return;
  }
  // paper-out the canopy footprint first, so the highlights read as clean white paper
  const clumpPaths = pl.cl.map((k, i) => blob(k, k.r, rng(hashStr('o' + i + (pl.id || ''))), Math.round(Math.min(72, Math.max(18, k.r * 0.9))), habit === 'mound' ? 0.04 : 0.08));
  if (habit !== 'fronds' && habit !== 'fern' && habit !== 'tiered') { g.fillStyle = paper; g.beginPath(); for (const cp of clumpPaths) pathPoly(g, cp); g.fill(); }
  if (habit === 'tiered') {
    // conifer: star outline of drooping tiers, needles radiating from the leader
    const n = 14 + Math.floor(r() * 6); const star = [];
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2; const rr = R * (i % 2 ? 0.8 + r() * 0.06 : 1 - r() * 0.05); star.push({ x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr }); }
    g.fillStyle = paper; g.beginPath(); pathPoly(g, star); g.fill();
    shadeDome(g, { x: c.x, y: c.y, r: R }, pal, light, w, r, { outline: star, hi: 0.22, midR: 0.9 });
    for (const t of [0.45, 0.72, 1]) texture(g, { x: c.x, y: c.y, r: R * t }, 'needle', shadeAng, r, { inkW, loop, pal });
    g.strokeStyle = INK; g.lineWidth = inkW * 0.8; g.beginPath(); pathPoly(g, star); g.globalAlpha = 0.7; g.stroke(); g.globalAlpha = 1;
    g.fillStyle = INK; g.beginPath(); g.arc(c.x, c.y, Math.max(1, inkW * 1.6), 0, 7); g.fill();
    g.restore(); return;
  }
  if (habit === 'fronds' || habit === 'fern') {
    const fern = habit === 'fern'; const n = fern ? 9 + Math.floor(r() * 5) : 11 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.25; const L = R * (0.85 + r() * 0.18); const spread = fern ? 0.16 : 0.28; const ux = Math.cos(a), uy = Math.sin(a);
      const fan = [{ x: c.x, y: c.y }]; for (let t = -1; t <= 1.001; t += 0.25) { const aa = a + t * spread; const rr = L * (0.82 + Math.abs(Math.sin(t * 7)) * 0.18); fan.push({ x: c.x + Math.cos(aa) * rr, y: c.y + Math.sin(aa) * rr }); }
      const lit = ux * light.x + uy * light.y > 0;
      g.save(); g.beginPath(); pathPoly(g, fan); g.clip(); markerStrokes(g, boxOf(fan), lit ? pal.light : pal.mid, { r, w: w * 0.6, alpha: 0.85 }); if (!lit) markerStrokes(g, boxOf(fan), pal.deep, { r, w: w * 0.4, alpha: 0.4, flat: true }); g.restore();
      g.strokeStyle = INK; g.lineWidth = inkW; g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(c.x + ux * L * 0.95, c.y + uy * L * 0.95); g.stroke();
      g.lineWidth = inkW * 0.6; for (let t = -1; t <= 1.001; t += 0.5) { const aa = a + t * spread; g.beginPath(); g.moveTo(c.x + ux * L * 0.45, c.y + uy * L * 0.45); g.lineTo(c.x + Math.cos(aa) * L * 0.9, c.y + Math.sin(aa) * L * 0.9); g.stroke(); }
    }
    if (!fern) { g.fillStyle = INK; g.beginPath(); g.arc(c.x, c.y, Math.max(1.2, R * 0.06), 0, 7); g.fill(); }
    g.restore(); return;
  }
  // structure first for open canopies: branches from the stems out to each clump, showing through the marker
  const nStems = Math.max(1, ch.stems || 1); const stems = [];
  for (let i = 0; i < nStems; i++) { const a = (i / nStems) * Math.PI * 2 + r(); const d = nStems > 1 ? R * (0.06 + r() * 0.08) : 0; stems.push({ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d }); }
  if (ch.open) {
    g.strokeStyle = INK; g.globalAlpha = 0.55; g.lineWidth = inkW;
    for (const k of pl.cl) {
      const s0 = stems[Math.floor(r() * stems.length)]; const mx = (s0.x + k.x) / 2 + (r() - 0.5) * k.r * 0.6, my = (s0.y + k.y) / 2 + (r() - 0.5) * k.r * 0.6;
      g.beginPath(); g.moveTo(s0.x, s0.y); g.quadraticCurveTo(mx, my, k.x + (r() - 0.5) * k.r * 0.4, k.y + (r() - 0.5) * k.r * 0.4); g.stroke();
    }
    g.globalAlpha = 1;
  }
  // one coherent dome of light across the whole canopy (clipped to the clumps), then each clump's own shade crescent
  const multi = pl.cl.length > 1; const ob = boxOf(clumpPaths.flat());
  const clipUnion = () => { g.beginPath(); for (const cp of clumpPaths) pathPoly(g, cp); g.clip(); };
  const exclude = (pts) => { g.beginPath(); g.rect(-1e5, -1e5, 2e5, 2e5); pathPoly(g, pts); g.clip('evenodd'); };
  const hc = { x: c.x + light.x * R * 0.3, y: c.y + light.y * R * 0.3 }; const hiB = blob(hc, R * (multiHi(habit) + r() * 0.06), r, 16, 0.14);
  g.save(); clipUnion(); exclude(hiB); markerStrokes(g, ob, pal.light, { r, w, alpha: 0.75, ang: -0.62 + (r() - 0.5) * 0.5 }); g.restore();
  g.save(); clipUnion(); g.beginPath(); pathPoly(g, hiB); g.clip(); markerStrokes(g, ob, pal.hi, { r, w, alpha: 0.35, flat: true }); g.restore();
  g.save(); clipUnion(); exclude(blob({ x: c.x + light.x * R * 0.5, y: c.y + light.y * R * 0.5 }, R * 0.84, r, 48, 0.13)); markerStrokes(g, ob, pal.mid, { r, w: w * 0.8, alpha: 0.8, ang: -0.62 + (r() - 0.5) * 0.6 }); g.restore();
  g.save(); clipUnion(); exclude(blob({ x: c.x + light.x * R * 0.28, y: c.y + light.y * R * 0.28 }, R * 0.97, r, 48, 0.1)); markerStrokes(g, ob, pal.deep, { r, w: w * 0.6, alpha: ch.open ? 0.6 : 0.85 }); g.restore();
  if (multi) pl.cl.forEach((k, i) => {
    if (habit === 'mound' && i === 0) return;
    g.save(); g.beginPath(); pathPoly(g, clumpPaths[i]); g.clip(); exclude(blob({ x: k.x + light.x * k.r * 0.4, y: k.y + light.y * k.r * 0.4 }, k.r * 0.9, r, 14, 0.08));
    markerStrokes(g, boxOf(clumpPaths[i]), pal.deep, { r, w: Math.max(1.5, k.r * 0.5), alpha: 0.45, flat: true }); g.restore();
  });
  const outs = clumpPaths;
  if (habit === 'column') {
    g.strokeStyle = pal.dark; g.lineWidth = inkW * 0.8; g.beginPath();
    for (let t = 0; t < 7 * Math.PI; t += 0.2) { const rr = R * 0.92 * (t / (7 * Math.PI)); const x = c.x + Math.cos(t) * rr, y = c.y + Math.sin(t) * rr; t ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    g.strokeStyle = INK; g.lineWidth = inkW; g.beginPath(); pathPoly(g, outs[0]); g.stroke();
    g.restore(); return;
  }
  // thin lit-side outline along the outer edge of the canopy only
  g.strokeStyle = INK; g.lineWidth = inkW * 0.75; g.globalAlpha = 0.8;
  clumpPaths.forEach((cp, i) => {
    let run = [];
    const flush = () => { if (run.length > 1) { g.beginPath(); run.forEach((q, j) => (j ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.stroke(); } run = []; };
    for (const q of [...cp, cp[0]]) {
      const outer = pl.cl.every((k, j) => j === i || Math.hypot(q.x - k.x, q.y - k.y) > k.r * 0.98);
      const lit = ((q.x - pl.cl[i].x) * light.x + (q.y - pl.cl[i].y) * light.y) / pl.cl[i].r > -0.25;
      if (outer && lit) run.push(q); else flush();
    }
    flush();
  });
  g.globalAlpha = 1;
  const tex = ch.tex || 'medium';
  if (habit === 'mound') texture(g, { x: c.x, y: c.y, r: R * 0.97 }, tex, shadeAng, r, { inkW: R < ppi * 0.3 ? inkW * 0.85 : inkW, loop, pal, span: R < ppi * 0.3 ? 0.35 : undefined });
  else for (const k of pl.cl) { const side = ((k.x - c.x) * shade.x + (k.y - c.y) * shade.y) / R; if (side < -0.15 && pl.cl.length > 3) continue; texture(g, k, tex, shadeAng, r, { inkW: inkW * 0.9, loop: loop * Math.max(0.5, Math.min(1, k.r / (R * 0.4))), pal, span: 0.35 + r() * 0.15 }); }
  if (habit === 'weeping') {
    g.strokeStyle = pal.dark; g.lineWidth = inkW * 0.7;
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2 + r() * 0.2; g.beginPath(); g.moveTo(c.x + Math.cos(a) * R * 0.25, c.y + Math.sin(a) * R * 0.25); g.quadraticCurveTo(c.x + Math.cos(a + 0.15) * R * 0.7, c.y + Math.sin(a + 0.15) * R * 0.7, c.x + Math.cos(a) * R * 1.02, c.y + Math.sin(a) * R * 1.02); g.stroke(); }
  }
  // visible trunks in open, multi-stem plants
  if (ch.open || nStems > 1) { g.fillStyle = INK; for (const s0 of stems) { g.beginPath(); g.arc(s0.x, s0.y, Math.max(0.9, Math.min(R * 0.035, ppi * 0.02)), 0, 7); g.fill(); } }
  bloom(g, pl, pal, light, r, inkW, loop);
  g.restore();
}

// flowers: dabs of bloom color, mostly on the lit side, with a few ink dots
function bloom(g, pl, pal, light, r, inkW, loop) {
  const col = pl.ch.bloom; if (!col) return; const amt = pl.ch.bloomAmt ?? 0.45; const R = pl.R;
  const n = Math.round(Math.min(160, (R * R) / Math.max(4, loop * loop * 2.5)) * amt) + 2;
  g.save(); g.globalCompositeOperation = 'multiply';
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2; const d = Math.sqrt(r()) * R * 0.88; const x = pl.c.x + Math.cos(a) * d, y = pl.c.y + Math.sin(a) * d;
    const litness = ((x - pl.c.x) * light.x + (y - pl.c.y) * light.y) / R; if (r() > 0.55 + litness * 0.45) continue;
    g.globalAlpha = 0.75; g.fillStyle = col; g.beginPath(); g.ellipse(x, y, loop * (0.6 + r() * 0.6), loop * (0.45 + r() * 0.4), r() * 3, 0, 7); g.fill();
  }
  g.globalCompositeOperation = 'source-over'; g.fillStyle = INK; g.globalAlpha = 0.7;
  for (let i = 0; i < n * 0.3; i++) { const a = r() * Math.PI * 2; const d = Math.sqrt(r()) * R * 0.85; g.fillRect(pl.c.x + Math.cos(a) * d, pl.c.y + Math.sin(a) * d, inkW * 1.3, inkW * 1.3); }
  g.restore();
}

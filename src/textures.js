// Procedural, tileable material textures drawn on canvas (no image downloads needed).
const S = 512;

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// periodic value noise on an integer lattice of size `per`
function makeNoise(seed, per) {
  const r = rng(seed); const g = new Float32Array(per * per); for (let i = 0; i < g.length; i++) g[i] = r();
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y); const xf = sm(x - xi), yf = sm(y - yi);
    const X0 = ((xi % per) + per) % per, Y0 = ((yi % per) + per) % per, X1 = (X0 + 1) % per, Y1 = (Y0 + 1) % per;
    const a = g[Y0 * per + X0], b = g[Y0 * per + X1], c = g[Y1 * per + X0], d = g[Y1 * per + X1];
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}
// fractal noise, tileable over the S x S texture: base lattice `cells` per tile
function fbm(seed, cells, oct = 4) {
  const ns = []; for (let o = 0; o < oct; o++) ns.push(makeNoise(seed + o * 101, cells << o));
  return (x, y) => { let v = 0, a = 0.5, t = 0; for (let o = 0; o < oct; o++) { const f = (cells << o) / S; v += ns[o](x * f, y * f) * a; t += a; a *= 0.5; } return v / t; };
}

function hex(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

function pixels(fn) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d'); const img = ctx.createImageData(S, S); const d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const col = fn(x, y); const i = (y * S + x) * 4;
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); return c;
}

// draw a shape at x,y and its wrapped copies so the tile stays seamless
function wrapDraw(ctx, x, y, r, draw) {
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
    if (x + dx < -r || x + dx > S + r || y + dy < -r || y + dy > S + r) continue;
    draw(x + dx, y + dy);
  }
}

const GEN = {
  wood: (o) => {
    const light = hex(o.c1), dark = hex(o.c2); const n = fbm(o.seed || 3, 4, 4); const n2 = fbm((o.seed || 3) + 9, 2, 3);
    const k = o.rings || 9;
    return pixels((x, y) => {
      const w = n(x * 0.25, y * 2) * 6 + n2(x, y) * 3;
      const s = 0.5 + 0.5 * Math.sin((y / S) * Math.PI * 2 * k + w);
      const fine = n(x * 4, y * 0.5);
      const t = Math.pow(s, 2.2) * 0.75 + fine * 0.25;
      return mix(light, dark, t);
    });
  },
  boards: (o) => {
    const base = GEN.wood(o); const c = base.getContext('2d');
    const bw = S / o.count; c.fillStyle = o.gap || 'rgba(40,28,18,0.85)';
    const r = rng(o.seed || 5);
    for (let i = 0; i < o.count; i++) {
      c.fillRect(0, i * bw, S, Math.max(2, bw * (o.gapRatio || 0.045)));
      c.fillStyle = `rgba(${r() < 0.5 ? '255,240,220' : '60,40,20'},${0.04 + r() * 0.08})`; c.fillRect(0, i * bw, S, bw);
      c.fillStyle = o.gap || 'rgba(40,28,18,0.85)';
      if (o.butt) { const x = r() * S; c.fillRect(x, i * bw, 2, bw); }
    }
    return base;
  },
  noise: (o) => {
    const a = hex(o.c1), b = hex(o.c2); const n = fbm(o.seed || 7, o.cells || 8, 5); const r = rng(o.seed || 7);
    return pixels((x, y) => { let t = n(x, y); t = (t - 0.5) * (o.contrast || 1.6) + 0.5; if (o.speck && r() < o.speck) t += (r() - 0.5) * 1.2; return mix(a, b, Math.max(0, Math.min(1, t))); });
  },
  brick: (o) => {
    const c = document.createElement('canvas'); c.width = c.height = S; const ctx = c.getContext('2d');
    ctx.fillStyle = o.mortar; ctx.fillRect(0, 0, S, S);
    const rows = 4, cols = 2; const bh = S / rows, bw = S / cols, m = 8; const r = rng(11);
    const base = hex(o.c1), alt = hex(o.c2);
    for (let i = 0; i < rows; i++) for (let j = -1; j < cols; j++) {
      const x = j * bw + (i % 2 ? bw / 2 : 0); const t = r();
      const col = mix(base, alt, t);
      ctx.fillStyle = `rgb(${col.map(Math.round).join(',')})`;
      ctx.fillRect(x + m / 2, i * bh + m / 2, bw - m, bh - m);
    }
    grain(ctx, 0.12, 21);
    return c;
  },
  pavers: (o) => {
    const c = document.createElement('canvas'); c.width = c.height = S; const ctx = c.getContext('2d');
    ctx.fillStyle = o.joint; ctx.fillRect(0, 0, S, S);
    const n = o.n || 2; const sz = S / n; const r = rng(13); const a = hex(o.c1), b = hex(o.c2);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const col = mix(a, b, r()); ctx.fillStyle = `rgb(${col.map(Math.round).join(',')})`;
      ctx.fillRect(j * sz + 5, i * sz + 5, sz - 10, sz - 10);
    }
    grain(ctx, 0.18, 17);
    return c;
  },
  stone: (o) => {
    // tileable voronoi flagstone
    const r = rng(o.seed || 19); const g = 5; const pts = [];
    for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) pts.push([(j + 0.15 + r() * 0.7) * S / g, (i + 0.15 + r() * 0.7) * S / g, r()]);
    const a = hex(o.c1), b = hex(o.c2), jc = hex(o.joint); const n = fbm(23, 8, 3);
    return pixels((x, y) => {
      let d1 = 1e9, d2 = 1e9, k = 0;
      for (const p of pts) for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
        const d = Math.hypot(x - p[0] - dx, y - p[1] - dy);
        if (d < d1) { d2 = d1; d1 = d; k = p[2]; } else if (d < d2) d2 = d;
      }
      if (d2 - d1 < 7) return jc;
      return mix(mix(a, b, k), [0, 0, 0], (n(x, y) - 0.5) * 0.35);
    });
  },
  scatter: (o) => {
    const c = document.createElement('canvas'); c.width = c.height = S; const ctx = c.getContext('2d');
    ctx.fillStyle = o.bg; ctx.fillRect(0, 0, S, S);
    const r = rng(o.seed || 29); const cols = o.colors;
    for (let i = 0; i < o.count; i++) {
      const x = r() * S, y = r() * S; const col = cols[Math.floor(r() * cols.length)];
      const len = o.len[0] + r() * (o.len[1] - o.len[0]); const ang = o.angle != null ? o.angle + (r() - 0.5) * o.spread : r() * Math.PI * 2;
      const w = o.width[0] + r() * (o.width[1] - o.width[0]);
      wrapDraw(ctx, x, y, len, (X, Y) => {
        ctx.save(); ctx.translate(X, Y); ctx.rotate(ang); ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(0, 0, len / 2, w / 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      });
    }
    return c;
  },
  shingles: (o) => {
    const c = document.createElement('canvas'); c.width = c.height = S; const ctx = c.getContext('2d');
    const rows = 6, tabs = 4; const rh = S / rows, tw = S / tabs; const r = rng(31); const a = hex(o.c1), b = hex(o.c2);
    for (let i = 0; i < rows; i++) for (let j = -1; j <= tabs; j++) {
      const x = j * tw + (i % 2 ? tw / 2 : 0); const col = mix(a, b, r());
      ctx.fillStyle = `rgb(${col.map(Math.round).join(',')})`; ctx.fillRect(x, i * rh, tw - 3, rh);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x, i * rh + rh - 4, tw, 4);
    }
    grain(ctx, 0.25, 37);
    return c;
  },
  water: (o) => {
    const a = hex(o.c1), b = hex(o.c2); const n = fbm(41, 4, 4);
    return pixels((x, y) => { const w = Math.sin((y / S) * Math.PI * 16 + n(x, y) * 10) * 0.5 + 0.5; return mix(a, b, Math.pow(w, 3) * 0.6 + n(x * 2, y * 2) * 0.4); });
  },
  brushed: (o) => {
    const a = hex(o.c1), b = hex(o.c2); const n = fbm(43, 64, 2);
    return pixels((x, y) => mix(a, b, n(x * 0.05, y * 4) * 0.8 + 0.1));
  },
};

function grain(ctx, amt, seed) {
  const img = ctx.getImageData(0, 0, S, S); const d = img.data; const n = fbm(seed, 16, 3); const r = rng(seed);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4; const k = 1 + (n(x, y) - 0.5) * amt * 2 + (r() - 0.5) * amt * 0.5;
    d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
  }
  ctx.putImageData(img, 0, 0);
}

// Material library: size is the real-world tile size in inches [u, v]
export const MATERIAL_PRESETS = [
  { id: 'pine', name: 'Pine', color: '#d9b77e', gen: 'wood', o: { c1: '#e4c58f', c2: '#b98a4c', rings: 7 }, size: [24, 12], group: 'Wood' },
  { id: 'oak', name: 'White oak', color: '#c39a66', gen: 'wood', o: { c1: '#d0ab79', c2: '#8f6a3d', rings: 11, seed: 5 }, size: [24, 12], group: 'Wood' },
  { id: 'walnut', name: 'Walnut', color: '#6b4a33', gen: 'wood', o: { c1: '#7a5639', c2: '#3e2817', rings: 9, seed: 8 }, size: [24, 12], group: 'Wood' },
  { id: 'cedar', name: 'Cedar', color: '#b06e45', gen: 'wood', o: { c1: '#c58257', c2: '#83492a', rings: 8, seed: 12 }, size: [24, 12], group: 'Wood' },
  { id: 'redwood', name: 'Redwood', color: '#93503a', gen: 'wood', o: { c1: '#a85c42', c2: '#6a3122', rings: 10, seed: 15 }, size: [24, 12], group: 'Wood' },
  { id: 'plywood', name: 'Plywood', color: '#dcc195', gen: 'wood', o: { c1: '#e6cfa6', c2: '#c09a62', rings: 4, seed: 21 }, size: [48, 48], group: 'Wood' },
  { id: 'decking', name: 'Deck boards', color: '#a8774f', gen: 'boards', o: { c1: '#b8875c', c2: '#7c5233', rings: 14, count: 4, butt: true, seed: 2 }, size: [96, 23], group: 'Wood' },
  { id: 'siding', name: 'Lap siding', color: '#c9c3b3', gen: 'boards', o: { c1: '#d6d0c0', c2: '#b8b19e', rings: 3, count: 6, gap: 'rgba(60,55,45,0.55)', gapRatio: 0.12, seed: 9 }, size: [48, 36], group: 'Building' },
  { id: 'brick', name: 'Brick', color: '#9c4f3a', gen: 'brick', o: { c1: '#a65640', c2: '#7f3b2b', mortar: '#cfc6b8' }, size: [16, 10.67], group: 'Building' },
  { id: 'concrete', name: 'Concrete', color: '#a9a8a2', gen: 'noise', o: { c1: '#b7b6b0', c2: '#8f8e88', cells: 8, contrast: 1.4, speck: 0.03 }, size: [72, 72], group: 'Building' },
  { id: 'stucco', name: 'Stucco', color: '#e3dccd', gen: 'noise', o: { c1: '#ece6d8', c2: '#c9c0ac', cells: 32, contrast: 2, speck: 0.08 }, size: [48, 48], group: 'Building' },
  { id: 'shingles', name: 'Roof shingles', color: '#4f4d4a', gen: 'shingles', o: { c1: '#5a5754', c2: '#3a3836' }, size: [48, 30], group: 'Building' },
  { id: 'steel', name: 'Brushed steel', color: '#9da3a8', gen: 'brushed', o: { c1: '#b9bec2', c2: '#7d8388' }, size: [24, 24], group: 'Building' },
  { id: 'glass', name: 'Glass', color: '#9fc3d6', opacity: 0.35, group: 'Building' },
  { id: 'grass', name: 'Lawn', color: '#6e8f3e', gen: 'scatter', o: { bg: '#5f7f35', colors: ['#7a9a45', '#4f6e2a', '#8aa955', '#668a36'], count: 9000, len: [6, 16], width: [1, 2.2], seed: 3 }, size: [36, 36], group: 'Landscape' },
  { id: 'mulch', name: 'Bark mulch', color: '#5e3e2a', gen: 'scatter', o: { bg: '#4a3020', colors: ['#6b4630', '#3b2416', '#7d5638', '#55361f'], count: 3500, len: [8, 26], width: [3, 6], seed: 7 }, size: [24, 24], group: 'Landscape' },
  { id: 'gravel', name: 'Gravel', color: '#a19a8f', gen: 'scatter', o: { bg: '#8a8379', colors: ['#bdb6aa', '#9b9387', '#d0cabf', '#7d766c', '#aaa294'], count: 4200, len: [7, 15], width: [5, 11], seed: 9 }, size: [18, 18], group: 'Landscape' },
  { id: 'dg', name: 'Decomposed granite', color: '#c4a77d', gen: 'noise', o: { c1: '#d1b58b', c2: '#a88a5e', cells: 64, contrast: 1.8, speck: 0.15 }, size: [24, 24], group: 'Landscape' },
  { id: 'soil', name: 'Soil', color: '#6a5039', gen: 'noise', o: { c1: '#77593f', c2: '#4b3726', cells: 16, contrast: 1.7, speck: 0.1 }, size: [36, 36], group: 'Landscape' },
  { id: 'flagstone', name: 'Flagstone', color: '#a39a86', gen: 'stone', o: { c1: '#b3a993', c2: '#8a7f6c', joint: '#6b6457' }, size: [60, 60], group: 'Landscape' },
  { id: 'pavers', name: 'Pavers 12″', color: '#9e9c96', gen: 'pavers', o: { c1: '#adaba5', c2: '#8d8a83', joint: '#6f6c66', n: 2 }, size: [24, 24], group: 'Landscape' },
  { id: 'asphalt', name: 'Asphalt', color: '#4a4a4a', gen: 'noise', o: { c1: '#555553', c2: '#2f2f2e', cells: 64, contrast: 1.5, speck: 0.2 }, size: [36, 36], group: 'Landscape' },
  { id: 'water', name: 'Water', color: '#4f86a6', gen: 'water', o: { c1: '#3f7898', c2: '#8cc0d6' }, size: [72, 72], opacity: 0.85, group: 'Landscape' },
  { id: 'foliage', name: 'Foliage', color: '#4c6b34', gen: 'scatter', o: { bg: '#3d5a2a', colors: ['#5c7f3c', '#2f4a20', '#6d8f45', '#46672e'], count: 2500, len: [10, 22], width: [6, 12], seed: 15 }, size: [36, 36], group: 'Landscape' },
];

export const COLOR_SWATCHES = ['#f2efe8', '#d8d4cb', '#8c8a85', '#3b3a38', '#c7533c', '#d99a3e', '#e3c95a', '#7e9c4a', '#4f8a7a', '#4a78a8', '#6b5a9c', '#a85a7c'];

const cache = new Map();
export function textureCanvas(mat) {
  if (!mat.gen) return null;
  if (!cache.has(mat.id)) cache.set(mat.id, GEN[mat.gen](mat.o || {}));
  return cache.get(mat.id);
}

// paper used as the background of sketch styles
export function paperCanvas(tint = '#f4f0e6') {
  const W = 1024; const c = document.createElement('canvas'); c.width = c.height = W; const ctx = c.getContext('2d');
  ctx.fillStyle = tint; ctx.fillRect(0, 0, W, W);
  const img = ctx.getImageData(0, 0, W, W); const d = img.data; const r = rng(77); const n = fbm(5, 6, 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; const k = 1 + (n(x / 2, y / 2) - 0.5) * 0.05 + (r() - 0.5) * 0.035;
    d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = 0.05; ctx.strokeStyle = '#8a7d63';
  for (let i = 0; i < 600; i++) { const x = r() * W, y = r() * W, a = r() * Math.PI, l = 4 + r() * 14; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
  return c;
}

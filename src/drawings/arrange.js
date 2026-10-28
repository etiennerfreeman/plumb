// Planar arrangement: split a set of 2D segments at every crossing and return the enclosed faces (with holes).
const EPS = 1e-3;

export function arrange(segs) {
  // ---- vertices (merged by grid hash) ----
  const verts = []; const grid = new Map(); const cell = EPS * 4;
  const vid = (p) => {
    const gx = Math.round(p.x / cell), gy = Math.round(p.y / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const l = grid.get(gx + dx + ',' + (gy + dy)); if (!l) continue;
      for (const i of l) if (Math.abs(verts[i].x - p.x) < EPS && Math.abs(verts[i].y - p.y) < EPS) return i;
    }
    const i = verts.length; verts.push({ x: p.x, y: p.y }); const k = gx + ',' + gy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); return i;
  };
  // ---- split every segment at crossings and at vertices lying on it ----
  const S = segs.filter((s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) > EPS).map((s) => ({ ...s, ts: [0, 1], box: [Math.min(s.a.x, s.b.x) - EPS, Math.min(s.a.y, s.b.y) - EPS, Math.max(s.a.x, s.b.x) + EPS, Math.max(s.a.y, s.b.y) + EPS] }));
  // spatial bucketing to keep it near-linear for big drawings
  const bucket = new Map(); const B = (() => { let w = 0; for (const s of S) w = Math.max(w, s.box[2] - s.box[0], s.box[3] - s.box[1]); return Math.max(12, w / 4); })();
  S.forEach((s, i) => { for (let x = Math.floor(s.box[0] / B); x <= Math.floor(s.box[2] / B); x++) for (let y = Math.floor(s.box[1] / B); y <= Math.floor(s.box[3] / B); y++) { const k = x + ',' + y; if (!bucket.has(k)) bucket.set(k, []); bucket.get(k).push(i); } });
  const seen = new Set();
  for (const list of bucket.values()) for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const i = Math.min(list[a], list[b]), j = Math.max(list[a], list[b]); const key = i * 1e7 + j; if (seen.has(key)) continue; seen.add(key);
    const s = S[i], t = S[j];
    if (s.box[2] < t.box[0] || t.box[2] < s.box[0] || s.box[3] < t.box[1] || t.box[3] < s.box[1]) continue;
    const r = { x: s.b.x - s.a.x, y: s.b.y - s.a.y }, q = { x: t.b.x - t.a.x, y: t.b.y - t.a.y };
    const den = r.x * q.y - r.y * q.x; const ca = { x: t.a.x - s.a.x, y: t.a.y - s.a.y };
    const Ls = Math.hypot(r.x, r.y), Lt = Math.hypot(q.x, q.y);
    if (Math.abs(den) > 1e-9 * Ls * Lt) {
      const u = (ca.x * q.y - ca.y * q.x) / den, v = (ca.x * r.y - ca.y * r.x) / den;
      const eu = EPS / Ls, ev = EPS / Lt;
      if (u > -eu && u < 1 + eu && v > -ev && v < 1 + ev) { s.ts.push(Math.min(1, Math.max(0, u))); t.ts.push(Math.min(1, Math.max(0, v))); }
    } else {
      // collinear overlap: split each at the other's endpoints
      const dist = Math.abs(ca.x * r.y - ca.y * r.x) / Ls; if (dist > EPS) continue;
      for (const [A, Bs, L] of [[s, t, Ls], [t, s, Lt]]) for (const p of [Bs.a, Bs.b]) { const d = { x: A.b.x - A.a.x, y: A.b.y - A.a.y }; const tt = ((p.x - A.a.x) * d.x + (p.y - A.a.y) * d.y) / (L * L); if (tt > EPS / L && tt < 1 - EPS / L) A.ts.push(tt); }
    }
  }
  const edges = new Map();
  for (const s of S) {
    const ts = [...new Set(s.ts.map((t) => Math.round(t * 1e9) / 1e9))].sort((a, b) => a - b);
    let prev = vid(s.a);
    for (let k = 1; k < ts.length; k++) {
      const p = { x: s.a.x + (s.b.x - s.a.x) * ts[k], y: s.a.y + (s.b.y - s.a.y) * ts[k] };
      const cur = k === ts.length - 1 ? vid(s.b) : vid(p);
      if (cur !== prev) { const key = prev < cur ? prev + '_' + cur : cur + '_' + prev; if (!edges.has(key)) edges.set(key, { a: Math.min(prev, cur), b: Math.max(prev, cur), tag: s.tag }); }
      prev = cur;
    }
  }
  // ---- prune dangling edges ----
  const adj = new Map(); const link = (a, b) => { if (!adj.has(a)) adj.set(a, new Set()); adj.get(a).add(b); };
  for (const e of edges.values()) { link(e.a, e.b); link(e.b, e.a); }
  let changed = true;
  while (changed) { changed = false; for (const [v, s] of adj) if (s.size < 2) { for (const o of s) adj.get(o)?.delete(v); adj.delete(v); changed = true; } }
  // ---- trace faces: keep the face on the left, at each vertex take the neighbor just clockwise of where we came from ----
  const order = new Map();
  for (const [v, s] of adj) { const p = verts[v]; order.set(v, [...s].sort((a, b) => Math.atan2(verts[a].y - p.y, verts[a].x - p.x) - Math.atan2(verts[b].y - p.y, verts[b].x - p.x))); }
  const used = new Set(); const cycles = [];
  for (const [v, ns] of order) for (const w of ns) {
    if (used.has(v + '>' + w)) continue;
    const cyc = []; let a = v, b = w; let guard = 0;
    while (!used.has(a + '>' + b) && guard++ < 100000) {
      used.add(a + '>' + b); cyc.push(a);
      const nb = order.get(b); const i = nb.indexOf(a); const c = nb[(i - 1 + nb.length) % nb.length];
      a = b; b = c;
    }
    if (cyc.length >= 3) cycles.push(cyc);
  }
  const area = (c) => { let s = 0; for (let i = 0; i < c.length; i++) { const p = verts[c[i]], q = verts[c[(i + 1) % c.length]]; s += p.x * q.y - q.x * p.y; } return s / 2; };
  // components (to stop a hole being assigned to its own outline)
  const comp = new Map(); let nc = 0;
  for (const v of adj.keys()) { if (comp.has(v)) continue; const st = [v]; comp.set(v, nc); while (st.length) { const x = st.pop(); for (const y of adj.get(x)) if (!comp.has(y)) { comp.set(y, nc); st.push(y); } } nc++; }
  const faces = []; const outers = [];
  for (const c of cycles) { const A = area(c); if (A > EPS * EPS) faces.push({ outer: c, holes: [], area: A, comp: comp.get(c[0]) }); else if (A < -EPS * EPS) outers.push({ loop: c, comp: comp.get(c[0]) }); }
  const pip = (poly, p) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = verts[poly[i]], b = verts[poly[j]]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) ins = !ins; } return ins; };
  for (const o of outers) {
    const p = verts[o.loop[0]]; let best = null;
    for (const f of faces) if (f.comp !== o.comp && f.area < (best?.area ?? Infinity) && pip(f.outer, p)) best = f;
    if (best) best.holes.push(o.loop.slice());
  }
  return { verts, edges: [...edges.values()], faces };
}

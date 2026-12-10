// Splines: cubic B-splines (NURBS with equal weights), like AutoCAD's SPLINE.
//   method 'fit' — the curve passes through the points you click (global interpolation, chord-length parameters)
//   method 'cv'  — the points are control vertices: the curve is pulled toward them, through only the first and last
// Closed splines are periodic (smooth all the way round). Everything else in Plumb sees a spline as the polyline
// splinePts() returns, finely enough sampled for drawing, snapping and printing.
const DEG = 3;

// de Boor: point at u on the B-spline with control points P, knots U, degree p
function deBoor(P, U, p, u) {
  let k = p; const n = P.length - 1;
  if (u >= U[n + 1]) k = n; else while (k < n && !(u >= U[k] && u < U[k + 1])) k++;
  const d = []; for (let j = 0; j <= p; j++) d.push({ ...P[k - p + j] });
  for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) {
    const i = k - p + j; const den = U[i + p - r + 1] - U[i]; const a = den ? (u - U[i]) / den : 0;
    d[j] = { x: (1 - a) * d[j - 1].x + a * d[j].x, y: (1 - a) * d[j - 1].y + a * d[j].y };
  }
  return d[p];
}
// basis functions N_{i,p}(u) for all i (for building the interpolation system)
function basis(U, p, n, u) {
  const N = new Array(n + 1).fill(0);
  if (u >= U[n + 1]) { N[n] = 1; return N; }
  for (let i = 0; i <= n; i++) {
    // Cox–de Boor, small n so the simple recursion is fine
    const f = (i0, k) => { if (k === 0) return u >= U[i0] && u < U[i0 + 1] ? 1 : 0; const a = U[i0 + k] - U[i0], b = U[i0 + k + 1] - U[i0 + 1]; return (a ? ((u - U[i0]) / a) * f(i0, k - 1) : 0) + (b ? ((U[i0 + k + 1] - u) / b) * f(i0 + 1, k - 1) : 0); };
    N[i] = f(i, p);
  }
  return N;
}
// solve A x = b (dense, partial pivoting); b holds points
function solve(A, B) {
  const n = A.length; const M = A.map((r, i) => [...r, B[i].x, B[i].y]);
  for (let c = 0; c < n; c++) {
    let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]]; const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / d; if (f) for (let k = c; k < n + 2; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => ({ x: r[n] / (r[i] || 1e-12), y: r[n + 1] / (r[i] || 1e-12) }));
}
const clampedKnots = (n, p) => { const m = n + p + 1; const U = []; for (let i = 0; i <= m; i++) U.push(i <= p ? 0 : i >= m - p ? 1 : (i - p) / (n - p + 1)); return U; };

// open curve through Q (Piegl & Tiller 9.2.1: chord-length parameters, knots by averaging)
function interpolate(Q) {
  const n = Q.length - 1; const p = Math.min(DEG, n);
  const d = []; let L = 0; for (let k = 1; k <= n; k++) { const s = Math.hypot(Q[k].x - Q[k - 1].x, Q[k].y - Q[k - 1].y) || 1e-9; d.push(s); L += s; }
  const u = [0]; for (let k = 1; k < n; k++) u.push(u[k - 1] + d[k - 1] / L); u.push(1);
  const U = []; for (let i = 0; i <= p; i++) U.push(0); for (let j = 1; j <= n - p; j++) { let s = 0; for (let i = j; i < j + p; i++) s += u[i]; U.push(s / p); } for (let i = 0; i <= p; i++) U.push(1);
  const A = u.map((uk) => basis(U, p, n, uk)); return { P: solve(A, Q), U, p, u };
}
// closed (periodic) uniform cubic through Q: (P[i-1] + 4 P[i] + P[i+1]) / 6 = Q[i], cyclic
function interpolateClosed(Q) {
  const n = Q.length; const A = Q.map((_, i) => { const r = new Array(n).fill(0); r[(i - 1 + n) % n] += 1 / 6; r[i] += 4 / 6; r[(i + 1) % n] += 1 / 6; return r; });
  return solve(A, Q);
}
// a periodic uniform cubic from control points C (closed CV curve)
function periodicPts(C, per) {
  const n = C.length; const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = C[(i - 1 + n) % n], p1 = C[i], p2 = C[(i + 1) % n], p3 = C[(i + 2) % n];
    for (let s = 0; s < per; s++) {
      const t = s / per, t2 = t * t, t3 = t2 * t;
      const b0 = (1 - t) ** 3 / 6, b1 = (3 * t3 - 6 * t2 + 4) / 6, b2 = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, b3 = t3 / 6;
      out.push({ x: b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x, y: b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y });
    }
  }
  out.push({ ...out[0] }); return out;
}

const cache = new WeakMap();
// the curve as a polyline (closed curves repeat their first point at the end)
export function splinePts(e) {
  const hit = cache.get(e); const key = JSON.stringify([e.pts, e.method, e.closed]); if (hit && hit.key === key) return hit.pts;
  const Q = e.pts || []; let pts;
  if (Q.length < 2) pts = Q.map((q) => ({ ...q }));
  else if (Q.length === 2 && !e.closed) pts = [{ ...Q[0] }, { ...Q[1] }];
  else if (e.closed && Q.length >= 3) pts = periodicPts(e.method === 'cv' ? Q : interpolateClosed(Q), 24);
  else {
    const { P, U, p, u } = e.method === 'cv' ? { P: Q, U: clampedKnots(Q.length - 1, Math.min(DEG, Q.length - 1)), p: Math.min(DEG, Q.length - 1) } : interpolate(Q);
    const N = Math.max(24, (P.length - p) * 24); const us = new Set(); for (let i = 0; i <= N; i++) us.add(i / N);
    for (const v of u || []) us.add(v); // sample exactly at the fit points, so the drawn curve goes through them
    const fitAt = new Map((u || []).map((v, k) => [v, Q[k]]));
    pts = [...us].sort((a, b) => a - b).map((v) => (fitAt.has(v) ? { ...fitAt.get(v) } : deBoor(P, U, p, v)));
  }
  cache.set(e, { key, pts }); return pts;
}
export const splineLength = (e) => { const q = splinePts(e); let L = 0; for (let i = 1; i < q.length; i++) L += Math.hypot(q[i].x - q[i - 1].x, q[i].y - q[i - 1].y); return L; };

// Splines: cubic B-splines that pass through fit points, or are pulled toward control vertices; open or closed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splinePts, splineLength } from '../../src/drawings/spline.js';

const near = (pts, q) => Math.min(...pts.map((p) => Math.hypot(p.x - q.x, p.y - q.y)));
const Q = [{ x: 0, y: 0 }, { x: 30, y: 40 }, { x: 70, y: -10 }, { x: 100, y: 30 }, { x: 140, y: 0 }];

test('fit: the curve starts and ends on the end points and passes through every point', () => {
  const p = splinePts({ t: 'spline', method: 'fit', pts: Q });
  assert.deepEqual([p[0], p.at(-1)].map((q) => [+q.x.toFixed(6), +q.y.toFixed(6)]), [[0, 0], [140, 0]]);
  for (const q of Q) assert.ok(near(p, q) < 1e-6, `passes ${JSON.stringify(q)} (${near(p, q)})`);
});

test('control vertices: through the ends only, pulled toward the middle points; smooth (no sharp turns)', () => {
  const p = splinePts({ t: 'spline', method: 'cv', pts: Q });
  assert.ok(near(p, Q[0]) < 1e-6 && near(p, Q[4]) < 1e-6);
  assert.ok(near(p, Q[1]) > 3 && near(p, Q[2]) > 3, 'does not pass through the middle vertices');
  let worst = 0; for (let i = 1; i < p.length - 1; i++) { const a = Math.atan2(p[i].y - p[i - 1].y, p[i].x - p[i - 1].x), b = Math.atan2(p[i + 1].y - p[i].y, p[i + 1].x - p[i].x); let d = Math.abs(b - a); if (d > Math.PI) d = 2 * Math.PI - d; worst = Math.max(worst, d); }
  assert.ok(worst < 0.25, `turns smoothly (max ${worst.toFixed(3)} rad between samples)`);
});

test('closed fit: a smooth loop through every point, back to where it started', () => {
  const sq = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  const p = splinePts({ t: 'spline', method: 'fit', closed: true, pts: sq });
  assert.ok(Math.hypot(p[0].x - p.at(-1).x, p[0].y - p.at(-1).y) < 1e-9);
  for (const q of sq) assert.ok(near(p, q) < 1e-6, 'through each point');
  const L = splineLength({ t: 'spline', method: 'fit', closed: true, pts: sq }); assert.ok(L > 400 && L < 470, `a rounded loop through the corners, bulging past the square (${L.toFixed(1)})`);
});

test('two points make a straight line; a moved point changes the curve (no stale cache)', () => {
  assert.equal(splinePts({ t: 'spline', method: 'fit', pts: Q.slice(0, 2) }).length, 2);
  const e = { t: 'spline', method: 'fit', pts: Q.map((q) => ({ ...q })) }; const a = splinePts(e)[30];
  e.pts[2] = { x: 70, y: 60 }; const b = splinePts(e)[30]; assert.notDeepEqual(a, b);
});

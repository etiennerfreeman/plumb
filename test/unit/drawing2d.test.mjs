// 2D geometry used by Drawings (join, offset) and Sheets (dimensions).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../src/drawings/geom.js';
import { dimGeom, dimDirFor, dimText, dimIsOverridden, dimLabel } from '../../src/sheets/paint.js';

const line = (ax, ay, bx, by) => ({ t: 'line', a: G.P(ax, ay), b: G.P(bx, by), sheet: 's' });

test('JOIN: two touching collinear lines become one line', () => {
  const r = G.joinEnts([line(0, 0, 5, 0), line(5, 0, 9, 0)]);
  assert.equal(r.remove.length, 2); assert.equal(r.add.length, 1);
  assert.equal(r.add[0].t, 'line'); assert.deepEqual([r.add[0].a, r.add[0].b], [{ x: 0, y: 0 }, { x: 9, y: 0 }]);
});

test('JOIN: two lines meeting at a corner become a polyline', () => {
  const r = G.joinEnts([line(0, 0, 5, 0), line(5, 0, 5, 4)]);
  assert.equal(r.add.length, 1); assert.equal(r.add[0].t, 'pline'); assert.equal(r.add[0].pts.length, 3);
});

test('OFFSET: a line moves to the picked side', () => {
  const o = G.offsetEnt(line(0, 0, 10, 0), 2, G.P(3, 5));
  assert.deepEqual([o.a, o.b], [{ x: 0, y: 2 }, { x: 10, y: 2 }]);
  const u = G.offsetEnt(line(0, 0, 10, 0), 2, G.P(3, -5));
  assert.deepEqual([u.a.y, u.b.y], [-2, -2]);
});

test('Sheets dimensions: horizontal, vertical and aligned lengths', () => {
  const a = { x: 3, y: 5 }, b = { x: 6, y: 3.5 };
  assert.equal(dimGeom(a, b, 'h', 1).len, 3);
  assert.equal(dimGeom(a, b, 'v', 1).len, 1.5);
  assert.ok(Math.abs(dimGeom(a, b, 'aligned', 1).len - Math.hypot(3, 1.5)) < 1e-12);
});

test('Sheets dimensions: the dimension line is straight and parallel to what it measures', () => {
  const g = dimGeom({ x: 3, y: 5 }, { x: 6, y: 3.5 }, 'h', -2.5);
  assert.equal(g.A2.y, g.B2.y); // horizontal dimension line
  assert.equal(g.A2.x, 3); assert.equal(g.B2.x, 6);
});

test('Sheets dimensions: cursor position picks the kind, like DIMLINEAR', () => {
  const a = { x: 3, y: 5 }, b = { x: 6, y: 3.5 };
  assert.equal(dimDirFor(a, b, { x: 4, y: 2.5 }), 'h'); // above
  assert.equal(dimDirFor(a, b, { x: 4, y: 7 }), 'h'); // below
  assert.equal(dimDirFor(a, b, { x: 7, y: 4.5 }), 'v'); // right
  assert.equal(dimDirFor(a, b, { x: 2.5, y: 2.4 }), 'aligned'); // past a corner
  assert.equal(dimDirFor({ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 2, y: -1 }), 'aligned'); // already horizontal
});

test('Sheets dimension text: <> is the measured length, like LayOut', () => {
  assert.equal(dimText('', '3′-4″'), '3′-4″');
  assert.equal(dimText('<>', '3′-4″'), '3′-4″');
  assert.equal(dimText('<> TYP.', '3′-4″'), '3′-4″ TYP.');
  assert.equal(dimText('≈ <> (verify)', '12″'), '≈ 12″ (verify)');
  assert.equal(dimText('VARIES', '12″'), 'VARIES');
  assert.equal(dimIsOverridden('VARIES'), true);
  assert.equal(dimIsOverridden('<> TYP.'), false);
  assert.equal(dimIsOverridden(''), false);
});

test('Sheets dimension text sits beside the line, never on it, and never reads upside down', () => {
  for (const [a, b, dir] of [[{ x: 7, y: 6 }, { x: 7, y: 8 }, 'v'], [{ x: 7, y: 8 }, { x: 7, y: 6 }, 'v'], [{ x: 3, y: 5 }, { x: 6, y: 5 }, 'h'], [{ x: 6, y: 5 }, { x: 3, y: 5 }, 'h'], [{ x: 0, y: 0 }, { x: 3, y: 2 }, 'aligned'], [{ x: 3, y: 2 }, { x: 0, y: 0 }, 'aligned']]) {
    for (const off of [0.6, -0.6]) {
      const L = dimLabel({ dir, off, size: 8 }, a, b, null); const g = L.g;
      assert.ok(L.ang > -90 - 1e-9 && L.ang < 90 - 1e-9, `angle ${L.ang} reads left-to-right or bottom-to-top`);
      // the text's own up direction
      const r = (L.ang * Math.PI) / 180; const up = { x: Math.sin(r), y: -Math.cos(r) };
      // the baseline is on the up side of the dimension line, so the glyphs (which grow upward) clear it
      const d = (L.x - g.A2.x) * up.x + (L.y - g.A2.y) * up.y;
      assert.ok(d > 0.2 * L.size, `${dir} off ${off}: baseline ${d.toFixed(3)} in. above the line`);
    }
  }
});

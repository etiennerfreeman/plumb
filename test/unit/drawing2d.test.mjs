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

test('Sheets dimension text sits outside the dimension line (away from what is measured), never on it or upside down', () => {
  const cases = [[{ x: 7, y: 6 }, { x: 7, y: 8 }, 'v'], [{ x: 7, y: 8 }, { x: 7, y: 6 }, 'v'], [{ x: 3, y: 5 }, { x: 6, y: 5 }, 'h'], [{ x: 6, y: 5 }, { x: 3, y: 5 }, 'h'], [{ x: 0, y: 0 }, { x: 3, y: 2 }, 'aligned'], [{ x: 3, y: 2 }, { x: 0, y: 0 }, 'aligned'], [{ x: 5, y: 2 }, { x: 5.01, y: 6 }, 'aligned'], [{ x: 5.01, y: 6 }, { x: 5, y: 2 }, 'aligned']];
  for (const [a, b, dir] of cases) for (const off of [0.6, -0.6]) {
    const L = dimLabel({ dir, off, size: 8 }, a, b, null); const g = L.g;
    assert.ok(L.ang > -91 - 1e-9 && L.ang <= 89, `${dir} angle ${L.ang} reads left-to-right or bottom-to-top`);
    // the feature side: from the dimension line back toward the measured points
    const toFeature = { x: a.x - g.A2.x, y: a.y - g.A2.y };
    const side = (p) => -((p.x - g.A2.x) * toFeature.x + (p.y - g.A2.y) * toFeature.y);
    const top = { x: L.x + L.up.x * L.size * 0.72, y: L.y + L.up.y * L.size * 0.72 };
    assert.ok(side(L) > 0.02 && side(top) > 0.02, `${dir} off ${off}: the whole text is outside the line`);
  }
  // two vertical dimensions on opposite sides of a drawing both read bottom to top
  assert.equal(dimLabel({ dir: 'v', off: 0.6 }, { x: 7, y: 6 }, { x: 7, y: 8 }, null).ang, -90);
  assert.equal(dimLabel({ dir: 'aligned', off: -0.6 }, { x: 5, y: 2 }, { x: 5.01, y: 6 }, null).ang < -88, true);
});

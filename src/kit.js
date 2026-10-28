// Construction kit: real-size building components for small residential and landscape work
// (lumber, sheet goods, masonry, footings, connectors and fasteners, structural steel, site construction).
// All dimensions are actual sizes in inches. Each one is an ordinary library component.
import * as THREE from 'three';
import { boxInto, softenAll, starterItem } from './components.js';
import { MATERIAL_PRESETS } from './textures.js';

const V3 = THREE.Vector3;
export const KIT_SEED = 2;

// ---------- geometry ----------
// axis maps: a profile drawn in (u, v) and extruded along w
const AX = {
  z: (u, v, w) => [u, v, w], // vertical: profile is the plan
  x: (u, v, w) => [w, u, v], // lying along red: profile is the end section (u across, v up)
  y: (u, v, w) => [u, w, v], // lying along green
};
const ccw = (L) => { let a = 0; for (let i = 0; i < L.length; i++) { const [x0, y0] = L[i], [x1, y1] = L[(i + 1) % L.length]; a += x0 * y1 - x1 * y0; } return a > 0 ? L : L.slice().reverse(); };
const cw = (L) => ccw(L).slice().reverse();
// a straight extrusion of a profile (with holes) from w0 to w1
function prism(m, outer, holes, w0, w1, mat, ax = 'z') {
  const map = AX[ax]; const P = (u, v, w) => new V3(...map(u, v, w));
  const loops = [ccw(outer), ...holes.map(cw)];
  const bot = loops.map((L) => L.map(([u, v]) => m.newVert(P(u, v, w0))));
  const top = loops.map((L) => L.map(([u, v]) => m.newVert(P(u, v, w1))));
  m.addFace(bot[0].slice().reverse(), bot.slice(1).map((h) => h.slice().reverse()), { mat }, P(0, 0, -1));
  m.addFace(top[0], top.slice(1), { mat }, P(0, 0, 1));
  loops.forEach((L, li) => { for (let i = 0; i < L.length; i++) { const j = (i + 1) % L.length; const [x0, y0] = L[i], [x1, y1] = L[j]; m.addFace([bot[li][i], bot[li][j], top[li][j], top[li][i]], [], { mat }, P(y1 - y0, x0 - x1, 0)); } });
}
const circ = (r, seg = 20, cx = 0, cy = 0) => Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const hex = (af, cx = 0, cy = 0) => circ(af / Math.sqrt(3), 6, cx, cy); // across flats
function cyl(m, r, w0, w1, mat, ax = 'z', seg = 20, cx = 0, cy = 0, holeR = 0) { prism(m, circ(r, seg, cx, cy), holeR ? [circ(holeR, seg, cx, cy)] : [], w0, w1, mat, ax); }
// two plan rings joined (a tapered block); rings must have the same count
function loft(m, A, zA, B, zB, mat) {
  A = ccw(A); B = ccw(B);
  const a = A.map(([x, y]) => m.newVert(new V3(x, y, zA))), b = B.map(([x, y]) => m.newVert(new V3(x, y, zB)));
  m.addFace(a.slice().reverse(), [], { mat }, new V3(0, 0, -1)); m.addFace(b, [], { mat }, new V3(0, 0, 1));
  for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; const [x0, y0] = A[i], [x1, y1] = A[j]; m.addFace([a[i], a[j], b[j], b[i]], [], { mat }, new V3(y1 - y0, x0 - x1, 0)); }
}
const sq = (s) => rect(-s / 2, -s / 2, s / 2, s / 2);

// ---------- iso thumbnails (the plan view of a 2x4 is just a sliver) ----------
const COLORS = Object.fromEntries(MATERIAL_PRESETS.map((p) => [p.id, p.color]));
function isoThumb(mesh, W = 120, H = 84) {
  const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const g = c.getContext('2d'); g.scale(2, 2);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const eye = new V3(1, -1.25, 0.9).normalize(); const right = new V3(0, 0, 1).cross(eye).normalize().negate(); const up = eye.clone().cross(right).normalize().negate();
  const light = new V3(0.35, -0.6, 0.75).normalize();
  const faces = [];
  for (const [, f] of mesh.f) {
    const n = mesh.faceNormal ? mesh.faceNormal(f) : null; const loops = [f.outer, ...f.holes].map((L) => L.map((i) => mesh.P(i)));
    const nn = n && n.isVector3 ? n : new V3().crossVectors(loops[0][1].clone().sub(loops[0][0]), loops[0][2].clone().sub(loops[0][0])).normalize();
    if (nn.dot(eye) <= 1e-4) continue;
    const cen = loops[0].reduce((s, p) => s.add(p), new V3()).multiplyScalar(1 / loops[0].length);
    faces.push({ loops, n: nn, mat: f.mat, d: cen.dot(eye) + 0.02 * nn.dot(eye) });
  }
  if (!faces.length) return c.toDataURL();
  const pts = faces.flatMap((f) => f.loops[0]); const sx = pts.map((p) => p.dot(right)), sy = pts.map((p) => p.dot(up));
  const x0 = Math.min(...sx), x1 = Math.max(...sx), y0 = Math.min(...sy), y1 = Math.max(...sy);
  const k = Math.min((W - 14) / Math.max(1e-3, x1 - x0), (H - 14) / Math.max(1e-3, y1 - y0));
  const X = (p) => [W / 2 + (p.dot(right) - (x0 + x1) / 2) * k, H / 2 - (p.dot(up) - (y0 + y1) / 2) * k];
  faces.sort((a, b) => a.d - b.d);
  const col = new THREE.Color(); const shade = new THREE.Color();
  for (const f of faces) {
    col.set(COLORS[f.mat] || '#c9c4b8'); const l = 0.55 + 0.45 * Math.max(0, f.n.dot(light));
    shade.copy(col).multiplyScalar(l);
    g.beginPath(); for (const L of f.loops) { L.forEach((p, i) => { const [x, y] = X(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); }
    g.fillStyle = '#' + shade.getHexString(); g.fill('evenodd');
    g.strokeStyle = 'rgba(31,35,38,.75)'; g.lineWidth = 0.6; g.lineJoin = 'round'; g.stroke();
  }
  return c.toDataURL('image/webp', 0.82);
}

// ---------- the parts ----------
const dimTxt = (v) => { if (v >= 24) { const f = Math.floor(v / 12 + 1e-6), r = v - f * 12; return r < 0.06 ? `${f}′` : `${f}′ ${inch(Math.round(r * 16) / 16)}`; } return inch(Math.round(v * 16) / 16); };
const inch = (v) => { const w = Math.floor(v + 1e-6), fr = v - w; const F = [[0.125, '⅛'], [0.25, '¼'], [0.375, '⅜'], [0.5, '½'], [0.625, '⅝'], [0.75, '¾'], [0.875, '⅞']]; const f = F.find(([x]) => Math.abs(x - fr) < 0.01); if (!f && fr > 0.01) { const n = Math.round(fr * 16); const g = n % 8 === 0 ? 2 : n % 4 === 0 ? 4 : n % 2 === 0 ? 8 : 16; return `${w ? w + ' ' : ''}${n / (16 / g)}/${g}″`; } return (w ? w : '') + (f ? f[1] : '') + '″'; };

// lumber (actual sizes). on edge along red, flat, or standing
const lumber = (nom, t, w, L, mat, how, extra = '') => [`${nom} × ${L / 12}′${extra}`, (m) => {
  if (how === 'post') boxInto(m, -t / 2, -w / 2, 0, t / 2, w / 2, L, mat);
  else if (how === 'flat') boxInto(m, 0, -w / 2, 0, L, w / 2, t, mat);
  else boxInto(m, 0, -t / 2, 0, L, t / 2, w, mat); // on edge, like a joist
}, `Actual ${inch(t)} × ${inch(w)} × ${L / 12}′`];

// I-shapes, channels, angles: end profiles in (across, up)
const wShape = (d, bf, tf, tw) => [[-bf / 2, 0], [bf / 2, 0], [bf / 2, tf], [tw / 2, tf], [tw / 2, d - tf], [bf / 2, d - tf], [bf / 2, d], [-bf / 2, d], [-bf / 2, d - tf], [-tw / 2, d - tf], [-tw / 2, tf], [-bf / 2, tf]];
const chan = (d, bf, tf, tw) => [[0, 0], [bf, 0], [bf, tf], [tw, tf], [tw, d - tf], [bf, d - tf], [bf, d], [0, d]];
const angle = (a, b, t) => [[0, 0], [a, 0], [a, t], [t, t], [t, b], [0, b]];

// joist hanger: seat, two sides, two face flanges against the header at y = 0
function hanger(m, w, h, seat = 2, fl = 1.25, t = 0.06) {
  const x = w / 2;
  boxInto(m, -x - t, 0, 0, x + t, seat, t, 'steel');
  boxInto(m, -x - t, 0, 0, -x, seat, h, 'steel'); boxInto(m, x, 0, 0, x + t, seat, h, 'steel');
  boxInto(m, -x - t - fl, -t, 0, -x - t, 0, h, 'steel'); boxInto(m, x + t, -t, 0, x + t + fl, 0, h, 'steel');
}
function postBase(m, s) {
  const t = 0.1, x = s / 2 + t;
  boxInto(m, -s / 2 - 0.4, -1.4, 0, s / 2 + 0.4, 1.4, t, 'steel'); // anchor plate
  boxInto(m, -s / 2, -s / 2, 1, s / 2, s / 2, 1 + t, 'steel'); // standoff
  for (const sx of [-1, 1]) { boxInto(m, sx < 0 ? -x : s / 2, -1.25, 0, sx < 0 ? -s / 2 : x, 1.25, 1 + s * 0.85, 'steel'); }
  cyl(m, 0.31, 0, 1, 'steel', 'z', 6); // standoff washer/nut stand-in
}
function postCap(m, s, beam) {
  const t = 0.1, h = 3;
  boxInto(m, -s / 2, -beam / 2 - t, 0, s / 2, beam / 2 + t, t, 'steel'); // bearing plate
  for (const sy of [-1, 1]) boxInto(m, -1.5, sy < 0 ? -beam / 2 - t : beam / 2, t, 1.5, sy < 0 ? -beam / 2 : beam / 2 + t, h, 'steel'); // straps up (beam sides)
  for (const sx of [-1, 1]) boxInto(m, sx < 0 ? -s / 2 - t : s / 2, -1.25, -h, sx < 0 ? -s / 2 : s / 2 + t, 1.25, t, 'steel'); // straps down (post sides)
}
function bolt(m, d, L, headH, af, nut) {
  cyl(m, d / 2, 0, L, 'steel', 'z', 12);
  prism(m, hex(af), [], L, L + headH, 'steel');
  cyl(m, af * 0.9, L - 0.08, L, 'steel', 'z', 16); // washer
  if (nut) { cyl(m, af * 0.9, 0.6, 0.68, 'steel', 'z', 16); prism(m, hex(af), [], 0.68, 0.68 + d * 0.85, 'steel'); }
}
function screw(m, r, L, headR) { cyl(m, r * 0.35, -0.12, 0, 'steel', 'z', 8); cyl(m, r, 0, L - 0.1, 'steel', 'z', 10); loftCone(m, r, headR, L - 0.1, L); }
function loftCone(m, r0, r1, z0, z1, seg = 12) { loft(m, circ(r0, seg), z0, circ(r1, seg), z1, 'steel'); }
// stair stringer: n treads, rise R, run T, 1½ thick, ~5″ throat
function stringer(m, n, R, T, mat) {
  const s = R / T, throat = 5 / Math.cos(Math.atan(s));
  const pts = [[0, 0]]; let x = 0, z = 0;
  for (let i = 0; i <= n; i++) { z += R; pts.push([x, z]); if (i < n) { x += T; pts.push([x, z]); } }
  pts.push([x + 1.5, z], [x + 1.5, s * (x + 1.5) - throat], [throat / s, 0]);
  prism(m, pts, [], -0.75, 0.75, mat, 'y');
}
function grate(m, w, L, z0, t, slots, slotW, x0 = 0) { // plate along red with cross slots
  const holes = []; const pitch = L / (slots + 1);
  for (let i = 1; i <= slots; i++) holes.push(rect(x0 + i * pitch - slotW / 2, -w / 2 + 0.6, x0 + i * pitch + slotW / 2, w / 2 - 0.6));
  prism(m, rect(x0, -w / 2, x0 + L, w / 2), holes, z0, z0 + t, 'steel');
}

export function kitItems(model) {
  const S = []; const add = (cat, id, name, build, notes, material) => S.push({ cat, id: 'kit-' + id, name, build, notes, material });
  // ---- lumber ----
  const L = (id, ...a) => { const [name, build, notes] = lumber(...a); add('lumber', id, name, build, notes, a[4] === 'pine' ? 'SPF / Douglas fir, kiln dried' : a[4] === 'cedar' ? 'Western red cedar' : a[4] === 'redwood' ? 'Redwood' : 'Wood'); };
  L('2x4-8', '2×4', 1.5, 3.5, 96, 'pine', 'flat');
  L('2x4-stud', '2×4 stud', 1.5, 3.5, 92.625, 'pine', 'post', ' (92⅝″ precut)');
  S[S.length - 1].name = '2×4 stud, 92⅝″ precut'; S[S.length - 1].notes = 'Actual 1½″ × 3½″ × 92⅝″ (8′ wall with plates)';
  L('2x6-8', '2×6', 1.5, 5.5, 96, 'pine', 'edge');
  L('2x6-12', '2×6', 1.5, 5.5, 144, 'pine', 'edge');
  L('2x8-12', '2×8', 1.5, 7.25, 144, 'pine', 'edge');
  L('2x10-12', '2×10', 1.5, 9.25, 144, 'pine', 'edge');
  L('2x12-12', '2×12', 1.5, 11.25, 144, 'pine', 'edge');
  L('4x4-8', '4×4 post', 3.5, 3.5, 96, 'pine', 'post');
  L('6x6-8', '6×6 post', 5.5, 5.5, 96, 'pine', 'post');
  L('4x6-12', '4×6 beam', 3.5, 5.5, 144, 'pine', 'edge');
  L('1x4-8', '1×4 trim', 0.75, 3.5, 96, 'pine', 'flat');
  L('1x6-cedar-6', '1×6 cedar fence board', 0.625, 5.5, 72, 'cedar', 'post');
  S[S.length - 1].notes = 'Actual ⅝″ × 5½″ × 6′ (fence picket)';
  L('54x6-deck-12', '5/4×6 deck board', 1, 5.5, 144, 'cedar', 'flat');
  L('2x2-36', '2×2 baluster', 1.5, 1.5, 36, 'cedar', 'post');
  S[S.length - 1].name = '2×2 baluster, 36″'; S[S.length - 1].notes = 'Actual 1½″ × 1½″ × 36″';
  add('lumber', 'lvl-12', 'LVL beam 1¾″ × 11⅞″ × 12′', (m) => boxInto(m, 0, -0.875, 0, 144, 0.875, 11.875, 'plywood'), 'Laminated veneer lumber. Double or triple for headers and beams.', 'LVL');
  add('lumber', 'stringer-4r', 'Stair stringer, 4 risers (2×12)', (m) => stringer(m, 3, 7.25, 10.5, 'pine'), '7¼″ rise, 10½″ run, cut from a 2×12. Space 16″ o.c.', 'Pressure-treated 2×12');

  // ---- sheet goods ----
  const sheet = (id, name, t, w, h, mat, notes, material) => add('sheet', id, name, (m) => boxInto(m, 0, 0, 0, w, h, t, mat), notes, material);
  sheet('ply-34', 'Plywood ¾″, 4′ × 8′', 0.703, 48, 96, 'plywood', '23/32″ actual. Subfloor and cabinets.', 'Plywood');
  sheet('ply-12', 'Plywood ½″, 4′ × 8′', 0.469, 48, 96, 'plywood', '15/32″ actual. Wall and roof sheathing.', 'Plywood');
  sheet('osb-716', 'OSB 7/16″, 4′ × 8′', 0.4375, 48, 96, 'plywood', 'Wall sheathing.', 'Oriented strand board');
  sheet('gyp-12', 'Drywall ½″, 4′ × 8′', 0.5, 48, 96, 'stucco', 'Gypsum board.', 'Gypsum');
  sheet('hardie-12', 'Cement board ½″, 3′ × 5′', 0.5, 36, 60, 'concrete', 'Tile backer.', 'Cement board');

  // ---- masonry & block ----
  add('masonry', 'brick-modular', 'Brick, modular', (m) => boxInto(m, 0, 0, 0, 7.625, 3.625, 2.25, 'brick'), '7⅝″ × 3⅝″ × 2¼″. 3 courses = 8″ with ⅜″ joints.', 'Clay brick');
  add('masonry', 'brick-paver', 'Brick paver 4″ × 8″', (m) => boxInto(m, 0, 0, 0, 8, 4, 2.25, 'brick'), '2¼″ thick, for sand-set paving.', 'Clay paver');
  const cmu = (m, L, cores) => { const w = 7.625, h = 7.625, cl = (L - 1.25 * (cores + 1)) / cores; const holes = []; for (let i = 0; i < cores; i++) { const x = 1.25 + i * (cl + 1.25); holes.push(rect(x, 1.25, x + cl, w - 1.25)); } prism(m, rect(0, 0, L, w), holes, 0, h, 'concrete'); };
  add('masonry', 'cmu-8x8x16', 'CMU block 8″ × 8″ × 16″', (m) => cmu(m, 15.625, 2), '7⅝″ × 7⅝″ × 15⅝″ actual, two cores.', 'Concrete masonry unit');
  add('masonry', 'cmu-8x8x8', 'CMU half block 8″ × 8″ × 8″', (m) => cmu(m, 7.625, 1), 'For wall ends and corners.', 'Concrete masonry unit');
  add('masonry', 'cmu-6x8x16', 'CMU block 6″ × 8″ × 16″', (m) => { const holes = [rect(1, 1, 6.8, 4.625), rect(7.8, 1, 13.625 + 1, 4.625)]; prism(m, rect(0, 0, 15.625, 5.625), holes, 0, 7.625, 'concrete'); }, '5⅝″ × 7⅝″ × 15⅝″ actual.', 'Concrete masonry unit');
  add('masonry', 'cmu-cap-4', 'CMU cap 4″ × 8″ × 16″ (solid)', (m) => boxInto(m, 0, 0, 0, 15.625, 7.625, 3.625, 'concrete'), 'Solid cap for block walls.', 'Concrete');
  add('masonry', 'srw-block', 'Retaining wall block 18″', (m) => prism(m, [[-9, 0], [9, 0], [6, 12], [-6, 12]], [[[-3, 3], [3, 3], [2, 9], [-2, 9]]], 0, 6, 'concrete'), 'Segmental retaining wall unit, 18″ face × 12″ deep × 6″ high, cored. Set back ¾″ per course.', 'Concrete');
  add('masonry', 'srw-cap', 'Retaining wall cap 16″', (m) => prism(m, [[-8, 0], [8, 0], [6, 12], [-6, 12]], [], 0, 3.5, 'concrete'), '16″ face × 12″ deep × 3½″. Glue down with masonry adhesive.', 'Concrete');
  add('masonry', 'paver-12', 'Concrete paver 12″ × 12″', (m) => boxInto(m, 0, 0, 0, 12, 12, 2, 'pavers'), '2″ thick.', 'Concrete');
  add('masonry', 'paver-24', 'Concrete paver 24″ × 24″', (m) => boxInto(m, 0, 0, 0, 24, 24, 2, 'pavers'), '2″ thick slab.', 'Concrete');
  add('masonry', 'paver-holland', 'Holland paver 4″ × 8″', (m) => boxInto(m, 0, 0, 0, 7.875, 3.875, 2.375, 'pavers'), '60 mm thick. Pedestrian and driveway.', 'Concrete');
  add('masonry', 'bluestone-tread', 'Bluestone tread 18″ × 48″', (m) => boxInto(m, 0, 0, 0, 48, 18, 2, 'flagstone'), 'Thermal finish, 2″ thick step tread.', 'Bluestone');
  add('masonry', 'flag-stepper', 'Flagstone stepper ~20″', (m) => prism(m, [[0, 0], [9, -2], [16, 1], [19, 8], [15, 16], [6, 18], [-1, 12], [-2, 5]], [], 0, 2, 'flagstone'), 'Irregular, 1½–2½″ thick.', 'Flagstone');

  // ---- footings & concrete ----
  add('footing', 'sono-12-48', 'Concrete pier 12″ dia × 4′', (m) => cyl(m, 6, 0, 48, 'concrete', 'z', 24), 'Sonotube form, top 2″ above grade. ~0.15 yd³.', 'Concrete');
  add('footing', 'sono-8-36', 'Concrete pier 8″ dia × 3′', (m) => cyl(m, 4, 0, 36, 'concrete', 'z', 20), '~0.05 yd³.', 'Concrete');
  add('footing', 'pier-block', 'Precast pier block (deck block)', (m) => { loft(m, sq(11), 0, sq(7), 9, 'concrete'); }, '11″ base, 7″ top, 9″ high. Ground-contact decks and sheds.', 'Precast concrete');
  add('footing', 'spread-24', 'Spread footing 24″ × 24″ × 10″', (m) => boxInto(m, -12, -12, 0, 12, 12, 10, 'concrete'), 'Pad footing under a post or column. ~0.12 yd³.', 'Concrete');
  add('footing', 'footing-cont-8', 'Continuous footing 16″ × 10″ × 8′', (m) => boxInto(m, 0, -8, 0, 96, 8, 10, 'concrete'), 'Wall footing. ~0.33 yd³ per 8′.', 'Concrete');
  add('footing', 'slab-4', 'Slab 4″, 4′ × 4′', (m) => boxInto(m, 0, 0, 0, 48, 48, 4, 'concrete'), 'Scale to fit. ~0.2 yd³ per 16 ft².', 'Concrete');

  // ---- connectors & fasteners ----
  add('hardware', 'hanger-2x6', 'Joist hanger, 2×6', (m) => hanger(m, 1.5625, 4.75), 'Face-mount (LUS26 type). Fill all nail holes.', 'Galvanized steel');
  add('hardware', 'hanger-2x8', 'Joist hanger, 2×8', (m) => hanger(m, 1.5625, 6.25), 'Face-mount (LUS28 type).', 'Galvanized steel');
  add('hardware', 'hanger-2x10', 'Joist hanger, 2×10', (m) => hanger(m, 1.5625, 7.75), 'Face-mount (LUS210 type).', 'Galvanized steel');
  add('hardware', 'hanger-double-2x10', 'Joist hanger, double 2×10', (m) => hanger(m, 3.125, 7.75, 2.5, 1.5), 'For doubled joists and headers.', 'Galvanized steel');
  add('hardware', 'postbase-4', 'Post base, 4×4', (m) => postBase(m, 3.5625), 'Adjustable standoff base (ABA44 type), 1″ standoff.', 'Galvanized steel');
  add('hardware', 'postbase-6', 'Post base, 6×6', (m) => postBase(m, 5.5), 'Standoff base for 6×6 posts (ABU66 type).', 'Galvanized steel');
  add('hardware', 'postcap-4', 'Post cap, 4×4 to 4× beam', (m) => postCap(m, 3.5625, 3.5625), 'Two straps up to the beam, two down to the post (BC4 type).', 'Galvanized steel');
  add('hardware', 'postcap-6', 'Post cap, 6×6 to double 2×', (m) => postCap(m, 5.5, 3.125), 'BC6 type.', 'Galvanized steel');
  add('hardware', 'hurricane-tie', 'Hurricane tie', (m) => { boxInto(m, 0, 0, 0, 0.06, 1.75, 5, 'steel'); boxInto(m, 0, 0, 5, 1.5, 0.06, 6.5, 'steel'); boxInto(m, 0.06, 0, 4.94, 1.5, 1.75, 5, 'steel'); }, 'Rafter/truss to top plate (H2.5A type).', 'Galvanized steel');
  add('hardware', 'angle-a35', 'Framing angle 1½″ × 1½″ × 2½″', (m) => { boxInto(m, 0, 0, 0, 1.5, 2.5, 0.06, 'steel'); boxInto(m, 0, 0, 0, 0.06, 2.5, 1.5, 'steel'); }, 'General clip angle (A35 type).', 'Galvanized steel');
  add('hardware', 'strap-12', 'Strap tie 1¼″ × 12″', (m) => prism(m, rect(0, 0, 12, 1.25), [0.5, 1.5, 2.5, 3.5, 8.5, 9.5, 10.5, 11.5].map((x) => circ(0.09, 8, x, 0.625)), 0, 0.06, 'steel'), 'MSTA12 type. Nail half each side of the joint.', 'Galvanized steel');
  add('hardware', 'hinge-tstrap', 'Gate hinge, 10″ T-strap', (m) => { boxInto(m, 0, -0.75, 0, 10, 0.75, 0.1, 'steel'); boxInto(m, -0.6, -2.5, 0, 0, 2.5, 0.1, 'steel'); cyl(m, 0.28, -2.5, 2.5, 'steel', 'y', 10, -0.3, 0.28); }, 'Heavy T-hinge for wood gates.', 'Black or galvanized steel');
  add('hardware', 'lag-12x6', 'Lag screw ½″ × 6″ with washer', (m) => bolt(m, 0.5, 6, 0.32, 0.75, false), 'Ledger to rim: ½″ lags staggered 16″ o.c. (check code).', 'Hot-dip galvanized');
  add('hardware', 'bolt-12x8', 'Hex bolt ½″ × 8″, nut and washers', (m) => bolt(m, 0.5, 8, 0.32, 0.75, true), 'Through-bolt for beams to posts.', 'Hot-dip galvanized');
  add('hardware', 'jbolt-12x10', 'Anchor bolt (J-bolt) ½″ × 10″', (m) => { cyl(m, 0.25, 1.5, 10, 'steel', 'z', 12); cyl(m, 0.25, 0, 2, 'steel', 'x', 12, 0, 1.5); prism(m, hex(0.75), [], 9, 9.43, 'steel'); cyl(m, 0.7, 8.92, 9, 'steel', 'z', 16); }, 'Cast into footings for sill plates and post bases. 7″ embed min.', 'Galvanized steel');
  add('hardware', 'screw-deck-3', 'Deck screw #10 × 3″', (m) => screw(m, 0.095, 3, 0.19), 'Coated or stainless. 2 per joist per board.', 'Coated steel');
  add('hardware', 'nail-16d', 'Nail 16d common (3½″)', (m) => { cyl(m, 0.081, 0, 3.4, 'steel', 'z', 8); cyl(m, 0.17, 3.4, 3.5, 'steel', 'z', 12); }, '0.162″ shank.', 'Galvanized steel');

  // ---- structural steel ----
  const steel = (id, name, prof, L, notes) => add('steel', id, name, (m) => prism(m, prof, [], 0, L, 'steel', 'x'), notes, 'A992 / A36 steel');
  steel('w6x9-10', 'W6×9 beam × 10′', wShape(5.9, 3.94, 0.215, 0.17), 120, 'd 5.9″, flange 3.94″. 9 lb/ft.');
  steel('w8x18-12', 'W8×18 beam × 12′', wShape(8.14, 5.25, 0.33, 0.23), 144, 'd 8.14″, flange 5.25″. 18 lb/ft.');
  steel('w10x22-16', 'W10×22 beam × 16′', wShape(10.17, 5.75, 0.36, 0.24), 192, 'd 10.17″, flange 5.75″. 22 lb/ft.');
  steel('c6x82-10', 'Channel C6×8.2 × 10′', chan(6, 1.92, 0.343, 0.2), 120, 'Ledgers, stair stringers, lintels.');
  steel('l3x3-8', 'Angle L3×3×¼ × 8′', angle(3, 3, 0.25), 96, 'Lintels and ledger angles. 4.9 lb/ft.');
  steel('l4x4-8', 'Angle L4×4×⅜ × 8′', angle(4, 4, 0.375), 96, '9.8 lb/ft.');
  steel('flat-3x14-8', 'Flat bar 3″ × ¼″ × 8′', rect(-1.5, 0, 1.5, 0.25), 96, 'Straps, rails, plates.');
  add('steel', 'hss4-10', 'HSS 4×4×¼ column × 10′', (m) => prism(m, sq(4), [sq(4 - 2 * 0.233)], 0, 120, 'steel'), 'Square tube, 12.2 lb/ft.', 'A500 steel');
  add('steel', 'hss6-10', 'HSS 6×6×¼ column × 10′', (m) => prism(m, sq(6), [sq(6 - 2 * 0.233)], 0, 120, 'steel'), 'Square tube, 19 lb/ft.', 'A500 steel');
  add('steel', 'hss2-42', 'HSS 2×2×⅛ post × 42″', (m) => prism(m, sq(2), [sq(2 - 0.232)], 0, 42, 'steel'), 'Guard rail post.', 'A500 steel');
  add('steel', 'pipe-3-8', 'Pipe column 3½″ OD × 8′', (m) => cyl(m, 1.75, 0, 96, 'steel', 'z', 20, 0, 0, 1.75 - 0.216), '3″ standard pipe. Basement and porch columns.', 'A53 steel');
  add('steel', 'baseplate-12', 'Base plate 12″ × 12″ × ¾″', (m) => prism(m, sq(12), [[-4.5, -4.5], [4.5, -4.5], [4.5, 4.5], [-4.5, 4.5]].map(([x, y]) => circ(0.4375, 12, x, y)), 0, 0.75, 'steel'), '4 holes for ¾″ anchors at 9″ square.', 'A36 steel');
  add('steel', 'rebar-4-20', 'Rebar #4 × 20′', (m) => cyl(m, 0.25, 0, 240, 'steel', 'x', 8), '½″ dia, 0.668 lb/ft.', 'Grade 60');

  // ---- site construction ----
  add('site', 'edging-steel-8', 'Steel edging 4″ × 8′', (m) => boxInto(m, 0, -0.094, 0, 96, 0.094, 4, 'steel'), '3/16″ × 4″, staked. Top ½″ above grade.', 'Corten / painted steel');
  add('site', 'header-rw-10', 'Redwood header 2×6 × 10′', (m) => boxInto(m, 0, -0.75, 0, 120, 0.75, 5.5, 'redwood'), 'Bender board / lawn edging on edge, staked.', 'Construction heart redwood');
  add('site', 'timber-6x6-8', 'Landscape timber 6×6 × 8′', (m) => boxInto(m, 0, -2.75, 0, 96, 2.75, 5.5, 'pine'), 'Pressure-treated, ground contact. Spike courses together.', 'PT pine');
  add('site', 'rr-tie', 'Railroad tie 7″ × 9″ × 8½′', (m) => boxInto(m, 0, -4.5, 0, 102, 4.5, 7, 'walnut'), 'Steps and low walls.', 'Hardwood tie');
  add('site', 'mow-curb-8', 'Concrete mow curb 6″ × 6″ × 8′', (m) => boxInto(m, 0, -3, 0, 96, 3, 6, 'concrete'), 'Extruded curb; top flush with lawn.', 'Concrete');
  add('site', 'step-precast', 'Concrete step 14″ × 48″ × 6″', (m) => boxInto(m, 0, 0, 0, 48, 14, 6, 'concrete'), 'Precast or poured landscape step.', 'Concrete');
  add('site', 'splash-block', 'Splash block 12″ × 24″', (m) => loft(m, rect(0, -5, 24, 5), 0, rect(0, -6, 24, 6), 2, 'concrete'), 'Downspout discharge.', 'Precast concrete');
  add('site', 'catch-basin-12', 'Catch basin 12″ with grate', (m) => { prism(m, sq(12), [sq(10.5)], 0, 12, 'concrete'); grate(m, 12, 12, 12, 0.25, 6, 0.6, -6); }, 'Area drain; 4″ outlets. Grate shown flush.', 'Polyolefin / concrete');
  add('site', 'channel-drain-40', 'Channel drain 5″ × 40″', (m) => { prism(m, [[-2.5, 0], [2.5, 0], [2.5, 4], [2.1, 4], [2.1, 0.4], [-2.1, 0.4], [-2.1, 4], [-2.5, 4]], [], 0, 40, 'concrete', 'x'); grate(m, 5, 40, 4, 0.2, 18, 0.7); }, 'Trench drain section; connect in runs.', 'Polymer concrete');
  add('site', 'fence-cedar-6x8', 'Fence section, 6′ × 8′ cedar', (m) => {
    for (const x of [0, 96]) boxInto(m, x - 1.75, -1.75, 0, x + 1.75, 1.75, 76, 'cedar');
    for (const z of [10, 64]) boxInto(m, 1.75, 1.75 - 3.5, z, 94.25, 1.75, z + 1.5, 'cedar');
    const n = 16, gap = (92.5 - n * 5.5) / (n + 1); for (let i = 0; i < n; i++) { const x = 1.75 + gap + i * (5.5 + gap); boxInto(m, x, -1.75 - 0.625, 2, x + 5.5, -1.75, 74, 'cedar'); }
  }, '4×4 posts at 8′, two 2×4 rails, 1×6 pickets. 2″ above grade.', 'Western red cedar');
  add('site', 'raised-bed-4x8', 'Raised bed 4′ × 8′, cedar', (m) => {
    const h = 18.5, t = 1.5;
    boxInto(m, 0, 0, 0, 96, t, h, 'cedar'); boxInto(m, 0, 48 - t, 0, 96, 48, h, 'cedar');
    boxInto(m, 0, t, 0, t, 48 - t, h, 'cedar'); boxInto(m, 96 - t, t, 0, 96, 48 - t, h, 'cedar');
    for (const [x, y] of [[t, t], [96 - t - 3.5, t], [t, 48 - t - 3.5], [96 - t - 3.5, 48 - t - 3.5]]) boxInto(m, x, y, 0, x + 3.5, y + 3.5, h, 'cedar');
    boxInto(m, t, t, 0, 96 - t, 48 - t, h - 2, 'soil');
  }, 'Two courses of 2×10, 4×4 corner posts. ~0.6 yd³ of soil.', 'Western red cedar');
  return S.map((s) => { const it = starterItem(model, s.id, s.name, s.cat, (m) => { s.build(m); softenAll(m, 40); }, { seed: KIT_SEED, thumb: isoThumb, info: { notes: s.notes || '', material: s.material || '' } }); it.dims = [it.size.w, it.size.d, it.size.h].map(dimTxt).join(' × '); return it; });
}

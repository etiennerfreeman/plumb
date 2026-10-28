import * as THREE from 'three';
import { MeshData } from '../src/mesh.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function cube() {
  const m = new MeshData(); const ids = [V(0, 0, 0), V(20, 0, 0), V(20, 10, 0), V(0, 10, 0)].map((p) => m.newVert(p));
  const f = m.addFace(ids, [], {}, V(0, 0, -1)); m.pushPull(f, -10); return m; // bottom faces down; pushing "down" by -10 extrudes up?
}
const desc = (m) => [...m.f.entries()].map(([id, f]) => { const n = m.faceNormal(f); return `${id}:${f.outer.length}${f.holes.length ? 'h' + f.holes.length : ''}[${n.toArray().map((x) => Math.round(x)).join(',')}] a=${m.faceArea(f).toFixed(1)}`; }).join('  ');
let m = cube(); console.log('cube', m.f.size, desc(m), 'bbox', JSON.stringify(m.bbox()));
const top = [...m.f.entries()].find(([, f]) => m.faceNormal(f).z > 0.9 && m.P(f.outer[0]).z > 1);
console.log('top', top && top[0], top && m.P(top[1].outer[0]).z);
const zt = m.P(top[1].outer[0]).z;
// split the top with a line from (8,0) to (8,10)
const a = m.addPoint(V(8, 0, zt)), b = m.addPoint(V(8, 10, zt)); const made = m.heal(m.addEdge(a, b));
console.log('split made', made.length, m.f.size, desc(m));
// push the left part (x<8) down through
const left = [...m.f.entries()].find(([, f]) => m.faceNormal(f).z > 0.9 && m.faceCenter(f).x < 8 && m.faceCenter(f).z > zt - 0.1);
const r = m.pushPull(left[0], -zt); console.log('push', JSON.stringify(r)); console.log('after', m.f.size, desc(m));
console.log('edges', m.e.size, 'verts', m.v.size);
// whole top pushed flat
m = cube(); const t2 = [...m.f.entries()].find(([, f]) => m.faceNormal(f).z > 0.9 && m.faceCenter(f).z > 5);
console.log('flat push', JSON.stringify(m.pushPull(t2[0], -10)), m.f.size, desc(m), 'edges', m.e.size, 'verts', m.v.size);
// a hole: rectangle in the middle of top pushed through
m = cube(); const zt3 = 10; const q = [V(5, 3, zt3), V(9, 3, zt3), V(9, 7, zt3), V(5, 7, zt3)].map((p) => m.addPoint(p)); let ks = []; for (let i = 0; i < 4; i++) ks.push(...m.addEdge(q[i], q[(i + 1) % 4])); const mm = m.heal(ks);
const inner = [...m.f.entries()].find(([, f]) => m.faceNormal(f).z > 0.9 && Math.abs(m.faceArea(f) - 16) < 0.1);
console.log('hole push', JSON.stringify(m.pushPull(inner[0], -10)), m.f.size, desc(m));
// a notch: corner rectangle on top pushed half way
m = cube(); const c = [V(0, 0, 10), V(6, 0, 10), V(6, 4, 10), V(0, 4, 10)].map((p) => m.addPoint(p)); ks = []; for (let i = 0; i < 4; i++) ks.push(...m.addEdge(c[i], c[(i + 1) % 4])); m.heal(ks);
const cn = [...m.f.entries()].find(([, f]) => m.faceNormal(f).z > 0.9 && Math.abs(m.faceArea(f) - 24) < 0.1);
console.log('corner push through', JSON.stringify(m.pushPull(cn[0], -10)), m.f.size, desc(m), 'edges', m.e.size);

// Saving, opening and exporting.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { textureCanvas } from './textures.js';

// ---------- tiny zip writer (stored, no compression) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
export function zip(files) {
  const enc = new TextEncoder(); const parts = []; const central = []; let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name); const data = typeof f.data === 'string' ? enc.encode(f.data) : new Uint8Array(f.data);
    const crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}

function dataURLBytes(url) { const b = atob(url.split(',')[1]); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
const safe = (s) => String(s || 'material').replace(/[^\w\-]+/g, '_');

// visible triangles in world space, grouped by material id
function collectTriangles(app) {
  const out = [];
  for (const node of app.view.nodes) {
    const g = node.geo; if (!g.geo) continue;
    const pos = g.geo.attributes.position, nor = g.geo.attributes.normal, uv = g.geo.attributes.uv;
    const nm = new THREE.Matrix3().getNormalMatrix(node.world);
    for (let gi = 0; gi < g.geo.groups.length; gi++) {
      const grp = g.geo.groups[gi]; const mat = g.groupKeys[gi].front ?? node.instMat ?? null;
      for (let i = grp.start; i < grp.start + grp.count; i++) {
        out.push({ mat, p: new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(node.world), n: new THREE.Vector3().fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(), uv: [uv.getX(i), uv.getY(i)] });
      }
    }
  }
  return out;
}

const SCALE = { m: 0.0254, mm: 25.4, cm: 2.54, in: 1, ft: 1 / 12 };

export function exportOBJ(app, name, unit = 'm') {
  const s = SCALE[unit]; const verts = collectTriangles(app); const model = app.model;
  const lines = [`# ${name} exported from Plumb (units: ${unit}, Y up)`, `mtllib ${safe(name)}.mtl`];
  const mtl = [`# ${name}`]; const files = []; const used = new Map();
  let cur;
  for (let i = 0; i < verts.length; i++) { const v = verts[i]; lines.push(`v ${(v.p.x * s).toFixed(5)} ${(v.p.z * s).toFixed(5)} ${(-v.p.y * s).toFixed(5)}`); }
  for (const v of verts) { const m = model.materials.get(v.mat); const sz = m?.size || [48, 48]; lines.push(`vt ${(v.uv[0] / sz[0]).toFixed(5)} ${(v.uv[1] / sz[1]).toFixed(5)}`); }
  for (const v of verts) lines.push(`vn ${v.n.x.toFixed(4)} ${v.n.z.toFixed(4)} ${(-v.n.y).toFixed(4)}`);
  for (let i = 0; i < verts.length; i += 3) {
    const mid = verts[i].mat ?? '_default';
    if (mid !== cur) { cur = mid; lines.push(`usemtl ${safe(mid)}`); used.set(mid, model.materials.get(mid)); }
    lines.push(`f ${i + 1}/${i + 1}/${i + 1} ${i + 2}/${i + 2}/${i + 2} ${i + 3}/${i + 3}/${i + 3}`);
  }
  for (const [id, m] of used) {
    const c = new THREE.Color(m?.color || '#f3f2ee');
    mtl.push(`newmtl ${safe(id)}`, `Kd ${c.r.toFixed(4)} ${c.g.toFixed(4)} ${c.b.toFixed(4)}`, `d ${m?.opacity ?? 1}`);
    if (m && (m.gen || m.img)) {
      const url = m.img || textureCanvas(m).toDataURL('image/png');
      const fn = `${safe(id)}.png`; files.push({ name: fn, data: dataURLBytes(url) }); mtl.push(`map_Kd ${fn}`);
    }
    mtl.push('');
  }
  return zip([{ name: `${safe(name)}.obj`, data: lines.join('\n') }, { name: `${safe(name)}.mtl`, data: mtl.join('\n') }, ...files]);
}

export function exportSTL(app, name, unit = 'mm') {
  const s = SCALE[unit]; const verts = collectTriangles(app); const n = verts.length / 3;
  const buf = new ArrayBuffer(84 + n * 50); const dv = new DataView(buf);
  const head = `Plumb STL ${name} (${unit})`; for (let i = 0; i < Math.min(80, head.length); i++) dv.setUint8(i, head.charCodeAt(i));
  dv.setUint32(80, n, true); let o = 84;
  for (let i = 0; i < verts.length; i += 3) {
    const a = verts[i].p, b = verts[i + 1].p, c = verts[i + 2].p;
    const nn = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    for (const v of [nn, a.clone().multiplyScalar(s), b.clone().multiplyScalar(s), c.clone().multiplyScalar(s)]) { dv.setFloat32(o, v.x, true); dv.setFloat32(o + 4, v.y, true); dv.setFloat32(o + 8, v.z, true); o += 12; }
    o += 2;
  }
  return zip([{ name: `${safe(name)}.stl`, data: new Uint8Array(buf) }]);
}

export async function exportGLB(app, name) {
  const scene = new THREE.Scene(); const root = new THREE.Group();
  root.rotation.x = -Math.PI / 2; root.scale.setScalar(0.0254); scene.add(root);
  const mats = new Map();
  const getMat = (id) => {
    if (mats.has(id)) return mats.get(id);
    const m = app.model.materials.get(id);
    const mat = new THREE.MeshStandardMaterial({ name: m?.name || 'Default', color: m ? m.color : '#f3f2ee', roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
    if (m && (m.gen || m.img)) { const t = app.view.texture(m); if (t) { mat.map = t; mat.color.set('#ffffff'); } }
    if ((m?.opacity ?? 1) < 1) { mat.transparent = true; mat.opacity = m.opacity; }
    mats.set(id, mat); return mat;
  };
  for (const node of app.view.nodes) {
    if (!node.geo.geo) continue;
    const mesh = new THREE.Mesh(node.geo.geo, node.geo.groupKeys.map((k) => getMat(k.front ?? node.instMat ?? '_default')));
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(node.world); mesh.name = node.def.name;
    root.add(mesh);
  }
  const ex = new GLTFExporter();
  const glb = await ex.parseAsync(scene, { binary: true });
  return zip([{ name: `${safe(name)}.glb`, data: new Uint8Array(glb) }]);
}

export function exportPNG(app, scale = 2) {
  const snap = app.view.snapshot(scale);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const hand = app.view.style === 'sketch' || app.view.style === 'pencil';
      g.font = `${13 * scale}px ${hand ? '"Architects Daughter", cursive' : '"IBM Plex Sans", sans-serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const l of snap.labels) {
        const w = g.measureText(l.text).width + 10 * scale;
        g.fillStyle = hand ? 'rgba(244,240,230,0.9)' : 'rgba(255,255,255,0.9)'; g.fillRect(l.p.x * scale - w / 2, l.p.y * scale - 10 * scale, w, 20 * scale);
        g.fillStyle = '#1a1a1a'; g.fillText(l.text, l.p.x * scale, l.p.y * scale);
      }
      c.toBlob((b) => resolve(b), 'image/png');
    };
    img.src = snap.url;
  });
}

// ---------- delivering files ----------
let dlPromise = null;
function downloads() { if (!dlPromise) dlPromise = (window.claude && window.claude.use ? window.claude.use('downloads') : Promise.resolve(null)).catch(() => null); return dlPromise; }

export const native = typeof window !== 'undefined' ? window.plumbNative || null : null;
async function toBytes(data) { if (typeof data === 'string') return new TextEncoder().encode(data); if (data instanceof Blob) return new Uint8Array(await data.arrayBuffer()); return new Uint8Array(data); }
export async function deliver(ui, filename, data, kind) {
  if (native) {
    try { const r = await native.saveFile(filename, await toBytes(data), kind); if (r && r.path) ui.toast(`Saved ${r.name}`); } catch (err) { ui.toast('Couldn’t save: ' + err.message, 5000); }
    return;
  }
  const dl = await downloads();
  if (dl) {
    try { await dl.save({ filename, data }); ui.toast(`Saved ${filename}`); return; }
    catch (err) { if (err && err.code === 'declined') return; if (err && err.code === 'rate_limited') { ui.toast('A save is already waiting for your answer.'); return; } }
  }
  // the page runs outside a viewer that can save files (or saving is off)
  ui.fallbackSave(filename, data, kind);
}

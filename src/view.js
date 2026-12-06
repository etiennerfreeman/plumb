// Viewport: renderer, cameras, navigation, render styles, picking, overlays.
import * as THREE from 'three';
import { sunAt } from './site.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { basisFor, newell, ekey } from './mesh.js';
import { textureCanvas, paperCanvas } from './textures.js';
import { formatLength } from './units.js';
import { drawList, drawingBox } from './drawings/geom.js';
import { markerRaster } from './drawings/render.js';
import { plantGeometry, getPlant } from './drawings/plants.js';
import { ensureCompDef, insert3D } from './components.js';
import { secGeom, cutSegments, cutRegions, buildCutObjects } from './section.js';

const V3 = THREE.Vector3;
export const AXIS = { x: new V3(1, 0, 0), y: new V3(0, 1, 0), z: new V3(0, 0, 1) };
export const COLORS = { red: '#d8342b', green: '#2e9e3a', blue: '#2c56d6', sel: '#1d63ff', hover: '#f0a020', edge: '#141414', faded: '#8f8f8f' };

export const STYLES = {
  shaded: { label: 'Shaded', faces: 'lit', edges: true, textures: true, bg: 'sky' },
  mono: { label: 'Monochrome', faces: 'mono', edges: true, textures: false, bg: 'sky' },
  sketch: { label: 'Hand sketch', faces: 'sketch', edges: true, textures: true, bg: 'paper', sketchy: true },
  pencil: { label: 'Pencil', faces: 'pencil', edges: true, textures: false, bg: 'paper', sketchy: true },
  hidden: { label: 'Hidden line', faces: 'flat', edges: true, textures: false, bg: 'white' },
  xray: { label: 'X-ray', faces: 'xray', edges: true, textures: false, bg: 'sky' },
};

const SKETCH_PARS = /* glsl */`
uniform float uSketch; uniform vec3 uPaper; uniform float uHatch; uniform vec2 uOff; uniform float uPx;
float sk_h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float sk_n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(sk_h(i),sk_h(i+vec2(1.,0.)),f.x), mix(sk_h(i+vec2(0.,1.)),sk_h(i+vec2(1.,1.)),f.x), f.y); }
float sk_line(vec2 p, float ang, float sp, float w){ vec2 d=vec2(cos(ang),sin(ang)); float t=dot(p,d)/sp + sk_n(p*0.015)*0.7; float f=abs(fract(t)-0.5)*sp; return 1.0-smoothstep(w*0.5, w*0.5+1.0, f); }
`;
const SKETCH_MAIN = /* glsl */`
if (uSketch > 0.5) {
  vec2 sp = (gl_FragCoord.xy + uOff) / uPx;
  float base = max(dot(diffuseColor.rgb, vec3(0.299,0.587,0.114)), 0.03);
  float shade = clamp(dot(outgoingLight, vec3(0.299,0.587,0.114)) / base, 0.0, 1.2);
  vec3 baseS = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0/2.2));
  float blot = sk_n(sp*0.011)*0.65 + sk_n(sp*0.045)*0.35;
  vec3 col;
  if (uSketch < 1.5) {
    vec3 wash = mix(uPaper, baseS, 0.5 + 0.35*(blot-0.5));
    col = wash * (0.78 + 0.26*shade);
    float edgePool = smoothstep(0.55, 0.9, blot);
    col = mix(col, col*0.9, edgePool*0.4);
  } else {
    col = uPaper * (0.93 + 0.07*shade);
  }
  float dk = 1.0 - shade;
  float ink = 0.0;
  ink = max(ink, sk_line(sp, 0.785, 7.0, 0.9) * smoothstep(0.28, 0.45, dk));
  ink = max(ink, sk_line(sp, -0.785, 7.0, 0.8) * smoothstep(0.5, 0.68, dk));
  ink = max(ink, sk_line(sp, 0.12, 5.0, 0.8) * smoothstep(0.7, 0.88, dk));
  ink *= 0.75 + 0.5*sk_n(sp*0.08);
  vec3 graphite = vec3(0.21,0.2,0.19);
  col = mix(col, graphite, clamp(ink,0.0,1.0) * uHatch * (uSketch < 1.5 ? 0.38 : 0.55));
  col *= 0.975 + 0.05 * sk_n(sp*0.9);
  gl_FragColor.rgb = col;
}
`;

export class View {
  constructor(app, el) {
    this.app = app; this.el = el;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.pxScale = 1; this.lineRes = null; this.bgOverride = null; this.offscreen = false;
    r.localClippingEnabled = true; this.clipPlanes = []; this.clipPlane = new THREE.Plane(); this.sectionOverride = undefined;
    this.skU = { uOff: { value: new THREE.Vector2() }, uPx: { value: 1 } };
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(r.domElement);
    r.domElement.className = 'viewport-canvas';
    this.css = new CSS2DRenderer(); this.css.domElement.className = 'viewport-labels'; el.appendChild(this.css.domElement);

    this.scene = new THREE.Scene();
    this.persp = new THREE.PerspectiveCamera(35, 1, 0.1, 1e6); this.persp.up.set(0, 0, 1);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -1e5, 1e5); this.ortho.up.set(0, 0, 1);
    this.isOrtho = false; this.orthoHalf = 200;
    this.target = new V3(0, 0, 0);
    this.persp.position.set(-260, -420, 260); this.persp.lookAt(this.target);

    // lights
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xb9b3a4, 1.25); this.hemi.position.set(0, 0, 1); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.6); this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.sun.shadow.mapSize.set(4096, 4096); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6;
    this.shadows = false; this.sunTime = 14; this.sunMonth = 6; this.latitude = 37;

    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(2e5, 2e5), new THREE.MeshLambertMaterial({ color: 0xd2d0c4, depthWrite: false }));
    this.ground.receiveShadow = true; this.ground.position.z = -0.05; this.ground.renderOrder = -10; this.scene.add(this.ground);
    this.shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(2e5, 2e5), new THREE.ShadowMaterial({ opacity: 0.22, depthWrite: false }));
    this.shadowCatcher.receiveShadow = true; this.shadowCatcher.position.z = -0.04; this.shadowCatcher.renderOrder = -9; this.scene.add(this.shadowCatcher);

    this.modelRoot = new THREE.Group(); this.scene.add(this.modelRoot);
    this.axesG = this.makeAxes(); this.scene.add(this.axesG);
    this.guidesG = new THREE.Group(); this.scene.add(this.guidesG);
    this.dimsG = new THREE.Group(); this.scene.add(this.dimsG);
    this.commentsG = new THREE.Group(); this.scene.add(this.commentsG); this.comments = [];
    this.peersG = new THREE.Group(); this.scene.add(this.peersG); this.peers = [];
    this.edgesG = new THREE.Group(); this.scene.add(this.edgesG);
    this.overlay = new THREE.Group(); this.scene.add(this.overlay);
    this.trackG = new THREE.Group(); this.scene.add(this.trackG);
    this.selG = new THREE.Group(); this.scene.add(this.selG);
    this.drawingsG = new THREE.Group(); this.scene.add(this.drawingsG); this.dwCache = new Map();
    this.secG = new THREE.Group(); this.scene.add(this.secG); this.secGizmoG = new THREE.Group(); this.scene.add(this.secGizmoG);

    this.lineMats = [];
    this.style = 'shaded';
    this.opts = { profiles: true, extensions: true, jitter: true, ground: true, axes: true, textures: true, hatch: true, edgeWidth: 1, drawAnno: true };
    this.defCache = new Map(); this.matCache = new Map(); this.texCache = new Map();
    this.paperTex = null; this.skyTex = this.makeSky();
    this.worldEdges = []; this.worldVerts = []; this.nodes = [];
    this.preview = { segs: [], fills: [] };
    this.dirty = true; this.dynDirty = true;
    this.applyStyle();
    this.resize();
    new ResizeObserver(() => this.resize()).observe(el);
    const loop = () => { requestAnimationFrame(loop); if (this.dirty && this.app.view) this.render(); };
    requestAnimationFrame(loop);
  }

  get camera() { return this.isOrtho ? this.ortho : this.persp; }

  resize() {
    if (this.offscreen) return;
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h); this.css.setSize(w, h);
    this.persp.aspect = w / h; this.persp.updateProjectionMatrix();
    for (const m of this.lineMats) m.resolution.set(w, h);
    this.syncOrtho(); this.invalidate(true);
  }

  invalidate(dyn = false) { this.dirty = true; if (dyn) this.dynDirty = true; }

  syncOrtho() {
    const o = this.ortho, p = this.persp; const a = this.w / this.h;
    o.left = -this.orthoHalf * a; o.right = this.orthoHalf * a; o.top = this.orthoHalf; o.bottom = -this.orthoHalf;
    o.position.copy(p.position); o.quaternion.copy(p.quaternion);
    const R = this.modelRadius();
    const dist = p.position.distanceTo(this.target);
    o.near = -(dist + R * 4 + 2000); o.far = dist + R * 4 + 2000;
    o.updateProjectionMatrix(); o.updateMatrixWorld();
  }

  updateNearFar() {
    const p = this.persp; const R = this.modelRadius();
    const c = this.modelCenter(); const d = p.position.distanceTo(c);
    p.far = Math.max(2e5, (d + R) * 3);
    const dt = p.position.distanceTo(this.target);
    p.near = Math.max(0.05, Math.min(dt * 0.01, Math.max(0.5, d - R * 1.5)));
    p.updateProjectionMatrix();
  }

  modelBox() {
    if (this._boxVer === this.app.model.version && this._box) return this._box;
    const b = new THREE.Box3();
    for (const v of this.worldVerts) b.expandByPoint(v.p);
    this._box = b; this._boxVer = this.app.model.version; return b;
  }
  modelRadius() { const b = this.modelBox(); return b.isEmpty() ? 300 : Math.max(60, b.getSize(new V3()).length() / 2); }
  modelCenter() { const b = this.modelBox(); return b.isEmpty() ? new V3() : b.getCenter(new V3()); }

  render() {
    if (this.offscreen) { this.dirty = false; return; }
    this.dirty = false;
    if (this.peersG.children.length) this.scalePeers();
    this.updateNearFar();
    this.syncOrtho();
    if (this.dynDirty) { this.dynDirty = false; this.updateDynamic(); }
    this.renderer.render(this.scene, this.camera);
    this.css.render(this.scene, this.camera);
  }

  // ---------- coordinate helpers ----------
  ray(x, y) {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1), this.camera);
    return rc;
  }
  toScreen(p) {
    const v = p.clone().project(this.camera);
    return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, z: v.z, behind: v.z > 1 || v.z < -1 };
  }
  pixelWorld(p) { return this._pixelWorld(p) * this.pxScale; }
  _pixelWorld(p) {
    if (this.isOrtho) return (this.orthoHalf * 2) / this.h;
    const cam = this.persp; const dir = new V3(); cam.getWorldDirection(dir);
    const depth = Math.max(0.01, p.clone().sub(cam.position).dot(dir));
    return (2 * depth * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / this.h;
  }
  viewDir() { const d = new V3(); this.camera.getWorldDirection(d); return d; }
  eye() { return this.camera.position.clone(); }

  // ---------- navigation ----------
  orbit(dx, dy, pivot) {
    const cam = this.persp; const rotZ = -dx * 0.006, rotX = -dy * 0.006;
    const qz = new THREE.Quaternion().setFromAxisAngle(AXIS.z, rotZ);
    const right = new V3(1, 0, 0).applyQuaternion(cam.quaternion);
    let qx = new THREE.Quaternion().setFromAxisAngle(right, rotX);
    const fwd = new V3(0, 0, -1).applyQuaternion(cam.quaternion).applyQuaternion(qx);
    if (Math.abs(fwd.z) > 0.995) qx = new THREE.Quaternion();
    const q = qz.multiply(qx);
    for (const p of [cam.position, this.target]) p.sub(pivot).applyQuaternion(q).add(pivot);
    cam.quaternion.premultiply(q);
    this.invalidate(true);
  }
  pan(dx, dy) {
    const s = this.pixelWorld(this.target);
    const cam = this.persp;
    const right = new V3(1, 0, 0).applyQuaternion(cam.quaternion), up = new V3(0, 1, 0).applyQuaternion(cam.quaternion);
    const d = right.multiplyScalar(-dx * s).add(up.multiplyScalar(dy * s));
    cam.position.add(d); this.target.add(d); this.invalidate(true);
  }
  // grab panning: keep a world point (picked when the drag began) exactly under the cursor
  grabPan(anchor, x, y) {
    this.camera.updateMatrixWorld(); this.syncOrtho?.(); this.camera.updateProjectionMatrix?.();
    const dir = new V3(0, 0, -1).applyQuaternion(this.persp.quaternion);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(dir, anchor);
    const q = new V3(); if (!this.ray(x, y).ray.intersectPlane(plane, q)) return;
    const d = anchor.clone().sub(q); if (!isFinite(d.x) || d.lengthSq() < 1e-18) return;
    this.persp.position.add(d); this.target.add(d); this.invalidate(true);
  }
  pointUnder(x, y) {
    const hit = this.pickFace(x, y);
    if (hit) return hit.point;
    const rc = this.ray(x, y); const p = new V3();
    if (Math.abs(rc.ray.direction.z) > 1e-3 && rc.ray.intersectPlane(new THREE.Plane(AXIS.z, 0), p) && p.distanceTo(rc.ray.origin) < this.modelRadius() * 20) return p;
    return rc.ray.at(this.persp.position.distanceTo(this.target), new V3());
  }
  zoomAt(x, y, f) {
    const cam = this.persp;
    if (this.isOrtho) {
      const before = this.ray(x, y).ray.origin.clone();
      this.orthoHalf = Math.max(0.5, this.orthoHalf * f); this.syncOrtho();
      const after = this.ray(x, y).ray.origin.clone();
      const d = before.sub(after); cam.position.add(d); this.target.add(d);
    } else {
      const H = this.pointUnder(x, y);
      const dist = cam.position.distanceTo(H);
      if (f < 1 && dist * f < 0.5) return;
      cam.position.sub(H).multiplyScalar(f).add(H);
      this.target.sub(H).multiplyScalar(f).add(H);
    }
    this.invalidate(true);
  }
  setProjection(ortho) {
    if (ortho === this.isOrtho) return;
    const p = this.persp; const dist = p.position.distanceTo(this.target);
    if (ortho) this.orthoHalf = dist * Math.tan(THREE.MathUtils.degToRad(p.fov / 2));
    else { const d = this.orthoHalf / Math.tan(THREE.MathUtils.degToRad(p.fov / 2)); const dir = this.viewDir(); p.position.copy(this.target).addScaledVector(dir, -d); }
    this.isOrtho = ortho; this.syncOrtho(); this.invalidate(true);
  }
  setView(name) {
    const dirs = { top: [0, 0, 1], bottom: [0, 0, -1], front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0], iso: [-1, -1.35, 0.95] };
    const d = new V3(...dirs[name]).normalize();
    const c = this.modelCenter(); const R = this.modelRadius();
    const dist = R / Math.sin(THREE.MathUtils.degToRad(this.persp.fov / 2)) * 1.1;
    this.animateTo(c.clone().addScaledVector(d, dist), c, name === 'top' ? new V3(0, 1, 0) : name === 'bottom' ? new V3(0, -1, 0) : null, R * 1.1);
  }
  zoomExtents() {
    const c = this.modelCenter(); const R = this.modelRadius();
    const dist = R / Math.sin(THREE.MathUtils.degToRad(this.persp.fov / 2)) * 1.05;
    const dir = this.viewDir();
    this.animateTo(c.clone().addScaledVector(dir, -dist), c, null, R * 1.05);
  }
  // fly to a pose; upHint is used for looking straight down
  animateTo(pos, target, upHint = null, orthoHalf = null, quat = null) {
    const cam = this.persp;
    const p0 = cam.position.clone(), t0 = this.target.clone(), q0 = cam.quaternion.clone(), h0 = this.orthoHalf;
    let q1 = quat;
    if (!q1) {
      const m = new THREE.Matrix4();
      const fwd = target.clone().sub(pos).normalize();
      let up = AXIS.z.clone(); if (Math.abs(fwd.z) > 0.999) up = upHint || new V3(0, 1, 0);
      m.lookAt(pos, target, up); q1 = new THREE.Quaternion().setFromRotationMatrix(m);
    }
    const h1 = orthoHalf ?? h0;
    const t1 = performance.now(); const dur = 380;
    cancelAnimationFrame(this._anim);
    const step = () => {
      let k = Math.min(1, (performance.now() - t1) / dur); k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      cam.position.lerpVectors(p0, pos, k); this.target.lerpVectors(t0, target, k);
      cam.quaternion.slerpQuaternions(q0, q1, k); this.orthoHalf = h0 + (h1 - h0) * k;
      this.invalidate(true);
      if (k < 1) this._anim = requestAnimationFrame(step);
    };
    step();
  }
  getPose() { return { pos: this.persp.position.toArray(), q: this.persp.quaternion.toArray(), target: this.target.toArray(), ortho: this.isOrtho, half: this.orthoHalf }; }
  setPose(s, animate = true) {
    const pos = new V3().fromArray(s.pos), t = new V3().fromArray(s.target), q = new THREE.Quaternion().fromArray(s.q);
    this.setProjection(!!s.ortho);
    if (animate) this.animateTo(pos, t, null, s.half, q);
    else { this.persp.position.copy(pos); this.target.copy(t); this.persp.quaternion.copy(q); this.orthoHalf = s.half; this.invalidate(true); }
  }

  // ---------- styles ----------
  applyStyle() {
    const st = STYLES[this.style];
    const paper = st.bg === 'paper';
    const bgo = this.bgOverride;
    if (bgo === 'transparent') { this.scene.background = null; this.renderer.setClearColor(0x000000, 0); }
    else if (bgo === 'white' || (!bgo && st.bg === 'white')) this.scene.background = new THREE.Color('#ffffff');
    else if (paper) { if (!this.paperTex) { this.paperTex = new THREE.CanvasTexture(paperCanvas()); this.paperTex.colorSpace = THREE.SRGBColorSpace; } this.scene.background = this.paperTex; }
    else this.scene.background = this.skyTex;
    this.ground.visible = this.opts.ground && st.bg === 'sky' && !bgo;
    this.shadowCatcher.visible = this.shadows && !this.ground.visible;
    this.axesG.visible = this.opts.axes && !this.offscreen;
    this.guidesG.visible = this.dimsG.visible = this.commentsG.visible = this.peersG.visible = this.overlay.visible = this.selG.visible = this.trackG.visible = !this.offscreen;
    this.sun.castShadow = this.shadows;
    this.renderer.shadowMap.needsUpdate = true;
    for (const m of this.matCache.values()) m.dispose();
    this.matCache.clear();
    this.updateSun();
    this.rebuild();
  }

  updateSun() {
    const site = this.app.model?.settings?.site;
    if (site && isFinite(site.lat) && isFinite(site.lon)) {
      const d = sunAt(site, this.sunMonth, 21, this.sunTime).dir;
      this.sunDir = d.z < 0.05 ? new V3(d.x, d.y, 0.05).normalize() : d;
      this.sun.intensity = this.shadows ? 1.6 * Math.min(1, Math.max(0.15, d.z * 3)) : 1.6;
      this.fitShadow(); this.invalidate(); return;
    }
    const lat = THREE.MathUtils.degToRad(this.latitude);
    const N = [15, 46, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344][Math.max(0, Math.min(11, this.sunMonth - 1))];
    const dec = THREE.MathUtils.degToRad(23.44) * Math.sin(2 * Math.PI * (284 + N) / 365);
    const H = THREE.MathUtils.degToRad(15 * (this.sunTime - 12));
    const x = -Math.cos(dec) * Math.sin(H);
    const y = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.cos(H) * Math.sin(lat);
    const z = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(H) * Math.cos(lat);
    const d = new V3(x, y, z).normalize();
    this.sunDir = d.z < 0.05 ? new V3(d.x, d.y, 0.05).normalize() : d;
    this.sun.intensity = this.shadows ? 1.6 * Math.min(1, Math.max(0.15, d.z * 3)) : 1.6;
    this.fitShadow();
    this.invalidate();
  }
  fitShadow() {
    const c = this.modelCenter(); const R = this.modelRadius() * 1.2;
    this.sun.position.copy(c).addScaledVector(this.sunDir || new V3(0.4, -0.6, 0.7), R * 3);
    this.sun.target.position.copy(c);
    const s = this.sun.shadow.camera; s.left = -R; s.right = R; s.top = R; s.bottom = -R; s.near = 0.1; s.far = R * 6;
    s.updateProjectionMatrix();
  }

  makeSky() {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#9fbfd9'); gr.addColorStop(0.55, '#dfe9ef'); gr.addColorStop(1, '#eef1ec');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  makeAxes() {
    const g = new THREE.Group(); const L = 4e4;
    const mk = (dir, color) => {
      const pos = new THREE.BufferGeometry().setFromPoints([new V3(), dir.clone().multiplyScalar(L)]);
      g.add(new THREE.Line(pos, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 })));
      const neg = new THREE.BufferGeometry().setFromPoints([new V3(), dir.clone().multiplyScalar(-L)]);
      const l = new THREE.Line(neg, new THREE.LineDashedMaterial({ color, dashSize: 6, gapSize: 6, transparent: true, opacity: 0.6 }));
      l.computeLineDistances(); g.add(l);
    };
    mk(AXIS.x, COLORS.red); mk(AXIS.y, COLORS.green); mk(AXIS.z, COLORS.blue);
    g.renderOrder = -1;
    return g;
  }

  // ---------- materials ----------
  texture(mat) {
    if (this.texCache.has(mat.id)) return this.texCache.get(mat.id);
    let t = null;
    if (mat.img) {
      const im = new Image(); im.src = mat.img; t = new THREE.Texture(im); im.onload = () => { t.needsUpdate = true; this.invalidate(); };
    } else { const c = textureCanvas(mat); if (c) t = new THREE.CanvasTexture(c); }
    if (t) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const sz = mat.size || [48, 48]; t.repeat.set(1 / sz[0], 1 / sz[1]);
    }
    this.texCache.set(mat.id, t); return t;
  }
  // live opacity while a slider moves: adjust the materials already built instead of rebuilding them
  setMaterialOpacity(id, opacity) {
    const st = STYLES[this.style];
    for (const [k, m] of this.matCache) {
      if (!k.startsWith(id + '|') || k.endsWith('|1')) continue; // faded copies keep their fade
      const want = opacity < 1 || st.faces === 'xray'; const op = st.faces === 'xray' ? 0.45 * opacity + 0.05 : opacity;
      if (m.transparent !== want) { m.transparent = want; m.needsUpdate = true; }
      m.opacity = want ? op : 1; m.depthWrite = !want;
    }
    this.invalidate(true);
  }
  invalidateMaterial(id) { this.texCache.delete(id); for (const [k, m] of this.matCache) if (k.startsWith(id + '|')) { m.dispose(); this.matCache.delete(k); } }

  material(id, side, faded) {
    const key = `${id}|${side}|${faded ? 1 : 0}`;
    if (this.matCache.has(key)) return this.matCache.get(key);
    const st = STYLES[this.style];
    const mat = typeof id === 'string' && id.startsWith('plant:') ? { id, color: id.slice(6) } : this.app.model.materials.get(id);
    const isDefault = !mat;
    let color = new THREE.Color(isDefault ? (side === 'back' ? '#a9b4c8' : '#f3f2ee') : mat.color);
    const opacity = mat?.opacity ?? 1;
    let map = null;
    if (mat && st.textures && this.opts.textures && (mat.gen || mat.img)) { map = this.texture(mat); color = new THREE.Color('#ffffff'); }
    const common = { side: side === 'back' ? THREE.BackSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 };
    let m;
    if (st.faces === 'flat') m = new THREE.MeshBasicMaterial({ ...common, color: '#ffffff' });
    else if (st.faces === 'mono') m = new THREE.MeshLambertMaterial({ ...common, color: side === 'back' ? '#a9b4c8' : '#ecebe7' });
    else m = new THREE.MeshLambertMaterial({ ...common, color, map });
    if (st.faces === 'sketch' || st.faces === 'pencil') {
      if (st.faces === 'pencil') m.color.set('#e9e6dd');
      if (st.faces === 'sketch' && isDefault && side === 'front') m.color.set('#efece4');
      const paper = new THREE.Color('#f4f0e6');
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uSketch = { value: st.faces === 'pencil' ? 2 : 1 };
        sh.uniforms.uPaper = { value: new V3(paper.r, paper.g, paper.b) };
        sh.uniforms.uHatch = { value: this.opts.hatch ? 1 : 0 };
        sh.uniforms.uOff = this.skU.uOff; sh.uniforms.uPx = this.skU.uPx;
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SKETCH_PARS).replace('#include <dithering_fragment>', SKETCH_MAIN + '\n#include <dithering_fragment>');
      };
      m.customProgramCacheKey = () => 'sketch' + st.faces + (this.opts.hatch ? 1 : 0);
    }
    if (opacity < 1 || st.faces === 'xray') { m.transparent = true; m.opacity = st.faces === 'xray' ? 0.45 * opacity + 0.05 : opacity; m.depthWrite = false; }
    if (faded) { m.transparent = true; m.opacity = 0.36; m.depthWrite = false; }
    m.clippingPlanes = this.clipPlanes; m.clipShadows = true;
    this.matCache.set(key, m); return m;
  }

  // ---------- definition geometry ----------
  defGeo(def) {
    const c = this.defCache.get(def.id);
    if (c && c.version === def.version) return c;
    if (c && c.geo) c.geo.dispose();
    const built = buildDefGeometry(def.mesh);
    built.version = def.version;
    this.defCache.set(def.id, built);
    return built;
  }

  // rebuild the instance tree from the model (geometry is cached per definition)
  rebuild() {
    const app = this.app, model = app.model;
    this.modelRoot.clear();
    this.nodes = []; this.worldEdges = []; this.worldVerts = [];
    const ctxPath = app.ctxPath || [];
    const ctxKey = ctxPath.join('/');
    const inCtx = (path) => path.length >= ctxPath.length && path.slice(0, ctxPath.length).join('/') === ctxKey;
    for (const o of [...this.drawingsG.children]) { o.geometry?.dispose(); if (o.userData.ownMat) o.material.dispose(); if (o.element) o.element.remove(); this.drawingsG.remove(o); }
    const dwKey = app.dwEdit ? app.dwEdit.path.join('/') : null;
    const addDef = (def, world, path, parentObj, instMat, hidden, inst = null, shd = { cast: true, recv: true }) => {
      if (inst) shd = { cast: shd.cast && inst.castShadow !== false, recv: shd.recv && inst.receiveShadow !== false };
      const pk = path.join('/');
      const faded = (ctxPath.length > 0 && !inCtx(path)) || (dwKey != null && path.length > 0 && pk !== dwKey && !dwKey.startsWith(pk + '/') && !pk.startsWith(dwKey + '/'));
      if (def.kind === 'drawing') {
        this.addDrawing(def, world, path, faded, inst, shd);
        // library objects inserted in the drawing grow their 3D model here, like plants do
        const dw = model.drawingOf(def, inst); if (!dw || faded) return;
        const sh = new Map(dw.sheets.map((s) => [s.id, s])); const hid = new Set(inst?.dsheets || []);
        for (const e of dw.ents) {
          if (e.t !== 'insert') continue; const s = sh.get(e.sheet); if (!s || s.hidden || hid.has(s.id)) continue;
          const sym = model.symbols?.[e.sym]; if (!sym || !sym.model3d) continue;
          const cd = ensureCompDef(model, sym); if (!cd) continue;
          addDef(cd, world.clone().multiply(insert3D(e.m)), [...path, 'x' + e.id], parentObj, null, false, null, shd);
        }
        return;
      }
      if (def.kind === 'plant') { this.addPlantNode(def, world, path, faded, shd); return; }
      const g = this.defGeo(def);
      const node = { def, world, path, faded, instMat, geo: g };
      this.nodes.push(node);
      if (g.geo) {
        const front = new THREE.Mesh(g.geo, g.groupKeys.map((k) => this.material(k.front ?? instMat ?? '_default', 'front', faded)));
        const back = new THREE.Mesh(g.geo, g.groupKeys.map((k) => this.material(k.back ?? '_back', 'back', faded)));
        for (const m of [front, back]) {
          m.matrixAutoUpdate = false; m.matrix.copy(world); m.matrixWorldNeedsUpdate = true;
          m.castShadow = this.shadows && !faded && shd.cast; m.receiveShadow = this.shadows && shd.recv;
          m.userData = { node, back: m === back };
          parentObj.add(m);
        }
      }
      const nm = new THREE.Matrix3().getNormalMatrix(world);
      for (const ed of g.edges) {
        this.worldEdges.push({ node, key: ed.key, curve: def.mesh.e.get(ed.key)?.curve, A: ed.a.clone().applyMatrix4(world), B: ed.b.clone().applyMatrix4(world), soft: ed.soft, faces: ed.faces.map((f) => ({ n: f.n.clone().applyMatrix3(nm).normalize(), c: f.c.clone().applyMatrix4(world) })), loose: ed.faces.length === 0 });
      }
      for (const [vid, p] of def.mesh.v) this.worldVerts.push({ node, vid, p: p.clone().applyMatrix4(world) });
      for (const inst of def.insts) {
        if (inst.hidden || this.hideIds?.has(inst.id)) continue;
        addDef(model.def(inst.def), world.clone().multiply(inst.m), [...path, inst.id], parentObj, inst.mat ?? instMat, false, inst, shd);
      }
    };
    addDef(model.root, new THREE.Matrix4(), [], this.modelRoot, null, false);
    this.modelRoot.updateMatrixWorld(true);
    this._box = null;
    this.updateSection();
    this.rebuildGuides();
    this.fitShadow();
    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate(true);
  }

  // ---------- drawings placed in the model (live-linked line work on a plane) ----------
  drawingGeo(def, dw, hidden, part) {
    const key = def.id + '|' + def.version + '|' + (hidden || []).join(',') + '|' + dw.scale + '|' + (part || '');
    if (this.dwCache.has(key)) return this.dwCache.get(key);
    const L = drawList(dw, this.app.model.symbols || {}, dw.scale || 48, { hidden });
    const byPen = new Map(); const edges = []; const verts = []; const labels = [];
    for (const s of L.strokes) {
      const k = (s.anno ? 'a' : 'g') + (s.pen || 'm');
      if (!byPen.has(k)) byPen.set(k, { pen: s.pen || 'm', anno: !!s.anno, pos: [] });
      const arr = byPen.get(k).pos;
      for (let i = 0; i < s.pts.length - 1; i++) {
        const a = s.pts[i], b = s.pts[i + 1]; arr.push(a.x, a.y, 0, b.x, b.y, 0);
        if (!s.anno && !s.plant) edges.push({ a: new V3(a.x, a.y, 0), b: new V3(b.x, b.y, 0), tess: !!s.curve });
      }
      if (!s.anno && !s.plant) { const ends = s.curve ? [s.pts[0], s.pts[s.pts.length - 1]] : s.pts; for (const p of ends) verts.push(new V3(p.x, p.y, 0)); }
    }
    for (const t of L.texts) labels.push({ p: new V3(t.p.x, t.p.y, 0), text: t.text, rot: t.rot || 0 });
    for (const pl of L.plants) verts.push(new V3(pl.p.x, pl.p.y, 0));
    // images (a dropped photo, an aerial): their outline can be picked and snapped to, like line work
    for (const im of L.images || []) {
      const c = Math.cos(im.rot || 0), s2 = Math.sin(im.rot || 0); const q = [[0, 0], [im.w, 0], [im.w, im.h], [0, im.h]].map(([x, y]) => new V3(im.p.x + x * c - y * s2, im.p.y + x * s2 + y * c, 0));
      q.forEach((a, i) => { edges.push({ a, b: q[(i + 1) % 4], tess: false }); verts.push(a.clone()); });
    }
    const g = { groups: [...byPen.values()], edges, verts, labels, plants: L.plants, images: L.images || [] };
    if (this.dwCache.size > 60) this.dwCache.clear();
    this.dwCache.set(key, g); return g;
  }
  addDrawing(def, world, path, faded, inst, sh = { cast: true, recv: true }) {
    const model = this.app.model; const dw = model.drawingOf(def, inst); if (!dw) return;
    const node = { def, world, path, faded, instMat: null, geo: { geo: null, triFace: [], faceTris: new Map(), edges: [], groupKeys: [] }, drawing: true };
    this.nodes.push(node);
    const g = this.drawingGeo(def, dw, inst?.dsheets || [], inst?.dgroup);
    const op = (1 - (inst?.fade || 0)) * (faded ? 0.5 : 1);
    const RANK = { xf: 1, f: 1.15, m: 1.4, b: 1.8, h: 2.4, c: 3.2 };
    // marker style: the rendered marker plan laid on the ground in place of the line work
    const marker = inst?.dstyle === 'marker' && !faded && this.addMarkerPlane(dw, inst, world, op, sh);
    for (const gr of g.groups) {
      if (marker) break;
      if (gr.anno && !this.opts.drawAnno) continue;
      const pos = new Float32Array(gr.pos.length); const v = new V3();
      for (let i = 0; i < gr.pos.length; i += 3) { v.set(gr.pos[i], gr.pos[i + 1], gr.pos[i + 2]).applyMatrix4(world); pos[i] = v.x; pos[i + 1] = v.y; pos[i + 2] = v.z; }
      this.addLines(pos, null, (RANK[gr.pen] || 1.4) * this.opts.edgeWidth * (gr.anno ? 0.8 : 1), Math.max(0.05, op * (gr.anno ? 0.75 : 1)), '#2b4a6b', this.drawingsG);
    }
    if (!marker) for (const im of g.images) this.addImagePlane(im, world, op);
    g.edges.forEach((e, i) => this.worldEdges.push({ node, key: 'dw' + i, A: e.a.clone().applyMatrix4(world), B: e.b.clone().applyMatrix4(world), soft: false, faces: [], loose: true, drawing: true, tess: e.tess }));
    g.verts.forEach((p, i) => this.worldVerts.push({ node, vid: 'dv' + i, p: p.clone().applyMatrix4(world) }));
    if (g.plants.length && inst?.plants3d !== false && !faded) this.addPlants(g.plants, world, sh);
    // pick targets for the plants: an upright cylinder per plant (cheap to test, no mesh raycast)
    node.plantPicks = g.plants.map((pl) => ({ id: pl.id, c: new V3(pl.p.x, pl.p.y, 0).applyMatrix4(world), r: pl.d / 2, h: inst?.plants3d === false || faded ? 1 : pl.h, plant: pl.plant }));
    if (!marker && this.opts.drawAnno && !this.offscreen && op > 0.15) for (const l of g.labels.slice(0, 300)) {
      const el = document.createElement('div'); el.className = 'dw-label'; el.textContent = l.text; el.style.opacity = op;
      const o = new CSS2DObject(el); o.position.copy(l.p).applyMatrix4(world); this.drawingsG.add(o);
    }
  }

  // an image in a placed drawing: a flat picture lying in the drawing's plane, just above it
  addImagePlane(im, world, op) {
    this.imgTex ||= new Map();
    let tex = this.imgTex.get(im.src);
    if (!tex) {
      if (this.imgTex.size > 40) { for (const t of this.imgTex.values()) t.dispose(); this.imgTex.clear(); }
      tex = new THREE.TextureLoader().load(im.src, () => this.invalidate()); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; this.imgTex.set(im.src, tex);
    }
    const geo = new THREE.PlaneGeometry(im.w, im.h); geo.translate(im.w / 2, im.h / 2, 0);
    const o = op * (im.op ?? 1);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: o < 1, opacity: o, depthWrite: o >= 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.renderOrder = -5; m.userData.ownMat = true;
    m.matrix.copy(world).multiply(new THREE.Matrix4().makeTranslation(im.p.x, im.p.y, 0.02)).multiply(new THREE.Matrix4().makeRotationZ(im.rot || 0));
    this.drawingsG.add(m);
  }

  addMarkerPlane(dw, inst, world, op, sh) {
    const syms = this.app.model.symbols || {}; const S = dw.scale || 48;
    const b = drawingBox({ ...dw, sheets: dw.sheets.map((x) => ({ ...x, hidden: x.hidden || (inst.dsheets || []).includes(x.id) })) }, syms, S); if (!b || !isFinite(b.x0)) return false;
    const pad = 12; const x0 = b.x0 - pad, y0 = b.y0 - pad, w = b.x1 - b.x0 + 2 * pad, h = b.y1 - b.y0 + 2 * pad;
    const big = Math.max(w, h) / S; const ppi = Math.max(12, Math.min(this.offscreen ? 200 : 120, 4096 / big));
    let r; try { r = markerRaster({ id: '3d-' + inst.id, w: w / S, h: h / S, cx: x0 + w / 2, cy: y0 + h / 2, scale: S, hidden: inst.dsheets || [], paper: false, shadows: !(this.shadows && inst.plants3d !== false && sh.cast) }, dw, syms, ppi, JSON.stringify(this.app.model.plants || [])); } catch (err) { console.warn(err); return false; }
    this.mkTex = this.mkTex || new WeakMap(); let tex = this.mkTex.get(r.canvas);
    if (!tex) { tex = new THREE.CanvasTexture(r.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; this.mkTex.set(r.canvas, tex); }
    const geo = new THREE.PlaneGeometry(w, h); geo.translate(x0 + w / 2, y0 + h / 2, 0.03);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0, transparent: true, opacity: op, alphaTest: 0.02, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, clippingPlanes: this.clipPlanes });
    const mesh = new THREE.Mesh(geo, mat); mesh.matrixAutoUpdate = false; mesh.matrix.copy(world); mesh.receiveShadow = this.shadows && sh.recv; mesh.renderOrder = -5;
    this.drawingsG.add(mesh); return true;
  }

  // a plant placed directly in the model (an instance of a 'plant' definition)
  addPlantNode(def, world, path, faded, sh = { cast: true, recv: true }) {
    const pl = getPlant(this.app.model, def.plant);
    const node = { def, world, path, faded, instMat: null, geo: { geo: null, triFace: [], faceTris: new Map(), edges: [], groupKeys: [] }, plantDef: true };
    this.nodes.push(node);
    if (!pl) return;
    this.worldVerts.push({ node, vid: 'pc', p: new V3(0, 0, 0).applyMatrix4(world) });
    const k = new V3().setFromMatrixColumn(world, 0).length();
    if (!faded) this.addPlants([{ p: { x: 0, y: 0 }, plant: pl, d: pl.d, h: pl.h, rot: 0 }], world, sh);
    else { const pos = []; const n = 24; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; pos.push(...new V3(Math.cos(a) * pl.d / 2, Math.sin(a) * pl.d / 2, 0).applyMatrix4(world).toArray(), ...new V3(Math.cos(b) * pl.d / 2, Math.sin(b) * pl.d / 2, 0).applyMatrix4(world).toArray()); } this.addLines(pos, null, 1, 0.3, '#2b4a6b', this.drawingsG); }
    node.plantPicks = [{ id: null, c: new V3(0, 0, 0).applyMatrix4(world), r: (pl.d / 2) * k, h: pl.h * new V3().setFromMatrixColumn(world, 2).length() }];
  }

  // 3D plants grown from plant symbols, one instanced mesh per species
  addPlants(plants, world, sh = { cast: true, recv: true }) {
    const by = new Map(); for (const p of plants) { if (!by.has(p.plant.id)) by.set(p.plant.id, []); by.get(p.plant.id).push(p); }
    const m = new THREE.Matrix4(), t = new THREE.Matrix4(), r = new THREE.Matrix4(), sc = new THREE.Matrix4();
    for (const list of by.values()) {
      const pl = list[0].plant; const geo = plantGeometry(pl);
      const parts = [];
      if (geo.canopy) parts.push([geo.canopy, this.material('plant:' + pl.color, 'front', false)]);
      if (geo.trunk) parts.push([geo.trunk, this.material('plant:' + (geo.bark || '#6e5a46'), 'front', false)]);
      if (geo.bloom && pl.bloom) parts.push([geo.bloom, this.material('plant:' + pl.bloom, 'front', false)]);
      if (geo.plume) parts.push([geo.plume, this.material('plant:' + (geo.plumeColor || '#d9c48f'), 'front', false)]);
      for (const [g, mat] of parts) {
        const mat2 = mat.clone(); mat2.vertexColors = !!g.attributes.color; mat2.side = THREE.DoubleSide; mat2.clippingPlanes = this.clipPlanes; mat2.polygonOffset = false; mat2.onBeforeCompile = mat.onBeforeCompile; mat2.customProgramCacheKey = mat.customProgramCacheKey;
        const im = new THREE.InstancedMesh(g, mat2, list.length);
        list.forEach((p, i) => { m.copy(world).multiply(t.makeTranslation(p.p.x, p.p.y, 0)).multiply(r.makeRotationZ(p.rot || 0)).multiply(sc.makeScale(p.d, p.d, p.h)); im.setMatrixAt(i, m); });
        im.castShadow = this.shadows && sh.cast; im.receiveShadow = this.shadows && sh.recv; im.frustumCulled = false;
        this.drawingsG.add(im);
      }
    }
  }

  // ---------- section planes ----------
  activeSection() {
    const id = this.offscreen && this.sectionOverride !== undefined ? this.sectionOverride : this.app.model.activeSection;
    return (this.app.model.sections || []).find((s) => s.id === id) || null;
  }
  updateSection() {
    for (const o of [...this.secG.children, ...this.secGizmoG.children]) { o.geometry?.dispose(); if (o.element) o.element.remove(); o.parent.remove(o); }
    const sec = this.activeSection();
    this.clipPlanes.length = 0;
    if (sec) {
      const g = secGeom(sec); this.clipPlane.set(g.n.clone().negate(), g.d); this.clipPlanes.push(this.clipPlane);
      if (this.showCutFill !== false) {
        const segs = cutSegments(this, g); const regions = cutRegions(segs);
        const { group, lines } = buildCutObjects(this, g, segs, regions); this.secG.add(group);
        if (lines.length) this.addLines(lines, null, 2.6, 1, '#111111', this.secG, true);
      }
    }
    if (!this.offscreen && this.app.model.showSectionPlanes !== false) this.drawSectionGizmos();
    this.secGizmoG.visible = !this.offscreen;
    this.invalidate(true);
  }
  drawSectionGizmos() {
    const b = this.modelBox(); if (b.isEmpty()) return; const c = b.getCenter(new V3()); const R = b.getSize(new V3()).length() * 0.55 + 12;
    const act = this.activeSection();
    for (const sec of this.app.model.sections || []) {
      const g = secGeom(sec); const on = act && act.id === sec.id;
      const cc = c.clone().sub(g.n.clone().multiplyScalar(g.n.dot(c) - g.d));
      const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, d]) => cc.clone().addScaledVector(g.u, a * R).addScaledVector(g.v, d * R * 0.75));
      const pos = []; for (let i = 0; i < 4; i++) pos.push(...k[i].toArray(), ...k[(i + 1) % 4].toArray());
      const al = R * 0.12; for (const q of [k[0], k[2]]) { const tip = q.clone().addScaledVector(g.n, al); pos.push(...q.toArray(), ...tip.toArray()); }
      this.addLines(pos, null, on ? 2 : 1.2, on ? 1 : 0.55, on ? '#e2701c' : '#c79a6a', this.secGizmoG, true);
      const el = document.createElement('div'); el.className = 'sec-tag' + (on ? ' on' : ''); el.textContent = sec.name;
      const lab = new CSS2DObject(el); lab.position.copy(k[3]); this.secGizmoG.add(lab);
    }
  }

  // ---------- picking ----------
  pickFace(x, y, filter = null) {
    const rc = this.ray(x, y);
    const hits = rc.intersectObjects(this.modelRoot.children, false);
    for (const h of hits) {
      const node = h.object.userData.node; if (!node) continue;
      const fid = node.geo.triFace[h.faceIndex];
      if (filter && !filter(node, fid)) continue;
      const f = node.def.mesh.f.get(fid); if (!f) continue;
      const nm = new THREE.Matrix3().getNormalMatrix(node.world);
      const n = node.def.mesh.faceNormal(f).applyMatrix3(nm).normalize();
      return { node, fid, point: h.point.clone(), normal: n, back: h.object.userData.back, distance: h.distance };
    }
    return null;
  }

  // nearest edge to the cursor in screen space
  pickEdge(x, y, radius = 7, filter = null) {
    let best = null, bd = radius;
    const occ = this.pickFace(x, y);
    for (const e of this.worldEdges) {
      if (filter && !filter(e)) continue;
      if (e.soft) continue;
      const a = this.toScreen(e.A), b = this.toScreen(e.B);
      if (a.behind && b.behind) continue;
      const d = segDist2D(x, y, a, b);
      if (d.d < bd) {
        const p = closestOnSegToRay(e.A, e.B, this.ray(x, y).ray);
        if (occ && this.depth(p) > this.depth(occ.point) + Math.max(0.05, occ.distance * 0.004)) continue;
        bd = d.d; best = { ...e, point: p };
      }
    }
    return best;
  }
  depth(p) { return p.clone().sub(this.camera.position).dot(this.viewDir()); }
  // plants grown from placed drawings: nearest one under the cursor (vertical cylinder test)
  pickPlant(x, y, filter = null) {
    const ray = this.ray(x, y).ray; let best = null;
    for (const node of this.nodes) {
      if (!node.plantPicks || (filter && !filter(node))) continue;
      for (const pp of node.plantPicks) {
        const o = ray.origin, d = ray.direction; const ox = o.x - pp.c.x, oy = o.y - pp.c.y; const A = d.x * d.x + d.y * d.y;
        let t = null;
        if (A > 1e-9) { const B = 2 * (ox * d.x + oy * d.y), C = ox * ox + oy * oy - pp.r * pp.r * 0.85; const disc = B * B - 4 * A * C; if (disc >= 0) { const t0 = (-B - Math.sqrt(disc)) / (2 * A), t1 = (-B + Math.sqrt(disc)) / (2 * A); for (const tt of [t0, t1]) { if (tt <= 0) continue; const z = o.z + d.z * tt; if (z >= pp.c.z - 1 && z <= pp.c.z + pp.h) { t = tt; break; } } } }
        if (t == null && Math.abs(d.z) > 1e-6) { for (const zz of [pp.c.z + pp.h, pp.c.z]) { const tt = (zz - o.z) / d.z; if (tt > 0) { const px = o.x + d.x * tt - pp.c.x, py = o.y + d.y * tt - pp.c.y; if (px * px + py * py <= pp.r * pp.r * 0.85) { t = tt; break; } } } }
        if (t != null && (!best || t < best.t)) best = { t, node, id: pp.id, point: o.clone().addScaledVector(d, t) };
      }
    }
    return best;
  }

  // ---------- dynamic: edges/profiles, guides, dimensions ----------
  updateDynamic() {
    const st = STYLES[this.style];
    for (const o of [...this.edgesG.children]) { o.geometry.dispose(); this.edgesG.remove(o); }
    const sel = this.app.sel; const ctxKey = (this.app.ctxPath || []).join('/');
    const thin = [], thick = [], faded = [], thinC = [], thickC = [];
    const eye = this.camera.position; const vd = this.viewDir();
    const sketchy = st.sketchy && this.opts.jitter;
    const selCol = new THREE.Color(COLORS.sel); const base = new THREE.Color(st.sketchy ? '#2b2926' : COLORS.edge);
    const hov = this.app.hoverEdges || new Set();
    const hovCol = new THREE.Color(COLORS.hover);
    const facing = (f) => (this.isOrtho ? -vd.dot(f.n) : eye.clone().sub(f.c).dot(f.n)) > 0;
    for (const e of this.worldEdges) {
      if (e.drawing) continue;
      let profile = false;
      if (e.faces.length === 1) profile = true;
      else if (e.faces.length === 2) profile = facing(e.faces[0]) !== facing(e.faces[1]);
      if (e.soft && !profile) continue;
      if (st.faces === 'xray' && e.soft) continue;
      const isCtx = e.node.path.join('/') === ctxKey;
      let col = base;
      if (isCtx && sel.edges.has(e.key)) col = selCol;
      if (isCtx && hov.has(e.key)) col = hovCol;
      if (e.node.faded) { pushSeg(faded, null, e.A, e.B); continue; }
      const useThick = profile && this.opts.profiles;
      const arr = useThick ? thick : thin, carr = useThick ? thickC : thinC;
      if (sketchy) {
        const strokes = sketchStrokes(e, this, useThick);
        for (const s of strokes) for (let i = 0; i < s.length - 1; i++) pushSeg(arr, carr, s[i], s[i + 1], col);
      } else {
        let A = e.A, B = e.B;
        if (this.opts.extensions && st.sketchy) { const ext = extend(e.A, e.B, this); A = ext[0]; B = ext[1]; }
        pushSeg(arr, carr, A, B, col);
      }
    }
    const w = this.opts.edgeWidth;
    if (st.sketchy) {
      this.addLines(thin, thinC, 1.25 * w, 0.85);
      this.addLines(thick, thickC, 2.1 * w, 0.9);
    } else {
      this.addLines(thin, thinC, 1.0 * w, 1);
      this.addLines(thick, thickC, 2.4 * w, 1);
    }
    this.addLines(faded, null, 1, 0.55, COLORS.faded);
    this.updateGuideScale();
    this.updateDims();
    this.updateSelection();
  }

  addLines(pos, cols, width, opacity = 1, color = null, parent = this.edgesG, depthTest = true) {
    if (!pos.length) return null;
    const g = new LineSegmentsGeometry(); g.setPositions(pos);
    if (cols) g.setColors(cols);
    width = Math.max(0.8, width * this.pxScale);
    const m = new LineMaterial({ linewidth: width, vertexColors: !!cols, color: color || '#ffffff', transparent: opacity < 1, opacity, depthTest });
    if (this.lineRes) m.resolution.set(this.lineRes.w, this.lineRes.h); else m.resolution.set(this.w, this.h);
    if (parent !== this.secG && parent !== this.secGizmoG && parent !== this.overlay) m.clippingPlanes = this.clipPlanes;
    this.lineMats.push(m); if (this.lineMats.length > 400) this.lineMats.splice(0, this.lineMats.length - 400);
    const l = new LineSegments2(g, m); l.renderOrder = depthTest ? 1 : 10; l.frustumCulled = false;
    parent.add(l); return l;
  }

  rebuildGuides() {
    for (const o of [...this.guidesG.children]) { o.geometry?.dispose(); this.guidesG.remove(o); }
    const pts = [];
    for (const g of this.app.model.guides) {
      if (g.type === 'line') { pts.push(g.p.clone().addScaledVector(g.d, -6e4), g.p.clone().addScaledVector(g.d, 6e4)); }
    }
    if (pts.length) {
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const l = new THREE.LineSegments(geo, new THREE.LineDashedMaterial({ color: '#4b4b55', dashSize: 4, gapSize: 4, transparent: true, opacity: 0.75 }));
      l.computeLineDistances(); this.guidesG.add(l); this._guideLines = l;
    } else this._guideLines = null;
    this._guidePts = this.app.model.guides.filter((g) => g.type === 'point');
  }
  updateGuideScale() {
    if (this._guideLines) {
      const s = this.pixelWorld(this.target) * 5; const m = this._guideLines.material;
      m.dashSize = s; m.gapSize = s;
    }
    for (const o of [...this.guidesG.children]) if (o.userData.gp) { o.geometry.dispose(); this.guidesG.remove(o); }
    const pts = [];
    for (const g of this._guidePts || []) {
      const s = this.pixelWorld(g.p) * 5; const r = new V3(1, 0, 0).applyQuaternion(this.camera.quaternion), u = new V3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      pts.push(g.p.clone().addScaledVector(r, -s).addScaledVector(u, -s), g.p.clone().addScaledVector(r, s).addScaledVector(u, s));
      pts.push(g.p.clone().addScaledVector(r, -s).addScaledVector(u, s), g.p.clone().addScaledVector(r, s).addScaledVector(u, -s));
    }
    if (pts.length) { const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#222' })); l.userData.gp = true; this.guidesG.add(l); }
  }

  // review comments on a shared model: a dot on the part, a leader, and a numbered note
  setComments(list, opts = {}) { this.comments = list || []; this.commentOpts = opts; this.updateComments(); this.invalidate(true); }
  updateComments() {
    for (const o of [...this.commentsG.children]) { o.geometry?.dispose(); if (o.element) o.element.remove(); this.commentsG.remove(o); }
    const segs = []; const o = this.commentOpts || {};
    this.comments.forEach((c, i) => {
      if (c.resolved && !o.showResolved) return;
      const a = new V3().fromArray(c.anchor), b = new V3().fromArray(c.label); segs.push(a, b);
      const dot = document.createElement('div'); dot.className = 'cm-dot' + (c.resolved ? ' done' : ''); const d = new CSS2DObject(dot); d.position.copy(a); this.commentsG.add(d);
      const el = document.createElement('div'); el.className = 'cm-note' + (c.resolved ? ' done' : '') + (o.active === c.id ? ' on' : ''); el.dataset.comment = c.id;
      const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
      el.innerHTML = `<b>${i + 1}</b><span>${esc(c.body)}</span>${c.author ? `<i>${esc(c.author)}</i>` : ''}`;
      if (o.onClick) el.addEventListener('click', (ev) => { ev.stopPropagation(); o.onClick(c, ev); });
      if (o.onContext) el.addEventListener('contextmenu', (ev) => { ev.preventDefault(); ev.stopPropagation(); o.onContext(c, ev); });
      const lab = new CSS2DObject(el); lab.position.copy(b); this.commentsG.add(lab);
    });
    if (segs.length) {
      const g = new THREE.BufferGeometry().setFromPoints(segs);
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#e0702a', depthTest: false, transparent: true, opacity: 0.95 })); l.renderOrder = 10; this.commentsG.add(l);
    }
  }

  // the other people in a shared model: a small camera where each one is looking from, with their name
  setPeers(list) { this.peers = (list || []).filter((p) => p.cam && p.cam.pos && p.cam.q); this.updatePeers(); this.invalidate(true); }
  updatePeers() {
    for (const o of [...this.peersG.children]) { o.traverse((x) => { x.geometry?.dispose(); x.material?.dispose?.(); if (x.element) x.element.remove(); }); this.peersG.remove(o); }
    if (!this.peers.length) return;
    const s = 1; /* unit size, scaled each frame to keep a steady size on screen (scalePeers) */ const w = s * 0.8, h = s * 0.55, d = s * 1.5;
    const c = [[-w, -h, -d], [w, -h, -d], [w, h, -d], [-w, h, -d]];
    const pts = []; const seg = (a, b) => pts.push(new V3(...a), new V3(...b));
    for (let i = 0; i < 4; i++) { seg([0, 0, 0], c[i]); seg(c[i], c[(i + 1) % 4]); }
    seg([-w * 0.4, h * 1.12, -d], [0, h * 1.6, -d]); seg([0, h * 1.6, -d], [w * 0.4, h * 1.12, -d]); seg([w * 0.4, h * 1.12, -d], [-w * 0.4, h * 1.12, -d]); // which way is up
    const frustum = new THREE.BufferGeometry().setFromPoints(pts);
    for (const p of this.peers) {
      const g = new THREE.Group(); g.position.fromArray(p.cam.pos); g.quaternion.fromArray(p.cam.q); g.userData.peerCam = true;
      const col = new THREE.Color(p.color || '#1d63ff');
      const lines = new THREE.LineSegments(frustum.clone(), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.95 })); g.add(lines);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, h * 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })); glass.position.z = -d; g.add(glass);
      const body = new THREE.Mesh(new THREE.BoxGeometry(s * 0.9, s * 0.62, s * 0.7), new THREE.MeshBasicMaterial({ color: col })); body.position.z = s * 0.35; g.add(body);
      const el = document.createElement('div'); el.className = 'peer-cam'; el.style.setProperty('--c', p.color || '#1d63ff'); el.textContent = p.name || 'Guest';
      const lab = new CSS2DObject(el); lab.position.set(0, s * 0.9, s * 0.35); g.add(lab);
      this.peersG.add(g);
      if (p.cam.target) { // a faint line to what they're looking at
        const t = new V3().fromArray(p.cam.target); const sight = new THREE.BufferGeometry().setFromPoints([g.position.clone(), t]);
        this.peersG.add(new THREE.Line(sight, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.3, depthTest: false })));
      }
    }
    frustum.dispose();
  }
  scalePeers() {
    const cam = this.camera; const k = this.isOrtho ? this.orthoHalf * 0.045 : null;
    for (const g of this.peersG.children) if (g.userData.peerCam) g.scale.setScalar(k ?? Math.max(1e-3, g.position.distanceTo(cam.position) * Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2)) * 0.06));
  }
  // look at a spot from the current direction, close enough to see a sphere of radius r
  flyTo(center, r) {
    const dist = r / Math.sin(THREE.MathUtils.degToRad(this.persp.fov / 2));
    this.animateTo(center.clone().addScaledVector(this.viewDir(), -dist), center.clone(), null, r);
  }

  updateDims() {
    for (const o of [...this.dimsG.children]) { o.geometry?.dispose(); if (o.element) o.element.remove(); this.dimsG.remove(o); }
    const segs = [];
    const st = STYLES[this.style];
    const dims = [...this.app.model.dims];
    if (this.app.tempDim) dims.push(this.app.tempDim);
    this.dimMids = [];
    for (const d of dims) {
      const g = dimGeometry(d, this); if (d !== this.app.tempDim) this.dimMids.push({ d, mid: g.mid.clone() });
      segs.push(...g.segs);
      const el = document.createElement('div'); el.className = 'dim-label' + (st.sketchy ? ' hand' : '');
      el.textContent = formatLength(d.a.distanceTo(d.b));
      const lab = new CSS2DObject(el); lab.position.copy(g.mid); this.dimsG.add(lab);
    }
    if (segs.length) this.addLines(segs, null, 1, 1, st.sketchy ? '#2b2926' : '#1a1a1a', this.dimsG);
  }

  // ---------- selection overlay ----------
  updateSelection() {
    for (const o of [...this.selG.children]) { o.geometry?.dispose(); this.selG.remove(o); }
    const app = this.app; const ctx = app.ctxNode();
    if (!ctx) return;
    const mesh = ctx.def.mesh;
    const tri = (fids, color) => {
      const pos = [];
      for (const fid of fids) {
        const tris = ctx.geo.faceTris.get(fid); if (!tris) continue;
        for (const p of tris) pos.push(...p.clone().applyMatrix4(ctx.world).toArray());
      }
      if (!pos.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, transparent: true, opacity: 0.9 });
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n if (mod(floor(gl_FragCoord.x/2.0) + floor(gl_FragCoord.y/2.0), 2.0) > 0.5) discard;'); };
      this.selG.add(new THREE.Mesh(g, m));
    };
    tri([...app.sel.faces].filter((f) => mesh.f.has(f)), COLORS.sel);
    if (app.hoverFace != null) tri([app.hoverFace], COLORS.hover);
    // instances: boxes
    const segs = []; const hseg = [];
    for (const n of this.nodes) {
      const last = n.path[n.path.length - 1];
      if (n.path.length !== ctx.path.length + 1 || n.path.slice(0, -1).join('/') !== ctx.path.join('/')) continue;
      const isSel = app.sel.insts.has(last), isHov = app.hoverInst === last;
      if (!isSel && !isHov) continue;
      const inst = ctx.def.insts.find((i) => i.id === last);
      const b = this.app.instLocalBox(inst);
      if (b.isEmpty()) continue;
      boxSegs(b, n.world, isSel ? segs : hseg);
    }
    if (segs.length) this.addLines(segs, null, 1.6, 1, COLORS.sel, this.selG);
    if (hseg.length) this.addLines(hseg, null, 1.6, 1, COLORS.hover, this.selG);
    if (app.dwEdit) app.tools.dwedit.highlight(this);
    // context box
    if (ctx.path.length && !app.dwEdit) {
      const b = ctx.def.mesh.bbox(); this.app.model.walk((inst, parent, w) => { if (parent === ctx.def) b.union(this.app.instLocalBox(inst).applyMatrix4(inst.m)); return false; }, ctx.def);
      if (!b.isEmpty()) { const s = []; boxSegs(b.expandByScalar(0.5), ctx.world, s); const l = this.addLines(s, null, 1, 0.6, '#555', this.selG); l.material.dashed = false; }
    }
  }

  // ---------- tool previews ----------
  // object snap tracking marks and paths (kept apart from the tool preview)
  setTrack(segs = []) {
    for (const o of [...this.trackG.children]) { o.geometry?.dispose(); this.trackG.remove(o); }
    if (!segs.length) { this.invalidate(); return; }
    const save = this.overlay; this.overlay = this.trackG;
    try { this.setPreview(segs.map((s) => ({ ...s, top: true }))); } finally { this.overlay = save; }
  }
  setPreview(segs = [], fills = []) {
    for (const o of [...this.overlay.children]) { o.geometry?.dispose(); this.overlay.remove(o); }
    // group by width & dashed & depth
    const groups = new Map();
    for (const s of segs) {
      const k = `${s.width || 2}|${s.dash ? 1 : 0}|${s.top ? 1 : 0}`;
      if (!groups.has(k)) groups.set(k, { pos: [], col: [], width: s.width || 2, dash: s.dash, top: s.top });
      const g = groups.get(k);
      if (s.dash) {
        const L = s.a.distanceTo(s.b); const step = this.pixelWorld(s.a.clone().add(s.b).multiplyScalar(0.5)) * 6;
        const n = Math.min(400, Math.max(1, Math.floor(L / step)));
        for (let i = 0; i < n; i += 2) pushSeg(g.pos, g.col, s.a.clone().lerp(s.b, i / n), s.a.clone().lerp(s.b, Math.min(1, (i + 1) / n)), new THREE.Color(s.color || '#000'));
      } else pushSeg(g.pos, g.col, s.a, s.b, new THREE.Color(s.color || '#000'));
    }
    for (const g of groups.values()) this.addLines(g.pos, g.col, g.width, 1, null, this.overlay, !g.top);
    for (const f of fills) {
      if (f.pts.length < 3) continue;
      const n = newell(f.pts).normalize(); if (!isFinite(n.x)) continue;
      const b = basisFor(n); const p2 = f.pts.map((p) => new THREE.Vector2(p.dot(b.u), p.dot(b.v)));
      const tris = THREE.ShapeUtils.triangulateShape(p2, []);
      const pos = []; for (const t of tris) for (const i of t) pos.push(...f.pts[i].toArray());
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      this.overlay.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: f.color || COLORS.sel, transparent: true, opacity: f.opacity ?? 0.18, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })));
    }
    this.invalidate();
  }

  // ---------- offscreen rendering for sheets ----------
  // Sheets mode borrows this renderer: the model viewport is hidden meanwhile.
  beginOffscreen() {
    if (this.offscreen) return;
    this._saved = { style: this.style, opts: { ...this.opts }, shadows: this.shadows, sunTime: this.sunTime, sunMonth: this.sunMonth, pose: this.getPose(), ortho: this.isOrtho, half: this.orthoHalf, ctx: this.app.ctxPath };
    this.offscreen = true; this._offKey = null; this.app.ctxPath = [];
  }
  endOffscreen() {
    if (!this.offscreen) return;
    this.setHidden(null);
    const s = this._saved; this.offscreen = false;
    this.style = s.style; Object.assign(this.opts, s.opts); this.shadows = s.shadows; this.sunTime = s.sunTime; this.sunMonth = s.sunMonth;
    this.app.ctxPath = this.app.model.resolve(s.ctx) ? s.ctx : [];
    this.bgOverride = null; this.pxScale = 1; this.lineRes = null; this.sectionOverride = undefined; this.skU.uOff.value.set(0, 0); this.skU.uPx.value = 1;
    this.persp.clearViewOffset(); this.ortho.clearViewOffset();
    this.persp.position.fromArray(s.pose.pos); this.persp.quaternion.fromArray(s.pose.q); this.target.fromArray(s.pose.target); this.isOrtho = s.ortho; this.orthoHalf = s.half;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.applyStyle(); this.resize();
  }
  // p: { cam: pose, style, opts, shadows, sunTime, sunMonth, bg, W, H (pixels), px (line/texture scale) }
  // objects hidden in one sheet viewport (rebuilds only when the set changes)
  setHidden(ids) { const k = (ids || []).join(','); if (k === (this._hideKey || '')) return; this._hideKey = k; this.hideIds = k ? new Set(ids) : null; this.rebuild(); }
  renderOffscreen(p) {
    this.setHidden(p.hide);
    const key = JSON.stringify([p.style, p.opts, p.shadows, p.sunTime, p.sunMonth, p.bg, this.app.model.version, p.px, p.section ?? null]);
    this.sectionOverride = p.section ?? null;
    this.pxScale = p.px || 1;
    this.style = p.style; Object.assign(this.opts, p.opts, { axes: false }); this.shadows = !!p.shadows;
    this.sunTime = p.sunTime ?? this.sunTime; this.sunMonth = p.sunMonth ?? this.sunMonth; this.bgOverride = p.bg || null;
    if (key !== this._offKey) { this._offKey = key; this.applyStyle(); }
    const cam = p.cam;
    this.persp.position.fromArray(cam.pos); this.persp.quaternion.fromArray(cam.q); this.target.fromArray(cam.target);
    this.isOrtho = !!cam.ortho; this.orthoHalf = cam.half;
    const W = Math.max(1, Math.round(p.W)), H = Math.max(1, Math.round(p.H));
    // a cropped sheet view renders its window of a larger (or shifted) camera frame
    const FW = p.FW || W, FH = p.FH || H, OX = p.OX || 0, OY = p.OY || 0;
    this.w = FW; this.h = FH; this.persp.aspect = FW / FH;
    this.pxScale = p.px || 1; this.skU.uPx.value = this.pxScale;
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const g = out.getContext('2d');
    const T = 2048; const r = this.renderer;
    r.setPixelRatio(1);
    for (let ty = 0; ty < H; ty += T) for (let tx = 0; tx < W; tx += T) {
      const tw = Math.min(T, W - tx), th = Math.min(T, H - ty);
      r.setSize(tw, th, false); this.lineRes = { w: tw, h: th };
      this.persp.setViewOffset(FW, FH, OX + tx, OY + ty, tw, th);
      this.updateNearFar(); this.syncOrtho();
      this.ortho.setViewOffset(FW, FH, OX + tx, OY + ty, tw, th); this.ortho.updateProjectionMatrix();
      this.skU.uOff.value.set(OX + tx, FH - (OY + ty) - th);
      this.updateDynamic();
      r.render(this.scene, this.camera);
      g.drawImage(r.domElement, 0, 0, tw, th, tx, ty, tw, th);
    }
    this.persp.clearViewOffset(); this.ortho.clearViewOffset();
    this.dirty = false;
    return out;
  }
  // camera for projecting model points into a sheet view (aspect = view box aspect)
  // crop: { w, h, x, y, bw, bh } the full camera frame and the box's window in it (same units)
  projector(cam, aspect, crop = null) {
    let c; if (crop) aspect = crop.w / crop.h;
    if (cam.ortho) { c = new THREE.OrthographicCamera(-cam.half * aspect, cam.half * aspect, cam.half, -cam.half, -1e6, 1e6); }
    else { c = new THREE.PerspectiveCamera(this.persp.fov, aspect, 0.1, 1e7); }
    if (crop) { const k = 1000; c.setViewOffset(crop.w * k, crop.h * k, crop.x * k, crop.y * k, crop.bw * k, crop.bh * k); }
    c.up.set(0, 0, 1); c.position.fromArray(cam.pos); c.quaternion.fromArray(cam.q); c.updateMatrixWorld(); c.updateProjectionMatrix();
    return c;
  }

  // ---------- image export ----------
  snapshot(scale = 2) {
    const pr = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(scale);
    this.renderer.setSize(this.w, this.h, false);
    this.overlay.visible = false; this.selG.visible = false;
    const axes = this.axesG.visible; this.axesG.visible = false;
    this.updateDynamic();
    this.renderer.render(this.scene, this.camera);
    const url = this.renderer.domElement.toDataURL('image/png');
    this.overlay.visible = true; this.selG.visible = true; this.axesG.visible = axes;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(this.w, this.h, false);
    this.invalidate(true);
    return { url, labels: this.dimsG.children.filter((o) => o.element).map((o) => ({ text: o.element.textContent, p: this.toScreen(o.position) })) };
  }
}

// ---------- helpers ----------
function pushSeg(arr, carr, a, b, col) { arr.push(a.x, a.y, a.z, b.x, b.y, b.z); if (carr) carr.push(col.r, col.g, col.b, col.r, col.g, col.b); }

function boxSegs(b, m, out) {
  const c = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) c.push(new V3(x, y, z).applyMatrix4(m));
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (const [i, j] of E) out.push(...c[i].toArray(), ...c[j].toArray());
}

export function segDist2D(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y; const l2 = dx * dx + dy * dy;
  let t = l2 ? ((x - a.x) * dx + (y - a.y) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
  return { d: Math.hypot(a.x + t * dx - x, a.y + t * dy - y), t };
}
export function closestOnSegToRay(A, B, ray) {
  const d1 = B.clone().sub(A), d2 = ray.direction, r = A.clone().sub(ray.origin);
  const a = d1.dot(d1), b = d1.dot(d2), c = d1.dot(r), e = d2.dot(d2), f = d2.dot(r);
  const den = a * e - b * b; let s = den > 1e-12 ? (b * f - c * e) / den : 0;
  s = Math.max(0, Math.min(1, s));
  return A.clone().addScaledVector(d1, s);
}
export function closestOnLineToRay(P, dir, ray) {
  const d1 = dir, d2 = ray.direction, r = P.clone().sub(ray.origin);
  const a = d1.dot(d1), b = d1.dot(d2), c = d1.dot(r), e = d2.dot(d2), f = d2.dot(r);
  const den = a * e - b * b; if (Math.abs(den) < 1e-10) return null;
  const s = (b * f - c * e) / den;
  return P.clone().addScaledVector(d1, s);
}

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }

function extend(A, B, view) {
  const d = B.clone().sub(A); const L = d.length(); if (L < 1e-6) return [A, B]; d.divideScalar(L);
  const ea = Math.min(view.pixelWorld(A) * 9, L * 0.3), eb = Math.min(view.pixelWorld(B) * 9, L * 0.3);
  return [A.clone().addScaledVector(d, -ea), B.clone().addScaledVector(d, eb)];
}

// two loose pencil strokes per edge, with overshoot, stable per edge
function sketchStrokes(e, view, thick) {
  const r = hash(e.node.def.id + e.key + e.node.path.join(''));
  const A = e.A, B = e.B; const d = B.clone().sub(A); const L = d.length(); if (L < 1e-6) return [];
  d.divideScalar(L);
  const vd = view.viewDir(); let perp = d.clone().cross(vd); if (perp.lengthSq() < 1e-8) perp = new V3(0, 0, 1).cross(d); perp.normalize();
  const pwA = view.pixelWorld(A), pwB = view.pixelWorld(B);
  const ext = view.opts.extensions;
  const out = [];
  for (let s = 0; s < 2; s++) {
    const e0 = ext ? Math.min(pwA * (2 + r() * 5), L * 0.2) : 0, e1 = ext ? Math.min(pwB * (2 + r() * 5), L * 0.2) : 0;
    const P0 = A.clone().addScaledVector(d, -e0 + (s ? r() * L * 0.04 : 0)), P1 = B.clone().addScaledVector(d, e1 - (s ? r() * L * 0.04 : 0));
    const amp = (pwA + pwB) * 0.5 * (s ? 1.4 : 0.9) * (thick ? 1.2 : 1);
    const ph = r() * 6.28, fr = 0.6 + r() * 1.1, off = (r() - 0.5) * amp * 1.4;
    const n = Math.max(2, Math.min(8, Math.round(L / ((pwA + pwB) * 20)) + 2));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n; const w = Math.sin(t * Math.PI * fr + ph) * amp + off * (1 - Math.abs(2 * t - 1));
      pts.push(P0.clone().lerp(P1, t).addScaledVector(perp, w));
    }
    out.push(pts);
    if (L / ((pwA + pwB) * 0.5) < 25) break; // short edges get one stroke
  }
  return out;
}

export function dimGeometry(d, view) {
  const segs = [];
  const A = d.a, B = d.b; const off = d.off;
  const A2 = A.clone().add(off), B2 = B.clone().add(off);
  const on = off.clone(); const ol = on.length();
  const pw = view.pixelWorld(A2.clone().add(B2).multiplyScalar(0.5));
  const ext = ol > 1e-6 ? on.clone().divideScalar(ol).multiplyScalar(pw * 6) : new V3();
  const gap = ol > 1e-6 ? on.clone().divideScalar(ol).multiplyScalar(Math.min(pw * 4, ol * 0.3)) : new V3();
  const add = (a, b) => segs.push(a.x, a.y, a.z, b.x, b.y, b.z);
  add(A.clone().add(gap), A2.clone().add(ext)); add(B.clone().add(gap), B2.clone().add(ext));
  add(A2, B2);
  const dir = B2.clone().sub(A2).normalize();
  const n = ol > 1e-6 ? on.clone().normalize() : new V3(0, 0, 1);
  const tick = dir.clone().add(n).normalize().multiplyScalar(pw * 6);
  for (const P of [A2, B2]) add(P.clone().sub(tick), P.clone().add(tick));
  return { segs, mid: A2.clone().add(B2).multiplyScalar(0.5).addScaledVector(n, pw * 12) };
}

// Triangulated geometry for a definition's faces, with smoothing across soft edges.
export function buildDefGeometry(mesh) {
  const faceN = new Map();
  for (const [fid, f] of mesh.f) faceN.set(fid, mesh.faceNormal(f));
  const ef = mesh.edgeFaces();
  // soft adjacency per vertex
  const softAt = new Map();
  for (const [k, e] of mesh.e) if (e.soft) { for (const v of [e.a, e.b]) { if (!softAt.has(v)) softAt.set(v, []); softAt.get(v).push(k); } }
  const smoothN = (fid, v) => {
    const ks = softAt.get(v); const n0 = faceN.get(fid);
    if (!ks) return n0;
    const group = new Set([fid]); let grow = true;
    while (grow) {
      grow = false;
      for (const k of ks) {
        const fs = ef.get(k) || []; if (fs.length !== 2) continue;
        if (group.has(fs[0]) !== group.has(fs[1])) {
          const o = group.has(fs[0]) ? fs[1] : fs[0];
          if (faceN.get(o).dot(n0) > 0.2) { group.add(o); grow = true; }
        }
      }
    }
    const s = new V3(); for (const g of group) s.add(faceN.get(g)); return s.normalize();
  };
  const buckets = new Map(); const faceTris = new Map();
  for (const [fid, f] of mesh.f) {
    const n = faceN.get(fid); if (!isFinite(n.x)) continue;
    const b = basisFor(n);
    const ids = f.outer.concat(...f.holes);
    const P = ids.map((i) => mesh.P(i));
    const p2 = P.map((p) => new THREE.Vector2(p.dot(b.u), p.dot(b.v)));
    let tris;
    try { tris = THREE.ShapeUtils.triangulateShape(p2.slice(0, f.outer.length).map((p) => p.clone()), f.holes.map((h, hi) => { const off = f.outer.length + f.holes.slice(0, hi).reduce((s, x) => s + x.length, 0); return p2.slice(off, off + h.length).map((p) => p.clone()); })); }
    catch (err) { continue; }
    const key = (f.mat ?? '') + '|' + (f.back ?? '');
    if (!buckets.has(key)) buckets.set(key, { front: f.mat, back: f.back, pos: [], nor: [], uv: [], tf: [] });
    const B = buckets.get(key); const ftr = [];
    for (let t of tris) {
      const a = p2[t[0]], c = p2[t[1]], d = p2[t[2]];
      if ((c.x - a.x) * (d.y - a.y) - (d.x - a.x) * (c.y - a.y) < 0) t = [t[0], t[2], t[1]];
      for (const i of t) {
        const p = P[i]; B.pos.push(p.x, p.y, p.z);
        const sn = smoothN(fid, ids[i]); B.nor.push(sn.x, sn.y, sn.z);
        B.uv.push(p.dot(b.u), p.dot(b.v));
        ftr.push(p);
      }
      B.tf.push(fid);
    }
    faceTris.set(fid, ftr);
  }
  const pos = [], nor = [], uv = [], triFace = []; const groupKeys = [];
  const geo = new THREE.BufferGeometry();
  let start = 0, gi = 0;
  for (const B of buckets.values()) {
    pos.push(...B.pos); nor.push(...B.nor); uv.push(...B.uv); triFace.push(...B.tf);
    const count = B.pos.length / 3; geo.addGroup(start, count, gi++); start += count;
    groupKeys.push({ front: B.front, back: B.back });
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  // edges with adjacent face info for profiles
  const edges = [];
  const centers = new Map();
  for (const [k, e] of mesh.e) {
    const fs = (ef.get(k) || []).map((fid) => {
      if (!centers.has(fid)) centers.set(fid, mesh.faceCenter(fid));
      return { n: faceN.get(fid), c: centers.get(fid) };
    });
    edges.push({ key: k, a: mesh.P(e.a), b: mesh.P(e.b), soft: e.soft, faces: fs });
  }
  return { geo: pos.length ? geo : null, groupKeys, triFace, edges, faceTris };
}

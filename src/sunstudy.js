// Sun-hours study on the GPU: render depth from the sun every few minutes through the day and count
// how long each point stays lit. Buildings, walls, fences and the 3D plants all cast shade.
import * as THREE from 'three';
import { sunAt } from './site.js';

export const SEASONS = {
  grow: { name: 'Growing season (Apr–Aug)', dates: [[4, 21], [6, 21], [8, 21]] },
  summer: { name: 'Summer solstice (Jun 21)', dates: [[6, 21]] },
  equinox: { name: 'Equinox (Mar 20 / Sep 22)', dates: [[3, 20], [9, 22]] },
  winter: { name: 'Winter solstice (Dec 21)', dates: [[12, 21]] },
};

export function sunHours(view, points, site, season = 'grow', stepMin = 20) {
  if (!points.length) return [];
  const R0 = view.modelBox().clone(); for (const p of points) R0.expandByPoint(p);
  view.drawingsG.traverse((o) => { if (o.isInstancedMesh) { o.computeBoundingBox?.(); if (o.boundingBox) R0.union(o.boundingBox.clone()); } });
  const c = R0.getCenter(new THREE.Vector3()); const R = Math.max(60, R0.getSize(new THREE.Vector3()).length() / 2) * 1.05;
  const S = 1536; const rt = new THREE.WebGLRenderTarget(S, S); const buf = new Uint8Array(S * S * 4);
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  const cam = new THREE.OrthographicCamera(-R, R, R, -R, 1, R * 4);
  const scene = view.scene; const renderer = view.renderer;
  // only solid geometry casts shade in the study
  const hidden = [];
  scene.traverse((o) => {
    if (o === scene || o.isGroup || o.isLight) return;
    const keep = (o.isMesh && !o.isInstancedMesh && o.parent === view.modelRoot) || (o.isInstancedMesh && o.parent === view.drawingsG);
    if (!keep && o.visible) { o.visible = false; hidden.push(o); }
  });
  const bg = scene.background; scene.background = null; scene.overrideMaterial = depthMat;
  const clear = renderer.getClearColor(new THREE.Color()); const clearA = renderer.getClearAlpha(); const prevRT = renderer.getRenderTarget(); const prevClip = renderer.localClippingEnabled;
  renderer.setClearColor(0xffffff, 1); renderer.localClippingEnabled = false;
  const lit = new Float64Array(points.length); const dates = SEASONS[season]?.dates || SEASONS.grow.dates;
  const bias = 2.5 / (R * 4 - 1);
  const v = new THREE.Vector3();
  try {
    for (const [m, d] of dates) {
      for (let t = 4 * 60; t <= 21 * 60; t += stepMin) {
        const s = sunAt(site, m, d, t / 60); if (s.el < 2) continue;
        cam.position.copy(c).addScaledVector(s.dir, R * 2); cam.up.set(0, 0, 1); if (Math.abs(s.dir.z) > 0.98) cam.up.set(0, 1, 0);
        cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
        renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
        renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf);
        for (let i = 0; i < points.length; i++) {
          v.copy(points[i]).project(cam); const px = Math.floor((v.x * 0.5 + 0.5) * S), py = Math.floor((v.y * 0.5 + 0.5) * S);
          if (px < 0 || py < 0 || px >= S || py >= S) { lit[i] += stepMin; continue; }
          const k = (py * S + px) * 4; const dm = (255 / 256) * (buf[k] / 255 / 16777216 + buf[k + 1] / 255 / 65536 + buf[k + 2] / 255 / 256 + buf[k + 3] / 255);
          const dp = v.z * 0.5 + 0.5; if (dp <= dm + bias) lit[i] += stepMin;
        }
      }
    }
  } finally {
    renderer.setRenderTarget(prevRT); renderer.setClearColor(clear, clearA); renderer.localClippingEnabled = prevClip;
    scene.overrideMaterial = null; scene.background = bg; for (const o of hidden) o.visible = true;
    rt.dispose(); depthMat.dispose(); view.invalidate(true);
  }
  return [...lit].map((mins) => mins / 60 / dates.length);
}

// color for a number of sun hours (shade → full sun)
export function hoursColor(h) {
  const stops = [[0, '#3b4a8f'], [2, '#4f86c6'], [4, '#7fbf7a'], [6, '#f2c94c'], [8, '#f2994a'], [11, '#e0533d']];
  for (let i = 1; i < stops.length; i++) if (h <= stops[i][0]) { const [a, ca] = stops[i - 1], [b, cb] = stops[i]; return new THREE.Color(ca).lerp(new THREE.Color(cb), (h - a) / (b - a)); }
  return new THREE.Color(stops[stops.length - 1][1]);
}

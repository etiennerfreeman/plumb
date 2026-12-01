// Images dragged in from the computer (Finder, the desktop, a browser), into whichever space is open:
// - Drawings: an image on the current trace sheet, centred where it was dropped
// - Models: lies flat on the ground where it was dropped (a new drawing holding the image, placed in the model)
// - Sheets: an image item on the sheet where it was dropped
// It arrives about 420 pixels wide on screen; scale it to real size afterwards (SCALE with Reference in Drawings,
// the Scale tool in Models).
import * as THREE from 'three';
import * as G from './drawings/geom.js';

export const isImage = (f) => /^image\/(png|jpe?g|gif|webp|svg\+xml|bmp)$/i.test(f.type) || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(f.name);

// a file → { src (data URL, at most 2400 px on its long side), w, h } in pixels
export function readImageFile(file, max = 2400) {
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onerror = () => fail(new Error(`Couldn’t read ${file.name}.`));
    r.onload = () => {
      const img = new Image();
      img.onerror = () => fail(new Error(`${file.name} isn’t an image Plumb can open.`));
      img.onload = () => {
        const W = img.naturalWidth || img.width || 800, H = img.naturalHeight || img.height || 600;
        const k = Math.min(1, max / Math.max(W, H)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
        // keep transparency (PNG) only when the picture has any
        let alpha = false; try { const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 250) { alpha = true; break; } } catch (e) { alpha = true; }
        ok({ src: alpha ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height });
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

const ON_SCREEN = 420; // px
const baseName = (n) => String(n || 'Image').replace(/\.[a-z0-9]+$/i, '');

// e: the drop event (where it landed)
export async function dropImages(ui, app, files, e) {
  const imgs = files.filter(isImage); if (!imgs.length) return 0;
  let n = 0;
  for (const [i, f] of imgs.entries()) {
    let im; try { im = await readImageFile(f); } catch (err) { ui.toast(err.message, 4000); continue; }
    const off = i * 24; // several at once: each a little further along
    if (app.mode === 'drawings') toDrawing(app, im, f, e.clientX + off, e.clientY + off);
    else if (app.mode === 'sheets') toSheet(app, im, e.clientX + off, e.clientY + off);
    else toModel(ui, app, im, f, e.clientX + off, e.clientY + off);
    n++;
  }
  if (n) ui.toast(app.mode === 'sheets' ? `${n === 1 ? 'Image' : `${n} images`} added to the sheet.` : `${n === 1 ? 'Image' : `${n} images`} placed. To set its real size, ${app.mode === 'drawings' ? 'use SCALE with Reference on a known length' : 'use the Scale tool, or open its drawing and use SCALE with Reference'}.`, 5000);
  return n;
}

function toDrawing(app, im, f, cx, cy) {
  const ed = app.drawings; const r = ed.canvas.getBoundingClientRect();
  const at = ed.toWorld(cx - r.left, cy - r.top);
  const w = ON_SCREEN / ed.v.z, h = (w * im.h) / im.w;
  let ent; ed.commit('Insert image', () => { ent = ed.add({ t: 'image', p: G.P(at.x - w / 2, at.y - h / 2), w, h, src: im.src, op: 1, name: f.name }); });
  ed.sel = new Set([ent.id]); ed.draw(); ed.refreshPanels?.();
}

function toSheet(app, im, cx, cy) {
  const S = app.sheets; const p = S.pt({ clientX: cx, clientY: cy });
  const w = Math.min(6, ON_SCREEN / S.z), h = (w * im.h) / im.w;
  const it = { id: 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: 'image', x: p.x - w / 2, y: p.y - h / 2, w, h, src: im.src, opacity: 1 };
  S.begin('Add image'); S.items().push(it); S.sel = new Set([it.id]); S.setTool?.('select'); S.done(true);
}

function toModel(ui, app, im, f, cx, cy) {
  const v = app.view; const r = v.renderer.domElement.getBoundingClientRect();
  // where the drop lands on the ground (or the middle of the model when looking at the sky)
  const ray = v.ray(cx - r.left, cy - r.top).ray; const p = new THREE.Vector3();
  if (!ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), p)) p.copy(v.modelCenter()).setZ(0);
  const w = Math.max(12, Math.min(6000, ON_SCREEN * v.pixelWorld(p))), h = (w * im.h) / im.w;
  app.begin('Insert image');
  const m = app.model; const dw = G.newDrawing(`Image: ${baseName(f.name)}`, m.drawings.length + 1);
  dw.ents.push({ id: G.eid(), t: 'image', p: G.P(-w / 2, -h / 2), w, h, src: im.src, op: 1, sheet: dw.sheets[0].id, name: f.name });
  m.drawings.push(dw);
  const def = m.drawingDef(dw.id); const inst = m.newInst(def.id, new THREE.Matrix4().makeTranslation(p.x, p.y, 0.05));
  app.ctxDef().insts.push(inst);
  app.changed(null); app.clearSel?.(false); app.selItem?.({ type: 'inst', id: inst.id }); app.selChanged?.();
}

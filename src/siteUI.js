// "Site & sun" panel (Models) and the location picker.
import * as THREE from 'three';
import { WV_PLACES, ZONES, siteOf, geocode, reverseZip, zoneForZip, plantNeeds, judge, SUN_NEEDS } from './site.js';
import { sunHours, SEASONS, hoursColor } from './sunstudy.js';
import { getPlant } from './drawings/plants.js';
import { library } from './library.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $ = (id) => document.getElementById(id);

// ---------- the plants in the model (from placed drawings and placed directly) ----------
function plantsInView(app) {
  const out = []; const model = app.model;
  for (const n of app.view.nodes) {
    if (!n.plantPicks || n.faded) continue;
    if (n.plantDef) { const pl = getPlant(model, n.def.plant); for (const pp of n.plantPicks) out.push({ pl, c: pp.c, h: pp.h, r: pp.r, ref: { inst: n.path[n.path.length - 1], path: n.path } }); continue; }
    for (const pp of n.plantPicks) { if (!pp.plant) continue; out.push({ pl: pp.plant, c: pp.c, h: pp.h, r: pp.r, ref: { drawingPath: n.path, ent: pp.id } }); }
  }
  return out;
}

export function checkPlants(app, season) {
  const site = siteOf(app.model); const list = plantsInView(app);
  // measure just above each plant's crown, so it doesn't shade itself
  const pts = list.map((p) => p.c.clone().add(new THREE.Vector3(0, 0, Math.max(4, p.h * 1.03) + 3)));
  const hrs = sunHours(app.view, pts, site, season);
  return list.map((p, i) => { const needs = plantNeeds(p.pl, library.plantInfo[p.pl.id] || {}); return { ...p, hours: hrs[i], needs, issues: judge(needs, hrs[i], site.zone) }; });
}

// a colored map of sun hours over the ground and other top surfaces
export function buildSunMap(app, season) {
  const v = app.view; const site = siteOf(app.model);
  const box = v.modelBox().clone(); v.drawingsG.traverse((o) => { if (o.isInstancedMesh) { o.computeBoundingBox?.(); if (o.boundingBox) box.union(o.boundingBox); } });
  for (const n of v.nodes) if (n.drawing) { const r = app.model.resolve(n.path); const inst = r?.insts.slice(-1)[0]; if (inst) box.union(app.instLocalBox(inst).applyMatrix4(n.world)); }
  if (box.isEmpty()) return null;
  const W = box.max.x - box.min.x, D = box.max.y - box.min.y; const cell = Math.max(6, Math.sqrt((W * D) / 4500));
  const nx = Math.max(2, Math.ceil(W / cell)), ny = Math.max(2, Math.ceil(D / cell));
  const rc = new THREE.Raycaster(); const meshes = v.modelRoot.children.filter((m) => m.isMesh && !m.userData.back);
  const pts = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = box.min.x + (i / nx) * W, y = box.min.y + (j / ny) * D;
    rc.set(new THREE.Vector3(x, y, box.max.z + 1000), new THREE.Vector3(0, 0, -1)); const h = rc.intersectObjects(meshes, false)[0];
    pts.push(new THREE.Vector3(x, y, (h ? h.point.z : 0) + 1));
  }
  const hrs = sunHours(v, pts, site, season, 30);
  const pos = [], col = [];
  const P = (i, j) => pts[j * (nx + 1) + i]; const C = (i, j) => hoursColor(hrs[j * (nx + 1) + i]);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]];
    for (const [a, b] of q) { const p = P(a, b); pos.push(p.x, p.y, p.z + 0.6); const cc = C(a, b); col.push(cc.r, cc.g, cc.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  mesh.renderOrder = 5; mesh.userData.sunMap = true;
  const min = Math.min(...hrs), max = Math.max(...hrs);
  return { mesh, min, max };
}

// ---------- the panel ----------
export function renderSitePanel(ui, app) {
  const el = $('sitepanel'); if (!el) return; const m = app.model; const site = siteOf(m); const st = ui._site = ui._site || { season: 'grow', results: null, map: false };
  if (!site) {
    el.innerHTML = `<div class="empty">Set where this project is to get real sun angles and shadows, the USDA hardiness zone, and a check of which plants will be happy where you’ve put them.</div><div class="row"><button class="btn primary" id="site-set">Set location…</button></div>`;
    $('site-set').onclick = () => locationDialog(ui, app); return;
  }
  const res = st.results; const bad = res ? res.filter((r) => r.issues.length) : [];
  el.innerHTML = `<div class="kv"><span class="k">Location</span><span class="v" title="${esc(site.name || '')}">${esc(site.name || `${site.lat.toFixed(4)}, ${site.lon.toFixed(4)}`)}</span>
      <span class="k">Zone</span><select id="site-zone"><option value="">Unknown</option>${ZONES.map((z) => `<option ${site.zone === z ? 'selected' : ''}>${z}</option>`).join('')}</select>
      <span class="k">True north</span><div class="row" style="flex-wrap:nowrap"><input type="number" id="site-north" step="1" value="${site.north || 0}" style="width:70px"><span class="empty">° from the green axis</span></div></div>
    <div class="row"><button class="btn" id="site-change">Change location…</button></div>
    <div class="matgroup">Sun check</div>
    <div class="row"><select id="site-season" style="flex:1">${Object.entries(SEASONS).map(([k, s]) => `<option value="${k}" ${st.season === k ? 'selected' : ''}>${s.name}</option>`).join('')}</select></div>
    <div class="row"><button class="btn primary" id="site-check">Check plants</button><label class="check"><input type="checkbox" id="site-map" ${st.map ? 'checked' : ''}> Sun map</label></div>
    ${st.map ? `<div class="sun-legend"><span style="--c:#3b4a8f">0</span><span style="--c:#4f86c6">2</span><span style="--c:#7fbf7a">4</span><span style="--c:#f2c94c">6</span><span style="--c:#f2994a">8</span><span style="--c:#e0533d">10+ h</span></div>` : ''}
    ${res ? `<div class="site-sum">${res.length} plant${res.length === 1 ? '' : 's'} checked · <b class="${bad.length ? 'warn' : 'ok'}">${bad.length ? `${bad.length} need${bad.length === 1 ? 's' : ''} a look` : 'all look happy'}</b></div>
      <div class="list site-list">${[...res].sort((a, b) => b.issues.length - a.issues.length || a.hours - b.hours).slice(0, 80).map((r, i) => `<div class="li site-row ${r.issues.length ? 'bad' : ''}" data-i="${res.indexOf(r)}" title="${esc(r.issues.map((x) => x.text).join('\n') || 'Looks good')}"><span class="sun-dot" style="background:#${hoursColor(r.hours).getHexString()}"></span><span class="nm">${esc(r.pl.name)}</span><span class="ct">${r.hours.toFixed(1)} h</span>${r.issues.map((x) => `<span class="tag ${x.kind === 'cold' ? 'inv' : 'warn'}">${{ shady: 'too shady', sunny: 'too sunny', cold: 'not hardy' }[x.kind]}</span>`).join('')}</div>`).join('')}</div>
      <div class="empty">Hours of direct sun on the foliage, averaged over the season. Buildings, fences and the 3D plants all cast shade. Sun needs: ${Object.values(SUN_NEEDS).slice(0, 3).join(', ')}… set your own on a plant’s Details card.</div>` : ''}`;
  $('site-change').onclick = () => locationDialog(ui, app);
  $('site-zone').onchange = (e) => { app.begin('Hardiness zone'); site.zone = e.target.value || null; ui.autosave(); if (st.results) st.results = st.results.map((r) => ({ ...r, issues: judge(r.needs, r.hours, site.zone) })); renderSitePanel(ui, app); };
  const north = $('site-north'); north.addEventListener('keydown', (e) => e.stopPropagation());
  north.onchange = () => { app.begin('True north'); site.north = +north.value || 0; ui.autosave(); app.view.updateSun(); app.view.renderer.shadowMap.needsUpdate = true; st.results = null; if (st.map) refreshMap(ui, app); renderSitePanel(ui, app); };
  $('site-season').onchange = (e) => { st.season = e.target.value; st.results = null; if (st.map) refreshMap(ui, app); renderSitePanel(ui, app); };
  $('site-check').onclick = () => { ui.toast('Tracing the sun through the day…', 1500); setTimeout(() => { try { st.results = checkPlants(app, st.season); } catch (err) { console.error(err); ui.toast('The sun check failed: ' + err.message, 5000); } renderSitePanel(ui, app); }, 30); };
  $('site-map').onchange = (e) => { st.map = e.target.checked; refreshMap(ui, app); renderSitePanel(ui, app); };
  el.querySelectorAll('.site-row').forEach((row) => row.onclick = () => {
    const r = res[+row.dataset.i];
    if (r.ref.inst) { app.clearSel(false); if (app.ctxDef().insts.some((i) => i.id === r.ref.inst)) app.sel.insts.add(r.ref.inst); app.selChanged(); }
    else if (r.ref.drawingPath) { app.ctxPath = r.ref.drawingPath.slice(0, -1); app.enterDrawing(r.ref.drawingPath[r.ref.drawingPath.length - 1]); app.dwSel = new Set([r.ref.ent]); app.view.invalidate(true); app.ui.refresh(); }
    ui.toast(`${r.pl.name}: ${r.hours.toFixed(1)} h of sun. Needs ${SUN_NEEDS[r.needs.sun].toLowerCase()}${r.needs.zmin ? `, hardy to zone ${r.needs.zmin % 1 ? Math.floor(r.needs.zmin) + 'b' : r.needs.zmin + 'a'}` : ''}.${r.issues.length ? ' ' + r.issues.map((x) => x.text).join('; ') + '.' : ''}`, 6000);
  });
}

export function refreshMap(ui, app) {
  const v = app.view; const st = ui._site || {};
  if (v.sunMapG) { for (const o of [...v.sunMapG.children]) { o.geometry?.dispose(); o.material?.dispose(); v.sunMapG.remove(o); } }
  else { v.sunMapG = new THREE.Group(); v.scene.add(v.sunMapG); }
  if (st.map && siteOf(app.model)) { try { const r = buildSunMap(app, st.season); if (r) v.sunMapG.add(r.mesh); } catch (err) { console.error(err); ui.toast('The sun map failed: ' + err.message, 5000); } }
  v.invalidate(true);
}

// ---------- the location picker (search, Willamette Valley towns, or click a map) ----------
const TILE = { map: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, sat: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}` };
const lon2x = (lon, z) => ((lon + 180) / 360) * 256 * 2 ** z, lat2y = (lat, z) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z; };
const x2lon = (x, z) => (x / (256 * 2 ** z)) * 360 - 180, y2lat = (y, z) => { const n = Math.PI - (2 * Math.PI * y) / (256 * 2 ** z); return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };

export function locationDialog(ui, app) {
  const m = app.model; const cur = siteOf(m);
  const pick = { lat: cur?.lat ?? 44.9429, lon: cur?.lon ?? -123.0351, name: cur?.name || '', zip: cur?.zip || '' };
  let z = cur ? 18 : 10, cx = lon2x(pick.lon, z), cy = lat2y(pick.lat, z), kind = 'sat';
  ui.modal(`<h2>Project location</h2>
    <div class="row" style="flex-wrap:nowrap"><input type="text" id="loc-q" placeholder="Search an address, e.g. 1600 State St, Salem" value=""><button class="btn" id="loc-go">Search</button></div>
    <div class="loc-results" id="loc-res"></div>
    <div class="row"><select id="loc-town" style="flex:1"><option value="">Or pick a Willamette Valley town…</option>${WV_PLACES.map(([n], i) => `<option value="${i}">${n}</option>`).join('')}</select>
      <div class="seg" id="loc-kind"><button data-k="sat" class="on">Satellite</button><button data-k="map">Map</button></div></div>
    <div class="loc-map"><canvas id="loc-map" width="760" height="380"></canvas><div class="loc-zoom"><button id="loc-zi" aria-label="Zoom in">+</button><button id="loc-zo" aria-label="Zoom out">−</button></div><div class="loc-attr" id="loc-attr"></div></div>
    <div class="empty">Click the map to drop the pin on your site; drag to pan. Map data © OpenStreetMap contributors; imagery © Esri.</div>
    <div class="kv"><span class="k">Latitude</span><input type="number" id="loc-lat" step="0.0001"><span class="k">Longitude</span><input type="number" id="loc-lon" step="0.0001"><span class="k">Name</span><input type="text" id="loc-name" placeholder="e.g. Willzer residence"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Use this location</button></div>`, (mm, close) => {
    mm.classList.add('wide');
    const cv = mm.querySelector('#loc-map'); const g = cv.getContext('2d'); const tiles = new Map(); let offline = false;
    const sync = () => { mm.querySelector('#loc-lat').value = pick.lat.toFixed(6); mm.querySelector('#loc-lon').value = pick.lon.toFixed(6); mm.querySelector('#loc-name').value = pick.name || ''; };
    const draw = () => {
      const W = cv.width, H = cv.height; g.fillStyle = '#dfe3dc'; g.fillRect(0, 0, W, H);
      const x0 = cx - W / 2, y0 = cy - H / 2; const n = 2 ** z;
      for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + H) / 256); ty++) for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + W) / 256); tx++) {
        if (ty < 0 || ty >= n) continue; const wx = ((tx % n) + n) % n; const key = `${kind}/${z}/${wx}/${ty}`;
        let im = tiles.get(key); if (!im) { im = new Image(); im.crossOrigin = 'anonymous'; im.onload = draw; im.onerror = () => { offline = true; mm.querySelector('#loc-attr').textContent = 'Map tiles unavailable (offline?). Use search, a town, or type coordinates.'; }; im.src = TILE[kind](z, wx, ty); tiles.set(key, im); }
        if (im.complete && im.naturalWidth) g.drawImage(im, tx * 256 - x0, ty * 256 - y0);
      }
      const px = lon2x(pick.lon, z) - x0, py = lat2y(pick.lat, z) - y0;
      g.fillStyle = '#e2701c'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(px, py - 14, 8, Math.PI, 0); g.lineTo(px, py); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(px, py - 14, 3, 0, Math.PI * 2); g.fill();
      void offline;
    };
    const center = () => { cx = lon2x(pick.lon, z); cy = lat2y(pick.lat, z); draw(); };
    const setPick = async (lat, lon, name, zip, zoom) => { pick.lat = lat; pick.lon = lon; pick.name = name ?? pick.name; pick.zip = zip ?? ''; if (zoom) z = zoom; sync(); center(); };
    sync(); draw();
    let drag = null;
    cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); drag = { x: e.offsetX, y: e.offsetY, cx, cy, moved: false }; };
    cv.onpointermove = (e) => { if (!drag) return; const k = cv.width / cv.clientWidth; const dx = (e.offsetX - drag.x) * k, dy = (e.offsetY - drag.y) * k; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true; cx = drag.cx - dx; cy = drag.cy - dy; draw(); };
    cv.onpointerup = async (e) => {
      const d = drag; drag = null; if (!d || d.moved) return; const k = cv.width / cv.clientWidth;
      const lon = x2lon(cx - cv.width / 2 + e.offsetX * k, z), lat = y2lat(cy - cv.height / 2 + e.offsetY * k, z);
      pick.lat = lat; pick.lon = lon; pick.zip = ''; sync(); draw();
      const r = await reverseZip(lat, lon); if (r.zip) pick.zip = r.zip; if (r.name && !mm.querySelector('#loc-name').value) { pick.name = r.name; sync(); }
    };
    cv.onwheel = (e) => { e.preventDefault(); const nz = Math.max(3, Math.min(19, z + (e.deltaY < 0 ? 1 : -1))); if (nz === z) return; const f = 2 ** (nz - z); cx *= f; cy *= f; z = nz; draw(); };
    mm.querySelector('#loc-zi').onclick = () => { if (z < 19) { cx *= 2; cy *= 2; z++; draw(); } };
    mm.querySelector('#loc-zo').onclick = () => { if (z > 3) { cx /= 2; cy /= 2; z--; draw(); } };
    mm.querySelectorAll('#loc-kind [data-k]').forEach((b) => b.onclick = () => { kind = b.dataset.k; mm.querySelectorAll('#loc-kind [data-k]').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    mm.querySelector('#loc-town').onchange = (e) => { const t = WV_PLACES[+e.target.value]; if (t) setPick(t[1], t[2], t[0], '', 14); };
    const q = mm.querySelector('#loc-q'); q.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') search(); });
    const search = async () => {
      const box = mm.querySelector('#loc-res'); box.innerHTML = '<div class="empty">Searching…</div>';
      try { const rs = await geocode(q.value.trim()); box.innerHTML = rs.length ? rs.map((r, i) => `<div class="li" data-r="${i}">${esc(r.name)}</div>`).join('') : '<div class="empty">No matches.</div>';
        box.querySelectorAll('[data-r]').forEach((d) => d.onclick = () => { const r = rs[+d.dataset.r]; box.innerHTML = ''; setPick(r.lat, r.lon, r.name.split(',').slice(0, 2).join(','), r.zip, 18); });
      } catch (err) { box.innerHTML = `<div class="empty">${esc(err.message)} You can still pick a town or type coordinates.</div>`; }
    };
    mm.querySelector('#loc-go').onclick = search;
    for (const id of ['#loc-lat', '#loc-lon', '#loc-name']) { const i = mm.querySelector(id); i.addEventListener('keydown', (e) => e.stopPropagation()); i.onchange = () => { pick.lat = +mm.querySelector('#loc-lat').value || pick.lat; pick.lon = +mm.querySelector('#loc-lon').value || pick.lon; pick.name = mm.querySelector('#loc-name').value; if (id !== '#loc-name') { pick.zip = ''; center(); } }; }
    mm.querySelector('[data-x]').onclick = close;
    mm.querySelector('[data-ok]').onclick = async () => {
      const btn = mm.querySelector('[data-ok]'); btn.disabled = true; btn.textContent = 'Looking up the zone…';
      let zip = pick.zip; if (!zip) zip = (await reverseZip(pick.lat, pick.lon)).zip;
      const zone = (await zoneForZip(zip)) || cur?.zone || null;
      app.begin('Project location');
      m.settings.site = { ...(cur || {}), name: mm.querySelector('#loc-name').value.trim() || pick.name || '', lat: pick.lat, lon: pick.lon, zip, zone, tz: -8, dst: true, north: cur?.north || 0 };
      ui.autosave(); app.view.updateSun(); app.view.renderer.shadowMap.needsUpdate = true;
      if (ui._site) ui._site.results = null; close(); renderSitePanel(ui, app);
      ui.toast(zone ? `Location set. USDA hardiness zone ${zone}.` : 'Location set. Couldn’t look up the hardiness zone; pick it in Site & sun.', 4500);
    };
  });
}

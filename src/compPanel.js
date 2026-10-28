// The Components panel (Models and Drawings): Plants | Objects, backed by the shared library.
import { library, objCats, addCategory, removeItem, updateItem, importLibrary, libraryJSON } from './library.js';
import { detailsDialog, templateEditor, cardCost, infoText } from './compInfo.js';
import { formatLength } from './units.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ft = (v) => (v >= 24 ? (Math.round((v / 12) * 2) / 2) + '′' : Math.round(v) + '″');
void formatLength;

// o: { space, st:{tab,q,cat}, ui, renderPlants(host), onItem(item), project:[{key,name,thumb,kind,sub}], onProject(p), onAddToLib(p), footer(html), bindFooter(el), keep:{scroll} }
export function renderComponentsPanel(el, o) {
  const st = o.st;
  el.innerHTML = `<div class="seg comp-tabs"><button data-tab="plants" class="${st.tab === 'plants' ? 'on' : ''}">Plants</button><button data-tab="objects" class="${st.tab === 'objects' ? 'on' : ''}">Objects</button></div><div class="comp-body"></div>`;
  el.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { st.tab = b.dataset.tab; renderComponentsPanel(el, o); });
  const body = el.querySelector('.comp-body');
  if (st.tab === 'plants') { o.renderPlants(body); return; }
  renderObjects(body, o);
}

function renderObjects(el, o) {
  const OBJ_CATS = objCats(); const st = o.st; const words = (st.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const counts = {}; for (const it of library.items) counts[it.cat || 'other'] = (counts[it.cat || 'other'] || 0) + 1;
  el.innerHTML = `<input type="text" class="cp-q" placeholder="Search ${library.items.length} objects" value="${esc(st.q || '')}">
    <div class="row"><select class="cp-cat" style="flex:1"><option value="">All categories</option>${Object.entries(OBJ_CATS).filter(([k]) => counts[k]).map(([k, l]) => `<option value="${k}" ${st.cat === k ? 'selected' : ''}>${l} (${counts[k]})</option>`).join('')}${o.project.length ? `<option value="project" ${st.cat === 'project' ? 'selected' : ''}>Only in this project (${o.project.length})</option>` : ''}</select></div>
    <div class="cp-grid"></div><div class="row"><button class="btn" data-cp-tpl title="Make your own categories and choose the fields (cost, notes…) each card has">Categories & fields…</button></div>${o.footer || ''}`;
  const grid = el.querySelector('.cp-grid');
  const draw = () => {
    const match = (name) => !words.length || words.every((w) => name.toLowerCase().includes(w));
    const items = st.cat === 'project' ? [] : library.items.filter((it) => (!st.cat || (it.cat || 'other') === st.cat) && match(it.name + ' ' + (OBJ_CATS[it.cat] || '') + ' ' + infoText(it.info)));
    items.sort((a, b) => Object.keys(OBJ_CATS).indexOf(a.cat) - Object.keys(OBJ_CATS).indexOf(b.cat) || a.name.localeCompare(b.name));
    const proj = (!st.cat || st.cat === 'project') ? o.project.filter((p) => match(p.name)) : [];
    let h = items.map((it) => `<div class="cp-card" data-item="${it.id}" title="${esc(it.name)}${it.model ? '' : ' (2D symbol)'}. Click to place; right-click for more."><img src="${it.thumb || ''}" alt=""><button class="cp-info" data-info="${it.id}" title="Details: cost, notes…" aria-label="Details for ${esc(it.name)}">i</button><span class="nm">${esc(it.name)}</span><span class="sz">${it.dims ? `<span class="dm" title="${esc(it.dims)}">${esc(it.dims)}</span>` : it.size ? `${ft(it.size.w)} × ${ft(it.size.d)}` : ''}${it.model ? '<span class="tag">3D</span>' : '<span class="tag">2D</span>'}</span>${cardCost(it.info) ? `<span class="sz cost">${cardCost(it.info)}</span>` : ''}</div>`).join('');
    let projOpen = false; try { projOpen = localStorage.getItem('plumb-proj-open') === '1'; } catch (e) { /* storage unavailable */ }
    if (st.cat === 'project') projOpen = true;
    if (proj.length) h += `<button class="cp-projhead" data-projtoggle aria-expanded="${projOpen}"><span class="chev">${projOpen ? '▾' : '▸'}</span>Only in this project <span class="ct">${proj.length}</span></button>` + (!projOpen ? '' : proj.map((p) => `<div class="cp-card proj" data-proj="${esc(p.key)}" title="${esc(p.name)}. Click to place; right-click to add it to the library.">${p.thumb ? `<img src="${p.thumb}" alt="">` : '<div class="ph" style="aspect-ratio:10/7;background:#f3f2ee;border-radius:4px"></div>'}<span class="nm">${esc(p.name)}</span><span class="sz">${esc(p.sub || '')}</span></div>`).join(''));
    if (!h) h = `<div class="empty" style="grid-column:1/-1">${library.items.length || o.project.length ? 'Nothing matches.' : 'No objects yet.'}</div>`;
    grid.innerHTML = h;
    grid.querySelectorAll('[data-item]').forEach((c) => {
      const it = library.items.find((x) => x.id === c.dataset.item);
      c.onclick = (e) => { if (e.target.closest('[data-info]')) { detailsDialog(o.ui, { item: it }, () => renderObjects(el, o)); return; } o.onItem(it); };
      c.oncontextmenu = (e) => { e.preventDefault(); itemMenu(e, it, o, () => renderObjects(el, o)); };
    });
    grid.querySelector('[data-projtoggle]')?.addEventListener('click', () => { try { localStorage.setItem('plumb-proj-open', projOpen ? '0' : '1'); } catch (e) { /* storage unavailable */ } if (st.cat === 'project') { st.cat = ''; const cs = el.querySelector('.cp-cat'); if (cs) cs.value = ''; } draw(); });
    grid.querySelectorAll('[data-proj]').forEach((c) => {
      const p = o.project.find((x) => x.key === c.dataset.proj);
      c.onclick = () => o.onProject(p);
      c.oncontextmenu = (e) => { e.preventDefault(); o.ui.menu(e.clientX, e.clientY, [{ label: 'Add to Components library…', run: () => o.onAddToLib(p) }]); };
    });
    if (o.keep?.scroll) grid.scrollTop = o.keep.scroll;
  };
  draw();
  grid.addEventListener('scroll', () => { if (grid.isConnected && o.keep) o.keep.scroll = grid.scrollTop; });
  const q = el.querySelector('.cp-q'); q.addEventListener('keydown', (e) => e.stopPropagation()); q.oninput = () => { st.q = q.value; draw(); };
  el.querySelector('.cp-cat').onchange = (e) => { st.cat = e.target.value; draw(); };
  el.querySelector('[data-cp-tpl]').onclick = () => templateEditor(o.ui, { focus: st.cat && st.cat !== 'project' ? st.cat : null, onClose: () => renderObjects(el, o) });
  el.querySelector('[data-cp-import]')?.addEventListener('click', () => pickFile((text) => { try { const n = importLibrary(text); o.ui.toast(`Added ${n} item${n === 1 ? '' : 's'} to the library.`); } catch (err) { o.ui.toast(err.message, 4000); } }));
  el.querySelector('[data-cp-export]')?.addEventListener('click', () => o.ui.deliverText?.('Plumb components.json', libraryJSON(), 'json'));
  o.bindFooter?.(el);
}

function itemMenu(e, it, o, redraw) {
  o.ui.menu(e.clientX, e.clientY, [
    { label: 'Place', run: () => o.onItem(it) },
    { label: 'Details…', run: () => detailsDialog(o.ui, { item: it }, redraw) },
    { label: 'Rename…', run: () => o.ui.prompt('Rename object', it.name, (v) => { updateItem(it.id, { name: v }); redraw(); }) },
    { label: 'Change category…', run: () => categoryDialog(o.ui, it.cat, (cat) => { updateItem(it.id, { cat }); redraw(); }) },
    '-',
    { label: 'Remove from library…', run: () => o.ui.confirm('Remove from library?', `“${it.name}” will no longer be offered in new work. Projects that already use it keep their copy.`, 'Remove', () => { removeItem(it.id); redraw(); }) },
  ]);
}
export function categoryDialog(ui, cur, fn) {
  ui.modal(`<h2>Category</h2><select id="cat-sel">${Object.entries(objCats()).map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${l}</option>`).join('')}</select><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>OK</button></div>`, (m, close) => {
    m.querySelector('[data-x]').onclick = close; m.querySelector('[data-ok]').onclick = () => { close(); fn(m.querySelector('#cat-sel').value); };
  });
}
// name + category for a new library object
export function saveDialog(ui, name, cat, fn, preview = '') {
  ui.modal(`<h2>Save to Components</h2><p>It goes in your library, so it’s ready in every project, in Models and as a plan symbol in Drawings.</p>${preview ? `<div class="cp-preview"><img src="${preview}" alt="Plan symbol preview"></div>` : ''}
    <div class="kv"><span class="k">Name</span><input type="text" id="sv-name" value="${esc(name)}"><span class="k">Category</span><select id="sv-cat">${Object.entries(objCats()).map(([k, l]) => `<option value="${k}" ${cat === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}<option value="__new">+ New category…</option></select></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></div>`, (m, close) => {
    const inp = m.querySelector('#sv-name'); inp.focus(); inp.select();
    const cs = m.querySelector('#sv-cat'); let last = cs.value;
    cs.onchange = () => { if (cs.value !== '__new') { last = cs.value; return; } cs.value = last; ui.prompt('New category', '', (v) => { const c = addCategory(v); const o = document.createElement('option'); o.value = c.id; o.textContent = c.name; cs.insertBefore(o, cs.querySelector('option[value="__new"]')); cs.value = last = c.id; }); };
    const go = () => { const v = inp.value.trim(); if (!v) return; close(); fn(v, m.querySelector('#sv-cat').value); };
    inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); };
    m.querySelector('[data-x]').onclick = close; m.querySelector('[data-ok]').onclick = go;
  });
}
function pickFile(fn) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = () => { const f = i.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => fn(String(r.result)); r.readAsText(f); };
  i.click();
}

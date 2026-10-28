// Shared plant browser (search, categories, natives filters, list, info card).
// Used by the Drawings tray and the Models tray.
import { plantLib, CATEGORIES } from './plants.js';
import { formatLength } from '../units.js';
import { library, fieldsFor } from '../library.js';
import { detailsDialog, money } from '../compInfo.js';

const CATKEYS = Object.keys(CATEGORIES);
export const ftLabel = (v) => (v >= 24 ? Math.round(v / 12) + '′' : formatLength(v));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// o: { model, cur, st (filter state), counts ({plantId: n}), onPick(id), onDbl(id), keep ({scroll}), autosave(), extra (html below the card) }
export function renderPlantBrowser(el, o) {
  const { model, cur, st } = o; const ms = model.settings; if (ms.nativesFirst === undefined) ms.nativesFirst = true;
  const lib = plantLib(model); const catCount = {}; for (const p of lib) catCount[p.cat || 'own'] = (catCount[p.cat || 'own'] || 0) + 1;
  const nat = cur.native === 'wv' ? 'Willamette Valley native' : cur.native === 'pnw' ? 'Pacific Northwest native' : '';
  el.innerHTML = `<input type="text" class="pb-q" placeholder="Search ${lib.length} plants: name, botanical or code" value="${esc(st.q)}">
    <div class="row"><select class="pb-cat" style="flex:1"><option value="">All categories</option>${Object.entries(CATEGORIES).map(([k, l]) => `<option value="${k}" ${st.cat === k ? 'selected' : ''}>${l} (${catCount[k] || 0})</option>`).join('')}${catCount.own ? `<option value="own" ${st.cat === 'own' ? 'selected' : ''}>My plants (${catCount.own})</option>` : ''}</select></div>
    <div class="row"><label class="check"><input type="checkbox" class="pb-nat" ${st.natives ? 'checked' : ''}> Natives only</label><label class="check"><input type="checkbox" class="pb-first" ${ms.nativesFirst ? 'checked' : ''}> Natives first</label><label class="check"><input type="checkbox" class="pb-inv" ${st.hideInv ? 'checked' : ''}> Hide invasive</label></div>
    <div class="plant-list pb-list"></div>
    <div class="pl-card"><b>${esc(cur.name)}</b><span class="bot">${esc(cur.bot || '')}</span>
      <span>${ftLabel(cur.d)} wide × ${ftLabel(cur.h)} tall${cur.est ? ' · typical mature size, verify' : ''}</span>
      ${nat ? `<span class="nat">${nat}</span>` : ''}${cur.invasive ? `<span class="inv">Caution: ${esc(cur.invasive)}</span>` : ''}${cur.note ? `<span>${esc(cur.note)}</span>` : ''}
      ${infoLines(cur)}${o.ui ? '<button class="btn pb-details" style="justify-self:start;margin-top:4px">Details…</button>' : ''}</div>
    ${o.extra || ''}`;
  el.querySelector('.pb-details')?.addEventListener('click', () => detailsDialog(o.ui, { plant: cur }, () => renderPlantBrowser(el, o)));
  const q = el.querySelector('.pb-q'), box = el.querySelector('.pb-list');
  const draw = () => listRows(box, o, lib);
  draw();
  // keep the list where it was scrolled, through re-renders
  if (o.keep.scroll) box.scrollTop = o.keep.scroll;
  box.addEventListener('scroll', () => { if (box.isConnected) o.keep.scroll = box.scrollTop; });
  q.addEventListener('keydown', (e) => e.stopPropagation());
  q.oninput = () => { st.q = q.value; o.keep.scroll = 0; draw(); };
  el.querySelector('.pb-cat').onchange = (e) => { st.cat = e.target.value; o.keep.scroll = 0; draw(); };
  el.querySelector('.pb-nat').onchange = (e) => { st.natives = e.target.checked; draw(); };
  el.querySelector('.pb-inv').onchange = (e) => { st.hideInv = e.target.checked; draw(); };
  el.querySelector('.pb-first').onchange = (e) => { ms.nativesFirst = e.target.checked; o.autosave?.(); draw(); };
  return { box, focus: () => q.focus() };
}

// what you've filled in on this plant's card (cost, container, notes…)
function infoLines(pl) {
  const info = library.plantInfo[pl.id]; if (!info) return '';
  return fieldsFor('plants').filter((f) => info[f.id] !== undefined && info[f.id] !== '').map((f) => {
    const v = info[f.id]; const txt = f.type === 'currency' ? money(v) : f.type === 'checkbox' ? (v ? 'Yes' : 'No') : String(v) + (f.unit ? ' ' + f.unit : '');
    return `<span class="pb-info"><span class="k">${esc(f.label)}:</span> ${esc(txt)}</span>`;
  }).join('');
}
function listRows(box, o, lib) {
  const { st, cur, counts } = o; const ms = o.model.settings;
  const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
  let list = lib.filter((p) => {
    if (st.cat && (p.cat || 'own') !== st.cat) return false;
    if (st.natives && !p.native) return false;
    if (st.hideInv && p.invasive) return false;
    if (!words.length) return true;
    const hay = `${p.name} ${p.bot} ${p.code} ${p.common || ''}`.toLowerCase(); return words.every((w) => hay.includes(w));
  });
  const rank = (p) => (ms.nativesFirst ? (p.native === 'wv' ? 0 : p.native ? 1 : 2) : 0);
  list.sort((a, b) => (counts[b.id] ? 1 : 0) - (counts[a.id] ? 1 : 0) || (CATKEYS.indexOf(a.cat) - CATKEYS.indexOf(b.cat)) || rank(a) - rank(b) || a.name.localeCompare(b.name));
  const total = list.length; list = list.slice(0, 300); let lastCat = null;
  box.innerHTML = list.map((pl) => {
    const head = !words.length && pl.cat !== lastCat && !counts[pl.id] ? `<div class="pl-head">${esc(CATEGORIES[pl.cat] || 'My plants')}</div>` : ''; if (!counts[pl.id]) lastCat = pl.cat;
    const badge = pl.native === 'wv' ? '<span class="tag nat" title="Willamette Valley native">WV</span>' : pl.native ? '<span class="tag nat" title="Pacific Northwest native">PNW</span>' : '';
    const inv = pl.invasive ? `<span class="tag inv" title="${esc(pl.invasive)}">!</span>` : '';
    return `${head}<div class="li ${pl.id === cur.id ? 'on' : ''}" data-plant="${pl.id}" title="${esc(pl.bot)}"><span class="pdot" style="background:${pl.color}${pl.bloom ? `;box-shadow:inset -4px -4px 0 ${pl.bloom}` : ''}"></span><span class="nm">${esc(pl.name)}</span>${badge}${inv}<span class="ct">${counts[pl.id] ? '×' + counts[pl.id] : ftLabel(pl.d)}</span></div>`;
  }).join('') + (total > list.length ? `<div class="empty" style="padding:6px">${total - list.length} more. Search or pick a category to narrow the list.</div>` : '') + (!total ? '<div class="empty" style="padding:6px">No plants match.</div>' : '');
  box.querySelectorAll('[data-plant]').forEach((r) => {
    r.onclick = () => { o.keep.scroll = box.scrollTop; o.onPick(r.dataset.plant); };
    r.ondblclick = () => o.onDbl?.(r.dataset.plant);
  });
}

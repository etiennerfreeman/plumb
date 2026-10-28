// Component cards: details (cost, notes, your own fields) and the template editor for categories and fields.
import { library, schema, catOf, fieldOf, fieldsFor, FIELD_TYPES, newId, saveLibrary, updateItem } from './library.js';
import { plantNeeds, SUN_NEEDS, ZONES } from './site.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const money = (v) => { const n = Number(v); if (v === '' || v == null || !isFinite(n)) return ''; return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
// a short line for cards: the cost, if there is one
export function cardCost(info) { const c = info?.cost; return c !== '' && c != null ? money(c) : ''; }
// text for search: every filled-in value
export const infoText = (info) => Object.values(info || {}).filter((v) => typeof v === 'string' || typeof v === 'number').join(' ');

// ---------- one input for a field ----------
function fieldInput(f, v) {
  const id = `fi-${f.id}`; const val = v ?? '';
  switch (f.type) {
    case 'longtext': return `<textarea id="${id}" rows="3" class="fi-text">${esc(val)}</textarea>`;
    case 'number': return `<div class="fi-unit"><input type="number" id="${id}" step="any" value="${esc(val)}">${f.unit ? `<span>${esc(f.unit)}</span>` : ''}</div>`;
    case 'currency': return `<div class="fi-unit pre"><span>$</span><input type="number" id="${id}" step="0.01" min="0" value="${esc(val)}"></div>`;
    case 'select': return `<select id="${id}"><option value=""></option>${(f.options || []).map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}${val && !(f.options || []).includes(val) ? `<option selected>${esc(val)}</option>` : ''}</select>`;
    case 'checkbox': return `<label class="check"><input type="checkbox" id="${id}" ${val ? 'checked' : ''}> Yes</label>`;
    case 'link': return `<div class="row" style="flex-wrap:nowrap"><input type="text" id="${id}" value="${esc(val)}" placeholder="https://…">${val ? `<a class="btn" href="${esc(val)}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;text-decoration:none;color:inherit">Open</a>` : ''}</div>`;
    case 'date': return `<input type="date" id="${id}" value="${esc(val)}">`;
    default: return `<input type="text" id="${id}" value="${esc(val)}">`;
  }
}
function readField(m, f) {
  const el = m.querySelector(`#fi-${f.id}`); if (!el) return undefined;
  if (f.type === 'checkbox') return el.checked;
  if (f.type === 'number' || f.type === 'currency') return el.value === '' ? '' : Number(el.value);
  return el.value;
}
const formHTML = (fields, info) => (fields.length ? `<div class="kv fi-form">${fields.map((f) => `<span class="k">${esc(f.label)}</span>${fieldInput(f, info?.[f.id])}`).join('')}</div>` : '<div class="empty">No fields on this card yet. Add some with Categories & fields.</div>');

// ---------- the details card ----------
// target: { item } for a library object, or { plant } for a plant
export function detailsDialog(ui, target, onSaved) {
  const it = target.item, pl = target.plant;
  let cat = it ? it.cat || 'other' : 'plants';
  const info = { ...(it ? it.info || {} : library.plantInfo[pl.id] || {}) };
  ui.modal(`<div class="cd-head">${it?.thumb ? `<img src="${it.thumb}" alt="">` : pl ? `<span class="pdot big" style="background:${pl.color}${pl.bloom ? `;box-shadow:inset -8px -8px 0 ${pl.bloom}` : ''}"></span>` : ''}
      <div style="flex:1;min-width:0;display:grid;gap:6px">${it ? `<input type="text" id="cd-name" value="${esc(it.name)}" aria-label="Name" class="cd-name">` : `<h2>${esc(pl.name)}</h2><span class="empty" style="font-style:italic">${esc(pl.bot || '')}</span>`}
      ${it ? `<select id="cd-cat" aria-label="Category">${schema().cats.map((c) => `<option value="${c.id}" ${c.id === cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : ''}</div></div>
    <div id="cd-form"></div>
    ${pl ? (() => { const auto = plantNeeds(pl, {}); return `<div class="matgroup">Growing needs</div><div class="kv"><span class="k">Sun</span><select id="cd-sun"><option value="">Auto: ${esc(SUN_NEEDS[auto.sun])}</option>${Object.entries(SUN_NEEDS).map(([k, n]) => `<option value="${k}" ${info.sun === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <span class="k">Hardy to</span><select id="cd-zmin"><option value="">Auto: ${auto.zmin ? 'zone ' + (auto.zmin % 1 ? Math.floor(auto.zmin) + 'b' : auto.zmin + 'a') : 'unknown'}</option>${ZONES.map((z) => `<option value="${z}" ${String(info.zmin ?? '') === z ? 'selected' : ''}>Zone ${z}</option>`).join('')}</select></div>`; })() : ''}
    <div class="row" style="justify-content:space-between"><button class="btn" data-tpl>Categories & fields…</button><span class="row"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></span></div>`, (m, close) => {
    const form = m.querySelector('#cd-form');
    const collect = () => { for (const f of fieldsFor(cat)) { const v = readField(m, f); if (v !== undefined) info[f.id] = v; } };
    const draw = () => { form.innerHTML = formHTML(fieldsFor(cat), info); form.querySelectorAll('input,textarea,select').forEach((x) => x.addEventListener('keydown', (e) => e.stopPropagation())); };
    draw();
    m.querySelector('#cd-name')?.addEventListener('keydown', (e) => e.stopPropagation());
    m.querySelector('#cd-cat')?.addEventListener('change', (e) => { collect(); cat = e.target.value; draw(); });
    m.querySelector('[data-tpl]').onclick = () => { collect(); templateEditor(ui, { focus: cat, onClose: () => { const sel = m.querySelector('#cd-cat'); if (sel) { sel.innerHTML = schema().cats.map((c) => `<option value="${c.id}" ${c.id === cat ? 'selected' : ''}>${esc(c.name)}</option>`).join(''); if (!catOf(cat)) cat = sel.value; } draw(); } }); };
    m.querySelector('[data-x]').onclick = close;
    m.querySelector('[data-ok]').onclick = () => {
      collect(); if (pl) { info.sun = m.querySelector('#cd-sun').value; info.zmin = m.querySelector('#cd-zmin').value; }
      for (const k of Object.keys(info)) if (info[k] === '' || info[k] === false) delete info[k];
      if (it) updateItem(it.id, { name: m.querySelector('#cd-name').value.trim() || it.name, cat, info });
      else { library.plantInfo[pl.id] = info; if (!Object.keys(info).length) delete library.plantInfo[pl.id]; saveLibrary(); }
      close(); onSaved?.();
    };
  });
}

// ---------- the template editor: categories, and which fields each card has ----------
export function templateEditor(ui, opts = {}) {
  const S = schema();
  let sel = opts.focus && (opts.focus === 'plants' || catOf(opts.focus)) ? opts.focus : '_all';
  let editing = null; // field id being edited
  ui.modal('<div id="te"></div>', (m, close0) => {
    m.classList.add('wide');
    const close = () => { close0(); opts.onClose?.(); };
    m.parentElement.addEventListener('keydown', (e) => { if (e.key === 'Escape') opts.onClose?.(); });
    m.parentElement.addEventListener('pointerdown', (e) => { if (e.target === m.parentElement) opts.onClose?.(); });
    const root = m.querySelector('#te');
    const counts = {}; for (const it of library.items) counts[it.cat || 'other'] = (counts[it.cat || 'other'] || 0) + 1;
    const setFor = () => (sel === '_all' ? S.all : sel === 'plants' ? S.plants : catOf(sel).fields);
    const selName = () => (sel === '_all' ? 'Every object' : sel === 'plants' ? 'Plants' : catOf(sel).name);
    const save = () => { saveLibrary(); };
    const draw = () => {
      const on = setFor(); const fromAll = sel !== '_all' && sel !== 'plants' ? new Set(S.all) : new Set();
      const ed = editing ? fieldOf(editing) : null;
      const previewFields = sel === '_all' ? fieldsFor('__none__') : fieldsFor(sel);
      root.innerHTML = `<h2>Categories & fields</h2>
        <p>Choose a category on the left, then tick the fields its cards should have. Fields ticked for “Every object” show on all objects. Changes save as you go.</p>
        <div class="te-grid">
          <div class="te-cats">
            <div class="te-cat ${sel === '_all' ? 'on' : ''}" data-cat="_all"><span class="nm">Every object</span></div>
            <div class="te-cat ${sel === 'plants' ? 'on' : ''}" data-cat="plants"><span class="nm">Plants</span></div>
            <div class="matgroup" style="margin:8px 4px 2px">Object categories</div>
            ${S.cats.map((c, i) => `<div class="te-cat ${sel === c.id ? 'on' : ''}" data-cat="${c.id}"><span class="nm">${esc(c.name)}</span><span class="ct">${counts[c.id] || ''}</span>
              <button data-up="${i}" title="Move up" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button><button data-ren="${c.id}" title="Rename" aria-label="Rename">✎</button>${c.id !== 'other' ? `<button data-del="${c.id}" title="Delete" aria-label="Delete">×</button>` : ''}</div>`).join('')}
            <div class="row" style="margin-top:6px;flex-wrap:nowrap"><input type="text" id="te-newcat" placeholder="New category"><button class="btn" id="te-addcat">Add</button></div>
          </div>
          <div class="te-fields">
            <div class="matgroup">Fields on “${esc(selName())}” cards</div>
            <div class="list">${S.fields.map((f) => { const inh = fromAll.has(f.id); const chk = inh || on.includes(f.id); return `<div class="te-field"><label class="check" style="flex:1;min-width:0"><input type="checkbox" data-f="${f.id}" ${chk ? 'checked' : ''} ${inh ? 'disabled' : ''}> <span class="nm">${esc(f.label)}</span></label><span class="tag">${esc(FIELD_TYPES[f.type] || f.type)}${f.unit ? ' · ' + esc(f.unit) : ''}</span>${inh ? '<span class="ct">every object</span>' : ''}<button data-edit="${f.id}" title="Edit field" aria-label="Edit field">✎</button><button data-fdel="${f.id}" title="Delete field" aria-label="Delete field">×</button></div>`; }).join('')}</div>
            <div class="te-new">
              <div class="matgroup">${ed ? `Edit “${esc(ed.label)}”` : 'New field'}</div>
              <div class="row" style="flex-wrap:nowrap"><input type="text" id="te-label" placeholder="Label, e.g. Lead time" value="${esc(ed?.label || '')}"><select id="te-type" style="width:160px">${Object.entries(FIELD_TYPES).map(([k, l]) => `<option value="${k}" ${(ed?.type || 'text') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
              <input type="text" id="te-opts" placeholder="Choices, separated by commas" value="${esc((ed?.options || []).join(', '))}" ${(ed?.type || 'text') === 'select' ? '' : 'hidden'}>
              <input type="text" id="te-unit" placeholder="Unit, e.g. lbs, weeks, gal" value="${esc(ed?.unit || '')}" ${(ed?.type) === 'number' ? '' : 'hidden'}>
              <div class="row">${ed ? '<button class="btn" id="te-cancel">Cancel</button>' : ''}<button class="btn primary" id="te-savef">${ed ? 'Update field' : `Add to “${esc(selName())}”`}</button></div>
            </div>
            <div class="matgroup">Card preview</div>
            <div class="te-preview">${formHTML(previewFields, {})}</div>
          </div>
        </div>
        <div class="row" style="justify-content:flex-end"><button class="btn primary" data-done>Done</button></div>`;
      root.querySelectorAll('input[type=text]').forEach((x) => x.addEventListener('keydown', (e) => e.stopPropagation()));
      root.querySelectorAll('.te-preview input,.te-preview select,.te-preview textarea').forEach((x) => { x.disabled = true; });
      root.querySelectorAll('[data-cat]').forEach((r) => r.onclick = (e) => { if (e.target.closest('button')) return; sel = r.dataset.cat; editing = null; draw(); });
      root.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => { const i = +b.dataset.up; [S.cats[i - 1], S.cats[i]] = [S.cats[i], S.cats[i - 1]]; save(); draw(); });
      root.querySelectorAll('[data-ren]').forEach((b) => b.onclick = () => { const c = catOf(b.dataset.ren); ui.prompt('Rename category', c.name, (v) => { c.name = v; save(); draw(); }); });
      root.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => {
        const c = catOf(b.dataset.del); const n = counts[c.id] || 0;
        ui.confirm(`Delete “${c.name}”?`, n ? `Its ${n} object${n === 1 ? '' : 's'} will move to Other.` : 'It has no objects.', 'Delete', () => {
          S.cats = S.cats.filter((x) => x.id !== c.id); for (const it of library.items) if (it.cat === c.id) it.cat = 'other';
          if (!catOf('other')) S.cats.push({ id: 'other', name: 'Other', fields: [] });
          if (sel === c.id) sel = '_all'; save(); draw();
        });
      });
      const addCat = () => { const v = root.querySelector('#te-newcat').value.trim(); if (!v) return; const c = { id: newId('k'), name: v, fields: [] }; const oi = S.cats.findIndex((x) => x.id === 'other'); if (oi >= 0) S.cats.splice(oi, 0, c); else S.cats.push(c); sel = c.id; save(); draw(); };
      root.querySelector('#te-addcat').onclick = addCat;
      root.querySelector('#te-newcat').addEventListener('keydown', (e) => { if (e.key === 'Enter') addCat(); });
      root.querySelectorAll('[data-f]').forEach((c) => c.onchange = () => {
        const list = setFor(); const id = c.dataset.f; const i = list.indexOf(id);
        if (c.checked && i < 0) list.push(id); if (!c.checked && i >= 0) list.splice(i, 1);
        if (sel === '_all' && c.checked) for (const k of S.cats) k.fields = k.fields.filter((x) => x !== id); // now on every card
        save(); draw();
      });
      root.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => { editing = b.dataset.edit; draw(); root.querySelector('#te-label').focus(); });
      root.querySelectorAll('[data-fdel]').forEach((b) => b.onclick = () => {
        const f = fieldOf(b.dataset.fdel); const used = library.items.filter((it) => it.info && it.info[f.id] !== undefined).length + Object.values(library.plantInfo).filter((x) => x[f.id] !== undefined).length;
        ui.confirm(`Delete the “${f.label}” field?`, used ? `It’s filled in on ${used} card${used === 1 ? '' : 's'}; those values will be removed.` : 'It isn’t filled in anywhere yet.', 'Delete', () => {
          S.fields = S.fields.filter((x) => x.id !== f.id); S.all = S.all.filter((x) => x !== f.id); S.plants = S.plants.filter((x) => x !== f.id); for (const c of S.cats) c.fields = c.fields.filter((x) => x !== f.id);
          for (const it of library.items) if (it.info) delete it.info[f.id]; for (const x of Object.values(library.plantInfo)) delete x[f.id];
          if (editing === f.id) editing = null; save(); draw();
        });
      });
      const typeSel = root.querySelector('#te-type');
      typeSel.onchange = () => { root.querySelector('#te-opts').hidden = typeSel.value !== 'select'; root.querySelector('#te-unit').hidden = typeSel.value !== 'number'; };
      root.querySelector('#te-cancel')?.addEventListener('click', () => { editing = null; draw(); });
      const saveField = () => {
        const label = root.querySelector('#te-label').value.trim(); if (!label) { root.querySelector('#te-label').focus(); return; }
        const type = typeSel.value; const options = root.querySelector('#te-opts').value.split(',').map((x) => x.trim()).filter(Boolean); const unit = root.querySelector('#te-unit').value.trim();
        if (type === 'select' && !options.length) { ui.toast('Add at least one choice, separated by commas.'); root.querySelector('#te-opts').focus(); return; }
        const rec = { label, type, ...(type === 'select' ? { options } : {}), ...(type === 'number' && unit ? { unit } : {}) };
        if (editing) { const f = fieldOf(editing); for (const k of ['options', 'unit']) delete f[k]; Object.assign(f, rec); editing = null; }
        else { const f = { id: newId('f'), ...rec }; S.fields.push(f); setFor().push(f.id); }
        save(); draw();
      };
      root.querySelector('#te-savef').onclick = saveField;
      root.querySelector('#te-label').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveField(); });
      root.querySelector('[data-done]').onclick = close;
    };
    draw();
  });
}

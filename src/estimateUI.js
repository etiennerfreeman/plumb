// The Estimate window: live quantities and prices for the project.
import { computeTakeoff, takeoffCSV, scopes, money } from './takeoff.js';
import { sid, contentBox } from './sheets/doc.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const qfmt = (q) => (Number.isInteger(q) ? String(q) : q.toLocaleString('en-US', { maximumFractionDigits: 1 }));

export function openEstimate(ui, app, scope = null, onClose = null) {
  const model = app.model; const st = model.settings; st.estimate = st.estimate || {};
  let sc = scope || st.estimate.scope || 'model';
  ui.modal('<div id="est"></div>', (m, close0) => {
    m.classList.add('wide');
    const close = () => { close0(); onClose?.(); };
    m.parentElement.addEventListener('pointerdown', (e) => { if (e.target === m.parentElement) onClose?.(); });
    const root = m.querySelector('#est');
    const draw = () => {
      const keepScroll = root.querySelector('.est-body')?.scrollTop || 0;
      const T = computeTakeoff(model, sc);
      root.innerHTML = `<h2>Estimate</h2>
        <div class="row est-top"><select id="est-scope">${scopes(model).map((o) => `<option value="${o.id}" ${o.id === sc ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>
          <label class="est-pct">Markup <input type="number" id="est-markup" min="0" step="1" value="${st.estimate.markup ?? ''}" placeholder="0">%</label>
          <label class="est-pct">Tax <input type="number" id="est-tax" min="0" step="0.1" value="${st.estimate.tax ?? ''}" placeholder="0">%</label></div>
        <div class="est-body">${T.sections.length ? `<table class="est"><thead><tr><th class="ck" title="Count this item"></th><th>Item</th><th class="r">Qty</th><th>Unit</th><th class="r">Unit cost</th><th class="r">Total</th></tr></thead><tbody>
          ${T.sections.map((s) => `<tr class="sec"><td colspan="6">${esc(s.title)}</td></tr>${s.rows.map((r) => `<tr class="${r.skip ? 'skip' : ''}"><td class="ck"><input type="checkbox" data-skip="${esc(r.key)}" ${r.skip ? '' : 'checked'} title="Include in the estimate"></td><td><b>${r.color ? `<span class="est-sw" style="background:${esc(r.color)}"></span>` : ''}${esc(r.name)}</b>${r.sub ? `<span class="sub">${esc(r.sub)}</span>` : ''}</td><td class="r">${qfmt(r.qty)}</td><td>${r.unit}</td>
            <td class="r"><span class="est-rate"><span>$</span><input type="number" min="0" step="0.01" data-rate="${esc(r.key)}" value="${r.rate ?? ''}" placeholder="—">${r.fromLib ? '<span class="tag" title="From your Components library">lib</span>' : ''}</span></td><td class="r">${r.total != null ? money(r.total) : '<span class="muted">—</span>'}</td></tr>`).join('')}
            <tr class="subt"><td colspan="5">${esc(s.title)} subtotal</td><td class="r">${money(s.subtotal)}</td></tr>`).join('')}
          </tbody><tfoot>${T.markup ? `<tr><td colspan="5">Markup ${T.markup}%</td><td class="r">${money(T.markupAmt)}</td></tr>` : ''}${T.tax ? `<tr><td colspan="5">Tax ${T.tax}%</td><td class="r">${money(T.taxAmt)}</td></tr>` : ''}<tr class="tot"><td colspan="5">Total</td><td class="r">${money(T.total)}</td></tr></tfoot></table>`
          : '<div class="empty" style="padding:20px 0">Nothing to count yet. Place plants or objects, hatch beds and lawn in a drawing, or paint surfaces in the model.</div>'}</div>
        ${T.missing ? `<div class="empty">${T.missing} item${T.missing === 1 ? ' has' : 's have'} no price yet. Type one in, or set a cost on its card in Components so every project uses it.</div>` : '<div class="empty">Untick anything you don’t want counted (say, a lawn that’s both drawn and modeled). Prices you type here are saved with this project. Costs set on Components cards are the default for every project.</div>'}
        <div class="row" style="justify-content:space-between"><span class="row"><button class="btn" id="est-csv">Export CSV</button><button class="btn" id="est-sheet">Add to a sheet</button></span><button class="btn primary" id="est-done">Done</button></div>`;
      const body = root.querySelector('.est-body'); if (body) body.scrollTop = keepScroll;
      root.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); }));
      root.querySelector('#est-scope').onchange = (e) => { sc = e.target.value; st.estimate.scope = sc; ui.autosave(); draw(); };
      const pct = (id, key) => { root.querySelector(id).onchange = (e) => { app.begin('Estimate ' + key); const v = e.target.value; if (v === '') delete st.estimate[key]; else st.estimate[key] = Number(v); ui.autosave(); draw(); }; };
      pct('#est-markup', 'markup'); pct('#est-tax', 'tax');
      root.querySelectorAll('[data-rate]').forEach((i) => i.onchange = () => {
        app.begin('Price'); const r = (st.rates = st.rates || {}); if (i.value === '') delete r[i.dataset.rate]; else r[i.dataset.rate] = Number(i.value); ui.autosave(); draw();
      });
      root.querySelectorAll('[data-skip]').forEach((c) => c.onchange = () => { app.begin('Estimate item'); const set = new Set(st.estimate.skip || []); if (c.checked) set.delete(c.dataset.skip); else set.add(c.dataset.skip); st.estimate.skip = [...set]; ui.autosave(); draw(); });
      root.querySelector('#est-csv').onclick = () => ui.deliverText(`${ui.docName()} estimate.csv`, takeoffCSV(T), 'csv');
      root.querySelector('#est-sheet').onclick = () => { close0(); addToSheet(ui, app, sc); };
      root.querySelector('#est-done').onclick = close;
    };
    draw();
  });
}

function addToSheet(ui, app, scope) {
  ui.setMode('sheets');
  const S = app.sheets; if (!S?.doc) return;
  // its own sheet, so it doesn't land on top of views
  S.addPage(); const page = S.page(); page.name = 'Estimate'; const cb = contentBox(S.doc, page);
  const it = { id: sid('q'), type: 'estimate', x: cb.x + 0.3, y: cb.y + 0.3, w: Math.min(7.5, cb.w - 0.6), size: 8, title: 'Estimate', source: scope, prices: true };
  S.begin('Add estimate'); page.items.push(it); S.sel = new Set([it.id]); S.done(true);
  ui.toast('Added an Estimate sheet. The table updates as the design changes.', 4000);
}

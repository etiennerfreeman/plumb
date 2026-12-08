// Where a part of a drawing (a group sent to a sheet or a model) is used, so taking it apart or erasing it never
// leaves a view silently empty. A use is a sheet item or a model placement showing that group; marks (section marks,
// detail tags) pointing at those sheet views are counted too.
import { vtypeName } from './sheets/doc.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sheetNo = (page, i) => String(page.number || '').trim() || String(i + 1);

// gids: the groups (a Set or array); null = every use of the drawing, whole or in part
export function partUses(model, dwId, gids) {
  const g = gids ? new Set(gids) : null; const hit = (dg) => (g ? g.has(dg) : true); const uses = [];
  (model.doc?.pages || []).forEach((page, i) => page.items.forEach((it) => {
    if (it.type === 'drawing' && it.drawingId === dwId && (g ? it.dgroup && hit(it.dgroup) : true)) uses.push({ kind: 'sheet', it, page, idx: i, label: `Sheet ${sheetNo(page, i)}: ${it.vtype ? `${it.vnum} ` : ''}${it.caption || 'drawing'}${it.vtype ? ` (${vtypeName(it.vtype)})` : ''}` });
  }));
  const scan = (defs, entry, live) => {
    const mine = new Set(defs.filter((d) => d.kind === 'drawing' && d.drawing === dwId).map((d) => d.id));
    for (const d of defs) for (const inst of d.insts || []) if (mine.has(inst.def) && (g ? inst.dgroup && hit(inst.dgroup) : true)) uses.push({ kind: 'model', inst, def: d, entry, live, label: `Model “${entry?.name || 'Model'}”` });
  };
  scan([...model.defs.values()], model.modelEntry?.(), true);
  for (const m of model.models || []) if (m.id !== model.activeModel && m.geo) scan(m.geo.defs || [], m, false);
  const ids = new Set(uses.filter((u) => u.kind === 'sheet').map((u) => u.it.id)); let marks = 0;
  for (const d of model.drawings || []) for (const e of d.ents) if (e.t === 'callout' && ids.has(e.target)) marks++;
  return { uses, marks };
}
// make the uses safe: 'whole' shows the whole drawing there instead; 'remove' takes those views and placements away
export function fixUses(model, uses, how) {
  for (const u of uses) {
    if (u.kind === 'sheet') { if (how === 'whole') delete u.it.dgroup; else u.page.items = u.page.items.filter((x) => x !== u.it); }
    else if (how === 'whole') delete u.inst.dgroup; else u.def.insts = u.def.insts.filter((x) => x !== u.inst);
  }
  if (uses.some((u) => u.kind === 'model' && u.live)) model.version++;
}
// the lines for a dialog or a panel ("Sheet A-301: 2 Post section (Section)", "Model “Deck” (2 placements)")
export function useLines(r) {
  const byModel = new Map(); const lines = [];
  for (const u of r.uses) if (u.kind === 'sheet') lines.push(u.label); else byModel.set(u.label, (byModel.get(u.label) || 0) + 1);
  for (const [l, n] of byModel) lines.push(`${l}${n > 1 ? ` (${n} placements)` : ''}`);
  return lines;
}

// before taking groups apart or erasing them: if they're in use, ask how; run(fix) does the change, calling fix()
// inside its own undo step. verb: what's about to happen ("Ungroup", "Erase").
export function guardParts(ui, app, dw, gids, verb, run) {
  const r = partUses(app.model, dw.id, gids); if (!r.uses.length) { run(null); return; }
  const lines = useLines(r);
  ui.modal(`<h2>This is in use</h2><p>${esc(verb === 'Erase' ? 'Erasing it' : 'Taking it apart')} would leave these empty:</p>
    <ul style="margin:4px 0 8px 18px;padding:0">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    ${r.marks ? `<p>${r.marks} mark${r.marks > 1 ? 's' : ''} point${r.marks > 1 ? '' : 's'} to those views.</p>` : ''}
    <div class="row" style="justify-content:flex-end;flex-wrap:wrap;gap:6px"><button class="btn" data-x>Cancel</button><button class="btn" data-how="remove">${esc(verb)} and remove those views</button><button class="btn primary" data-how="whole">${esc(verb)} and show the whole drawing there</button></div>`, (m, close) => {
    m.querySelector('[data-x]').onclick = close;
    m.querySelectorAll('[data-how]').forEach((b) => b.onclick = () => { close(); run(() => fixUses(app.model, r.uses, b.dataset.how)); });
    m.querySelector('[data-x]').focus();
  });
}

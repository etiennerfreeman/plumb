// Groups in Drawings, like groups in Models: pieces that select and move as one, opened by double-clicking to edit
// inside while everything else fades.
//
// Storage: entities stay in the drawing's flat list (so drawing, snapping, placing in models, sheets and estimates
// work unchanged). A grouped entity carries `grp` = its innermost group's id; the drawing keeps the groups in
// `dw.groups` = [{ id, name, parent }] (parent = the group it sits in, or null). Older Plumb just ignores both.
//
// "ctx" is the group being edited (null = the drawing itself). At a ctx, each thing you can click is a "unit":
// an entity sitting directly in ctx, or a whole child group of ctx (with everything nested in it).

let nid = 0;
export const gid = () => 'g' + Date.now().toString(36) + (nid++).toString(36);
export const groupsOf = (dw) => (dw.groups ||= []);
export const group = (dw, id) => (id ? (dw.groups || []).find((g) => g.id === id) || null : null);

// the group ids from g up to the top (g first)
export function chain(dw, g) { const out = []; const seen = new Set(); let cur = group(dw, g); while (cur && !seen.has(cur.id)) { seen.add(cur.id); out.push(cur.id); cur = group(dw, cur.parent); } return out; }
// is the entity (or a group id, with isGroup) inside ctx, at any depth? (everything is inside the drawing itself)
export function within(dw, grpId, ctx) { if (!ctx) return true; return chain(dw, grpId).includes(ctx); }
export const entWithin = (dw, e, ctx) => within(dw, e.grp, ctx);
// the child group of ctx that holds e, or null when e sits directly in ctx (or isn't inside ctx)
export function unitGroup(dw, e, ctx) {
  const c = chain(dw, e.grp); if (!c.length) return null;
  if (!ctx) return c[c.length - 1];
  const i = c.indexOf(ctx); return i > 0 ? c[i - 1] : null;
}
// every entity in group g, at any depth
export const members = (dw, g) => dw.ents.filter((e) => chain(dw, e.grp).includes(g));
// what a click on e selects at ctx: e alone, or its whole group
export function unitIds(dw, e, ctx) { const g = unitGroup(dw, e, ctx); return g ? members(dw, g).map((x) => x.id) : [e.id]; }
// the units among a set of entities: [{ group: id } | { ent }]
export function units(dw, ents, ctx) {
  const out = []; const seen = new Set();
  for (const e of ents) { const g = unitGroup(dw, e, ctx); if (g) { if (!seen.has(g)) { seen.add(g); out.push({ group: g }); } } else out.push({ ent: e }); }
  return out;
}
const nextName = (dw) => { let n = 1; const names = new Set(groupsOf(dw).map((g) => g.name)); while (names.has(`Group ${n}`)) n++; return `Group ${n}`; };

// make a group (inside ctx) from these entities; grouped pieces among them become its child groups
export function makeGroup(dw, ents, ctx) {
  const g = { id: gid(), name: nextName(dw), parent: ctx || null };
  for (const u of units(dw, ents, ctx)) { if (u.group) group(dw, u.group).parent = g.id; else u.ent.grp = g.id; }
  groupsOf(dw).push(g); return g;
}
// take group g apart: its pieces move up into its parent
export function ungroup(dw, g) {
  const rec = group(dw, g); if (!rec) return [];
  const out = members(dw, g);
  for (const e of dw.ents) if (e.grp === g) { if (rec.parent) e.grp = rec.parent; else delete e.grp; }
  for (const c of groupsOf(dw)) if (c.parent === g) c.parent = rec.parent || null;
  dw.groups = groupsOf(dw).filter((x) => x.id !== g); return out;
}
// groups left with nothing in them (after erasing, trimming away, undo...) are dropped
export function prune(dw) {
  if (!dw.groups?.length) return;
  for (let again = true; again;) {
    again = false; const used = new Set(dw.ents.map((e) => e.grp).filter(Boolean)); for (const g of dw.groups) if (g.parent) used.add(g.parent);
    const keep = dw.groups.filter((g) => used.has(g.id)); if (keep.length !== dw.groups.length) { dw.groups = keep; again = true; }
  }
  for (const e of dw.ents) if (e.grp && !group(dw, e.grp)) delete e.grp;
}
// copies get groups of their own (copying a group makes a second group, not more of the first).
// from: the drawing the originals' groups live in (a different drawing for pasting); ctx: where the copies land;
// fromCtx: the group the originals were copied out of (their place there maps onto ctx).
export function regrouper(dw, from, ctx, fromCtx = ctx) {
  const map = new Map(); const keep = new Set(ctx ? chain(dw, ctx) : []);
  const mapG = (g) => {
    if (!g || g === fromCtx) return ctx || null; if (from === dw && keep.has(g)) return g; // the open group and those around it stay
    if (map.has(g)) return map.get(g);
    const src = group(from, g); const n = { id: gid(), name: nextName(dw), parent: null }; map.set(g, n.id);
    n.parent = src ? mapG(src.parent) : ctx || null; groupsOf(dw).push(n); return n.id;
  };
  return (e) => { const g = mapG(e.grp); const c = { ...e }; if (g) c.grp = g; else delete c.grp; return c; };
}

// ---------- sending part of a drawing ----------
// A model instance (inst.dgroup) or a sheet item (it.dgroup) can show just one group of a drawing. It stays linked:
// edits inside that group show up wherever it was sent. If the group is gone (ungrouped or erased) nothing shows,
// and the panel offers to show the whole drawing instead.
export function partOf(dw, g) {
  if (!dw || !g) return dw;
  const ids = new Set(members(dw, g).map((e) => e.id));
  return { ...dw, ents: dw.ents.filter((e) => ids.has(e.id)), part: g, partMissing: !group(dw, g) };
}
// the group that stands for these selected entities: the one group they make up already, or a new one around them
// (ctx: the group open in the editor, so a selection inside it is grouped there)
export function exactGroup(dw, ents) {
  const ids = new Set(ents.map((e) => e.id));
  return groupsOf(dw).find((g) => { const m = members(dw, g.id); return m.length === ids.size && m.every((e) => ids.has(e.id)); }) || null;
}
export function groupForSend(dw, ents, name, ctx = null) {
  const have = exactGroup(dw, ents); if (have) return have;
  const g = makeGroup(dw, ents, ctx);
  if (name) { const used = new Set(groupsOf(dw).map((x) => x.name)); let nm = name, k = 2; while (used.has(nm)) nm = `${name} (${k++})`; g.name = nm; }
  return g;
}

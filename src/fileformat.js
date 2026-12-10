// Project file format: a version number in every saved file, and a chain of upgrades so files
// saved by older versions of Plumb keep opening as the format grows (estimates, tasks, invoices…).
//
// To change the format:
//   1. bump FORMAT
//   2. add MIGRATIONS[old] = (j) => { …change j in place… } that turns a format-`old` file into `old + 1`
//   3. add a test in test/unit/fileformat.test.mjs with a small file in the old shape
// Migrations only ever move forward one step, and must work on files that are missing optional parts.

export const FORMAT = 8;

const arr = (v) => (Array.isArray(v) ? v : []);

export const MIGRATIONS = {
  // 1 → 2: the first numbered format. Older files could lack whole sections (models, drawings, sheets,
  // symbols…) depending on when they were saved; fill in the empty defaults so every later step can rely on them.
  1: (j) => {
    j.defs = arr(j.defs);
    if (!j.defs.some((d) => d.id === 'root')) j.defs.unshift({ id: 'root', kind: 'model', name: 'Model', mesh: { v: [], e: [], f: [] }, insts: [] });
    for (const d of j.defs) { d.insts = arr(d.insts); }
    j.materials = arr(j.materials); j.guides = arr(j.guides); j.dims = arr(j.dims); j.scenes = arr(j.scenes);
    j.settings = j.settings && typeof j.settings === 'object' ? j.settings : {};
    j.drawings = arr(j.drawings); j.plants = arr(j.plants); j.sections = arr(j.sections);
    j.symbols = j.symbols && typeof j.symbols === 'object' ? j.symbols : {};
    if (j.doc === undefined) j.doc = null;
    j.models = arr(j.models);
    if (!j.models.length) j.models = [{ id: 'm1', name: j.settings.name || 'Model', geo: null, thumb: null }];
    if (!j.models.some((m) => m.id === j.activeModel)) j.activeModel = j.models[0].id;
  },
  // 2 → 3: the Studio. Projects carry their work items (tasks), invoices and the timesheet invoices draw on.
  // Existing projects start with none of each.
  2: (j) => {
    j.tasks = arr(j.tasks); j.invoices = arr(j.invoices); j.timesheet = arr(j.timesheet);
  },
  // 3 → 4: groups in drawings (ent.grp, drawing.groups), parts of drawings sent to models and sheets
  // (inst.dgroup, item.dgroup), and drawing types and numbers on sheets (item.vtype, item.vnum). All optional, so
  // nothing to convert; the bump is so an older Plumb or share viewer says it's out of date instead of quietly
  // showing a part as the whole drawing.
  3: () => {},
  // 4 → 5: detail tags in drawings (ents with t: 'callout', kind 'detail', linked to a sheet item by target).
  // Nothing to convert; an older Plumb or share viewer would trip over the new object type, so they're told to update.
  4: () => {},
  // 5 → 6: section marks (callouts with kind 'section': p1, p2, side, depth). A format-5 viewer would draw them as
  // detail tags and fail, so it's told to update instead.
  5: () => {},
  // 6 → 7: elevation marks (callouts with kind 'elevation': c, arrows [{ ang, target }]). From now on a callout kind
  // a Plumb doesn't know is skipped instead of misdrawn, so later kinds won't need a bump of their own.
  6: () => {},
  // 7 → 8: splines in drawings (t: 'spline', pts, method 'fit' | 'cv', closed). An older Plumb would quietly leave
  // them out, so it's told to update.
  7: () => {},
};

export class NewerFileError extends Error {
  constructor(v) { super(`This project was saved by a newer version of Plumb (file format ${v}; this version reads up to ${FORMAT}). Update Plumb to open it.`); this.format = v; }
}

// Upgrade a parsed project file to the current format. Returns { j, from } (from = the file's original format).
// Throws for non-Plumb files and for files from a newer Plumb (opening those could silently drop their data).
export function upgradeProject(j) {
  if (!j || typeof j !== 'object' || j.app !== 'plumb') throw new Error('not a Plumb project');
  const from = Number.isInteger(j.format) && j.format > 0 ? j.format : 1;
  if (from > FORMAT) throw new NewerFileError(from);
  for (let v = from; v < FORMAT; v++) {
    const step = MIGRATIONS[v]; if (!step) throw new Error(`no upgrade from file format ${v}`);
    step(j); j.format = v + 1;
  }
  return { j, from };
}

// The Components library: plants you've added and objects you've saved (benches, boulders, pots…).
// It lives outside projects (Library/components.json in the Mac app, browser storage otherwise),
// so everything in it is available in every project. Projects keep their own copy of what they use.
import { native } from './io.js';
import { setLibraryPlants } from './drawings/plants.js';

export const library = { plants: [], items: [], plantInfo: {}, schema: null, seeded: false, seedVer: 0, loaded: false };
const FILE = 'components.json';
const listeners = new Set();
export const onLibrary = (fn) => listeners.add(fn);
const notify = () => { for (const fn of listeners) { try { fn(); } catch (e) { console.error(e); } } };

export const SEED_VER = 2;
export const OBJ_CATS = {
  furniture: 'Site furniture', planter: 'Planters & pots', stone: 'Boulders & stone', water: 'Water features',
  structure: 'Structures & shade',
  lumber: 'Lumber', sheet: 'Sheet goods', masonry: 'Masonry, block & pavers', footing: 'Footings & concrete', hardware: 'Connectors & fasteners', steel: 'Structural steel', site: 'Site construction',
  light: 'Lighting', play: 'Play & recreation', symbol: 'Plan symbols (2D)', other: 'Other',
};

// ---------- categories and card fields (the "card template") ----------
export const FIELD_TYPES = { text: 'Short text', longtext: 'Notes (multi-line)', number: 'Number', currency: 'Cost ($)', select: 'Choice list', checkbox: 'Yes / no', link: 'Web link', date: 'Date' };
const KIT_CATS = ['lumber', 'sheet', 'masonry', 'footing', 'hardware', 'steel', 'site'];
const CAT_FIELDS = (id) => (id === 'furniture' || id === 'planter' || id === 'structure' || KIT_CATS.includes(id) ? ['material'] : []);
function defaultSchema() {
  return {
    fields: [
      { id: 'cost', label: 'Cost', type: 'currency' },
      { id: 'supplier', label: 'Supplier', type: 'text' },
      { id: 'notes', label: 'Notes', type: 'longtext' },
      { id: 'material', label: 'Material', type: 'text' },
      { id: 'container', label: 'Container size', type: 'select', options: ['1 gal', '2 gal', '5 gal', '7 gal', '15 gal', '24″ box', 'B&B', 'Flat / plug'] },
    ],
    all: ['cost', 'supplier', 'notes'],
    plants: ['cost', 'container', 'supplier', 'notes'],
    cats: Object.entries(OBJ_CATS).map(([id, name]) => ({ id, name, fields: CAT_FIELDS(id) })),
  };
}
export const schema = () => library.schema || (library.schema = defaultSchema());
export const objCats = () => Object.fromEntries(schema().cats.map((c) => [c.id, c.name]));
export const catOf = (id) => schema().cats.find((c) => c.id === id) || null;
export const fieldOf = (id) => schema().fields.find((f) => f.id === id) || null;
// the fields a card shows: everything-fields first, then the category's own
export function fieldsFor(target) {
  const S = schema(); const ids = target === 'plants' ? S.plants : [...S.all, ...(catOf(target)?.fields || [])];
  return [...new Set(ids)].map(fieldOf).filter(Boolean);
}
export function addCategory(name) { const S = schema(); const c = { id: newId('k'), name, fields: [] }; const oi = S.cats.findIndex((x) => x.id === 'other'); if (oi >= 0) S.cats.splice(oi, 0, c); else S.cats.push(c); saveLibrary(); return c; }
export const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

function apply(j) {
  library.plants = Array.isArray(j?.plants) ? j.plants : [];
  library.items = Array.isArray(j?.items) ? j.items : [];
  library.plantInfo = j?.plantInfo && typeof j.plantInfo === 'object' ? j.plantInfo : {};
  library.schema = j?.schema && Array.isArray(j.schema.fields) ? j.schema : null; schema();
  library.seeded = !!j?.seeded; library.seedVer = j?.seedVer || (library.seeded ? 1 : 0);
  setLibraryPlants(library.plants);
}
export function libraryJSON() { return JSON.stringify({ app: 'plumb-library', format: 1, seeded: library.seeded, seedVer: library.seedVer, schema: schema(), plants: library.plants, plantInfo: library.plantInfo, items: library.items }); }

// synchronous best effort for the first paint, then the real file
export async function loadLibrary(seed) {
  let text = null;
  try { text = native?.readLibrary ? await native.readLibrary(FILE) : localStorage.getItem('plumb-library'); } catch (e) { text = null; }
  try { apply(text ? JSON.parse(text) : {}); } catch (e) { console.warn('Library file unreadable, starting fresh', e); apply({}); }
  // seed starter objects once per seed version: a newer version adds only its new items (and their categories)
  if (seed && library.seedVer < SEED_VER) {
    try {
      const S = schema();
      for (const id of Object.keys(OBJ_CATS)) if (!S.cats.some((c) => c.id === id)) { const at = S.cats.findIndex((c) => c.id === 'symbol' || c.id === 'other'); const c = { id, name: OBJ_CATS[id], fields: CAT_FIELDS(id) }; if (at >= 0) S.cats.splice(at, 0, c); else S.cats.push(c); }
      for (const it of seed()) if ((it.seed || 1) > library.seedVer && !library.items.some((x) => x.id === it.id)) library.items.push(it);
    } catch (e) { console.error(e); }
    library.seeded = true; library.seedVer = SEED_VER; saveLibrary(true);
  }
  library.loaded = true; notify();
}
let timer = null;
export function saveLibrary(now = false) {
  setLibraryPlants(library.plants);
  clearTimeout(timer);
  const write = () => {
    const t = libraryJSON();
    try { if (native?.writeLibrary) native.writeLibrary(FILE, t); else localStorage.setItem('plumb-library', t); } catch (e) { console.warn('Could not save the library', e); }
  };
  if (now) write(); else timer = setTimeout(write, 400);
  notify();
}

export function libItem(id) { return library.items.find((x) => x.id === id) || null; }
export function addItem(it) { library.items = library.items.filter((x) => x.id !== it.id); library.items.push(it); saveLibrary(); return it; }
export function removeItem(id) { library.items = library.items.filter((x) => x.id !== id); saveLibrary(); }
export function updateItem(id, patch) { const it = libItem(id); if (it) { Object.assign(it, patch); saveLibrary(); } return it; }
export function addLibraryPlant(pl) { library.plants = library.plants.filter((x) => x.id !== pl.id); library.plants.push(JSON.parse(JSON.stringify(pl))); saveLibrary(); }
export function removeLibraryPlant(id) { library.plants = library.plants.filter((x) => x.id !== id); saveLibrary(); }

// merge an exported library into this one (same ids are replaced)
export function importLibrary(text) {
  const j = JSON.parse(text); if (!j || (j.app && j.app !== 'plumb-library')) throw new Error('That isn’t a Plumb library file.');
  let n = 0;
  for (const p of j.plants || []) { library.plants = library.plants.filter((x) => x.id !== p.id); library.plants.push(p); n++; }
  for (const it of j.items || []) { library.items = library.items.filter((x) => x.id !== it.id); library.items.push(it); n++; }
  if (j.schema) { const S = schema(); for (const f of j.schema.fields || []) if (!fieldOf(f.id)) S.fields.push(f); for (const c of j.schema.cats || []) { const mine = catOf(c.id); if (!mine) S.cats.push(c); else mine.fields = [...new Set([...mine.fields, ...(c.fields || [])])]; } S.all = [...new Set([...S.all, ...(j.schema.all || [])])]; S.plants = [...new Set([...S.plants, ...(j.schema.plants || [])])]; }
  for (const [k, v] of Object.entries(j.plantInfo || {})) library.plantInfo[k] = { ...(library.plantInfo[k] || {}), ...v };
  saveLibrary(true); return n;
}

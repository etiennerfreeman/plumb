// Document model: definitions (root model, groups, components), instances, materials, guides, dimensions.
import * as THREE from 'three';
import { MeshData } from './mesh.js';
import { MATERIAL_PRESETS } from './textures.js';
import { FORMAT, upgradeProject } from './fileformat.js';
import { normalizeTasks } from './studio/tasks.js';
import { partOf } from './drawings/groups.js';

let uid = 1;
let gen = 1; // geometry generation counter: every change gets a fresh, never-reused number
const nid = (p) => p + (uid++).toString(36) + Math.random().toString(36).slice(2, 5);

export class Model {
  constructor() { this.reset(); }

  reset() {
    this.defs = new Map();
    this.root = this.newDef('model', 'Model');
    this.materials = new Map();
    for (const m of MATERIAL_PRESETS) this.materials.set(m.id, { ...m, preset: true });
    this.guides = [];
    this.dims = [];
    this.scenes = [];
    this.settings = { units: 'arch', precision: 16 };
    this.doc = null; // presentation sheets (created on first visit to Sheets)
    this.drawings = []; // 2D drawings (Drawings mode)
    this.symbols = {}; // drawing symbols (blocks), shared by all drawings
    this.plants = []; // custom plants added to the library
    // the Studio's work: tasks, invoices and the timesheet they draw on (see src/studio/)
    this.tasks = []; this.invoices = []; this.timesheet = [];
    this.sections = []; this.activeSection = null; // section planes
    // a project can hold several models; the active one lives in the fields above, the others are stored here
    this.models = [{ id: 'm1', name: 'Model', geo: null, thumb: null }]; this.activeModel = 'm1';
    this.undoStack = []; this.redoStack = [];
    this.version = 0;
    this.usedMaterials = new Set();
  }

  newDef(kind, name) {
    const d = { id: kind === 'model' ? 'root' : nid('d'), kind, name, mesh: new MeshData(), insts: [], version: ++gen };
    this.defs.set(d.id, d);
    return d;
  }
  def(id) { return this.defs.get(id); }
  touch(def) { def.version = ++gen; this.version++; }
  touchAll() { for (const d of this.defs.values()) d.version = ++gen; this.version++; }

  // the model definition that represents a drawing when it is placed in 3D
  drawingDef(drawId) {
    for (const d of this.defs.values()) if (d.kind === 'drawing' && d.drawing === drawId) return d;
    const dw = this.drawings.find((x) => x.id === drawId);
    const d = this.newDef('drawing', dw ? dw.name : 'Drawing'); d.drawing = drawId; return d;
  }
  // the model definition for a plant placed directly in the model (one per species, shared by its instances)
  plantDef(plantId, name) {
    for (const d of this.defs.values()) if (d.kind === 'plant' && d.plant === plantId) return d;
    const d = this.newDef('plant', name || 'Plant'); d.plant = plantId; return d;
  }
  // with an instance: only the part of the drawing it shows (read-only use; edit the drawing itself without one)
  drawingOf(def, inst) { const dw = def.kind === 'drawing' ? this.drawings.find((x) => x.id === def.drawing) : null; return dw && inst?.dgroup ? partOf(dw, inst.dgroup) : dw; }

  newInst(defId, m = new THREE.Matrix4()) { return { id: nid('i'), def: defId, m: m.clone(), name: '', hidden: false, mat: null }; }

  // walk all instances: cb(inst, parentDef, worldMatrix, path)
  walk(cb, def = this.root, world = new THREE.Matrix4(), path = []) {
    for (const inst of def.insts) {
      const w = world.clone().multiply(inst.m);
      const p = [...path, inst.id];
      if (cb(inst, def, w, p) === false) continue;
      this.walk(cb, this.def(inst.def), w, p);
    }
  }

  // resolve a path of instance ids: returns { def, world, insts }
  resolve(path) {
    let def = this.root; const world = new THREE.Matrix4(); const insts = [];
    for (const id of path) {
      const inst = def.insts.find((i) => i.id === id); if (!inst) return null;
      world.multiply(inst.m); insts.push(inst); def = this.def(inst.def);
    }
    return { def, world, insts };
  }

  instCount(defId) { let n = 0; this.walk((i) => { if (i.def === defId) n++; }); return n; }

  // deep copy an instance: groups get their own definition, components share theirs
  cloneInst(inst) {
    const c = { ...inst, id: nid('i'), m: inst.m.clone() };
    const d = this.def(inst.def);
    if (d.kind === 'group') {
      const nd = this.newDef('group', d.name);
      nd.mesh = d.mesh.clone();
      nd.insts = d.insts.map((i) => this.cloneInst(i));
      c.def = nd.id;
    }
    return c;
  }

  // remove definitions no longer used by any instance
  purge() {
    const used = new Set(['root']);
    this.walk((i) => { used.add(i.def); });
    for (const id of [...this.defs.keys()]) if (!used.has(id) && this.defs.get(id).kind === 'group') this.defs.delete(id);
  }

  // ---------- multiple models ----------
  serializeGeo() {
    const j = this.serialize(true);
    return { defs: j.defs, guides: j.guides, dims: j.dims, scenes: j.scenes, sections: j.sections, activeSection: j.activeSection };
  }
  loadGeo(j) {
    this.defs = new Map();
    for (const d of (j && j.defs) || []) this.defs.set(d.id, { id: d.id, kind: d.kind, name: d.name, drawing: d.drawing, plant: d.plant, lib: d.lib, mesh: MeshData.fromJSON(d.mesh), version: ++gen, insts: d.insts.map((i) => ({ ...i, m: new THREE.Matrix4().fromArray(i.m) })) });
    this.root = this.defs.get('root');
    if (!this.root) { this.root = this.newDef('model', 'Model'); }
    this.guides = ((j && j.guides) || []).map((g) => ({ type: g.type, p: new THREE.Vector3().fromArray(g.p), d: g.d ? new THREE.Vector3().fromArray(g.d) : null }));
    this.dims = ((j && j.dims) || []).map((d) => ({ a: new THREE.Vector3().fromArray(d.a), b: new THREE.Vector3().fromArray(d.b), off: new THREE.Vector3().fromArray(d.off) }));
    this.scenes = j && j.scenes ? JSON.parse(JSON.stringify(j.scenes)) : [];
    this.sections = j && j.sections ? JSON.parse(JSON.stringify(j.sections)) : []; this.activeSection = (j && j.activeSection) || null;
  }
  modelEntry(id = this.activeModel) { return this.models.find((m) => m.id === id); }
  // make another model the active one (the current one is stored away)
  switchModel(id) {
    if (id === this.activeModel) return false;
    const to = this.modelEntry(id); if (!to) return false;
    const from = this.modelEntry(); if (from) from.geo = this.serializeGeo();
    this.loadGeo(to.geo); to.geo = null; this.activeModel = id;
    return true;
  }
  addModel(name, geo = null) {
    const id = nid('m'); this.models.push({ id, name, geo: geo || { defs: [{ id: 'root', kind: 'model', name: 'Model', mesh: new MeshData().toJSON(), insts: [] }] }, thumb: null });
    return id;
  }
  // scenes of any model (sheets can show views of models that aren't active)
  findScene(id) {
    const a = this.scenes.find((s) => s.id === id); if (a) return { scene: a, model: this.activeModel };
    for (const m of this.models) if (m.geo) { const s = (m.geo.scenes || []).find((x) => x.id === id); if (s) return { scene: s, model: m.id }; }
    return null;
  }

  // ---------- undo ----------
  serialize(geoOnly = false) {
    return {
      app: 'plumb', format: FORMAT,
      defs: [...this.defs.values()].map((d) => ({ id: d.id, kind: d.kind, name: d.name, drawing: d.drawing, plant: d.plant, lib: d.lib, mesh: d.mesh.toJSON(), insts: d.insts.map((i) => ({ id: i.id, def: i.def, m: i.m.toArray(), name: i.name, hidden: i.hidden, mat: i.mat, dsheets: i.dsheets, fade: i.fade, castShadow: i.castShadow, receiveShadow: i.receiveShadow, dstyle: i.dstyle, plants3d: i.plants3d, dgroup: i.dgroup })) })),
      materials: [...this.materials.values()].filter((m) => !m.preset || m.edited).map((m) => ({ ...m })),
      guides: this.guides.map((g) => ({ type: g.type, p: g.p.toArray(), d: g.d ? g.d.toArray() : null })),
      dims: this.dims.map((d) => ({ a: d.a.toArray(), b: d.b.toArray(), off: d.off.toArray() })),
      scenes: this.scenes,
      settings: this.settings,
      doc: this.doc,
      drawings: this.drawings,
      symbols: this.symbols,
      plants: this.plants,
      tasks: this.tasks, invoices: this.invoices, timesheet: this.timesheet,
      sections: this.sections, activeSection: this.activeSection,
      models: geoOnly ? undefined : this.models.map((m) => ({ id: m.id, name: m.name, geo: m.geo, thumb: m.thumb || null })), activeModel: this.activeModel,
    };
  }
  // j: a parsed project file of any supported format (older ones are upgraded first; see fileformat.js)
  load(j, keepHistory = false) {
    const up = upgradeProject(j); j = up.j; this.loadedFrom = up.from;
    const undo = this.undoStack, redo = this.redoStack;
    this.defs = new Map();
    for (const d of j.defs) {
      this.defs.set(d.id, { id: d.id, kind: d.kind, name: d.name, drawing: d.drawing, plant: d.plant, lib: d.lib, mesh: MeshData.fromJSON(d.mesh), version: ++gen, insts: d.insts.map((i) => ({ ...i, m: new THREE.Matrix4().fromArray(i.m) })) });
    }
    this.root = this.defs.get('root');
    this.materials = new Map();
    for (const m of MATERIAL_PRESETS) this.materials.set(m.id, { ...m, preset: true });
    for (const m of j.materials || []) this.materials.set(m.id, { ...m });
    this.guides = (j.guides || []).map((g) => ({ type: g.type, p: new THREE.Vector3().fromArray(g.p), d: g.d ? new THREE.Vector3().fromArray(g.d) : null }));
    this.dims = (j.dims || []).map((d) => ({ a: new THREE.Vector3().fromArray(d.a), b: new THREE.Vector3().fromArray(d.b), off: new THREE.Vector3().fromArray(d.off) }));
    this.scenes = j.scenes || [];
    this.settings = { units: 'arch', precision: 16, ...(j.settings || {}) };
    this.doc = j.doc ? JSON.parse(JSON.stringify(j.doc)) : null;
    this.drawings = j.drawings ? JSON.parse(JSON.stringify(j.drawings)) : [];
    this.symbols = j.symbols ? JSON.parse(JSON.stringify(j.symbols)) : {};
    this.plants = j.plants ? JSON.parse(JSON.stringify(j.plants)) : [];
    if (!keepHistory) {
      this.tasks = normalizeTasks(JSON.parse(JSON.stringify(j.tasks || [])));
      this.invoices = JSON.parse(JSON.stringify(j.invoices || [])); this.timesheet = JSON.parse(JSON.stringify(j.timesheet || []));
    } // undo/redo keep the current tasks, invoices and timesheet: undoing a model edit never undoes a decision
    this.sections = j.sections ? JSON.parse(JSON.stringify(j.sections)) : []; this.activeSection = j.activeSection || null;
    this.models = j.models && j.models.length ? j.models.map((m) => ({ ...m, geo: m.geo ? JSON.parse(JSON.stringify(m.geo)) : null })) : [{ id: 'm1', name: (j.settings && j.settings.name) || 'Model', geo: null, thumb: null }];
    this.activeModel = j.activeModel && this.models.some((m) => m.id === j.activeModel) ? j.activeModel : this.models[0].id;
    for (const m of this.models) if (m.id === this.activeModel) m.geo = null;
    if (keepHistory) { this.undoStack = undo; this.redoStack = redo; } else { this.undoStack = []; this.redoStack = []; }
    this.version++;
  }

  checkpoint(label = '') {
    this.undoStack.push({ label, state: JSON.stringify(this.serialize()) });
    if (this.undoStack.length > 120) this.undoStack.shift();
    this.redoStack = [];
  }
  undo() {
    const s = this.undoStack.pop(); if (!s) return null;
    this.redoStack.push({ label: s.label, state: JSON.stringify(this.serialize()) });
    this.load(JSON.parse(s.state), true); return s.label;
  }
  redo() {
    const s = this.redoStack.pop(); if (!s) return null;
    this.undoStack.push({ label: s.label, state: JSON.stringify(this.serialize()) });
    this.load(JSON.parse(s.state), true); return s.label;
  }
  // drop the most recent checkpoint (an operation that turned out to change nothing)
  dropCheckpoint() { this.undoStack.pop(); }

  addMaterial(m) { const id = m.id || nid('m'); this.materials.set(id, { ...m, id }); return id; }
}

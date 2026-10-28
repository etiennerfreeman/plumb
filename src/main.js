import { UI } from './ui.js';
import { NewerFileError } from './fileformat.js';
import { App } from './app.js';
import { units } from './units.js';
import { buildSample } from './sample.js';
import { Sheets } from './sheets/editor.js';
import { Drawings } from './drawings/editor.js';
import { env } from './drawings/geom.js';
import { getPlant, plantGeometry, plantStrokes } from './drawings/plants.js';
import { loadLibrary } from './library.js';
import { starterItems } from './components.js';
import { kitItems } from './kit.js';

const ui = new UI();
const app = new App(ui);
env.plant = (id) => getPlant(app.model, id);
window.plumb = app; window.__plants = { plantGeometry, plantStrokes };

let restored = false; let recoveryBlocked = false;
const native = window.plumbNative || null;
try {
  // the Mac app keeps its working copy in a recovery file on disk (no browser storage limits)
  const rec = native ? native.readRecoverySync() : null;
  const s = rec ? rec.text : native ? null : localStorage.getItem('plumb-autosave');
  if (s) { app.model.load(JSON.parse(s)); restored = true; if (rec && rec.path) app.filePath = rec.path; }
  const nav = localStorage.getItem('plumb-nav'); if (nav) app.nav = nav;
} catch (e) { if (e instanceof NewerFileError) recoveryBlocked = true; /* else storage unavailable: start fresh */ }
if (!restored) buildSample(app);
units.format = app.model.settings.units; units.precision = app.model.settings.precision;
ui.recoveryBlocked = recoveryBlocked;
ui.init();
if (recoveryBlocked) setTimeout(() => ui.toast('Your unsaved work is from a newer version of Plumb, so it was left untouched. Update Plumb to get it back.', 8000), 1500);
app.sheets = new Sheets(app);
app.drawings = new Drawings(app);
app.reloadFromModel();
app.view.setView('iso');
ui.syncNative();
loadLibrary(() => [...starterItems(app.model), ...kitItems(app.model)]);
if (!restored) setTimeout(() => ui.toast('This is a sample backyard. File → New starts an empty model.', 5000), 600);

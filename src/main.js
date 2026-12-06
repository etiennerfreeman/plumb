import { UI } from './ui.js';
import { NewerFileError } from './fileformat.js';
import { App } from './app.js';
import { units } from './units.js';
import { buildSample } from './sample.js';
import { Sheets } from './sheets/editor.js';
import { Drawings } from './drawings/editor.js';
import { env } from './drawings/geom.js';
import { resolveTarget } from './callouts.js';
import { getPlant, plantGeometry, plantStrokes } from './drawings/plants.js';
import { loadLibrary } from './library.js';
import { starterItems } from './components.js';
import { kitItems } from './kit.js';
import { linkParams } from './share.js';
import { Sharing, bootViewer } from './shareUI.js';
import { welcome } from './onboarding.js';
import { startCrew } from './studio/crewRoomUI.js';
import { FEATURES } from './features.js';

const ui = new UI();
const app = new App(ui);
env.plant = (id) => getPlant(app.model, id);
env.callout = (id) => resolveTarget(app.model, id);
window.plumb = app; window.__plants = { plantGeometry, plantStrokes };

let restored = false; let recoveryBlocked = false;
const native = window.plumbNative || null;
// opened from a share link: a read-and-comment viewer of someone's model (nothing of this browser's own work is loaded or saved)
const shared = native ? null : linkParams();
if (shared) { app.viewer = true; restored = true; }
if (!shared && window.PLUMB_VIEWER_ONLY) { document.body.innerHTML = '<div style="font:15px system-ui;padding:48px;max-width:520px;color:#333"><h2 style="font-weight:600">Plumb viewer</h2><p>Open a share link from a Plumb designer to see their model here.</p></div>'; throw new Error('viewer page opened without a share link'); }
else try {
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
if (native?.onOpenFile) native.onOpenFile((r) => ui.openFromFinder(r));
if (shared) bootViewer(app, ui, shared);
else { app.sharing = new Sharing(app, ui); loadLibrary(() => [...starterItems(app.model), ...kitItems(app.model)]); setTimeout(() => welcome(app, ui), 700); if (FEATURES.crew) startCrew(app); /* off: nobody talks or spends while it's hidden */ }
if (!restored) setTimeout(() => ui.toast('This is a sample backyard. File → New starts an empty model.', 5000), 600);

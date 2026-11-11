// First steps: the welcome slides and tour for people opening a share link, and for Plumb itself a welcome
// window (intro video, tutorial project, or start empty) and a hands-on tour in the tutorial project.
import { Tour, slides, askName, cameraMoved } from './tour.js';

const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private window */ } } };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const svg = (body, vb = '0 0 320 160') => `<svg viewBox="${vb}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const O = '#e0702a', B = '#1d63ff', INK = 'currentColor';
// a small iso box used in the pictures
const box = (x, y, s = 1, fill = 'none') => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="${2 / s}"><path d="M0 20 40 0 80 20 40 40Z" fill="${fill === 'none' ? 'var(--raised)' : fill}"/><path d="M0 20v40l40 20V40Z" fill="var(--line)"/><path d="M80 20v40L40 80V40Z" fill="var(--bg)"/></g>`;

// ---------------- the shared-model portal ----------------
export const VIEWER_SEEN = 'plumb-viewer-onboarded';
const VIEWER_ART = [
  svg(`${box(110, 30, 1.25)}<path d="M60 120c40 26 160 26 200 0" stroke="${O}" stroke-width="3"/><path d="m252 110 8 10-12 4" stroke="${O}" stroke-width="3"/><path d="M250 22v30l8-7 6 13 5-2-6-13h11Z" fill="var(--raised)" stroke="${B}" stroke-width="2.5"/>`),
  svg(`${box(120, 36, 1.1)}<path d="M70 70a90 50 0 0 1 180 0" stroke="${O}" stroke-width="3" stroke-dasharray="2 7"/><path d="m244 60 6 10 10-6" stroke="${O}" stroke-width="3"/><g stroke="${INK}" stroke-width="2.5"><rect x="22" y="104" width="34" height="26" rx="4"/><rect x="264" y="104" width="34" height="26" rx="4"/></g><text x="39" y="122" font-size="11" text-anchor="middle" fill="${INK}" stroke="none">Top</text><text x="281" y="122" font-size="11" text-anchor="middle" fill="${INK}" stroke="none">Front</text>`),
  svg(`${box(104, 44, 1.25)}<g stroke="${B}" stroke-width="2.5"><path d="M104 132 154 157"/><path d="M98 126l14 12M148 151l14 12"/><path d="M204 132 254 107" stroke-dasharray="5 5"/></g><rect x="112" y="128" width="62" height="20" rx="4" fill="var(--raised)" stroke="${B}" stroke-width="2" transform="rotate(26 143 138)"/><text x="143" y="142" font-size="12" text-anchor="middle" fill="${B}" stroke="none" transform="rotate(26 143 138)">8′ 4″</text>`),
  svg(`${box(70, 46, 1.25)}<circle cx="140" cy="70" r="6" fill="${O}" stroke="#fff" stroke-width="2"/><path d="M140 70 210 30" stroke="${O}" stroke-width="2.5"/><rect x="200" y="12" width="104" height="38" rx="7" fill="var(--raised)" stroke="${O}" stroke-width="2.5"/><circle cx="216" cy="31" r="9" fill="${O}"/><text x="216" y="35" font-size="11" text-anchor="middle" fill="#fff">1</text><path d="M232 26h58M232 37h40" stroke="${INK}" stroke-width="2.5"/>`),
  svg(`<rect x="24" y="24" width="150" height="40" rx="12" fill="var(--raised)" stroke="${INK}" stroke-width="2.5"/><path d="M40 40h90M40 50h60" stroke="${INK}" stroke-width="2.5"/><rect x="146" y="80" width="150" height="40" rx="12" fill="${B}"/><path d="M162 96h100M162 106h70" stroke="#fff" stroke-width="2.5"/><g transform="translate(232 18)" stroke="${O}" stroke-width="2.5"><rect width="34" height="24" rx="4" fill="var(--raised)"/><path d="m34 6 14-6v24l-14-6"/></g><g transform="translate(40 96)" stroke="#16a34a" stroke-width="2.5"><rect width="34" height="24" rx="4" fill="var(--raised)"/><path d="m34 6 14-6v24l-14-6"/></g>`),
];
export function viewerSlides(title) {
  const t = esc(title || 'this model');
  return [
    { art: VIEWER_ART[0], title: 'Welcome', body: `You’ve been invited to look at <b>${t}</b>, a 3D model from a Plumb designer. Everything works right here in your browser; there’s nothing to install, and nothing you do can change the design.` },
    { art: VIEWER_ART[1], title: 'Look around', body: 'Drag to turn the model, scroll to zoom, and hold Shift while dragging to slide it. The buttons at the top jump to the standard views. When the designer is working live, their changes appear on their own.' },
    { art: VIEWER_ART[2], title: 'Measure and hide', body: 'The Tape and Dimension tools measure anything you click. Right-click a part to hide it and see what’s behind. Your measurements and hidden parts are only on your screen, and you can delete them any time.' },
    { art: VIEWER_ART[3], title: 'Comment on anything', body: 'Pick the Comment tool, click the part you mean, then click where your note should sit. A numbered note with a leader appears for everyone, and the designer is notified. You can delete your own comments.' },
    { art: VIEWER_ART[4], title: 'Chat and see each other', body: 'Chat with the designer at the bottom of the screen. Everyone here shows up as initials at the top and as a little camera in the model, so you can see where each person is looking from.' },
  ];
}
export function viewerTour(app) {
  const view = app.view; const cam = cameraMoved(view);
  return [
    { target: '#view', title: 'Turn the model', body: 'Drag anywhere on the model to turn it around. (Scroll to zoom, Shift-drag to slide.)', start: cam.start, done: cam.done, hint: 'Drag on the model now.' },
    { target: '.top [aria-label="Standard views"]', title: 'Standard views', body: 'Jump straight to the top, a side, or a 3D view. <kbd>⌘1</kbd>–<kbd>⌘6</kbd> work too. The magnifier at the bottom right fits everything back on screen.' },
    { target: '.viewer-bar', title: 'Hide and show', body: 'Click a part, then <b>Hide</b> (or right-click it) to look behind it. <b>Show all</b> brings everything back. This only changes your screen.' },
    { target: '#tools [data-tool="tape"]', title: 'Measure', body: 'The <b>Tape</b> (<kbd>T</kbd>) measures between two points; <b>Dimension</b> (<kbd>D</kbd>) leaves a dimension on the model. Right-click one of yours to delete it.' },
    { target: '#tools [data-tool="comment"]', title: 'Leave a comment', body: 'Pick <b>Comment</b> (<kbd>N</kbd>), click the part you mean, then click where the note should go. Type your note and post it.', done: () => app.toolName === 'comment', hint: 'Pick the Comment tool now (or press N).', praise: 'Good. Click a part whenever you’re ready to comment.' },
    { target: '#sec-comments', title: 'All the comments', body: 'Every comment is listed here. Click one to highlight it in the model. Yours have a <b>Delete</b> button.', start: () => { app.setTool('orbit'); const s = document.getElementById('sec-comments'); if (s) s.open = true; } },
    { target: '#chat-pill', title: 'Chat', body: 'Talk with the designer and anyone else looking. Messages stay, so you can come back to the conversation later.' },
    { target: () => (document.getElementById('peers')?.hidden ? document.querySelector('.viewer-tag') : document.getElementById('peers')), title: 'Who’s here', body: 'Everyone looking right now shows up as initials. Click someone to see the model from their camera; in the model, each person is a small camera with their name.' },
    { target: '[data-cmd="help"]', title: 'That’s it', body: 'You can replay this tour, the welcome, or change your name any time from here.' },
  ];
}
// runs when a share link opens: the name, then (the first time) the welcome slides and the tour
export async function viewerOnboarding({ app, getName, setName, title, force = false }) {
  if (!getName()) setName(await askName({ title: 'Welcome! What’s your name?', body: `So the designer and others looking at ${title ? `<b>${esc(title)}</b>` : 'this model'} know who’s here, and who wrote each comment and message.` }));
  if (ls.get(VIEWER_SEEN) && !force) return;
  ls.set(VIEWER_SEEN, '1');
  if ((await slides(viewerSlides(title))) === 'tour') new Tour(viewerTour(app), { label: 'Tour' }).start();
}
export function viewerHelp(ui, app, { title, getName, setName }) {
  ui.modal(`<h2>Help</h2><div class="help-actions">
      <button class="btn" data-a="welcome">Welcome slides</button><button class="btn" data-a="tour">Guided tour</button><button class="btn" data-a="name">Change my name (${esc(getName() || '—')})</button></div>
    <p>Drag to turn · scroll to zoom · Shift-drag to slide · <kbd>T</kbd> tape · <kbd>D</kbd> dimension · <kbd>N</kbd> comment · <kbd>⌘1</kbd>–<kbd>⌘6</kbd> views · <kbd>⇧Z</kbd> fit</p>
    <div class="row" style="justify-content:flex-end"><button class="btn primary" data-x>Done</button></div>`, (m, close) => {
    m.querySelector('[data-x]').onclick = close;
    m.querySelector('[data-a="welcome"]').onclick = async () => { close(); if ((await slides(viewerSlides(title))) === 'tour') new Tour(viewerTour(app)).start(); };
    m.querySelector('[data-a="tour"]').onclick = () => { close(); new Tour(viewerTour(app)).start(); };
    m.querySelector('[data-a="name"]').onclick = async () => { close(); setName(await askName({ title: 'Your name', value: getName() || '', button: 'Save' })); };
  });
}

// ---------------- Plumb ----------------
export const WELCOMED = 'plumb-welcomed';
export const INTRO_VIDEO = 'plumb-intro.mp4'; // next to plumb.html in the Mac app

export function plumbTour(app, ui) {
  const view = app.view; const cam = cameraMoved(view);
  const root = () => app.model.root; let base = null;
  const faces = () => root().mesh.f.size;
  const height = () => { let z = 0; for (const p of root().mesh.v.values()) z = Math.max(z, p.z); return z; };
  const inModel = () => { if (app.mode !== 'model') ui.setMode('model'); };
  return [
    { place: 'center', title: 'Welcome to the tutorial', body: 'This project has a finished backyard design to explore, and an empty model called <b>Your turn</b> where you’ll draw. Each step shows you one thing; the hands-on ones move on by themselves when you’ve done them.', start: inModel },
    { target: '.mode-seg', title: 'Three spaces, one project', body: '<b>Drawings</b> is 2D drafting with AutoCAD-style commands. <b>Models</b> is SketchUp-style 3D. <b>Sheets</b> lays out drawings for print. They share everything, so a change in one shows up in the others.' },
    { target: '#tools [data-tool="rect"]', title: 'Draw a rectangle', body: 'Pick <b>Rectangle</b> (<kbd>R</kbd>), click a corner on the ground, then the opposite corner. Or click once and type a size like <code>12\',8\'</code> and press Enter.', start: () => { inModel(); base = faces(); app.setTool('rect'); }, done: () => faces() > base, hint: 'Draw a rectangle on the ground.' },
    { target: '#tools [data-tool="pushpull"]', title: 'Pull it up into 3D', body: 'Pick <b>Push/Pull</b> (<kbd>P</kbd>), click the rectangle and move up, then click. Typing <code>8\'</code> and Enter sets an exact height.', start: () => { app.setTool('pushpull'); }, done: () => height() > 0.5, hint: 'Pull the rectangle up.' },
    { target: '#view', title: 'Look around', body: 'Drag with the middle mouse button (or pick <b>Orbit</b>, <kbd>O</kbd>) to turn the view. Scroll to zoom, Shift-drag to pan.', start: cam.start, done: cam.done, hint: 'Turn the view.' },
    { target: '#sec-materials', title: 'Paint it', body: 'Click a material, then click faces with the <b>Paint Bucket</b> (<kbd>B</kbd>). Materials have real textures, and a transparency slider for glass.', start: () => { const s = document.getElementById('sec-materials'); if (s) s.open = true; } },
    { target: '#sec-plants', title: 'Components and plants', body: 'Drop in ready-made pieces: framing, fences, furniture, and plants that grow in 3D from a 2D symbol. Each one can carry a cost, so it counts in your estimate.', start: () => { const s = document.getElementById('sec-plants'); if (s) s.open = true; } },
    { target: '[data-cmd="estimate"]', title: 'Estimates from the model', body: 'Plumb counts what you’ve drawn and placed (areas, lengths and components) and prices it, so a design turns into a quote without retyping anything.' },
    { target: '.mode-seg [data-mode="drawings"]', title: 'Drawings: 2D that becomes 3D', body: 'Open <b>Drawings</b>. Type commands like <code>LINE</code>, <code>OFFSET</code> or <code>TRIM</code>. A drawing placed in a model stands up its plants and components in 3D.', done: () => app.mode === 'drawings', hint: 'Click Drawings.' },
    { target: '.mode-seg [data-mode="sheets"]', title: 'Sheets: ready to print', body: 'Open <b>Sheets</b>. Views of your model stay linked as the design changes; add dimensions, notes and a title block, then export a PDF.', done: () => app.mode === 'sheets', hint: 'Click Sheets.' },
    { target: '[data-cmd="share"]', title: 'Share with clients', body: 'Back in Models, <b>Share</b> makes a link. Clients can look around, measure, comment and chat with you, live, without installing anything.', start: inModel },
    { target: '[data-cmd="help"]', title: 'You’re set', body: 'Shortcuts, this tour, the intro video and the welcome screen are all here under Help. Have fun designing.' },
  ];
}

// the tutorial project: the sample backyard plus an empty model to practise in
export function openTutorial(app, ui) {
  ui.loadSample?.(true);
  const m = app.model; m.settings.name = 'Plumb tutorial';
  m.addModel('Your turn'); app.switchModel(m.models.at(-1).id);
  app.filePath = null; ui.refresh(); ui.syncNative?.(); ui.autosave?.(true);
  app.view.setView('iso');
  setTimeout(() => new Tour(plumbTour(app, ui), { label: 'Tutorial' }).start(), 500);
}

export function playIntro(ui) {
  const native = !!window.plumbNative;
  ui.modal(`<h2>Plumb in two minutes</h2>
    <video class="intro-video" src="${INTRO_VIDEO}" controls autoplay playsinline></video>
    <p class="intro-miss" hidden>The intro video isn’t in this copy of Plumb${native ? '' : ' (it comes with the Mac app)'}. </p>
    <div class="row" style="justify-content:flex-end"><button class="btn primary" data-x>Close</button></div>`, (m, close) => {
    m.classList.add('wide'); m.querySelector('[data-x]').onclick = () => { m.querySelector('video')?.pause(); close(); };
    m.querySelector('video').addEventListener('error', () => { m.querySelector('video').hidden = true; m.querySelector('.intro-miss').hidden = false; });
  });
}

// the first time Plumb opens
export function welcome(app, ui, { force = false } = {}) {
  if (!force && ls.get(WELCOMED)) return;
  ls.set(WELCOMED, '1');
  ui.modal(`<div class="welcome"><svg class="welcome-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1.5v6"/><path d="M8.5 7.5h7"/><path d="M12 7.5c-2.9 0-4.6 2.2-4.6 4.8 0 3 4.6 9.7 4.6 9.7s4.6-6.7 4.6-9.7c0-2.6-1.7-4.8-4.6-4.8z"/></svg>
      <h2>Welcome to Plumb</h2><p>Draw, model, lay out sheets, price the job and share it with your client, all in one place.</p>
      <div class="welcome-cards">
        <button class="welcome-card" data-a="video"><b>Watch the intro</b><span>Two minutes: from a 2D drawing to a 3D model to printed sheets, with estimates, components, plants and sharing.</span></button>
        <button class="welcome-card" data-a="tutorial"><b>Open the tutorial project</b><span>A finished backyard to explore, and a guided, hands-on tour where you draw your first model.</span></button>
        <button class="welcome-card" data-a="empty"><b>Start empty</b><span>Go straight to a blank project.</span></button>
      </div>
      <button class="btn" data-x>Just look around</button></div>`, (m, close) => {
    m.classList.add('wide');
    m.querySelector('[data-x]').onclick = close;
    m.querySelector('[data-a="video"]').onclick = () => { close(); playIntro(ui); };
    m.querySelector('[data-a="tutorial"]').onclick = () => { close(); openTutorial(app, ui); };
    m.querySelector('[data-a="empty"]').onclick = () => { close(); app.newModel(); app.filePath = null; ui.refresh(); ui.syncNative?.(); };
  });
}

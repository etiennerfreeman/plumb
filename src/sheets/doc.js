// Sheets document: paper sizes, scales, text styles, fields, title block templates.
export const PAPER = {
  letter: { label: 'Letter  8½ × 11', w: 11, h: 8.5 },
  tabloid: { label: 'Tabloid  11 × 17', w: 17, h: 11 },
  arch12: { label: '12 × 18', w: 18, h: 12 },
  archD: { label: '24 × 36', w: 36, h: 24 },
};
// the paper a sheet prints on, for title blocks ("Print on 11 × 17"): scales are only true at this size
export const PAPER_SHORT = { letter: '8½ × 11', tabloid: '11 × 17', arch12: '12 × 18', archD: '24 × 36' };
export const paperOf = (page) => PAPER_SHORT[page?.size] || PAPER_SHORT.tabloid;
export function pageSize(page) {
  const p = PAPER[page.size] || PAPER.tabloid;
  return page.orient === 'portrait' ? { w: p.h, h: p.w } : { w: p.w, h: p.h };
}

// model inches per paper inch
export const SCALES = [
  { v: 0, label: 'Not to scale' },
  { group: 'Architectural' },
  { v: 192, label: '1/16″ = 1′-0″' }, { v: 96, label: '1/8″ = 1′-0″' }, { v: 64, label: '3/16″ = 1′-0″' }, { v: 48, label: '1/4″ = 1′-0″' },
  { v: 32, label: '3/8″ = 1′-0″' }, { v: 24, label: '1/2″ = 1′-0″' }, { v: 16, label: '3/4″ = 1′-0″' }, { v: 12, label: '1″ = 1′-0″' },
  { v: 8, label: '1 1/2″ = 1′-0″' }, { v: 4, label: '3″ = 1′-0″' }, { v: 1, label: 'Full size' },
  { group: 'Site (engineering)' },
  { v: 120, label: '1″ = 10′' }, { v: 240, label: '1″ = 20′' }, { v: 360, label: '1″ = 30′' }, { v: 480, label: '1″ = 40′' }, { v: 600, label: '1″ = 50′' }, { v: 1200, label: '1″ = 100′' },
  { group: 'Metric' },
  { v: 20, label: '1:20' }, { v: 50, label: '1:50' }, { v: 100, label: '1:100' }, { v: 200, label: '1:200' }, { v: 500, label: '1:500' },
];
export const scaleLabel = (v) => (SCALES.find((s) => s.v === v) || { label: `1:${Math.round(v)}` }).label;

export const FONTS = {
  sans: { label: 'Sans', css: '"IBM Plex Sans"', bold: true },
  serif: { label: 'Serif', css: '"Libre Baskerville"', bold: true, ascii: true },
  display: { label: 'Condensed', css: 'Oswald', bold: true },
  hand: { label: 'Hand', css: '"Architects Daughter"', bold: false, ascii: true },
};
export const FONT_STACK = (k) => `${(FONTS[k] || FONTS.sans).css}, "Helvetica Neue", Arial, sans-serif`;

export const TEXT_STYLES = {
  title: { label: 'Title', font: 'display', size: 32, bold: false, caps: true, color: '#1d1f1e' },
  heading: { label: 'Heading', font: 'sans', size: 16, bold: true, caps: false, color: '#1d1f1e' },
  body: { label: 'Body', font: 'sans', size: 10.5, bold: false, caps: false, color: '#2a2c2b' },
  note: { label: 'Note', font: 'sans', size: 8, bold: false, caps: false, color: '#5d625f' },
  label: { label: 'Small caps', font: 'sans', size: 6.5, bold: true, caps: true, color: '#7a807c' },
  hand: { label: 'Handwritten', font: 'hand', size: 14, bold: false, caps: false, color: '#2b2926' },
};

export const FIELDS = ['Project', 'Client', 'Address', 'Company', 'Designer', 'Phone', 'Email', 'Sheet title', 'Sheet number', 'Date', 'Scale', 'Paper', 'Page', 'Pages'];
export const INFO_FIELDS = [['project', 'Project'], ['client', 'Client'], ['address', 'Address'], ['company', 'Company'], ['designer', 'Designer'], ['phone', 'Phone'], ['email', 'Email'], ['date', 'Date']];

let n = 0;
export const sid = (p = 'k') => p + Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 5);

export function today() { return new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }

export function resolveFields(text, c) {
  if (!text || text.indexOf('{') < 0) return text || '';
  return text.replace(/\{([^{}]+)\}/g, (m, k) => {
    const key = k.trim().toLowerCase();
    const info = c.info || {};
    switch (key) {
      case 'project': case 'client': case 'address': case 'company': case 'designer': case 'phone': case 'email': return info[key] || '';
      case 'date': return info.date || today();
      case 'sheet title': return c.page?.name || '';
      case 'sheet number': return c.page?.number || String((c.index ?? 0) + 1); // blank: its position
      case 'scale': return c.scale || '';
      case 'paper': return paperOf(c.page);
      case 'page': return String((c.index ?? 0) + 1);
      case 'pages': return String(c.count ?? 1);
      default: return m;
    }
  });
}

// ---------- text layout (shared by screen, PNG and PDF so line breaks match) ----------
let mctx = null;
export function measure(str, font, bold, sizeIn) {
  if (!mctx) mctx = document.createElement('canvas').getContext('2d');
  mctx.font = `${bold && FONTS[font]?.bold ? 600 : 400} 100px ${FONT_STACK(font)}`;
  return (mctx.measureText(str).width / 100) * sizeIn;
}
export function textStyleOf(it) {
  const base = TEXT_STYLES[it.style] || TEXT_STYLES.body;
  return { font: it.font ?? base.font, size: it.size ?? base.size, bold: it.bold ?? base.bold, caps: it.caps ?? base.caps, color: it.color ?? base.color, align: it.align || 'left' };
}
// returns { lines: [{ text, x, y (baseline) }], w, h, ts }
export function layoutText(it, str) {
  const ts = textStyleOf(it);
  if (ts.caps) str = str.toUpperCase();
  const size = ts.size / 72; const lh = size * (ts.font === 'display' ? 1.18 : 1.3);
  const maxW = it.w && it.w > 0 ? it.w : Infinity;
  const out = [];
  for (const para of str.split('\n')) {
    if (maxW === Infinity) { out.push(para); continue; }
    const words = para.split(/(\s+)/); let line = '';
    for (const w of words) {
      const t = line + w;
      if (line.trim() && measure(t.trimEnd(), ts.font, ts.bold, size) > maxW) { out.push(line.trimEnd()); line = w.trimStart(); }
      else line = t;
    }
    out.push(line.trimEnd());
  }
  const widths = out.map((l) => measure(l, ts.font, ts.bold, size));
  const W = maxW === Infinity ? Math.max(0.05, ...widths) : maxW;
  const lines = out.map((t, i) => ({ text: t, w: widths[i], x: ts.align === 'center' ? it.x + W / 2 : ts.align === 'right' ? it.x + W : it.x, y: it.y + (lh - size) / 2 + size * 0.8 + i * lh }));
  return { lines, w: W, h: Math.max(lh, out.length * lh), ts, size, lh };
}

// ---------- title block templates ----------
// Templates are stored in a reference frame (ref.w x ref.h inches). Each item is pinned per axis:
// 'start' keeps its distance from the left/top, 'end' from the right/bottom, 'stretch' from both.
export function tplScale(tpl, W, H) { return Math.min(W, H) / Math.min(tpl.ref.w, tpl.ref.h); }

export function itemBox(it) {
  if (it.pts) { const xs = it.pts.map((p) => p.x), ys = it.pts.map((p) => p.y); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }
  return { x: it.x, y: it.y, w: it.w || 0, h: it.type === 'text' ? 0 : it.h || 0 };
}
function mapItem(it, from, to, k) {
  const c = JSON.parse(JSON.stringify(it));
  const mx = (x) => (from.w > 1e-6 ? to.x + ((x - from.x) / from.w) * to.w : to.x + (x - from.x) * k);
  const my = (y) => (from.h > 1e-6 ? to.y + ((y - from.y) / from.h) * to.h : to.y + (y - from.y) * k);
  if (c.pts) c.pts = c.pts.map((p) => ({ ...p, x: mx(p.x), y: my(p.y) }));
  else { c.x = to.x; c.y = to.y; if (c.w) c.w = to.w; if (c.h && c.type !== 'text') c.h = to.h; }
  for (const key of ['size', 'sw', 'radius']) if (c[key] != null) c[key] *= k;
  return c;
}
function axisAuto(pos, len, total) { if (len > total * 0.6) return 'stretch'; return pos + len / 2 > total / 2 ? 'end' : 'start'; }

export function tplToPage(it, tpl, W, H) {
  const s = tplScale(tpl, W, H); const R = tpl.ref; const b = itemBox(it); const to = {};
  const ax = it.pinX || it.ax || 'start', ay = it.pinY || it.ay || 'start';
  if (ax === 'end') { to.w = b.w * s; to.x = W - (R.w - b.x - b.w) * s - to.w; } else if (ax === 'stretch') { to.x = b.x * s; to.w = W - (R.w - b.x - b.w) * s - to.x; } else { to.x = b.x * s; to.w = b.w * s; }
  if (ay === 'end') { to.h = b.h * s; to.y = H - (R.h - b.y - b.h) * s - to.h; } else if (ay === 'stretch') { to.y = b.y * s; to.h = H - (R.h - b.y - b.h) * s - to.y; } else { to.y = b.y * s; to.h = b.h * s; }
  return mapItem(it, b, to, s);
}
export function pageToTpl(it, tpl, W, H) {
  const s = tplScale(tpl, W, H); const R = tpl.ref; const b = itemBox(it); const to = {};
  const ax = it.pinX || axisAuto(b.x, b.w, W), ay = it.pinY || axisAuto(b.y, b.h, H);
  if (ax === 'end') { to.w = b.w / s; to.x = R.w - (W - b.x - b.w) / s - to.w; } else if (ax === 'stretch') { to.x = b.x / s; to.w = R.w - (W - b.x - b.w) / s - to.x; } else { to.x = b.x / s; to.w = b.w / s; }
  if (ay === 'end') { to.h = b.h / s; to.y = R.h - (H - b.y - b.h) / s - to.h; } else if (ay === 'stretch') { to.y = b.y / s; to.h = R.h - (H - b.y - b.h) / s - to.y; } else { to.y = b.y / s; to.h = b.h / s; }
  const c = mapItem(it, b, to, 1 / s); c.ax = ax; c.ay = ay;
  return c;
}

// starter templates, drawn on 17 x 11 (tabloid landscape)
const T = (x, y, w, text, st, extra = {}) => ({ type: 'text', x, y, w, text, style: st, ...extra });
const L = (x1, y1, x2, y2, extra = {}) => ({ type: 'line', pts: [{ x: x1, y: y1 }, { x: x2, y: y2 }], stroke: '#2a2c2b', sw: 0.6, ...extra });
const BORDER = { type: 'rect', x: 0.375, y: 0.375, w: 16.25, h: 10.25, stroke: '#2a2c2b', sw: 0.9, fill: null, pinX: 'stretch', pinY: 'stretch' };

export const STARTERS = {
  side: {
    name: 'Side strip', ref: { w: 17, h: 11 },
    items: [
      BORDER,
      L(14, 0.375, 14, 10.625, { pinX: 'end', pinY: 'stretch' }),
      T(14.2, 0.6, 2.25, '{Company}', 'title', { size: 17, pinX: 'end', pinY: 'start' }),
      T(14.2, 1.05, 2.25, '{Designer}\n{Phone}\n{Email}', 'note', { size: 7.5, pinX: 'end', pinY: 'start' }),
      L(14, 1.85, 16.625, 1.85, { pinX: 'end', pinY: 'start' }),
      T(14.2, 2.02, 2.25, 'Project', 'label', { pinX: 'end', pinY: 'start' }),
      T(14.2, 2.2, 2.25, '{Project}', 'heading', { size: 13, pinX: 'end', pinY: 'start' }),
      T(14.2, 2.72, 2.25, '{Address}', 'body', { size: 8, pinX: 'end', pinY: 'start' }),
      T(14.2, 3.25, 2.25, 'Client', 'label', { pinX: 'end', pinY: 'start' }),
      T(14.2, 3.42, 2.25, '{Client}', 'body', { size: 9, pinX: 'end', pinY: 'start' }),
      L(14, 7.6, 16.625, 7.6, { pinX: 'end', pinY: 'end' }),
      T(14.2, 7.76, 2.25, 'Sheet', 'label', { pinX: 'end', pinY: 'end' }),
      T(14.2, 7.94, 2.25, '{Sheet title}', 'heading', { size: 13, pinX: 'end', pinY: 'end' }),
      T(14.2, 8.62, 1.1, 'Date', 'label', { pinX: 'end', pinY: 'end' }),
      T(14.2, 8.8, 1.1, '{Date}', 'body', { size: 8, pinX: 'end', pinY: 'end' }),
      T(15.4, 8.62, 1.1, 'Scale', 'label', { pinX: 'end', pinY: 'end' }),
      T(15.4, 8.8, 1.1, '{Scale}\nPrint on {Paper}', 'body', { size: 8, pinX: 'end', pinY: 'end' }),
      L(14, 9.3, 16.625, 9.3, { pinX: 'end', pinY: 'end' }),
      T(14.2, 9.36, 1.4, '{Sheet number}', 'title', { size: 34, pinX: 'end', pinY: 'end' }),
      T(15.3, 10.2, 1.15, '{Page} of {Pages}', 'note', { size: 7, align: 'right', pinX: 'end', pinY: 'end' }),
    ],
  },
  band: {
    name: 'Bottom band', ref: { w: 17, h: 11 },
    items: [
      BORDER,
      L(0.375, 9.3, 16.625, 9.3, { pinX: 'stretch', pinY: 'end' }),
      L(5.25, 9.3, 5.25, 10.625, { pinX: 'start', pinY: 'end' }),
      L(10.6, 9.3, 10.6, 10.625, { pinX: 'end', pinY: 'end' }),
      L(14.3, 9.3, 14.3, 10.625, { pinX: 'end', pinY: 'end' }),
      T(0.6, 9.45, 4.4, '{Company}', 'title', { size: 16, pinX: 'start', pinY: 'end' }),
      T(0.6, 9.86, 4.4, '{Designer}  ·  {Phone}\n{Email}', 'note', { size: 7.5, pinX: 'start', pinY: 'end' }),
      T(5.45, 9.45, 4.9, 'Project', 'label', { pinX: 'start', pinY: 'end' }),
      T(5.45, 9.62, 4.9, '{Project}', 'heading', { size: 12, pinX: 'start', pinY: 'end' }),
      T(5.45, 10.0, 4.9, '{Address}  ·  {Client}', 'note', { size: 7.5, pinX: 'start', pinY: 'end' }),
      T(10.8, 9.45, 3.3, 'Sheet', 'label', { pinX: 'end', pinY: 'end' }),
      T(10.8, 9.62, 3.3, '{Sheet title}', 'heading', { size: 12, pinX: 'end', pinY: 'end' }),
      T(10.8, 10.05, 3.3, '{Date}   ·   Scale {Scale}   ·   Print on {Paper}', 'note', { size: 7.5, pinX: 'end', pinY: 'end' }),
      T(14.5, 9.4, 1.95, '{Sheet number}', 'title', { size: 30, pinX: 'end', pinY: 'end' }),
      T(14.5, 10.22, 1.95, '{Page} of {Pages}', 'note', { size: 7, pinX: 'end', pinY: 'end' }),
    ],
  },
  corner: {
    name: 'Corner block', ref: { w: 17, h: 11 },
    items: [
      { type: 'rect', x: 11.9, y: 8.95, w: 4.75, h: 1.7, fill: '#ffffff', stroke: '#2a2c2b', sw: 0.75, pinX: 'end', pinY: 'end' },
      L(15.2, 8.95, 15.2, 10.65, { pinX: 'end', pinY: 'end' }),
      T(12.1, 9.1, 3, '{Project}', 'heading', { size: 12, pinX: 'end', pinY: 'end' }),
      T(12.1, 9.47, 3, '{Sheet title}', 'body', { size: 9, pinX: 'end', pinY: 'end' }),
      T(12.1, 9.95, 3, '{Company}  ·  {Date}', 'note', { size: 7, pinX: 'end', pinY: 'end' }),
      T(12.1, 10.2, 3, 'Scale {Scale}  ·  Print on {Paper}', 'note', { size: 7, pinX: 'end', pinY: 'end' }),
      T(15.3, 9.15, 1.2, '{Sheet number}', 'title', { size: 26, align: 'center', pinX: 'end', pinY: 'end' }),
      T(15.3, 10.2, 1.2, '{Page} of {Pages}', 'note', { size: 7, align: 'center', pinX: 'end', pinY: 'end' }),
    ],
  },
  blank: { name: 'Blank', ref: { w: 17, h: 11 }, items: [] },
};

export function instantiateTemplate(t) {
  const c = JSON.parse(JSON.stringify(t));
  c.items = c.items.map((it) => ({ ...it, id: sid('t') }));
  return c;
}

export function newDoc(model) {
  return {
    pages: [],
    template: instantiateTemplate(STARTERS.side),
    info: { project: model.settings.name || 'Untitled project', client: '', address: '', company: 'Your Company', designer: '', phone: '', email: '', date: '' },
    settings: { dpi: 200 },
  };
}
export function newPage(doc, extra = {}) {
  const last = doc.pages[doc.pages.length - 1];
  return { id: sid('p'), name: `Sheet ${doc.pages.length + 1}`, number: String(doc.pages.length + 1), size: last?.size || 'tabloid', orient: last?.orient || 'landscape', showTB: true, bg: '#ffffff', items: [], ...extra };
}

// largest free rectangle the title block leaves for content (approximate)
export function contentBox(doc, page) {
  const { w: W, h: H } = pageSize(page); const m = 0.65;
  let x0 = m, y0 = m, x1 = W - m, y1 = H - m;
  if (page.showTB !== false) for (const it of doc.template.items) {
    const p = tplToPage(it, doc.template, W, H); const b = itemBox(p);
    const ax = it.pinX || it.ax, ay = it.pinY || it.ay;
    if (it.type === 'rect' && ax === 'stretch' && ay === 'stretch') continue;
    if (ax === 'end' && ay === 'stretch') x1 = Math.min(x1, b.x - 0.3);
    else if (ay === 'end' && ax === 'stretch') y1 = Math.min(y1, b.y - 0.3);
    else if (it.type === 'rect' && ax === 'end' && ay === 'end' && b.w > 2) y1 = Math.min(y1, b.y - 0.3);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// architectural drawing types for views and drawings on sheets. None by default: plenty of Plumb work is concept or fun.
export const VTYPES = [['', 'None'], ['plan', 'Plan'], ['section', 'Section'], ['elevation', 'Elevation'], ['detail', 'Detail']];
export const vtypeName = (v) => (VTYPES.find(([k]) => k === v) || [, ''])[1];

// title blocks made before the paper size was shown get it next to their scale, once (doc.paperNoted), so a
// title block someone has since edited to leave it out isn't changed again
export function notePaper(doc) {
  if (!doc?.template || doc.paperNoted) return false; doc.paperNoted = true;
  const items = doc.template.items || []; if (items.some((it) => /\{paper\}/i.test(it.text || ''))) return false;
  const t = items.find((it) => it.type === 'text' && /\{scale\}/i.test(it.text || '')); if (!t) return false;
  t.text = t.text.trim().toLowerCase() === '{scale}' ? `${t.text}\nPrint on {Paper}` : `${t.text}  ·  Print on {Paper}`; return true;
}

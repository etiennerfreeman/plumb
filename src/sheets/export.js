// PDF and PNG export of sheets. Views are rendered fresh at print resolution.
import { pageSize, FONTS } from './doc.js';
import { PdfPainter, CanvasPainter, loadImage, imageEl } from './paint.js';
import { renderParams, viewModel } from './views.js';
import { FONT_DATA } from '../sheets-fonts.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
const MAX_VIEW_PX = 36e6;

function viewDpi(it, dpi) { let d = dpi; while (it.w * it.h * d * d > MAX_VIEW_PX && d > 72) d *= 0.9; return d; }

function renderView(ed, it, dpi) {
  const p = renderParams(ed.app, it, viewDpi(it, dpi));
  return { canvas: ed.app.withModel(viewModel(ed.app, it), () => ed.app.view.renderOffscreen(p)), opaque: !p.bg || p.bg === 'white' };
}

async function fontsReady() { try { await document.fonts.ready; } catch (e) { /* ignore */ } }

export async function exportPDF(ed) {
  const J = window.jspdf?.jsPDF;
  if (!J) throw new Error('the PDF library didn’t load. Check your connection and reload the page.');
  await fontsReady();
  const doc = ed.doc; const dpi = doc.settings.dpi || 200; let pdf = null;
  for (let i = 0; i < doc.pages.length; i++) {
    const page = doc.pages[i]; const { w, h } = pageSize(page); const orient = w > h ? 'l' : 'p';
    if (!pdf) {
      pdf = new J({ unit: 'in', format: [w, h], orientation: orient, compress: true });
      for (const [k, b64] of Object.entries(FONT_DATA)) {
        const [fam, wt] = k.split('-'); pdf.addFileToVFS(`${k}.ttf`, b64); pdf.addFont(`${k}.ttf`, fam, wt === '700' ? 'bold' : 'normal');
        if (!FONTS[fam]?.bold || !FONT_DATA[`${fam}-700`]) pdf.addFont(`${k}.ttf`, fam, 'bold');
      }
      pdf.setProperties({ title: `${doc.info.project || ed.ui.docName()} — sheets`, creator: 'Plumb' });
    } else pdf.addPage([w, h], orient);
    const views = page.items.filter((it) => it.type === 'view');
    const srcs = new Map();
    for (let v = 0; v < views.length; v++) {
      ed.ui.toast(`Rendering sheet ${i + 1} of ${doc.pages.length}, view ${v + 1} of ${views.length}…`, 1500);
      await tick();
      const r = renderView(ed, views[v], dpi);
      const data = r.opaque ? r.canvas.toDataURL('image/jpeg', 0.9) : r.canvas.toDataURL('image/png');
      srcs.set(views[v].id, { data, fmt: r.opaque ? 'JPEG' : 'PNG', alias: `view-${views[v].id}` });
    }
    const P = new PdfPainter(pdf);
    const C = ed.ctx(page, i, { viewSrc: (it) => srcs.get(it.id) || null, placeholders: false, drawPpi: dpi });
    ed.paintPage(P, page, i, C);
    await tick();
  }
  ed.ui.toast('Writing PDF…', 1200); await tick();
  return pdf.output('blob');
}

export async function exportPagePNG(ed, idx) {
  await fontsReady();
  const doc = ed.doc; const page = doc.pages[idx]; const { w, h } = pageSize(page);
  let ppi = doc.settings.dpi || 200; while (w * h * ppi * ppi > 60e6 && ppi > 72) ppi *= 0.9;
  ppi = Math.floor(ppi);
  const c = document.createElement('canvas'); c.width = Math.round(w * ppi); c.height = Math.round(h * ppi);
  const g = c.getContext('2d');
  const srcs = new Map();
  const views = page.items.filter((it) => it.type === 'view');
  for (let v = 0; v < views.length; v++) {
    ed.ui.toast(`Rendering view ${v + 1} of ${views.length}…`, 1500); await tick();
    srcs.set(views[v].id, { el: renderView(ed, views[v], ppi).canvas });
  }
  const imgs = [...page.items, ...doc.template.items].filter((it) => it.type === 'image' && it.src);
  await Promise.all(imgs.map((it) => loadImage(it.src)));
  for (const m of ed.model.materials.values()) if (m.img) await loadImage(m.img);
  const P = new CanvasPainter(g, ppi);
  const C = ed.ctx(page, idx, { viewSrc: (it) => srcs.get(it.id) || null, placeholders: false, drawPpi: ppi });
  ed.paintPage(P, page, idx, C);
  return new Promise((res) => c.toBlob(res, 'image/png'));
}
export { imageEl };

// The Site Analyst (Survey Room). First job: a site brief — a short read of the site from what the project
// already holds (location, true north, hardiness zone, sun, drawings and their layers, notes, plants, models),
// plus the gaps that need filling before design starts. It reaches no client and moves no money, so it is
// not gated; it still goes on Etienne's desk so he sees it.
import { createTask, moveTask, writeDraft, ETIENNE, TaskError } from './tasks.js';
import { runJob, crewTransport, crewPrefs } from './crew.js';
import { solarPosition, tzOffset } from '../site.js';

export const ROLE = 'site-analyst';

const r1 = (n) => Math.round(n * 10) / 10;
const pointsOf = (e) => [e.p, e.a, e.b, e.c, ...(Array.isArray(e.pts) ? e.pts : [])].filter((p) => p && isFinite(p.x) && isFinite(p.y));

// what the project knows about its site, as plain data for the prompt (no images, no geometry dumps)
export function siteContext(model, o = {}) {
  const plantName = o.plantName || ((id) => id);
  const s = model.settings?.site || null;
  const site = s ? { place: s.name || null, lat: s.lat ?? null, lon: s.lon ?? null, zip: s.zip || null, hardinessZone: s.zone || null, trueNorthDegrees: s.north || 0 } : null;
  let sun = null;
  if (s && isFinite(s.lat) && isFinite(s.lon)) {
    const y = new Date().getFullYear(); const at = (m, d, h) => { const p = solarPosition(s.lat, s.lon, y, m, d, h, tzOffset(s, y, m, d)); return { azimuth: Math.round(p.az), elevation: Math.round(p.el) }; };
    sun = { juneSolsticeNoon: at(5, 21, 13), decemberSolsticeNoon: at(11, 21, 12), equinoxMorning9: at(2, 20, 9), equinoxAfternoon3: at(2, 20, 15) };
  }
  const drawings = (model.drawings || []).map((d) => {
    const layerName = new Map((d.sheets || []).map((sh) => [sh.id, sh.name]));
    const layers = {}; const kinds = {}; const texts = []; const plants = {}; const images = [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const e of d.ents || []) {
      const ln = layerName.get(e.sheet) || 'Unassigned'; layers[ln] = (layers[ln] || 0) + 1; kinds[e.t] = (kinds[e.t] || 0) + 1;
      if (e.t === 'text' && e.text && texts.length < 80) texts.push(String(e.text).slice(0, 160));
      if (e.t === 'plant') { const n = plantName(e.plant); plants[n] = (plants[n] || 0) + 1; }
      if (e.t === 'image') images.push({ layer: ln, widthFt: r1((e.w || 0) / 12), heightFt: r1((e.h || 0) / 12) });
      for (const p of pointsOf(e)) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    }
    return {
      name: d.name, entities: (d.ents || []).length, byKind: kinds, layers,
      extentFt: isFinite(x0) ? { width: r1((x1 - x0) / 12), height: r1((y1 - y0) / 12) } : null,
      notes: texts, plants: Object.entries(plants).map(([name, count]) => ({ name, count })), images,
    };
  });
  const models = (model.models || []).map((e) => {
    const out = { name: e.name, active: e.id === model.activeModel };
    if (out.active && model.root) out.groups = model.root.insts.map((i) => i.name || model.def(i.def)?.name).filter(Boolean).slice(0, 60);
    return out;
  });
  return { project: model.settings?.name || 'Untitled', units: model.settings?.units || 'arch', site, sun, drawings, models };
}

export const SYSTEM = `You are the Site Analyst in a small landscape design studio run by Etienne, a landscape designer in Oregon's Willamette Valley. You work inside Plumb, the studio's design software.
Your job now: write a site brief for one project from the project data you are given. The brief is read by Etienne before design starts.
- Use only the data given. Never invent dimensions, setbacks, soil, utilities or anything else that isn't in it. If something important is missing, list it as a gap.
- Be concrete and short: a few headed sections in plain language (Location and climate, Sun and orientation, What's drawn so far, Existing plants and features), then gaps and questions.
- Sun: interpret the given sun positions for this site (azimuth in degrees from true north, elevation above the horizon), and use true north if it is set.
- An image in a drawing is often a scanned survey; you can't see images yet, so say so if one is there.
- Hand in the brief with the submit_site_brief tool, once. Do not write the brief as a plain message.`;

export const TOOLS = [{
  name: 'submit_site_brief',
  description: 'Hand the finished site brief to Etienne. Call this exactly once, when the brief is done.',
  input_schema: {
    type: 'object',
    properties: {
      brief: { type: 'string', description: 'The site brief in plain Markdown: short ## headings, short paragraphs and bullet lists. No tables.' },
      gaps: { type: 'array', items: { type: 'string' }, description: 'Information that is missing and needed before design (one line each).' },
      questions: { type: 'array', items: { type: 'string' }, description: 'Questions for Etienne (one line each).' },
    },
    required: ['brief', 'gaps'],
  },
}];

// make the site-brief task (it starts in drafting, with the Site Analyst)
export function newSiteBriefTask(model, o = {}) {
  const firstDrawing = (model.drawings || [])[0];
  return createTask({
    title: `${model.settings?.name || 'Project'} · site brief`, room: 'survey', assignee: ROLE, kind: 'site-brief', by: ETIENNE,
    note: 'Read the site from what’s in the project and list what’s missing before design starts.',
    link: firstDrawing ? { type: 'drawing', id: firstDrawing.id, label: firstDrawing.name } : null, now: o.now,
  });
}

// the prompt for one run; on a re-run after Revise it carries the last brief and Etienne's notes
export function briefPrompt(model, task, o = {}) {
  const parts = [`Project data (JSON):\n${JSON.stringify(siteContext(model, o), null, 1)}`];
  const asks = task.log.filter((e) => e.action === 'status' && e.to === 'revise' && e.note).map((e) => e.note);
  const notes = (task.thread || []).filter((n) => n.by === ETIENNE).map((n) => n.text);
  if (task.draft?.text && (asks.length || notes.length)) {
    parts.push(`Your previous brief:\n${task.draft.text}`);
    if (asks.length) parts.push(`Etienne sent it back. What he asked for:\n${asks.map((a) => `- ${a}`).join('\n')}`);
    if (notes.length) parts.push(`Etienne's notes on this task:\n${notes.map((a) => `- ${a}`).join('\n')}`);
    parts.push('Write a new brief that answers his requests, then hand it in.');
  } else parts.push('Write the site brief and hand it in.');
  return parts.join('\n\n');
}

// run the Site Analyst on a site-brief task (new, or sent back with Revise)
export async function runSiteBrief(model, task, o = {}) {
  if (task.assignee !== ROLE) throw new TaskError('This task isn’t the Site Analyst’s.');
  if (task.status === 'revise') moveTask(task, 'drafting', ROLE, { now: o.now });
  if (task.status !== 'drafting') throw new TaskError('The Site Analyst can only work on a task that is with the crew.');
  const prefs = o.prefs || crewPrefs();
  const handlers = {
    submit_site_brief: (input) => {
      const text = String(input.brief || '').trim(); if (!text) throw new TaskError('The brief is empty.');
      const list = (a) => (Array.isArray(a) ? a.map((x) => String(x).trim()).filter(Boolean).slice(0, 20) : []);
      writeDraft(task, ROLE, { type: 'site-brief', text, gaps: list(input.gaps), questions: list(input.questions) }, { now: o.now });
      moveTask(task, 'waiting-for-etienne', ROLE, { now: o.now });
      return { result: 'Handed in. It’s on Etienne’s desk.', finish: true };
    },
  };
  return runJob({
    task, role: ROLE, model: prefs.model, cap: prefs.cap, transport: o.transport || crewTransport(),
    system: SYSTEM, content: briefPrompt(model, task, o), tools: TOOLS, handlers, maxTurns: 4, maxTokens: 4096, now: o.now,
  });
}

// The Studio's workflow: plain work items stored on the project. No UI and no floor here —
// the desk card, and later the office floor and the AI crew, all read and change tasks only
// through these functions, so the rules below hold whoever is acting.
//
// A task moves: drafting → waiting-for-etienne → approved | revise → done
//   - only Etienne can move a task out of waiting-for-etienne
//   - a gated task (anything that reaches a client or involves money) can never skip
//     waiting-for-etienne: it can only be approved by Etienne from there, and only finished once approved
//   - revise sends the work back to the crew (drafting), who resubmit it for approval

export const ETIENNE = 'etienne';

export const ROOMS = {
  survey: { name: 'Survey Room', from: 'the Survey Room' },
  design: { name: 'Design Studio', from: 'the Design Studio' },
  'front-desk': { name: 'Front Desk', from: 'the Front Desk' },
  books: { name: 'Books', from: 'Books' },
};

export const CREW = {
  'site-analyst': { name: 'Site Analyst', room: 'survey' },
  designer: { name: 'Designer', room: 'design' },
  'client-liaison': { name: 'Client Liaison', room: 'front-desk' },
  bookkeeper: { name: 'Bookkeeper', room: 'books' },
};

export const STATUSES = ['drafting', 'waiting-for-etienne', 'approved', 'revise', 'done'];
export const LINK_TYPES = ['model', 'sheet', 'drawing', 'invoice'];
// kinds of work that always wait for Etienne: they reach a client or move money
export const GATED_KINDS = ['concept-send', 'presentation', 'pricing', 'invoice'];

const NEXT = {
  drafting: ['waiting-for-etienne', 'done'],
  'waiting-for-etienne': ['approved', 'revise'],
  approved: ['done'],
  revise: ['drafting', 'waiting-for-etienne'],
  done: [],
};

export class TaskError extends Error {}

const iso = (now) => new Date(now ?? Date.now()).toISOString();
const isActor = (by) => by === ETIENNE || Object.hasOwn(CREW, by);
export const actorName = (by) => (by === ETIENNE ? 'Etienne' : CREW[by]?.name || by);

// gated if marked so, if its kind is one that reaches a client or moves money, or if it is about an invoice
export function isGated(t) {
  return !!(t.gated || GATED_KINDS.includes(t.kind) || t.link?.type === 'invoice');
}

let seq = 0;
const newId = () => `t${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// make a task (it starts in drafting). o: { title, room, assignee, kind?, gated?, link?, note?, by?, now?, id? }
export function createTask(o) {
  if (!o || !String(o.title || '').trim()) throw new TaskError('A task needs a title.');
  if (!ROOMS[o.room]) throw new TaskError(`Unknown room “${o.room}”.`);
  const assignee = o.assignee || ETIENNE;
  if (!isActor(assignee)) throw new TaskError(`Unknown assignee “${assignee}”.`);
  const by = o.by || assignee;
  if (!isActor(by)) throw new TaskError(`Unknown actor “${by}”.`);
  if (o.link && !LINK_TYPES.includes(o.link.type)) throw new TaskError(`A task can link to a model, sheet, drawing or invoice, not “${o.link.type}”.`);
  const at = iso(o.now);
  const t = {
    id: o.id || newId(), title: String(o.title).trim(), room: o.room, assignee, kind: o.kind || 'work',
    gated: false, status: 'drafting', note: o.note || '', link: o.link ? { ...o.link } : null,
    created: at, updated: at, log: [{ at, by, action: 'created' }], thread: [],
  };
  t.gated = isGated({ ...t, gated: !!o.gated });
  return t;
}

// can `by` move task t to status `to`? Returns null if so, or the reason not.
export function whyNot(t, to, by) {
  if (!isActor(by)) return `Unknown actor “${by}”.`;
  if (!STATUSES.includes(to)) return `Unknown status “${to}”.`;
  if (!STATUSES.includes(t.status)) return `The task is in an unknown state (“${t.status}”).`;
  if (!NEXT[t.status].includes(to)) return `A task can’t go from ${t.status} to ${to}.`;
  if (t.status === 'waiting-for-etienne' && by !== ETIENNE) return 'Only Etienne can move a task out of waiting-for-etienne.';
  if (to === 'done' && t.status === 'drafting' && isGated(t)) return 'This task reaches a client or involves money, so it has to wait for Etienne’s approval first.';
  if (to === 'done' && isGated(t) && !wasApprovedByEtienne(t)) return 'This task has no approval from Etienne on record.';
  return null;
}

function wasApprovedByEtienne(t) {
  // the most recent approval must come after the most recent time it was sent back or reopened
  for (let i = t.log.length - 1; i >= 0; i--) {
    const e = t.log[i];
    if (e.action === 'status' && e.to === 'approved') return e.by === ETIENNE && e.from === 'waiting-for-etienne';
    if (e.action === 'status' && (e.to === 'revise' || e.to === 'drafting')) return false;
  }
  return false;
}

// move task t to `to` (changes t in place and logs it). Throws TaskError if not allowed.
export function moveTask(t, to, by, o = {}) {
  const no = whyNot(t, to, by); if (no) throw new TaskError(no);
  const at = iso(o.now); const from = t.status;
  t.status = to; t.updated = at;
  if (to === 'waiting-for-etienne') t.readyAt = at;
  const entry = { at, by, action: 'status', from, to };
  if (o.note) entry.note = String(o.note);
  t.log.push(entry);
  return t;
}

// Etienne's three desk-card actions
export const approve = (t, o = {}) => moveTask(t, 'approved', ETIENNE, o);
export function revise(t, note, o = {}) {
  if (!String(note || '').trim()) throw new TaskError('Say what to change.');
  return moveTask(t, 'revise', ETIENNE, { ...o, note: String(note).trim() });
}
// "Talk it through": a note thread on the task (a real chat with a crew member comes later)
export function addNote(t, by, text, o = {}) {
  if (!isActor(by)) throw new TaskError(`Unknown actor “${by}”.`);
  const s = String(text || '').trim(); if (!s) throw new TaskError('The note is empty.');
  const at = iso(o.now);
  t.thread = Array.isArray(t.thread) ? t.thread : [];
  t.thread.push({ at, by, text: s });
  t.log.push({ at, by, action: 'note' });
  t.updated = at;
  return t;
}

// gating can be added at any time, but never removed from work that reaches a client or moves money
export function setGated(t, on, by, o = {}) {
  if (!isActor(by)) throw new TaskError(`Unknown actor “${by}”.`);
  if (!on && (GATED_KINDS.includes(t.kind) || t.link?.type === 'invoice')) throw new TaskError('This task reaches a client or involves money, so it always waits for approval.');
  if (!on && by !== ETIENNE) throw new TaskError('Only Etienne can remove the approval gate.');
  if (!!t.gated === !!on) return t;
  if (!on && t.status === 'waiting-for-etienne') throw new TaskError('Decide on this task first.');
  const at = iso(o.now); t.gated = !!on; t.updated = at;
  t.log.push({ at, by, action: on ? 'gated' : 'ungated' });
  return t;
}

// what's on Etienne's desk: tasks waiting for him, newest first
export function waitingForEtienne(tasks) {
  return (tasks || []).filter((t) => t.status === 'waiting-for-etienne')
    .sort((a, b) => String(b.readyAt || b.updated).localeCompare(String(a.readyAt || a.updated)));
}

// "From the Design Studio · ready 1:40 PM"
export function fromLine(t, locale) {
  const r = ROOMS[t.room]; const at = new Date(t.readyAt || t.updated);
  const time = at.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  const today = new Date().toDateString() === at.toDateString();
  const when = today ? time : `${at.toLocaleDateString(locale, { month: 'short', day: 'numeric' })}, ${time}`;
  return `From ${r ? r.from : 'the Studio'} · ready ${when}`;
}

// The crew switch only says whether crew members may work. It never touches task data:
// tasks, drafts and approvals stay on the project and the desk card keeps showing them.
export const crewOn = (settings) => settings?.crew !== false;
export function setCrew(settings, on) { settings.crew = !!on; return settings; }

// tasks read from a file: keep anything well formed, repair missing lists so later code can rely on them
export function normalizeTasks(list) {
  return (Array.isArray(list) ? list : []).filter((t) => t && typeof t === 'object' && t.id).map((t) => ({
    ...t, log: Array.isArray(t.log) ? t.log : [], thread: Array.isArray(t.thread) ? t.thread : [],
    link: t.link || null, gated: isGated(t),
  }));
}

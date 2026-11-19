// Dev-only: put sample work on a project's desk so the desk card can be tried with no AI connected.
// Adds one concept approval (from the Design Studio) and one hourly invoice (from Books), both
// waiting for Etienne, plus the timesheet entries the invoice's hours come from.
import { createTask, moveTask } from './tasks.js';

const uid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function addSampleTasks(model, o = {}) {
  const now = o.now ?? Date.now();
  const mid = model.activeModel; const mname = model.modelEntry?.(mid)?.name || 'Model';
  const proj = model.settings?.name || 'Oak St';

  // the hours on the invoice come from these timesheet entries
  const day = (d) => new Date(now - d * 86400000).toISOString().slice(0, 10);
  const entries = [
    { id: uid('ts'), date: day(6), hours: 2.5, who: 'etienne', note: 'Base plan and site photos' },
    { id: uid('ts'), date: day(4), hours: 3, who: 'etienne', note: 'Concepts A and B' },
    { id: uid('ts'), date: day(1), hours: 1, who: 'etienne', note: 'Redlines on concept B' },
    { id: uid('ts'), date: day(5), hours: 1.5, who: 'etienne', note: 'Site visit and measurements' },
  ];
  model.timesheet = [...(model.timesheet || []), ...entries];

  const inv = {
    id: uid('inv'), number: `INV-${String((model.invoices || []).length + 1).padStart(3, '0')}`, client: o.client || 'Sample client',
    created: new Date(now).toISOString(), billing: 'hourly',
    lines: [
      { id: uid('l'), label: 'Design time', qty: 6.5, unit: 'h', rate: 95, source: { type: 'timesheet', entries: entries.slice(0, 3).map((e) => e.id) } },
      { id: uid('l'), label: 'Site visit', qty: 1.5, unit: 'h', rate: 95, source: { type: 'timesheet', entries: [entries[3].id] } },
      { id: uid('l'), label: 'Flagstone patio', qty: 400, unit: 'sq ft', rate: 6.25, source: { type: 'model', model: mid, name: 'Flagstone patio' } },
    ],
  };
  model.invoices = [...(model.invoices || []), inv];

  const c = createTask({
    title: `${proj} · concept B`, room: 'design', assignee: 'designer', kind: 'concept-send',
    note: 'Meadow planting with a terrace under the existing oak, using plants the nursery carries. Ready to send to the client.',
    link: { type: 'model', id: mid, label: mname }, now: now - 40 * 60000,
  });
  moveTask(c, 'waiting-for-etienne', 'designer', { now: now - 20 * 60000 });

  const b = createTask({
    title: `${proj} · invoice ${inv.number}`, room: 'books', assignee: 'bookkeeper', kind: 'invoice',
    note: 'Hourly: design time and the site visit from the timesheet, plus flagstone at cost from the model.',
    link: { type: 'invoice', id: inv.id, label: inv.number }, now: now - 15 * 60000,
  });
  moveTask(b, 'waiting-for-etienne', 'bookkeeper', { now: now - 5 * 60000 });

  model.tasks = [...(model.tasks || []), c, b];
  return [c, b];
}

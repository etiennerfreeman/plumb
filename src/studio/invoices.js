// Invoices stored on the project. Every line says where it came from, so an invoice can always be
// traced back: quantities to the model ("Flagstone patio, 400 sq ft → Models") and hours to the
// timesheet ("Design time, 6.5 h → timesheet"). Hourly billing only for now; deposits and progress
// payments come later (phase 4).
//
// invoice: { id, number, client, created, lines: [line] }
// line:    { id, label, qty, unit, rate, source }
// source:  { type: 'model', model, name }        → a model (and the group/component of that name in it)
//          { type: 'drawing' | 'sheet', id }      → a drawing or a sheet
//          { type: 'timesheet', entries: [ids] }  → time entries on the project's timesheet
// timesheet entry: { id, date, hours, who, note }

export const SOURCE_SPACE = { model: 'Models', drawing: 'Drawings', sheet: 'Sheets', timesheet: 'timesheet' };

export const lineAmount = (l) => Math.round((Number(l.qty) || 0) * (Number(l.rate) || 0) * 100) / 100;
export const invoiceTotal = (inv) => Math.round((inv?.lines || []).reduce((s, l) => s + lineAmount(l), 0) * 100) / 100;
export const money = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qtyText = (q) => (Number.isInteger(q) ? String(q) : String(Math.round(q * 100) / 100));

// "Flagstone patio, 400 sq ft → Models"
export function traceLine(l) {
  const q = `${qtyText(Number(l.qty) || 0)} ${l.unit || ''}`.trim();
  return `${l.label}, ${q} → ${SOURCE_SPACE[l.source?.type] || 'unknown source'}`;
}

// hours a timesheet-sourced line points to (so the line and the timesheet can't quietly disagree)
export function sourcedHours(l, timesheet) {
  if (l.source?.type !== 'timesheet') return null;
  const ids = new Set(l.source.entries || []);
  return Math.round((timesheet || []).filter((e) => ids.has(e.id)).reduce((s, e) => s + (Number(e.hours) || 0), 0) * 100) / 100;
}

export const findInvoice = (model, id) => (model.invoices || []).find((i) => i.id === id) || null;

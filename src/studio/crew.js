// Runs one crew job against Claude. A job is a conversation with tool use: the crew member can only act
// through the handlers it is given, and those only go through ./tasks.js, so the same rules apply as at the
// desk (no approving, nothing leaves waiting-for-etienne, gated work always waits).
// Every API call's usage is recorded on the task as a cost (never billable), and the job pauses once it
// reaches the spending cap.
import { recordCost, logRun, addNote, actorName, TaskError } from './tasks.js';
import { costOf, MODELS, DEFAULT_MODEL, DEFAULT_CAP, usd as fmtUsd } from './pricing.js';
import { native } from '../io.js';

export class CrewError extends Error {}

// how the page reaches Claude: the Mac app's bridge (the key stays on the Mac side), or a stand-in for tests
export function crewTransport() {
  if (native?.crew?.request) return (body) => native.crew.request(body);
  if (typeof window !== 'undefined' && window.__plumbCrewTransport) return window.__plumbCrewTransport;
  return null;
}
export async function crewKeyStatus() {
  if (native?.crew?.status) { try { return await native.crew.status(); } catch (e) { return { set: false, encryption: false }; } }
  if (typeof window !== 'undefined' && window.__plumbCrewTransport) return { set: true, encryption: true, test: true };
  return null; // no crew here (the web version)
}

// crew preferences for this Mac (model, cap per job)
const PREF = 'plumb-crew';
export function crewPrefs() {
  let p = {}; try { p = JSON.parse(localStorage.getItem(PREF) || '{}'); } catch (e) { /* none */ }
  return { model: MODELS[p.model] ? p.model : DEFAULT_MODEL, cap: Number(p.cap) > 0 ? Number(p.cap) : DEFAULT_CAP };
}
export function setCrewPrefs(p) { const cur = crewPrefs(); try { localStorage.setItem(PREF, JSON.stringify({ ...cur, ...p })); } catch (e) { /* storage blocked */ } }

// o: { task, role, model, cap, transport, system, content, tools, handlers, maxTurns, maxTokens, now }
// handlers[name](input) → string | { result, finish } ; throw TaskError/CrewError for a refusal the model should see
// returns { outcome: 'finished' | 'paused' | 'failed' | 'stopped', usd, turns, error? }
export async function runJob(o) {
  const { task, role, transport, handlers = {} } = o;
  const model = o.model || DEFAULT_MODEL; const cap = o.cap ?? DEFAULT_CAP; const maxTurns = o.maxTurns ?? 8;
  if (!transport) throw new CrewError('The crew works in the Plumb Mac app.');
  const messages = [{ role: 'user', content: o.content }];
  let spent = 0, turns = 0;
  const end = (outcome, note, error) => { logRun(task, role, { usd: spent, outcome, note }, { now: o.now }); return { outcome, usd: spent, turns, error }; };

  while (turns < maxTurns) {
    if (spent >= cap) {
      addNote(task, role, `I stopped at the ${fmtUsd(cap)} spending cap for one job. Run me again if you want me to keep going.`, { now: o.now });
      return end('paused', `Stopped at the ${fmtUsd(cap)} cap`);
    }
    turns++;
    const res = await transport({ model, max_tokens: o.maxTokens || 4096, system: o.system, tools: o.tools, messages });
    if (!res || !res.ok) {
      const msg = res?.error || 'No answer from Claude.';
      addNote(task, role, `I couldn’t finish: ${msg}`, { now: o.now });
      return end('failed', msg, msg);
    }
    const body = res.body || {};
    const c = costOf(model, body.usage);
    if (c) { recordCost(task, role, c, { now: o.now }); spent += c.usd; }
    const content = Array.isArray(body.content) ? body.content : [];
    messages.push({ role: 'assistant', content });
    const uses = content.filter((b) => b.type === 'tool_use');
    if (!uses.length) return end('stopped', 'Finished without handing anything in');
    const results = []; let finish = false;
    for (const u of uses) {
      const h = handlers[u.name];
      try {
        if (!h) throw new CrewError(`There is no tool called ${u.name}.`);
        const r = await h(u.input || {});
        const text = typeof r === 'string' ? r : r?.result || 'Done.';
        if (r && r.finish) finish = true;
        results.push({ type: 'tool_result', tool_use_id: u.id, content: text });
      } catch (err) {
        if (!(err instanceof TaskError || err instanceof CrewError)) throw err;
        results.push({ type: 'tool_result', tool_use_id: u.id, content: err.message, is_error: true });
      }
    }
    if (finish) return end('finished');
    messages.push({ role: 'user', content: results });
  }
  addNote(task, role, `I ran out of steps (${maxTurns}) before finishing.`, { now: o.now });
  return end('stopped', `Ran out of steps (${maxTurns})`);
}

export const roleName = actorName;

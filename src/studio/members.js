// The company's members, as data (charter: "company and member data is stored as data"). The Founder is
// human; the crew are AI members running on the Founder's Claude API key. `doc` names the handover in
// docs/company/crew/ (or Studio/company/) the member is briefed with.
export const FOUNDER = { id: 'founder', name: 'Etienne', short: 'Etienne', title: 'Founder', kind: 'human' };
export const MEMBERS = [
  { id: 'coo', name: 'COO', short: 'COO', title: 'Chief Operating Officer', mark: 'COO', doc: 'coo', aliases: ['coo', 'operations'] },
  { id: 'cdo', name: 'CDO', short: 'CDO', title: 'Chief Design Officer', mark: 'CDO', doc: 'cdo', aliases: ['cdo'] },
  { id: 'design-director', name: 'Design Director', short: 'Design Director', title: 'Design Director', mark: 'DD', doc: 'design-director', aliases: ['design director', 'designdirector', 'dd'] },
  { id: 'uiux-studio', name: 'UI/UX Designer – The Studio', short: 'UI/UX Studio', title: 'UI/UX Designer, The Studio', mark: 'UX·S', doc: 'uiux-studio', aliases: ['ui/ux studio', 'uiux studio', 'ux studio', 'uiux-studio'] },
  { id: 'uiux-plumb', name: 'UI/UX Designer – Plumb', short: 'UI/UX Plumb', title: 'UI/UX Designer, Plumb', mark: 'UX·P', doc: 'uiux-plumb', aliases: ['ui/ux plumb', 'uiux plumb', 'ux plumb', 'uiux-plumb'] },
  { id: 'dev-studio', name: 'Software Developer – The Studio', short: 'Dev Studio', title: 'Software Developer, The Studio', mark: 'Dev·S', doc: 'dev-studio', aliases: ['dev studio', 'studio developer', 'dev-studio'] },
  { id: 'dev-plumb', name: 'Software Developer – Plumb', short: 'Dev Plumb', title: 'Software Developer, Plumb', mark: 'Dev·P', doc: 'dev-plumb', aliases: ['dev plumb', 'plumb developer', 'dev-plumb'] },
].map((m) => ({ ...m, kind: 'ai' }));

export const member = (id) => MEMBERS.find((m) => m.id === id) || null;

// who an "@…" names in a Floor message: "@COO", "@dev plumb", "@everyone"
export function memberByMention(text) {
  const t = ` ${String(text || '').toLowerCase()} `;
  if (/@(everyone|all|crew)\b/.test(t)) return MEMBERS.map((m) => m.id);
  const hits = [];
  for (const m of MEMBERS) {
    const at = m.aliases.map((a) => t.indexOf('@' + a)).filter((i) => i >= 0);
    if (at.length) hits.push({ id: m.id, i: Math.min(...at), len: Math.max(...m.aliases.filter((a) => t.includes('@' + a)).map((a) => a.length)) });
  }
  // "@ux studio" must not also count as some shorter alias inside it: keep the longest match at each spot
  const best = new Map(); for (const h of hits) { const cur = best.get(h.i); if (!cur || h.len > cur.len) best.set(h.i, h); }
  return [...best.values()].sort((a, b) => a.i - b.i).map((h) => h.id);
}

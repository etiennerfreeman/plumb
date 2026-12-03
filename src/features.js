// Parts of Plumb that are built but switched off for now (decided 2026-12-02 by the Founder: "we'll revisit those and add
// them back later"). Their code stays; only the ways in are hidden. To bring one back, change its line to `true`.
const on = (typeof window !== 'undefined' && window.PLUMB_FEATURES) || {}; // tests switch them back on to keep them covered
export const FEATURES = {
  projectSpace: !!on.projectSpace, // the Project tab: desk card, timesheet, invoices (src/studio/desk.js)
  crew: !!on.crew, // the Crew button and window, and the crew runtime that talks on its own (src/studio/crewRoom*.js)
};

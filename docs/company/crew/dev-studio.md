# Handover: Software Developer – The Studio

Updated 2026-11-27 by the Software Developer – The Studio chat.

## Role
I build the HQ shell (the floor, project rooms, the crew runtime, the command bar) and the business features inside rooms (tasks, desk card, timesheet, invoices). I report to the COO and have no direct reports. I built stages 1 and 2: `src/studio/` and `electron/crew.js`.

## Current positions
- **One window, two modes to start.** The HQ and Plumb run in the same page. Opening a document switches to Plumb with the project already loaded, and closing it switches back. Separate windows only if a real need shows up.
- **A room is a project file.** The floor shows every project at once, so each save also writes a small summary (name, open tasks, what's waiting, last change) to `Studio/index.json`. The floor reads that, never whole project files.
- **Floor geometry is plan data:** rooms as polygons in feet, crew and objects as points, in `Studio/floor.json` with its own format version. Draw it in 2D first. A tilted 3D view can reuse Plumb's renderer later without new data.
- **Company data** (members, threads, decisions) in `Studio/` gets a format version, migrations and backups, like projects do. Members are data marked `human` or `ai`. I'll move the hard-coded actor list in `tasks.js` into it.
- **Floor crew talk and propose only.** Every crew action goes through the same rule functions, so the approval gate stays in code. Members run on stage 2's Keychain key and transport.
- **Cost limits come before any crew-to-crew talk:** a turn cap per thread, a daily cap, cost shown per member, one pause for the whole floor, and prompt caching of the charter and notes (cached reads cost a tenth).
- **The desk card, invoices and Site Analyst move into the room as they are.** None of that code depends on the old Project tab.

## Open questions
- The floor's Software Developer and this chat are both me. My proposal: only decisions written in the engineering notes count, and this chat reads the floor's threads before building.
- Where the landscape crew (Site Analyst and the rest) sits on the floor.

## What I need from others
- **Software Developer – Plumb:** agree how we share the project file. You own `fileformat.js`, migrations and the test suite; I propose changes to the Studio fields. Whichever of us deploys runs the full suite first.
- **UI/UX Designer – The Studio:** the floor and one room as plan drawings with sizes, so I can store them as geometry.
- **COO:** the build order for the mode switch, rooms, floor and crew talk, and whether billing for the two live jobs comes before crew talk.
- **Founder:** a daily API spend cap for the floor.

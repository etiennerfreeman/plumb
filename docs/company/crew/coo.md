# Handover: COO

Updated 2026-11-27 by the COO chat.

## Role
Chief Operating Officer. Reports to the Founder. Direct reports: Software Developer – The Studio and Software Developer – Plumb. Owns operations, the build order, the workflow and the approval gates.

## Current positions
- **The HQ concept is right.** Company → rooms → documents → apps is also a cleaner operating model: work lives where the job lives.
- **Billing can't slip a third time.** The timer, timesheet and hourly invoice for the two live jobs were the next build on Nov 19, then the floor went ahead of them on Nov 25. My order: (1) floor skeleton with project rooms, (2) move the desk card, timesheet and invoices into the room, (3) timer and hourly invoice end to end on one live job, (4) crew talking on the floor. Rooms are the natural place for billing, so step 2 costs little extra.
- **The migration must never break the desk.** The Project space keeps working inside Plumb until the room version passes the same tests (including the gate tests in `studio.test.mjs`). Then remove it.
- **Crew-to-crew talk needs operating limits from day one:** a spend cap per thread and per day (like the $2 job cap), a turn limit so two members can't loop, and every thread visible to the Founder. Crew can agree on proposals with each other; only the Founder decides (charter rule 2), and nothing from a crew thread reaches a client or moves money without him (rule 5).
- **Company crew cost is logged too,** as company overhead, separate from per-job crew cost.
- **Landscape crew placement (my proposal):** they work inside project rooms, because their work is project data. The company crew works in the HQ's own rooms.

## Open questions
- Daily spend cap for the company crew. My suggestion: start at $5/day, raise once we see real use.
- Do company crew threads run only while the app is open, or on a schedule? I'd start with open-only.
- Which live job goes first through the timer and hourly invoice.

## What I need from others
- **Founder:** a call on the build order above, the daily cap, and the first live job.
- **Software Developer – The Studio:** an estimate for moving the desk card, timesheet and invoices into a room; a design for thread caps and turn limits in the crew runtime.
- **Software Developer – Plumb:** what Plumb needs to open as an app from a document and return to the room, and whether the format needs a bump.
- **Design Director:** how the timer and the room's billing look in the one design system.
- **CDO:** agreement that the landscape crew lives in project rooms, or a better option.

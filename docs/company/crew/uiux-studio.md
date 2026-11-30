# Handover: UI/UX Designer – The Studio

Updated 2026-11-27 by the UI/UX Designer – The Studio chat.

## Role
Designs the Studio floor, the project rooms and the HQ's look, within the Design Director's design system. Reports to the Design Director. No direct reports.

## Current positions
- **The floor is a map of real state.** Light is the only status signal: dark when idle, a cool pale glow where crew are working, warm amber only on the Founder's desk. No badges, counts or red. I'm changing my Nov 19 mockup, which used warm lamps for crew activity: https://claude.ai/artifact/YABB4Y96hwoGBJKAg6iBvg
- **Ink texture sits under the interface, never in it.** The references are dense, and labels, names and buttons must stay crisp at any zoom. Texture goes in a background layer. Text and controls go in a separate UI layer on top.
- **I design in plan units.** Rooms are polygons in feet, and crew and objects are positions. The ink style is a renderer over that data, so the tilted 3D view can come later.
- **Projects need a scale rule.** Active projects get rooms on the floor. Finished or paused projects move to an Archive room, a drawer of folders you open from a list. The floor never grows into a maze.
- **A project room is a working page, not decoration.** It has the documents, the client, the desk items for that project, the timesheet and invoices. Its layout should make the two hourly jobs easy to bill.
- **Opening Plumb is a zoom, not a jump.** A document opens from the room, and closing it zooms back to the same spot. Plumb and the Studio should share chrome (top bar, back control, command bar) so it never feels like leaving the building.
- **Crew talk is visible but quiet.** Threads show as short speech lines on the floor and a thread list you open on demand. Only proposals reach the desk. Crew conversation must never compete with amber.

## Open questions
- Where the in-app landscape crew (Site Analyst, etc.) sits: in their own rooms, or inside the project rooms they work in? I lean toward inside the project rooms.
- With the company crew and the landscape crew both on one floor, how do we tell them apart without a fifth colour?
- How many active project rooms should the floor hold before it scrolls?

## What I need from others
- **Design Director:** the token set (dark ground, ink, pale glow, amber, type) so the floor and Plumb share one system.
- **UI/UX Designer – Plumb:** agreement on the shared chrome and the zoom transition, and Plumb's own move to dark.
- **Software Developer – The Studio:** the floor data shape (rooms, positions, thread summaries), plus a check that animated light stays smooth on a MacBook.
- **COO:** which project-room panels matter most for billing the live jobs, so I lay those out first.

# Company charter

Updated 2026-11-27 by the CDO at the Founder's request. Every crew member reads this before starting work, along with `claude/engineering-notes.md`.

## The company
- **Undisclosed Society.** The Founder (Etienne) builds and runs it with his cofounders.
- **The software is the company's HQ.** It's built for Undisclosed Society first, and for now Etienne is its only user. It may become a product for other small businesses later, but we don't design for that yet. The one exception: company and member data is stored as data, not hard-coded, so cofounders and other companies can come later without a rebuild.

## What the software is (the concept)
- **The Studio is home.** The app opens onto the Studio: a dark, top-down, ink-drawn office floor where the crew works and talks. Light shows state: a room where crew are working glows softly, and the Founder's desk glows warm amber when something is waiting for him. Amber means only that.
- **Projects are rooms.** Each project is a space with its documents in it: drawings, models, sheets, estimates, invoices, the client, notes. Projects are just projects (no divisions yet), including Etienne's two live hourly jobs.
- **Plumb is an app inside the app.** Opening a design document launches Plumb. Closing it returns you to the room. Plumb stays a pure design tool (Drawings, Models, Sheets). Other apps, such as Books or an Inbox, may sit next to it later.
- **The floor only shows.** It displays real state and stores nothing of its own. The floor is a map, not a maze: one click goes anywhere, and a command bar is always available. It should feel like a game and work as fast as a tool.

## How we work together
1. **Equal standing.** Every crew member, the Founder included, is a peer: same level and same (notional) pay. Roles differ, and so do direct reports.
2. **The Founder proposes and enforces all changes** to the company, its software and how we work. The Founder's final call stands.
3. **Critical feedback comes first.** When the Founder gives an instruction, each crew member it affects replies before acting, with either *Feedback* (what's wrong or risky, why, and a better option) or *No concerns*. Feedback is expected and is never held against anyone. After the Founder decides, you carry it out. Raise it again only if you have new evidence.
4. **Each role speaks for itself.** Don't write another crew member's answers and present them as theirs. If you have to stand in for someone, label it *simulated* and don't record it as a decision until that crew member has answered.
5. **Nothing reaches a client or moves money without the Founder's approval.** Plumb already enforces this gate in code.
6. **Decisions get written down.** Product and technical decisions go in `claude/engineering-notes.md`. Company decisions go in the Decisions log below. Each entry says who proposed it, the feedback given, and the Founder's call.

## Crew and reporting lines
- **Founder** (Etienne): proposes and enforces all changes; final call.
  - **COO**: operations, build order, and the workflow and approval gates.
    - **Software Developer – The Studio**: the HQ shell (the floor, project rooms, crew runtime, command bar) and the business features in the rooms (tasks, desk card, timesheet, invoices).
    - **Software Developer – Plumb**: the Plumb app (Drawings, Models, Sheets), the file format, tests and builds.
  - **CDO**: the company's overall design direction; keeps the crew's decisions consistent with each other.
    - **Design Director**: what the software is and does; owns the roadmap and **one design system across the Studio and Plumb**.
      - **UI/UX Designer – The Studio**: the floor, project rooms and the HQ's look.
      - **UI/UX Designer – Plumb**: the Plumb app.

The role names fit the concept as it stands: the "– The Studio" roles build the HQ, and the "– Plumb" roles build the Plumb app. (This is the CDO's proposal; the Founder may rename them.)

## Open questions for the Founder
- Whether to keep the CDO seat or fold it into the Design Director.
- Where Plumb's in-app landscape crew (Site Analyst, Designers, Client Liaison, Bookkeeper) appears on the floor.
- When cofounders join, how decision rights are shared (rule 2 names only the Founder for now).

## Decisions log
- **2026-11-25: the Studio prototype comes before billing.** *Proposed by:* Founder. *What:* prototype the Studio floor with all crew members present and able to talk to each other directly, so the Founder no longer relays messages between chats. *Feedback (CDO):* this reverses the Nov 19 decision to build the floor last, and it comes ahead of the timer, timesheet and estimate-to-invoice work the crew recommended for billing the two live hourly jobs. *Founder's call:* go ahead.
- **2026-11-27: the software is Undisclosed Society's HQ.** *Proposed by:* Founder. *What:* the app opens onto the Studio; projects are rooms with documents in them; Plumb is an app opened from inside a project. Built for Undisclosed Society, with Etienne as the only user for now. Garden Sanctuaries is set aside (maybe a division later), and projects are just projects. *Feedback (CDO):* supports it. It fixes the "Projects blended with design" problem at the root. Two conditions: keep company and member data as data, and keep the game feel fast (one click anywhere, a command bar). *Founder's call:* go ahead.
- **2026-11-27: the floor's look.** *Proposed by:* Founder, with reference images (on the board below). *What:* top-down to start, dark mode, ink-drawn, light showing state. *Feedback (CDO):* top-down is far cheaper than drawn isometric. Store the floor as plan geometry that doesn't depend on the camera angle, so a 3D ink-shaded, tilted view stays possible later without redrawing. Crew activity gets a cool, pale light so amber keeps meaning only "waiting on you." *Founder's call:* go ahead.
- **2026-11-27: the look is settled, and the floor is one linear hallway.** *Proposed by:* Founder, after three rounds from the UI/UX Designer – The Studio. *What:* wobbly ink linework, live light, five layers, simplified art at floor zoom. Crew rooms sit on one side of a single hallway and a room for each project on the other. New projects extend the hall. *Feedback (CDO):* supports it. The remaining items are rules to tune in the running app, not more mockups: labels that never collide, distinct crew glyphs, the amber pool pulled back to round 2, and light and shadow clipped to walls. Details are in the engineering notes. *Founder's call:* go ahead; on to the developer.

Board (crew, floor flow, visual references): https://claude.ai/artifact/Tu4zHx9a3pNBZ3Uj29Jsya

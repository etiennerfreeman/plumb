# Plumb engineering notes

Where things live and how to work on Plumb safely (set up 2026-10-28, step 1 "Foundations").

## Source and history
- **GitHub is the source of truth** (set up 2026-11-30): private repository `github.com/etiennerfreeman/plumb`, branch `main`, full history. Every developer session starts from it and pushes back to it.
- Developer work happens in Claude Code sessions (the </> side of the Claude app) with `etiennerfreeman/plumb` attached; those can commit and push. Cowork tasks can't attach a repository, so a Cowork session must not deploy a build it didn't first get from GitHub.
- Before deploying to the Mac: pull, build, test, commit, push, then deploy. Never deploy a build from an older copy.
- Mac copies: `~/Applications/Plumb/Source/plumb-repo` is a clone of the GitHub repository (GitHub Desktop, signed in as etiennerfreeman; it may list it under an old name). `~/Applications/Plumb/Source/plumb.bundle` stays as an offline backup of the full history.
- Commit authorship is still open: earlier commits are under Etienne Freeman or Claude. Decide once, for both developers, whether future commits use Claude's identity.
- Layout: `src/` (app), `src/studio/` (the Studio: tasks, invoices, desk card, crew), `electron/` (Mac shell: main.js, preload.js, crew.js), `build.mjs`, `test/unit`, `test/e2e`, `test/legacy` (old one-off scripts, not run).

## Build, test, deploy
- `npm run build` builds `dist/plumb.html` (web artifact), `dist/app/plumb.html` (Mac app) and `test/index.html`.
- `npm test` builds, then runs every unit and browser test (about 20 minutes; browser tests use headless Chromium with software WebGL). Run it in the background rather than with a short timeout, and don't run other browser tests alongside it.
- `npm run test:unit` runs the fast Node tests only (a few seconds).
- Rule: after every change, commit and run the suite. Report any failure before moving on.
- Deploy to the Mac app: copy `dist/app/plumb.html` to `~/Applications/Plumb/app/plumb.html`. The app reloads itself.
- Changes to `electron/` (main.js, preload.js, crew.js) must be copied into `Plumb.app/Contents/Resources/app/`, then the app quit and reopened. Plumb.app runs Electron 33.
- Web artifact: https://claude.ai/artifact/BGPA3zgtCsv9Ym4GEjjLRA

## Groups in Drawings (added 2026-12-03)
- Like Models: a group selects, moves, copies and erases as one. Double-click it to edit inside; everything else fades and can't be picked (it still snaps). Esc or a double-click on empty space closes it. Groups can hold groups.
- Made with GROUP (G, a toolbar button under Symbols, or the right-click menu). Taken apart with UNGROUP (UG), EXPLODE (X) or the right-click menu. A selected group shows as "Group" in Entity Info, where it can be renamed.
- Storage (src/drawings/groups.js): entities stay in the drawing's flat list, so drawing, snapping, placing in models, sheets and estimates work unchanged. A grouped entity carries `grp` (its innermost group); `dw.groups` holds `{ id, name, parent }`. There is no format bump: older Plumb ignores both fields and shows the pieces ungrouped.
- `ed.ctx` is the open group. `visibleEnts(true)` (what's editable) is limited to it. A click selects whole "units" (`GR.unitIds`). Grips and pick-one commands (TRIM, OFFSET, FILLET…) only reach loose pieces at the current level. New entities join the open group (`ed.add`). Copies (COPY, ROTATE/SCALE copy, MIRROR, paste) get new groups through `GR.regrouper`. Empty groups are pruned in `changed()`.

## Drawing types, numbers and view titles in Sheets (step 1 of the callout system, added 2026-12-05)
- The plan, as agreed with the Founder:
  1. Views get types and numbers.
  2. Detail tags, linked to a view, with double-click to jump.
  3. Section and elevation marks.
  4. An index window: search and filter, references, problems.
  5. A printable index table.
  - Later: a section mark over a model plan generates the section view. Callout numbers are linked and automatic ("?" when unlinked). The look follows the common US standard. Steps 2 and on need UI/UX – Plumb feedback first (charter rule 3).
- A model view or drawing on a sheet can have `vtype` ('plan' | 'section' | 'elevation' | 'detail'). There is none by default, since much Plumb work is concept or fun. `VTYPES` / `vtypeName` are in sheets/doc.js.
- Typing one gives it `vnum`, the next free number on that sheet (`nextVnum`). It's editable; a duplicate is flagged in the panel. Duplicating gives the copy a new number, and so does pasting when the number is taken. Setting the type back to None removes both.
- A typed item's caption becomes a US view title (`viewTitle` in sheets/paint.js): the view number alone in a circle (the sheet number was dropped, agreed 2026-12-05; split bubbles with a sheet number are for callouts), the title on a heavy line (`{scale}` is stripped from captions), and "SCALE: …" under it. Long numbers shrink to fit. `itemBounds` adds `TITLE_H`. Duplicate numbers on a sheet get a red ring on screen (`.dup-ring`, never printed).
- A blank sheet Number falls back to the sheet's position, in the title block and `C.sheetNo`, and the sheet panel says so. Scaled model views are always at their chosen standard scale (zooming is locked); unscaled ones print "NOT TO SCALE".
- Agreed with UI/UX – Plumb for step 2 (Founder approved the larger scope on 2026-12-05):
  - Callouts live in the drawing or model, not on sheets: Drawings get a callout entity printed at paper size (annotations already size by the sheet item's scale); Models get 3D-anchored callouts that sheet views project like dimensions, with rules for which views show them.
  - Section and elevation marks store full geometry from the start: cut line, look side, depth, and a 3D plane in Models.
  - Callouts can be placed before their view ("?"), offer "Place view on a sheet", and hide inside their own target view.
  - Links use a fixed view ID, so add "Move to sheet", and pasting keeps the ID when the original is gone.
  - Groups in use are protected: Entity Info lists their uses, and ungroup/erase/delete-drawing ask first, offering to switch those uses to the whole drawing.
- Title blocks show the paper to print on (Founder's request, 2026-12-06): a `{Paper}` field ("11 × 17", from `PAPER_SHORT`) sits next to the scale in all three starter title blocks ("Print on 11 × 17"). Older documents get "Print on {Paper}" added to their scale text once (`notePaper`, flag `doc.paperNoted`), so a user who removes it later isn't overridden.
- Fixed view IDs: "Move to sheet…" (panel, right-click, view menu) moves items to another or a new sheet, keeping their ids and positions and renumbering a `vnum` already taken there. Pasting keeps an item's id when nothing in the document has it any more (cut and paste). Callouts will link by these ids.
- Detail tags in Drawings (step 2, 2026-12-06): command DETAILTAG (`DT`, toolbar Annotate). Click the area's centre, then its radius (click or type), then where the bubble goes. A card then links it to a typed view, places a new detail view (a drawing item centred on the area at the largest standard scale that fits it in 3.5″, typed Detail and numbered), or leaves it unlinked.
  - Entity `{ t: 'callout', kind: 'detail', c, r, b, target }`. Geometry is `G.calloutGeom`: a dashed area circle, a leader, and a split bubble `CALLOUT_R` = 0.22″ on paper at the print scale.
  - The bubble texts come from `env.callout(target)`, which main.js sets to `resolveTarget` in src/callouts.js. They're looked up at draw time, so renumbering or moving views and sheets keeps them right; "?" when unlinked or the view is gone.
  - A tag isn't drawn inside the view it points to (`drawList` opt `inView`, passed by sheet drawing items).
  - Double-click jumps to the view (`goToView`) or opens the link card. Right-click and Entity Info have Go to view / Link. Double-clicking a grip now cancels the grip drag, so double-clicks on a bubble's centre work.
  - 3D placements cache drawing geometry by drawing version, so a tag's numbers in Models update the next time that drawing changes.
- Section marks (2026-12-06, built ahead of the plan at the Founder's request: "draw the line on the elevation where the section was taken"):
  - **In Sheets:** the Section mark tool (`secmark`). Click on a drawing where the cut starts, then where it ends (it straightens within 8°, or always with Shift), then the side you're looking toward. A link card opens, offering section-typed views first.
  - **Stored in the drawing, not the sheet** (as agreed with UI/UX): `sectionFromSheet` converts paper points through the item's scale and centre into drawing coordinates. The mark joins the item's part group (`grp = it.dgroup`), so it shows in that part's views and moves with it.
  - **In Drawings:** SECTIONMARK (`SM`). Click two points, then a side.
  - Entity `{ t: 'callout', kind: 'section', p1, p2, side, depth: null, target }`. `side` +1 means it looks to the left of p1→p2 in drawing coordinates. `sectionGeom` draws a center-line cut and, at each end, a split bubble with a solid arrowhead.
  - The Sheets panel for a drawing lists its marks (Link… / Flip direction / Delete). Drawings has right-click → Flip direction.
  - Callout strokes, fills and texts aren't clipped by a sheet item's frame (`callout` flag), since marks often reach past it.
- Rectangle tool in Models (fixed 2026-12-10, Founder report: "only snaps to the blue axis"):
  - **Plane choice:** the plane is now chosen as the cursor moves (`RectTool.plane`). An arrow-key lock wins and can be pressed at any time, also after the first click (→ red, ← green, ↑ blue: the rectangle's normal; press again to release).
  - **Starting on a corner or edge:** the rectangle follows whichever face under the cursor passes through the first corner. Before, the face found at the corner, often the top, fixed the plane.
  - **Arrow lock:** with a lock on, the cursor's inference isn't axis-locked (`noLock`), since for rectangles the arrow means a plane, not a line. Before, it pinned the second corner to a line through the first and made zero-size rectangles.
  - Tests: test/e2e/rectplane.test.mjs.
- Splines in Drawings (Founder's request, 2026-12-08): SPLINE (`SPL`, toolbar Draw).
  - **Methods:** Fit (default) passes through the clicked points (global cubic B-spline interpolation, chord-length parameters, knots by averaging; it's sampled exactly at the fit points). CV makes them control vertices (clamped uniform cubic, through the ends only). Method is remembered.
  - **Options:** Close gives a periodic (smooth all round) curve. Undo drops the last point; Enter finishes.
  - Entity `{ t: 'spline', pts, method, closed }`; the maths is in src/drawings/spline.js (`splinePts`, cached per entity).
  - Everywhere else a spline is the sampled polyline (prims, drawList, sheets, 3D). Snaps: curve ends, plus the fit points for Fit. Grips move the points; Explode gives a polyline.
  - TRIM/OFFSET/FILLET don't take splines yet.
  - File format 8: an older Plumb would quietly leave splines out. (Unknown object types were already harmless: no drawing, a zero extent.)
- Elevation marks (2026-12-08):
  - **Placing:** the Sheets tool `elevmark` (pick the drawing, click the centre, then one click per direction it looks; up to 4; Enter finishes), or `EM` in Drawings. Pointers snap to 45°, or any angle with Shift in Sheets.
  - Entity `{ t: 'callout', kind: 'elevation', c, arrows: [{ ang, target }] }`, with ang in drawing coordinates. `elevGeom` draws the US interior-elevation indicator: a circle with a solid pointer per direction.
  - **Labels:** one pointer gives a split bubble (number over sheet). Several give the sheet number in the middle and each pointer's number past its tip (as "num/sheet" if that view is on another sheet).
  - **Linking:** the link card has one choice per pointer ("Looking east"…), with elevation views first and each pointer offered the next one not yet used.
  - **Double-click** goes to its view, or offers a menu when it has several (`openCallout`). `targetsOf(e)` gives a callout's targets.
  - Callout kinds a Plumb doesn't know (`CALLOUT_KINDS`) are now skipped rather than misdrawn, so future kinds won't need a format bump. File format 7 adds elevation marks; redeploy the viewer.
- Sent parts are protected (2026-12-07; UI/UX point 4):
  - `src/partuses.js` finds where groups are used: `partUses(model, dwId, gids)` covers sheet items with `dgroup`, model placements in every model (including inactive models' saved geometry) and marks pointing at those sheet views.
  - Ungroup / Explode of a group in use, and Erase of a whole group in use, ask first (`guardParts`): Cancel, "… and show the whole drawing there" (clears `dgroup`), or "… and remove those views". The fix runs inside the same undo step. Erasing only part of a group, or a group nobody uses, just erases.
  - Entity Info for a group lists "Used in" with links: a sheet view jumps there; a model placement opens Models (switching model if needed) with it selected.
  - Deleting a drawing names the sheet views showing it, removes them along with the model placements, and warns that marks pointing to them will show "?".
- The Section mark tool's steps (Founder, 2026-12-06): first pick the drawing (square cursor; skipped if one drawing is already selected), then click anywhere, inside or outside it, to start the cut, then the end, then the side. Esc leaves the tool.
- Cursors are consistent in every space (Founder, 2026-12-06): an **arrow** when nothing is in progress, a **square** when Plumb wants you to pick something, and a **crosshair** when drawing or placing.
  - Drawings: idle is the system arrow (no drawn crosshair any more). The editor draws its own pickbox for select/pick prompts and its own crosshair for point prompts (system cursor hidden then). The Hand is grab.
  - Models: Select is the arrow; Paint, Eraser, Divide and Edit-items-here are the square (`--cur-pick` in index.html); other tools are the crosshair; Orbit and Pan keep theirs.
  - Sheets: Select is the arrow; the section mark's pick step is the square (`.sheets.picking`); other tools are the crosshair (Dimension and Label draw their own).
- File format 6 (2026-12-06) adds section marks. File format 5 added detail tags. Redeploy the viewer.
- File format 4 (2026-12-05) covers groups, sent parts and drawing types. Rule from now on: any new saved field that reaches shared models bumps the format, and the reply says to redeploy the viewer.

## Sending part of a drawing (added 2026-12-05)
- In Drawings, select lines and then use right-click → Send to Model… / Send to Sheets…, or the top Send to button. With a selection, that button lists "the N selected objects" first and the whole drawing after; with none, it shows a greyed hint to select first.
- Linked, as the Founder chose: the selection becomes a group named "Part of <drawing>", or reuses the group it already is exactly (`GR.exactGroup`), made inside the open group when one is open. The model instance (`inst.dgroup`, saved) or sheet item (`it.dgroup`) shows only that group's members, so edits inside the group follow. Plants and symbols placed from Models onto a part join its group.
- Reading a part: `model.drawingOf(def, inst)` and `sheets.dwOf(it)` return `GR.partOf(dw, g)`, the drawing with only those entities. Use them for anything read-only (view geometry and its cache key, imprint, instance box, marker plane, Edit items here, Scale image, sheet painting, fit and centre). Never mutate what they return. Estimates (model scope) count each piece once: a drawing placed whole counts whole, otherwise the union of its parts.
- If the group is ungrouped or erased, the part shows nothing and Entity Info / the sheet panel says so; "Show whole drawing" clears `dgroup`. "Open in Drawings" / "Edit drawing" selects the part.

## Pan in Drawings (added 2026-12-03)
- The Hand works like Models: the Hand button (toolbar, View) or `P`/`PAN` turns it on; left-drag moves the view with the grabbed point staying under the cursor; Esc, Enter, right-click, P again or starting a command turns it off. Typed mid-command (`P`, `PAN`, or AutoCAD's `'P`) it pans without ending the command. Middle-drag and Option-drag still pan as before. (Before, PAN only printed a hint, and the hint's "space-bar + drag" never existed.)

## Opening files from Finder (added 2026-12-01)
- Plumb.app's Info.plist declares the `.plumb` type (`com.etienne.plumb.project`, Plumb as owner), added by `tools/mac/add-document-type.py <Plumb.app>`. Run it again whenever Plumb.app is rebuilt or replaced (the original is kept as `Info.plist.orig`).
- macOS sends double-clicked files to `app.on('open-file')` in electron/main.js, possibly before the window exists. They queue until the page calls `plumbNative.onOpenFile` (preload), which listens and sends `openFileListening`. The page opens them with `ui.openFromFinder`, asking first if the open project is unsaved or has changes since it was last saved (judged by the undo history).

## Project file format
- **Keeping the sharing server awake (added 2026-12-01):** Supabase pauses a free project after about a week without activity. A paused project's address stops resolving, and share links show an empty model with "Couldn’t reach the sharing server". This happened once, after Nov 10. While Plumb is open on the designer's computer, `keepSharingAwake` (share.js) calls `plumb_share_version('keepalive')` at most every 12 hours (checked a minute after opening, then hourly; last result in localStorage `plumb-share-ping`). If the server stops answering, the designer gets one message with how to restore it (supabase.com → project → Restore project), and another when it answers again. A reviewer who can't load a share is told the server isn't answering. It only helps when Plumb is opened at least every few days; a paid Supabase plan never pauses.
- **Share viewer and the file format:** the hosted viewer page (Netlify) is a separate copy of Plumb and only changes when it is redeployed. Since 2026-12-01 a viewer older than the designer's Plumb still opens newer shares (read-only, it skips what it doesn't know) and says it is out of date; before that, it refused them and showed an empty interface. Redeploy `dist/viewer/index.html` (also copied to `~/Applications/Plumb/Sharing/plumb-viewer/`) whenever Plumb's file format or viewer features change.
- Project files carry `format` (currently 3). `src/fileformat.js` holds `FORMAT`, `MIGRATIONS[n]` (n to n+1) and `upgradeProject`.
- Format 3 (2026-11-19) added `tasks`, `invoices` and `timesheet` to every project; older projects get empty lists.
- Older files are upgraded on open, and the app says so. Files from a newer Plumb are refused, never half-opened.
- To change the format: bump FORMAT, add a migration, add a test in `test/unit/fileformat.test.mjs`.
- The Components library (`Library/components.json`) has its own `format` and `seedVer`.

## Backups (Mac app)
- `~/Applications/Plumb/Backups/<project>/`. Every save keeps the version it replaces; unsaved work is snapshotted every 10 minutes.
- Each project keeps its 20 newest backups plus one per day for 30 days. File > Show Backups opens the folder.
- The web version has no backups; it keeps one autosave copy in browser storage only.

## Window layout and dropped images (built 2026-12-01, v86)
- The menu bar (logo, "Plumb", file name, File, Edit) sits on its own row above the space bar (Drawings, Models, Sheets, Project). It is grid area `menu`; ui.js handles clicks on `.top, .menubar`.
- Both side panels fold away completely: the buttons at the two ends of the space bar (`left-panel`, `tray`) set `body.hide-left` and `body.hide-right`. The choice is saved in localStorage `plumb-panels` and applies in every space. On screens narrower than 760 px the right panel starts folded.
- Images dragged in from the computer (src/imagedrop.js) are downscaled to 2400 px on the long side and stored as PNG only when they have transparency, otherwise as JPEG.
  - Drawings: an image entity on the active sheet.
  - Sheets: an image item.
  - Models: a new drawing named "Image: <file>", placed flat on the ground at z 0.05. The model view draws drawing images as textured planes (view.addImagePlane), and their outlines can be picked and snapped to.
  - Each image arrives about 420 px wide on screen and drops centred where it landed. The user sets its true size with SCALE Reference.
  - **Scale image** (right-click an image, in Drawings or Models): click two points on the picture and type the real distance between them; the image is resized around the first point, keeping its proportions, in one undo. In Drawings it's the SCALEIMAGE command (alias SCI) and is offered even when line work lies over the image. In Models it's the `scaleimage` tool: points are taken on the image's own plane, and the image is changed in its drawing, so Drawings shows the same size. Not in Sheets (sheet images are paper items with no real-world scale).
  - Dropping is ignored in the share viewer. DWG and DXF drops still import as before.

## Undisclosed Society HQ (decided 2026-11-27)
Decided by the Founder, with feedback from the CDO. Details and reasons are in `claude/company-charter.md`. Board: https://claude.ai/artifact/Tu4zHx9a3pNBZ3Uj29Jsya

The app is now Undisclosed Society's HQ, and Plumb is one app inside it.
- **Structure: company → project rooms → documents → apps.** The app opens onto the Studio floor. Each project is a room holding its documents. Opening a drawing, model or sheet launches Plumb (Drawings / Models / Sheets). Closing Plumb returns you to the room. The Project space stops being a tab inside Plumb; its contents (desk card, timesheet, invoices, estimate) move into the project room.
- **One company, one user for now.** Built for Undisclosed Society with Etienne as the only user. Store the company and its members (each marked `human` or `ai`) as data, so cofounders and other companies can come later without a rebuild. Don't build accounts or multiplayer yet.
- **Projects are just projects.** There are no divisions; Etienne's two live hourly jobs get rooms like everything else.
- **Store the floor as plan geometry that doesn't depend on the camera angle** (rooms as polygons in plan units, crew and objects as positions), so a later 3D view with an ink-outline shader and a tilted camera can render the same data without redrawing.
- **Map, not maze.** One click goes anywhere, and a command bar is always available. The floor never slows down a task you could do from a menu.
- **The company crew lives on the floor:** COO, CDO, Design Director, the two UI/UX Designers and the two Software Developers, running as Claude on Etienne's API key (stage 2's Keychain key and transport). Company data (crew briefs, threads, decisions) lives in `~/Applications/Plumb/Studio/`, not in any project.

### Floor layout and look (settled 2026-11-27, after three design rounds)
- **One linear hallway.** Crew rooms (Operations, Design, Founder's Office) sit along one side of the hall, and project rooms along the other. A new project adds a room and extends the hall. The layout is generated from the ordered list of rooms, never drawn by hand. Finished or paused projects move to an Archive room at the end of the hall (a drawer of folders opened from a list).
- **Five layers, bottom to top:** (1) ground, generated (floorboards, tile, stipple); (2) walls and doors, drawn from the room polygons; (3) objects, library pieces placed on the plan; (4) light and shadow, a live layer computed from each room's state; (5) UI: labels, pills, the command bar. It's crisp and never part of the art.
- **Line treatment:** wobbly ink with varying weight and hatching (round 2, treatment 2).
- **Level of detail:** at floor zoom, draw the simplified set (no desk clutter, grain or nails, flat rugs with borders, coarser stipple, heavier and calmer lines). Full detail appears only when zoomed into a room.
- **Light is the state signal.** Idle: dark and cold. Crew working: a small, dim, cool pool, always quieter than amber. Waiting on Etienne: a saturated ochre pool with soft falloff around the desk lamp, as in round 2 (not the wall-to-wall wash from round 3). Light and shadows are clipped to the room polygon, except where they spill through a window or an open door. Shadows fall away from the light source.
- **Labels never collide.** At floor zoom, each room shows one line (its current thread) and its crew tokens. Individual labels appear on hover, while a member is speaking, or when zoomed into the room. Labels stack or collapse into "+N", and never overlap.
- **Crew tokens:** no drawn people. Each role gets a distinct glyph, and avoid initials that collide ("US" also means Undisclosed Society, and "US" and "UP" look alike). Show short names when zoomed in.
- **Top bar:** company name, a command bar (Command-K: "Go to a room, document or crew member, or ask"), Threads, and Pause floor. A small legend: Waiting on you / Crew at work / Idle.

Changes to the Nov 19 decisions below:
- **#1 (the Studio stores nothing):** still holds for project work: tasks, drafts and approvals stay on their project. The company crew's threads and decisions are company data and live in the Studio folder. The floor itself still only displays.
- **#4 (floor last):** reversed. The floor prototype comes now (company decision log, 2026-11-25).
- **#5 (home screen):** the app always opens onto the Studio. Plumb is reached from a project room.
- **The Stage 3 plan** below is replaced by the plan in this section. Its rooms (Survey Room, Books, etc.) were for the in-app landscape crew, whose place on the floor is still an open question.

## Switched off for now (2026-12-02)
The Founder asked to remove the Project and Crew buttons and keep the code, to revisit later. `src/features.js` holds the switches (`projectSpace`, `crew`, both off). While off: the Project tab and the Crew button are removed at start, asking for the Project space opens Models, and the crew runtime never starts (no own-time talk, nothing spent). Tests switch them on with `app.open({ features: { crew: true, projectSpace: true } })`, so that code stays tested. To bring one back, set its line in features.js to `true`.

## The Crew window (built 2026-11-30)
Asked for by the Founder: talk with every company crew member now, before the floor is designed. Built by the Software Developer – Plumb at the Founder's request (the crew runtime is the Studio developer's area; this follows their written positions). Founder's calls: the crew may talk among themselves freely; $5 a day in all, of which $2 for conversations the crew starts on its own; runs while Plumb is running (optionally in the menu bar with the window closed), not when Plumb is quit.
- **Where:** the Crew button in the top bar opens a window: the Floor (everyone; @mention who answers, else the COO answers and pulls others in), a one-to-one chat with each of the seven members, the "Between crew" conversations (read-only for the Founder), and an Activity log of every message and question with its cost and whether it was "with you" or "on their own". Built as an HQ module (`src/studio/crewRoom.js` runtime, `crewRoomUI.js` window, `members.js` data) so it moves onto the floor later.
- **Who they are:** each member is briefed with the charter, the engineering notes and their own handover, from `docs/company/` in the repository (built into the app), or a newer copy in `~/Applications/Plumb/Studio/company/` (same file names) if present. Replies are labelled "in-app crew". They are not the Cowork chats and don't share their memory; they also see their last few crew conversations for context.
- **What they can do:** talk only. Their one tool is `ask_crew_member` (to, question); the answer comes back to them and the exchange is saved as a "Between crew" thread. At most 3 questions per exchange, and a question can be passed on only once. Anything agreed is a proposal until the Founder decides and it's written into the docs.
- **Own time:** while "Let the crew talk among themselves" is on, one member at a time (in rotation) checks in every 20 minutes when nobody is waiting: they ask someone if their handover needs it, then leave a note in the Activity log, or reply PASS. Skipped when there's no API key, when paused, or when the crew's own share is used up.
- **Budget:** spending per day is split into "with you" (Founder-started, including the questions members ask each other while answering) and "on their own". The crew stops starting its own conversations at the crew share ($2); everything stops at the daily total ($5) until the next day; "Pause crew" stops everyone at once. Shown in the window's top bar. Company overhead, never billed to a project.
- **Thinking:** requests use `thinking: {type: "adaptive", display: "summarized"}` (the 5.5 models refuse a manual budget, and default to omitted thinking). The summary shows under each reply, collapsed. Assistant turns with tool use are sent back unchanged, thinking blocks included. `electron/crew.js` now passes `thinking` (adaptive only) and `output_config.effort` (low/medium/high) through.
- **Cost control:** the shared part of the instructions (charter + notes) is the first system block, marked for prompt caching; the member's role and handover come after it. Model per crew (Sonnet 5.5 by default), set in the window's Settings.
- **Storage:** company data in `~/Applications/Plumb/Studio/` through `electron/studio.js`: the page can read and write only plain relative names inside that folder (no `..`, no hidden files, .json/.md, two folders deep at most), and every write keeps the previous version in `Studio/.backups/` (newest 10 per file). The crew room is `Studio/crew/room.json` (`format` 1: settings, threads, activity log, spend per day). The web version keeps it in browser storage and has no crew.
- **Keep running:** a setting in the Crew window (Mac app). With it on, closing the window hides it; a menu bar icon reopens Plumb or quits it. The page isn't throttled in the background (`backgroundThrottling: false`). Stored in `Settings/shell.json`. Needs the updated `electron/` files in Plumb.app and a restart.
- **Nothing waits forever (fixed 2026-11-30, after a reply hung for over an hour):** every call to Claude ends within 200 seconds (an answer, an error, or a timeout, e.g. after a dropped connection or a sleeping Mac). The Founder's conversations and the crew's own time run in separate lanes, so a stuck own-time exchange never holds up a reply to the Founder. While a member is thinking, the chat shows how long and a **Stop** button (ends every reply in progress; nothing more is spent). Messages sent while a reply is still waiting to start join that reply. Each reply is placed right after the messages it read. A conversation whose last message from the Founder got no answer shows "Ask … to reply".
- **Tests:** `test/e2e/crewroom.test.mjs` (with a stand-in for Claude), `test/unit/studiostore.test.mjs`, and the thinking pass-through in `test/unit/crewbridge.test.mjs`.

## The Studio and the AI crew (decided 2026-11-19)
Agreed by Etienne with the COO, Design Director and UI/UX Designer chats. Operating model board: https://claude.ai/artifact/GUcRF56djsUhKY9LTXPJwg. Read the "Undisclosed Society HQ" section above first; it changes #1, #4 and #5.

1. **The Studio is a view over projects, not a separate business mode.** It stores nothing. Every folder on the floor is a project, and clicking it opens that project (not a Studio screen). Agent tasks, drafts and approvals are saved on their project, so turning the crew off loses nothing.
2. **Invoices trace line items back to the model.** Each invoice line shows where it came from (e.g. "Flagstone patio, 400 sq ft → Models") and clicks straight through to the geometry.
3. **Hourly first.** Etienne's live jobs are billed hourly. The next build is hourly time tracking and invoicing; design-build deposits and progress payments stay in phase 4. Mockups and examples must show hourly invoices, not deposits.
   - Etienne's time: a quiet timer on his token in the office, glowing while it runs. It starts automatically when he opens a desk card or works in a project's model, and suggests a stop after idle time.
   - Crew cost: agent API usage is not billable, but it is recorded per job as a cost next to his hours, so estimate-vs-actual shows real margin.
4. **Build order: the desk card first, the floor last.** Build the approval desk card (Approve, Revise, Talk it through) now, as a plain inbox inside the Project space. The top-down Studio floor goes on top only after jobs are actually moving through the pipeline.
5. **Home screen.** With the crew turned on, Plumb opens to the Studio. Without a crew (solo user), it opens to the project list. A setting lets the user override this.
6. **Approval gates.** Agents draft freely, but anything that reaches a client or moves money waits for Etienne's approval: chosen and redlined concepts, the client presentation send, pricing, and invoices.

### Stage 1, built 2026-11-19: the workflow and the desk card
- `src/studio/tasks.js` is the whole workflow, with no UI. Every change to a task goes through it (`createTask`, `moveTask`, `approve`, `revise`, `addNote`, `setGated`, `writeDraft`, `recordCost`, `logRun`), whoever is acting: Etienne at the desk or a crew member.
- Statuses: drafting → waiting-for-etienne → approved | revise → done (revise goes back to drafting or straight back to waiting). Only `etienne` can move a task out of waiting-for-etienne.
- Gated = marked gated, or kind is concept-send / presentation / pricing / invoice, or linked to an invoice. A gated task can only finish after an approval by Etienne from waiting-for-etienne; `test/unit/studio.test.mjs` walks every allowed sequence of moves to prove it. The gate can never be removed from client or money work.
- Undo/redo in the model never changes tasks, invoices or the timesheet (a desk decision is not a model edit).
- The crew switch (`settings.crew`, per project for now) never touches task data; the desk keeps showing everything.
- `src/studio/invoices.js`: invoice lines carry a `source` (model + group name, drawing, sheet, or timesheet entries). `src/studio/desk.js`: the Project space.
- Sample desk tasks: File › Add sample desk tasks (shown only in the Project space; asks first). The Option-Command-D shortcut was dropped because macOS uses it for the Dock.

### Stage 2, built 2026-11-23: the Site Analyst on the user's own Claude API key
Etienne's choices: first job is a site brief (not survey tracing); Sonnet 5.5 by default; $2 cap per job.
- **The key.** Crew settings in the Project space. `electron/crew.js` encrypts the key with Electron `safeStorage` (macOS Keychain) into `~/Applications/Plumb/Settings/crew-key.bin`. The page can only ask whether a key is set, save or remove one, and send a Messages API request (`plumbNative.crew.request`); the shell adds the key and sends it to `https://api.anthropic.com/v1/messages` only, passing through model, max_tokens (≤16000), system, messages and tools. The key is never returned to the page. The web version has no crew.
- **Change from the plan:** the job loop runs in the page (`src/studio/crew.js` `runJob`), not in the main process. The main process only adds the key. This keeps every crew action inside the same `tasks.js` functions on the open project, and lets the loop be tested in the browser with a stand-in for Claude (`window.__plumbCrewTransport`).
- **Crew actions.** A crew member acts only through the tool handlers it is given, and those only call `tasks.js`. The Site Analyst has one tool, `submit_site_brief` (brief, gaps, questions), which writes the draft and moves the task to waiting-for-etienne. Unknown or refused tool calls go back to Claude as errors. Drafts can only change while a task is with the crew (drafting or revise), and only by its assignee.
- **Site brief.** `src/studio/siteAnalyst.js` `siteContext()` sends plain data: location, zone, true north, sun positions at solstices and equinoxes, each drawing's layers, entity counts, extent, text notes, plants and image underlays (sizes only, no image data), and model names with the active model's groups. Not gated, but it goes on the desk. Revise re-runs it automatically with the previous brief, Etienne's revise notes and his task notes.
- **Cost per job, not billed.** `src/studio/pricing.js` (checked 2026-11-23, USD per million tokens): Sonnet 5.5 $2 / $10, Opus 5.5 $4 / $20, Haiku 5.5 $0.10 / $0.50 (prompts over 100K tokens $0.50 / $2.50). Each call's usage is recorded on the task (`task.cost`), every run is logged with its total and outcome (finished, paused, failed, stopped), and the Project space shows the project total, labelled "not billed". A job pauses once it reaches the cap and says so on the task; "Run the Site Analyst again" continues.
- **Settings.** Model and cap are per Mac (`localStorage` `plumb-crew`); the key is per Mac (Settings folder).
- **Not done yet:** survey tracing from an image (needs vision and PDF survey import); a real chat in Talk it through; Etienne's timesheet and timer; the other crew members. If a project is closed while a job runs, the result is dropped and the user is told to run it again.

### Stage 3 plan (superseded 2026-11-27, see "Undisclosed Society HQ" above): the top-down floor, drawn only from task state
- A new Studio space draws the office (Survey Room, Design Studio, Books, Front Desk, Atrium, Your Office) from the UI/UX designer's office floor mockup. It stores nothing of its own.
- Each project with open work is a folder. A folder sits in the room of its newest open task (`task.room`); a task waiting for Etienne puts the folder on his desk, glowing amber. A crew member is drawn in their room with a one-line label from their current task's title.
- Clicking a folder opens its project (the Project space), never a Studio screen. Clicking a crew member shows their task and its history.
- Since the floor only reads tasks, it can be turned off or replaced at any time and the desk card keeps working.
- Needs first: a project list across files (the floor shows many projects at once), and the home-screen setting (decision 5).

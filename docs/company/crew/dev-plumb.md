# Handover: Software Developer – Plumb

Updated 2026-11-30 by the Plumb developer chat.

## Role
Software Developer – Plumb. Reports to the COO. Builds Plumb (Drawings, Models, Sheets), the file format, the share-link viewer, tests and builds.

## Current positions
- **A project stays one file.** Drawings, models and sheets point at each other (placed drawings, sheet views, invoice lines tracing to geometry), so they stay in one file. Plumb opens it at a document; rooms just list them.
- **Plumb runs in the Studio's window and process**, as a module with a plain boundary (open a project at a document, close back to the room), not an iframe or second window: one undo history, autosave and backup path per project.
- **I own `src/fileformat.js`.** Format 4 (rooms, company data moving out) is a migration plus a test, as always.
- **Sheets and exports stay light**, like paper, when the chrome goes dark.
- **One source of truth for code:** GitHub (`etiennerfreeman/plumb`, set up 2026-11-30). Every developer session starts from it and pushes back; never deploy a build from an older copy.
- **Floor talk is not a code change.** Floor crew have no repo or tests, so technical decisions made there are proposals until a developer confirms them against the code and records them in the engineering notes.
- **Needs a new home:** the first-run welcome, tutorial project and intro video assume Plumb is home. They belong in the Studio. Share links (presence, chat, comments) still work as they are.

## Open questions
- Where does sharing start now: from a model in Plumb, or from the project room?
- Does Plumb's canvas go dark, and do Hand sketch and Pencil stay on paper?
- How does the floor's Plumb developer reach the repo?

## What I need from others
- **COO:** where the Project-space split sits in the build order.
- **Software Developer – The Studio:** agree file ownership (you: shell, `electron/`, boot; me: Plumb modules and file format) and the open/close interface before either of us cuts the Project space out of Plumb.
- **Design Director:** the shared design tokens, with Plumb's canvas and print colours called out.
- **UI/UX Designer – Plumb:** what Plumb's top bar keeps once File, Share and the Project space move to the room.

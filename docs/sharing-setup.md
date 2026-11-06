# Setting up sharing

Share links need two things online: a Supabase project to store the shared models and comments, and a
web address for the Plumb viewer page. Both are free. This is a one-time setup.

## 1. Supabase (about 5 minutes)

1. Sign in at https://supabase.com and click **New project**. Choose any name (e.g. `plumb`), set a database
   password, and pick a region near you (e.g. West US). Wait about a minute while it starts.
2. Open **SQL Editor → New query**. Paste all of `docs/supabase-setup.sql`, then click **Run**. It should say
   "Success. No rows returned".
3. Open **Project Settings → API** (or **Data API**) and copy:
   - the **Project URL**, like `https://abcd1234.supabase.co`
   - the **anon / public** key, a long string starting with `eyJ`, or `sb_publishable_…` on newer projects

The public key is safe to put in links. On its own it can only open a share whose id it is given, and add comments
to it. It can't list shares, and it can't change models.

## 2. The viewer page

The viewer is one file, `dist/viewer/index.html`. Host it anywhere that serves web pages, for example:

- **Netlify Drop** (no account setup beyond sign-in): go to https://app.netlify.com/drop and drag the
  `dist/viewer` folder onto the page. It gives you an address like `https://plumb-viewer-1234.netlify.app/`.
  (Rename the site in its settings if you like.)
- Or Cloudflare Pages, or GitHub Pages from a public repository with just that file.

Supabase holds the data; it is not meant for hosting web pages.

### Updating from an earlier setup

If you ran the setup script before chat and comment deleting were added, run `docs/supabase-setup.sql` again in the SQL editor (it's safe
to run more than once; nothing already shared is lost). Until then, chat still works between people who are on the
link at the same time, but messages aren't kept.

## 3. In Plumb

Click **Share**, then **Sharing setup…**. Paste the Project URL, the public key and the viewer address, then click **Save**.
From then on, **Share → Create link** shares the current model.

## How it behaves

- **What's shared:** the current model, its materials and plants, and any drawings placed in it. Sheets, other
  models, prices and estimates are not shared.
- **Live** (on by default): your changes reach open links a few seconds after you make them. With Live off, a link
  shows the last version you saved (⌘S). **Update link now** pushes the current state at any time.
- **Reviewers can:** orbit, pan, zoom, use the standard views, change the display style, hide and show objects
  (right-click, or Hide / Show all at the top), measure with the Tape and Dimension tools, and comment
  (the Comment tool, N). Nothing they do changes your model; hiding and measuring only affect their own screen.
- **Deleting:** reviewers can delete their own comments (Delete in the Comments panel, or right-click the note)
  and their own measurements (right-click a dimension's number, or "Delete all my measurements"). Your
  dimensions and other people's comments stay. You can still resolve or delete any comment.
- **Comments:** each comment is a numbered note with a leader pointing at the spot the reviewer clicked. They appear
  live in your model and in the Comments panel, where you can resolve or delete them.
- **Who's looking:** while anyone has your link open, an orange glow runs around the edge of your screen, their
  initials appear at the top, and a small camera floats in your model where each person is looking from. Click
  someone's initials to see the model from their camera. Reviewers see your camera too.
- **Chat:** the Chat button at the bottom opens a conversation with everyone on the link. Messages are kept, so
  people who open the link later see them.
- **Notifications:** a new comment pops up at the top right (and in the bell). Click it, then **Show in model** to
  bring your camera to the comment. If Plumb isn't in front, you also get a system notification.
- **Stop sharing:** ends the link for everyone and deletes its comments.
- **Edit keys:** each share has an edit key, kept on this computer only. Another computer (or a copy of the project
  file) can't update or stop that share.

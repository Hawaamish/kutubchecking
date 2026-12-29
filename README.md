# Research Space (kutubchecking)

Page research and review app. Plain HTML/JS on Cloudflare Pages, database on Supabase. No build step.

## Folders
- `index.html` starts the app
- `shared/` code and styles used by everyone
- `researcher/`, `review/`, `admin/` one folder per role
- `supabase/` database scripts (not used by the website)

## Database script
Run `supabase/schema.sql` in Supabase > SQL Editor. It is safe to run again.

These are updates to an existing database. The original tables, the `ignore_thread` function and the
`manage-user` edge function are not in this repository.

## Guide
```
DEPLOY (first time)
  1. Put this whole folder in a private GitHub repository (index.html at the top level).
  2. Cloudflare dashboard > Workers & Pages > Create > Pages > Connect to Git > pick the repo.
  3. Framework preset: None.  Build command: leave empty.  Build output directory: /  (or leave empty).
  4. Save and Deploy. Your address will look like  https://your-project.pages.dev
  5. In Supabase (project "page-research-review") > Authentication > URL Configuration,
     set Site URL to that address.
  6. In Supabase > Authentication > Providers > Email: turn OFF "Allow new users to sign up".

UPDATE LATER
  Replace the changed files in the repository and commit. Cloudflare redeploys by itself (usually in under a
  minute). Pages are never cached by the browser (see `_headers`), so anyone who opens or refreshes the app
  after that gets the new files automatically; nothing needs reinstalling.
  People who already have the app open (including the installed Home Screen app) keep running the old code
  until they refresh. To let them know: Admin > Settings > "Push update", add a short note, and press
  "Push update". Everyone online is shown a "Refresh" banner; pressing it saves their place and unsaved work
  first, then reloads to the new version.
  This only updates the app's code (what it looks like and does once open). It does NOT change the app's
  icon on a home screen where it is already installed: iPhone/iPad never update an added icon by themselves
  (delete it and add it again to see a new one); Android and desktop only pick up small icon tweaks, and
  rarely a redesigned one. To change the logo, replace `icons/192.png` and `icons/512.png` with new file
  names (not the same name, or devices may keep the cached old image) and update the references in
  `manifest.webmanifest` and `index.html`.

LOGIN
  One sign-in page for everyone. Admin invites people from  People > Invite person.

DUAL ROLE: A REVIEWER WHO IS ALSO A RESEARCHER
  Run supabase/update10.sql (already included in schema.sql) once. The admin is always both and needs nothing set.
  To let a reviewer also add their own notes: People > Edit person (role Reviewer) > tick "Also a researcher".
  That person then sees a "Researcher mode" button on a page's toolbar while reviewing it. It switches that one
  page to look exactly like it does for a researcher (the pen, their own notes only, nothing from anyone else)
  and a "Back to review" button returns to the normal review view. A reviewer without the tick keeps reviewing
  only, as before.

REINSTALL AFTER REMOVING THE APP
  Open the app address in a browser and press Install app. The browser asks for confirmation
  when it supports an install prompt; otherwise use its menu. On iPhone or iPad, use Safari's
  Share > Add to Home Screen. Sign in with the same account and enable phone alerts again if needed.
  Work successfully saved to the server remains available; unsaved changes, unsent drafts,
  cached files and device-only settings (including custom notification sounds) may be lost.
  Reinstalling the app is not a database backup.

EMAIL (only used to send new passwords)
  The admin chooses the sender address inside the app: Settings > Email for passwords > Sender email > Save.
  1. Make sure that mailbox can send mail. For Gmail / Google Workspace create an App password
     (Google Account > Security > 2-Step Verification > App passwords).
  2. Supabase > Edge Functions > Secrets, add:
       SMTP_USER = the same address you save in Settings
       SMTP_PASS = (the app password)
       SMTP_HOST = smtp.gmail.com
       SMTP_PORT = 465
  3. Edit the "manage-user" edge function so it uses the saved sender (3 lines, where the mail is built):
       const { data: s } = await admin.from('app_settings').select('value').eq('key', 'mail').maybeSingle()
       const fromEmail = s?.value?.from_email || Deno.env.get('SMTP_USER')
       const fromName  = s?.value?.from_name  || 'Research Space'
       // then send with  from: `${fromName} <${fromEmail}>`   ("admin" is the service-role client already in that function)
  4. In the admin console open Settings > "Send test email to me".
  Until this is done the admin sees the temporary password on screen instead, to share by hand.
  The old "notify-tag" edge function is no longer used (alerts are in the app only) and can be deleted.

PASSWORDS
  A new person gets a temporary password by email, signs in, and chooses their own password ONCE.
  If they forget it they use "Need a password? Request one" on the sign-in page; the admin sends a new
  temporary password by email and they choose a new one, once again.

NOTIFICATIONS (in the app only, with sound; nothing is sent by email or to phones)
  The bell (top right) shows an unread count. A pop-up slides in with a sound when someone tags you with @,
  assigns you a thread, submits a page, or answers an edit request. Tags are listed under the bell's "Tags" tab.
  Click a notification to jump to that note. The sound can be changed (built-in tones or your own short clip,
  up to 400 KB) from the bell > speaker icon. It is saved on that device.

THREADS INBOX (reviewers and admin)
  Compact rows that fit one window. Unread threads are tinted and bold with a dot; opening one marks it read.
  The banner shows the total unread. Filters: unread, assigned to me, tagged me, MY PAGES, open, resolved, unassigned.
  Pick a project revision or a single page, or press "By page" to group threads by page.
  Type @ in a reply to open a short member list next to your cursor; tagged names are coloured.
  An open thread shows a small picture of the annotated word or line. It is cut from the page image on the device
  (nothing is uploaded or stored). It opens in full, then shrinks to a small thumbnail zoomed in on the mark; it grows
  again at the start of the thread. Tap it to see it large.

ENLARGED NOTE POP-UP (everyone)
  Drag the header to move it, drag any edge or corner to resize it. Size and place are remembered on that device;
  the round arrow resets them. On phones and tablets it opens as a bottom sheet: drag the header up or sideways, or
  press the button beside the X, to make it float. The same button docks it again.

PROJECTS AND REVISIONS (pages that are updated and uploaded again)
  Admin > Pages. A PROJECT is one set of pages. It starts as revision 1.
  When the pages are updated, press "+ New revision" and upload the new images. The PAGE NUMBER is the link:
  page 12 of revision 2 is the same page as page 12 of revision 1. From the page view a reviewer presses the
  layers icon to switch between versions of that page, with note counts for each. When the upload form is
  used on a revision above 1, each new page can be given the same researchers and reviewers as the same
  page number before (tick the box, it is on by default).
  Uploading many pages: drop or choose many images at once. Page numbers are read from the file names
  (page_12.jpg = 12) or counted on from a start number, and can be edited per file. Pages that already exist in that
  revision are skipped.

CALLOUTS ON ALL FOUR SIDES
  Notes can sit left, right, above or below the page. The researcher picks the side with the small arrows on a
  selected note. A new note goes to the nearest side (above/below only when the mark is at the top/bottom edge).

NEXT / PREVIOUS PAGE
  Small arrow buttons beside the page title (researcher, reviewer and admin). Keys:  [  and  ]  or  Alt + arrows.

FONTS
  English: Calibri (on devices without it, Carlito, which has the same letter widths). Arabic: Amiri.
  Both are stored inside the app (shared/fonts); nothing is loaded from Google.

DATA USE (egress)
  The inbox is one short row per thread computed by the server, a live event refreshes only the thread that
  changed, and a page viewer listens only to its own page. Counts come from tiny queries. Page images are
  cached on the device after the first view.
```

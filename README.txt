
RESEARCH SPACE - how to put it online (Cloudflare Pages, free)

FOLDER CONTENTS
  index.html            <- the page that launches everything (open this)
  _headers, robots.txt  <- hosting settings (keeps files fresh, hides from search engines)
  shared/               app.css, inbox.css, mobile.css, core.js, notify.js, geo.js, bubble.js, mention.js, thread.js, fonts/
  researcher/           viewer.js, home.js, researcher.css
  review/               review.js, hub.js
  admin/                admin.js
  supabase/update.sql   core database update (run it once, see below). It is not used by the website.
  supabase/update2.sql  workflow, due-date and admin-code update; run after update.sql.
Keep this folder structure exactly as it is. Do not rename or move files.

DEPLOY (first time)
  1. Put this whole folder in a private GitHub repository (index.html at the top level).
  2. Cloudflare dashboard > Workers & Pages > Create > Pages > Connect to Git > pick the repo.
  3. Framework preset: None.  Build command: leave empty.  Build output directory: /  (or leave empty).
  4. Save and Deploy. Your address will look like  https://your-project.pages.dev
  5. In Supabase (project "page-research-review") > Authentication > URL Configuration,
     set Site URL to that address.
  6. In Supabase > Authentication > Providers > Email: turn OFF "Allow new users to sign up".

UPDATE LATER
  Replace the changed files in the repository and commit. Cloudflare redeploys by itself.

*** THIS VERSION NEEDS TWO DATABASE UPDATES ***
  Supabase > SQL Editor > New query > paste the whole of  supabase/update.sql  > Run.
  Then run  supabase/update2.sql  the same way. Run these in order, before using the new files.
  Both are safe to run again. The first adds projects and revisions, inbox queries, alerts, callouts
  above and below the page, and sender-email settings. The second adds due dates, reassignment history,
  reminders, team statistics, and destructive actions protected by the admin code.
  Then, in the admin console, open Tools > "Push update" so everyone gets a safe refresh.

*** HIDING TAKEN-BACK PAGES ***
  Run supabase/update6.sql once (after update2.sql). If you ever re-run update2.sql, run update6.sql again after it.

LOGIN
  One sign-in page for everyone. Admin invites people from  People > Invite person.

EMAIL (only used to send new passwords)
  The admin chooses the sender address inside the app: Tools > Email for passwords > Sender email > Save.
  1. Make sure that mailbox can send mail. For Gmail / Google Workspace create an App password
     (Google Account > Security > 2-Step Verification > App passwords).
  2. Supabase > Edge Functions > Secrets, add:
       SMTP_USER = the same address you save in Tools
       SMTP_PASS = (the app password)
       SMTP_HOST = smtp.gmail.com
       SMTP_PORT = 465
  3. Edit the "manage-user" edge function so it uses the saved sender (3 lines, where the mail is built):
       const { data: s } = await admin.from('app_settings').select('value').eq('key', 'mail').maybeSingle()
       const fromEmail = s?.value?.from_email || Deno.env.get('SMTP_USER')
       const fromName  = s?.value?.from_name  || 'Research Space'
       // then send with  from: `${fromName} <${fromEmail}>`   ("admin" is the service-role client already in that function)
  4. In the admin console open Tools > "Send test email to me".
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

# Phone alerts: setup and undo

## Setup, in this order
1. Keys: run `npx web-push generate-vapid-keys` on any computer with Node. Make up a long random PUSH_SECRET.
2. Supabase > SQL Editor: run `supabase/push.sql`, then run this with your own secret:
   insert into public.push_config(url,secret) values('https://esolgvxzeylgtswawrru.supabase.co/functions/v1/send-push','YOUR_PUSH_SECRET')
   on conflict(id) do update set url=excluded.url, secret=excluded.secret;
3. Supabase > Edge Functions: create `send-push`, paste `index.ts`, turn "Verify JWT" OFF, deploy.
4. Edge Functions > Secrets: VAPID_PUBLIC, VAPID_PRIVATE, PUSH_SECRET, VAPID_SUBJECT (mailto:you@example.com).
5. In `shared/push.js`, replace PASTE_YOUR_PUBLIC_VAPID_KEY with the public key. Never put the private key in GitHub.
6. Copy the files into the repository and commit ONCE (this makes undo easy):
   git add . && git commit -m "phone alerts" && git push

## Test
Sign in on a phone, press Enable phone alerts, and wait for the test alert. Then close the app and send a chat reply from another account.

## Undo
1. git revert <the "phone alerts" commit> && git push
2. Run `supabase/push_rollback.sql`.
3. Delete the send-push function and its secrets.

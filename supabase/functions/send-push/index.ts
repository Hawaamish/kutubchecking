import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
const env = (k: string) => Deno.env.get(k)!
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))
Deno.serve(async req => {
  if (!env('PUSH_SECRET') || req.headers.get('x-push-secret') !== env('PUSH_SECRET')) return new Response('no', { status: 401 })
  webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC'), env('VAPID_PRIVATE'))
  const { id } = await req.json()
  const { data: n } = await db.from('notifications').select('id,user_id,title,payload').eq('id', id).single()
  if (!n) return new Response('gone')
  const [subs, unread] = await Promise.all([
    db.from('push_subscriptions').select('*').eq('user_id', n.user_id),
    db.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', n.user_id).is('read_at', null)])
  const msg = JSON.stringify({ id: n.id, title: n.title, body: n.payload?.preview || '', tag: n.payload?.callout_id, count: unread.count })
  await Promise.all((subs.data || []).map(s => webpush
    .sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 259200, urgency: 'high' })
    .catch(async e => { if ([404, 410].includes(e.statusCode)) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint); else console.error(e.statusCode, e.body) })))
  return new Response('ok')
})

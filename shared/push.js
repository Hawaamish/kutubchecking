/* Phone alerts: required enable screen, opening a tapped alert, admin-to-researcher messages. */
(()=>{
const VAPID='BG_Ij4OcOB8rSLM8BAyccT_eilw94NlQrvAt824nn05m87ILZK3h_uwDb-NgyheUpDvG5jZXyMyg3AbuwrFJLeU';
const{sb,toast}=App,ok='serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
const ios=/iphone|ipad|ipod/i.test(navigator.userAgent),alone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
let uid=null,want=new URLSearchParams(location.search).get('n');
if(want)history.replaceState(history.state,'',location.pathname);
ok&&navigator.serviceWorker.register('/sw.js').catch(()=>{});
const key=s=>Uint8Array.from(atob((s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function sync(){const r=await navigator.serviceWorker.ready;
  const s=await r.pushManager.getSubscription()||await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key(VAPID)}),j=s.toJSON();
  const{error}=await sb.rpc('save_push',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth});if(error)throw error}
async function off(){if(!ok)return;const s=await(await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if(s){await sb.rpc('delete_push',{p_endpoint:s.endpoint});await s.unsubscribe()}uid=null}
function gate(){
  if(!App.me)return;if(document.querySelector('.mdl'))return setTimeout(gate,1500);
  if(ok&&Notification.permission==='granted')return sync().catch(e=>toast('Phone alerts: '+e.message,1));
  const help=ios&&!alone?'On iPhone: tap Share, then Add to Home Screen, open the new icon and sign in.':!ok?'This browser cannot receive phone alerts. Use Chrome on Android, or the Home Screen app on iPhone.':Notification.permission==='denied'?'Notifications are blocked. Allow them in your browser or phone settings, then reload.':'';
  const m=App.modal(`<div class="list"><h2>Enable phone alerts</h2><p class="muted">You will be alerted even when this page is closed.</p><p class="small" data-h></p><button class="btn primary" data-on>Enable phone alerts</button><button class="btn" data-skip hidden>Continue for now</button></div>`);
  const q=s=>m.querySelector(s),fail=t=>{q('[data-h]').textContent=t;q('[data-skip]').hidden=false};
  m.dataset.lock=1;q('[data-skip]').onclick=()=>m.close();
  if(help){q('[data-on]').hidden=true;fail(help)}
  q('[data-on]').onclick=async()=>{try{if(await Notification.requestPermission()!=='granted')return fail('Permission was not given. Allow notifications in settings.');
    await sync();m.close();await sb.rpc('push_test')}catch(e){fail(e.message)}}}
function message(p){
  const m=App.modal(`<div class="list"><h2>Message from admin</h2><p class="muted small" data-w></p><div data-l></div><button class="btn primary">Close</button></div>`);
  m.style.zIndex=9999;m.querySelector('button').onclick=()=>m.close();
  m.querySelector('[data-w]').textContent=`Page ${p.page_number} · Note ${p.note}`;
  sb.from('admin_messages').select('body,created_at').eq('callout_id',p.callout_id).order('created_at').then(({data})=>(data||[{body:p.preview}]).forEach(x=>{
    const d=document.createElement('p');d.dir='auto';d.style.whiteSpace='pre-wrap';d.textContent=x.body;m.querySelector('[data-l]').append(d)}))}
function open(n){const p=n.payload||{};
  if(App.me.role!=='researcher'){if(p.page_id&&typeof Review!=='undefined')Review.open(p.page_id,{cid:p.callout_id});return}
  if(p.page_id&&App.cur?.id!==p.page_id||!document.querySelector('.vw')){
    if(document.querySelector('.vw'))history.back();
    let t=0;const go=()=>{const c=document.querySelector(`.pc2[data-id="${p.page_id}"]`);c?c.click():++t<20&&setTimeout(go,300)};p.page_id&&setTimeout(go,300)}
  if(n.kind==='admin_message')message(p)}
async function byId(id){const{data}=await sb.from('notifications').select('id,kind,payload').eq('id',id).maybeSingle();if(!data)return;
  await sb.from('notifications').update({read_at:new Date().toISOString()}).eq('id',id);open(data)}
ok&&navigator.serviceWorker.addEventListener('message',e=>{const id=e.data?.rsOpen;if(!id)return;App.me?byId(id):want=id});
const start=App.notify.start;
App.notify.start=me=>{const r=start(me);if(uid!==me.id){uid=me.id;setTimeout(()=>{gate();if(want){byId(want);want=null}},900)}return r};
const reset=App.notify.reset;App.notify.reset=()=>{uid=null;reset()};
document.addEventListener('visibilitychange',()=>{document.visibilityState==='visible'&&navigator.clearAppBadge?.().catch(()=>{})});
/* admin only: send a message to the researcher who wrote the note */
addEventListener('DOMContentLoaded',()=>{if(typeof Thread==='undefined')return;const mount=Thread.mount;
  Thread.mount=(host,c,ctx)=>{mount(host,c,ctx);if(App.me.role!=='admin')return;
    const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Message researcher';
    b.onclick=()=>{const m=App.modal(`<form class="list"><h2>Message researcher</h2><textarea dir="auto" rows="4" maxlength="1000" required></textarea><div class="row"><button class="btn primary sp">Send</button><button type="button" class="btn">Cancel</button></div></form>`);
      m.style.zIndex=9999;m.querySelector('[type=button]').onclick=()=>m.close();
      m.querySelector('form').onsubmit=async e=>{e.preventDefault();const{error}=await sb.rpc('send_admin_message',{p_callout:c.id,p_text:m.querySelector('textarea').value});
        if(error)return toast(error.message,1);m.close();toast('Sent to researcher')}};
    host.insertBefore(b,host.querySelector('.comp'))}});
App.push={open,off};
})();

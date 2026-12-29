/* Shared core: one sign-in for everyone, role-based routing, password flow, icons, overlays, safe-refresh watcher.
   Notifications (bell, sound, pop-ups) live in notify.js. */
(()=>{
const URL_='https://esolgvxzeylgtswawrru.supabase.co',KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVzb2xndnh6ZXlsZ3Rzd2F3cnJ1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1NzE2MzYsImV4cCI6MjExMjE0NzYzNn0.NvgMwq1CFg0NmBsATWSvwvMu_hhdgecf-wV5al7YLyo';
const sb=supabase.createClient(URL_,KEY);
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const app=()=>$('#app');
function toast(m,bad){const t=document.createElement('div');t.className='toast'+(bad?' bad':'');t.textContent=m;document.body.append(t);setTimeout(()=>t.classList.add('out'),3200);setTimeout(()=>t.remove(),3700)}
async function rpc(fn,a){const{data,error}=await sb.rpc(fn,a);if(error)throw error;return data}
const IC={finger:'M9 14V4.5a1.75 1.75 0 0 1 3.5 0V11a1.6 1.6 0 0 1 3.2 0v1a1.6 1.6 0 0 1 3.200 0v3.500c0 3.800-2.500 6.500-6 6.500-2.700 0-4.200-1.300-5.700-3.700l-2-3.300a1.650 1.650 0 0 1 2.700-1.900L9 15',more:'M5 12h.01M12 12h.01M19 12h.01',disk:'M4 7c0-4 16-4 16 0s-16 4-16 0v10c0 4 16 4 16 0V7M4 12c0 4 16 4 16 0',search:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',move:'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',pen:'M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19l-4 1zM14 7l3 3',erase:'M8 20h12M5.5 13.5l7-7a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3L11 20H8.5l-3-3a2 2 0 0 1 0-3.5z',undo:'M9 14L4 9l5-5M4 9h9a6 6 0 0 1 0 12h-2',redo:'M15 14l5-5-5-5M20 9h-9a6 6 0 0 0 0 12h2',snap:'M4 4h9v9H4zM17 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',auto:'M4 5h16v11H9l-5 4V5zM12 8v5M9.5 10.5h5',focus:'M4 6h16M4 18h16M3 10h18v4H3z',clean:'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 4 10 6a13 13 0 0 1-3 3.8M6.4 7.8A13 13 0 0 0 2 12c1 2 5 6 10 6a9.7 9.7 0 0 0 3.2-.6',theme:'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',minus:'M5 12h14',plus:'M12 5v14M5 12h14',fit:'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',check:'M5 13l4 4L19 7',down:'M6 9l6 6 6-6',tools:'M4 7h16M4 12h16M4 17h16',panel:'M4 4h16v16H4zM14 4v16',expandall:'M7 8l5-5 5 5M7 16l5 5 5-5',collapseall:'M7 4l5 5 5-5M7 20l5-5 5 5',expand:'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7',
  prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',up:'M5 15l7-7 7 7',bell:'M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0',at:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1',layers:'M12 3l9 5-9 5-9-5 9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',pin:'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.800 12 21 12 21zM12 7.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',goto:'M5 9h14M5 15h14M10 4L8 20M16 4l-2 16',go:'M7 17L17 7M8 7h9v9',inbox:'M4 13l2.500-8h11L20 13M4 13v6h16v-6M4 13h5l1 2h4l1-2h5',x:'M6 6l12 12M18 6L6 18',vol:'M4 9v6h4l5 4V5L8 9H4zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11',mute:'M4 9v6h4l5 4V5L8 9H4zM17 9l5 6M22 9l-5 6',
  star:'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z',calendar:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',send:'M3 11l18-8-8 18-2-8-8-2z',
  lock:'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',unlock:'M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.500-2',users:'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.300 2.700-6 6-6s6 2.700 6 6M17 11a2.500 2.500 0 1 0 0-5M17.500 14.200c2.200.5 3.500 2.400 3.500 5.800',tick:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12.500l3 3 5-6',clip:'M20 11.500l-8 8a5 5 0 0 1-7-7l8.500-8.500a3.500 3.500 0 0 1 5 5L10 17.500a2 2 0 0 1-3-3l7.500-7.500'};
const icon=(k,s=18)=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[k]}"/></svg>`;
const btn=(id,k,label,x='',cls='')=>`<button class="ib2 ${cls}" id="${id}" ${x} title="${label}" aria-label="${label}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[k]}"/></svg><small>${label}</small></button>`;
const ago=t=>{if(!t)return'';const s=(Date.now()-new Date(t))/1e3;return s<60?'just now':s<3600?Math.floor(s/60)+' min':s<86400?Math.floor(s/3600)+' h':new Date(t).toLocaleDateString(undefined,{day:'numeric',month:'short'})};
const App={compact:()=>innerWidth<1000,sb,$,esc,toast,rpc,btn,icon,ago,cfg:null,me:null,beforeReload:async()=>{const c=App.cur;if(!c||!document.querySelector('.vw'))return;
  try{c.flush&&await c.flush()}catch{}
  try{sessionStorage.setItem('rs.resume',JSON.stringify({u:App.me.id,id:c.id,s:c.V.s,tx:c.V.tx,ty:c.V.ty}))}catch{}}};
/* where you were before a safe refresh */
App.peek=()=>{try{const r=JSON.parse(sessionStorage.getItem('rs.resume'));return r&&r.u===App.me?.id?r:null}catch{return null}};
App.take=id=>{const r=App.peek();if(!r||r.id!==id)return null;sessionStorage.removeItem('rs.resume');return r};
let uid=null,chan=null,verChan=null,baseVer=null,verUid=null,nch=null;
/* A text box takes the direction of its first strong letter, so Arabic types right-to-left and the caret sits on the right side.
   Tags (@name) are skipped. Extra elements (the coloured mirror behind a reply box) follow the same direction. */
const RTLC=/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/,LTRC=/[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]/;
App.dirOf=t=>{for(const ch of String(t||'').replace(/@[\p{L}\p{N}_.-]+/gu,'')){if(RTLC.test(ch))return'rtl';if(LTRC.test(ch))return'ltr'}return null};
App.bidi=(ta,...mirrors)=>{let last='auto';
  const set=()=>{const d=App.dirOf(ta.value);if(d)last=d;const v=ta.value?last:'auto';[ta,...mirrors.filter(Boolean)].forEach(x=>{if(x.dir!==v)x.dir=v})};
  ['input','compositionend','change'].forEach(ev=>ta.addEventListener(ev,set));set();return set};
/* full-size look at an attached picture */
/* from: the element that was tapped; the picture grows out of it and shrinks back into it */
App.lightbox=(src,name,from)=>{const m=document.createElement('div');m.className='lbx';m.innerHTML='<img alt=""><button class="lbc" aria-label="Close">×</button><div class="lbn"></div>';
  m.querySelector('img').src=src;m.querySelector('.lbn').textContent=name||'';
  const im=m.querySelector('img'),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;let shut=false;
  const path=()=>{const a=from.getBoundingClientRect(),b=im.getBoundingClientRect();return a.width&&b.width?{transform:`translate(${a.left+a.width/2-b.left-b.width/2}px,${a.top+a.height/2-b.top-b.height/2}px) scale(${a.width/b.width},${a.height/b.height})`}:{opacity:0}};
  const close=()=>{if(shut)return;shut=true;document.removeEventListener('keydown',kd,true);if(!from||calm||!from.isConnected)return m.remove();
    m.classList.add('bye');im.animate([{transform:'none'},path()],{duration:240,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'});setTimeout(()=>m.remove(),230)},kd=e=>{if(e.key==='Escape'){e.stopPropagation();close()}};
  m.onclick=e=>{if(from||e.target.tagName!=='IMG')close()};document.addEventListener('keydown',kd,true);if(from)m.classList.add('grow');document.body.append(m);
  if(from&&!calm)im.decode().catch(()=>{}).then(()=>{if(!shut)im.animate([path(),{transform:'none'}],{duration:340,easing:'cubic-bezier(.2,.9,.25,1.08)'})})};
/* every role hears about tags, assignments and page events through one realtime channel */
function watchNotes(me){nch&&sb.removeChannel(nch);
  nch=sb.channel('notes-'+me.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications',filter:'user_id=eq.'+me.id},p=>App.notify.push(p.new)).subscribe()}

App.modal=(html,cls='')=>{const m=document.createElement('div');m.className='mdl';m.innerHTML=`<div class="glass card ${cls}" style="width:min(30rem,100%);max-height:90vh;overflow:auto">${html}</div>`;
  document.body.append(m);m.close=()=>m.remove();m.addEventListener('pointerdown',e=>{if(e.target===m&&!m.dataset.lock)m.remove()});return m};
/* Full-screen layers share the browser Back button: Back closes only the top-most layer.
   {replace:true} reuses the history entry of the layer being swapped out (used by next / previous page). */
const OV=[];
addEventListener('popstate',()=>{const t=OV.pop();if(t){App.popped=true;setTimeout(()=>App.popped=false,50);t.fin(false)}});
App.overlay=(el,onClose,o={})=>{let done=false,pushed=false;
  const rec={fin:sw=>{if(done)return;done=true;const i=OV.indexOf(rec);if(i>=0)OV.splice(i,1);el.remove();onClose&&onClose(sw)}};
  try{if(!o.replace)history.pushState({ov:1},'');pushed=true}catch{}
  OV.push(rec);
  return{close:()=>{if(done)return;pushed&&OV[OV.length-1]===rec?history.back():rec.fin(false)},swap:()=>rec.fin(true)}};
App.fn=async body=>{body={app_url:/^https?:/.test(location.protocol)?location.origin+location.pathname:'',...body};const{data,error}=await sb.functions.invoke('manage-user',{body});
  if(error){let msg=error.message;try{msg=(await error.context.json()).error||msg}catch{}throw new Error(msg)}
  if(data?.error)throw new Error(data.error);return data};

async function signOut(){try{await App.beforeReload()}catch{}
  try{await Promise.race([App.push?.off(),new Promise(r=>setTimeout(r,2000))])}catch{}
  try{await Promise.race([sb.auth.signOut({scope:'local'}),new Promise(r=>setTimeout(r,2500))])}catch{}
  try{Object.keys(localStorage).filter(k=>/^sb-.*-auth-token/.test(k)).forEach(k=>localStorage.removeItem(k))}catch{}
  location.replace(location.pathname)}
function authView(){
  document.body.classList.add('landing');document.body.classList.remove('zen','night');
  app().innerHTML=Landing.html(App.cfg.title);Landing.mount($('#ld'));
  Install.mount();
  const T=$('#go .sl-t'),A=$('#go .sl-a');let req=false;
  $('#fp').onclick=()=>{req=!req;$('#pwl').hidden=req;$('#pw').required=!req;T.textContent=req?'Send request':'Sign in';A.textContent=req?'أرسل':'ادخل';
    $('#fp').textContent=req?'Back to sign in':'Need a password? Request one';
    $('#ah').textContent=req?'Type your registered email. Your admin will be notified and will send you a password.':'Sign in with the email your admin registered.'};
  $('#af').onsubmit=async e=>{e.preventDefault();const go=$('#go');go.disabled=true;const email=$('#em').value.trim();
    try{if(req){await rpc('request_password',{p_email:email});toast('Request sent. Your admin will send you a password.');$('#fp').click()}
      else{const{error}=await sb.auth.signInWithPassword({email,password:$('#pw').value});if(error)throw error}}
    catch(er){toast(er.message,1)}go.disabled=false}
}
function pwModal(title,forced){
  const m=App.modal(`<form id="pf" class="list"><h2>${esc(title)}</h2>${forced?'<p class="muted small">You signed in with a temporary password. Choose your own now. You can set it only once, so remember it. If you forget it, ask your admin for a new one from the sign-in page.</p>':''}
  <input id="np" type="password" minlength="8" required placeholder="New password (8+ characters)" autocomplete="new-password">
  <div class="row"><button class="btn primary sp">Save password</button>${forced?'':'<button type="button" class="btn" id="cx">Cancel</button>'}</div></form>`);
  if(forced)m.dataset.lock=1;else m.querySelector('#cx').onclick=()=>m.close();
  m.querySelector('#pf').onsubmit=async e=>{e.preventDefault();const{error}=await sb.auth.updateUser({password:m.querySelector('#np').value});
    if(error)return toast(error.message,1);try{await rpc('password_changed')}catch{}toast('Password saved');m.close()};
}
function msgView(me,title,text){
  document.body.classList.remove('landing');
  app().innerHTML=`<main class="center"><div class="glass card auth"><h1>${esc(title)}</h1><p class="muted">${esc(text)}</p><p class="small muted">${esc(me.email||'')}</p><button class="btn" id="so">Sign out</button></div></main>`;
  $('#so').onclick=signOut;
}
function watchSelf(me){chan&&sb.removeChannel(chan);
  chan=sb.channel('self-'+me.id).on('postgres_changes',{event:'UPDATE',schema:'public',table:'profiles',filter:'id=eq.'+me.id},()=>route()).subscribe()}
function shell(me){
  document.body.classList.remove('landing');
  app().innerHTML=`<header class="bar glass"><b class="brand">${esc(App.cfg.title)}</b><span class="sp"></span>
  <span class="who"><i class="dot" style="background:${esc(me.color||'#888')}"></i> <span class="wn">${esc(me.full_name||me.email)}</span> <span class="chip">${esc(me.role)}</span></span>
  <span id="bell"></span><button class="btn" id="install-app" hidden>Install app</button><button class="btn" id="so">Sign out</button></header><main class="wrap wide" id="view"></main>`;
  Install.mount();$('#so').onclick=signOut;App.notify.mount($('#bell'));
}
async function watchVersion(me){
  if(verUid===me.id&&verChan)return;verUid=me.id;
  const{data}=await sb.from('app_version').select('*').eq('id',1).single();baseVer=data?.version;
  verChan&&sb.removeChannel(verChan);
  verChan=sb.channel('ver').on('postgres_changes',{event:'UPDATE',schema:'public',table:'app_version'},p=>{
    if(p.new.version===baseVer||$('.upd'))return;
    const b=document.createElement('div');b.className='upd glass';b.innerHTML=`<span>${esc(p.new.note||'A new version is ready.')}</span><button class="btn primary">Refresh</button>`;
    b.querySelector('button').onclick=async()=>{await App.beforeReload();location.reload()};document.body.append(b)}).subscribe();
}
async function route(){try{await route0()}catch(e){msgView({},'Something went wrong',(e&&e.message)||String(e))}}
async function route0(){
  const{data:{session}}=await sb.auth.getSession();
  if(!session){chan&&sb.removeChannel(chan);nch&&sb.removeChannel(nch);verChan&&sb.removeChannel(verChan);chan=nch=verChan=null;verUid=null;App.me=null;App.notify.reset();document.body.classList.remove('zen');return authView()}
  const{data:me}=await sb.from('profiles').select('*').eq('id',session.user.id).single();
  if(!me)return msgView({email:session.user.email},'No access yet','This email is not registered. Ask your admin to add you.');
  watchSelf(me);
  if(!me.active)return msgView(me,'Access paused','Your account is not active. Please contact your admin.');
  const open=App.cfg.apps[me.role];
  if(!open)return msgView(me,'No workspace','Your role has no workspace yet.');
  App.me=me;document.body.classList.toggle('zen',me.role==='researcher');
  if(me.role==='researcher'&&typeof R!=='undefined')R.initTheme();
  shell(me);App.notify.start(me);watchVersion(me);watchNotes(me);open(me,$('#view'));
  const back=App.peek();if(back&&me.role!=='researcher')Review.open(back.id);
  if(me.must_change_password&&!$('.mdl'))pwModal('Choose your own password',true);
}
App.boot=cfg=>{App.cfg=cfg;
  let booted=false;sb.auth.onAuthStateChange((ev,s)=>{const id=s?.user?.id||null;if(booted&&id===uid)return;booted=true;uid=id;setTimeout(route,0)})};
App.pwModal=pwModal;
window.App=App;
})();
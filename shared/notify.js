/* Notifications: inside the app, with no email. Phone alerts for the installed app are in push.js.
   A bell with an unread count and a list (tags show up here), animated pop-ups, and a sound you can choose or upload. */
(()=>{
const{sb,esc,icon,ago}=App;
const KIND=n=>/^mention|^tag/.test(n.kind)?'mention':/^assign/.test(n.kind)?'assigned':/^page_sub/.test(n.kind)?'submitted':/^edit_/.test(n.kind)?'edit':/^remind|^due/.test(n.kind)?'reminder':/^pages_/.test(n.kind)?'pages':'other';
const KIC={mention:'at',assigned:'go',submitted:'check',edit:'pen',reminder:'clock',pages:'calendar',other:'bell'};
/* ---------- sound ---------- */
const SK='rs.sound',FK='rs.sound.file',DEF={on:true,vol:.7,tone:'chime'};
const TONES={chime:{n:'Chime',s:[[880,0,.22],[1318,.13,.36]]},pop:{n:'Pop',s:[[520,0,.1],[780,.06,.14]]},bell:{n:'Bell',s:[[1047,0,.8],[2093,0,.4,.35],[3140,0,.2,.15]]},
  soft:{n:'Soft',s:[[392,0,.3],[523,.16,.42]]},triple:{n:'Triple',s:[[660,0,.1],[880,.12,.1],[1100,.24,.2]]},drop:{n:'Drop',s:[[1200,0,.08],[700,.07,.16],[420,.16,.26]]}};
const readP=()=>{try{return{...DEF,...JSON.parse(localStorage.getItem(SK)||'{}')}}catch{return{...DEF}}};
let P=readP(),ctx=null;
const saveP=()=>{try{localStorage.setItem(SK,JSON.stringify(P))}catch{}};
const file=()=>{try{return localStorage.getItem(FK)}catch{return null}};
const audio=()=>{if(!ctx){const C=window.AudioContext||window.webkitAudioContext;if(C)ctx=new C()}return ctx};
['pointerdown','keydown','touchstart'].forEach(e=>addEventListener(e,()=>{const a=audio();a&&a.state==='suspended'&&a.resume()},{passive:true}));
function synth(name,vol){const a=audio();if(!a)return;a.state==='suspended'&&a.resume();const t0=a.currentTime;
  (TONES[name]||TONES.chime).s.forEach(([f,st,d,g=1])=>{const o=a.createOscillator(),gn=a.createGain(),v=Math.max(.0002,.3*vol*g);o.type='sine';o.frequency.value=f;o.connect(gn);gn.connect(a.destination);
    gn.gain.setValueAtTime(.0001,t0+st);gn.gain.exponentialRampToValueAtTime(v,t0+st+.02);gn.gain.exponentialRampToValueAtTime(.0001,t0+st+d);o.start(t0+st);o.stop(t0+st+d+.05)})}
function play(o={}){const s={...P,...o};if(!s.on&&!o.force)return;
  try{if(s.tone==='custom'&&file()){const a=new Audio(file());a.volume=Math.min(1,s.vol);a.play().catch(()=>synth('chime',s.vol));return}synth(s.tone,s.vol)}catch{}}
/* ---------- state ---------- */
const N={uid:null,items:[],unread:0,loaded:false,open:false,tab:'all',extra:0};
let host=null,panel=null,stack=null;
const title=()=>{const n=N.unread+N.extra;document.title=(n?`(${n}) `:'')+(App.cfg?.title||'Research Space')};
function badge(){const b=host&&host.querySelector('.bn');if(!b)return;b.textContent=N.unread>99?'99+':N.unread;b.classList.toggle('on',N.unread>0);b.classList.remove('pop');void b.offsetWidth;if(N.unread)b.classList.add('pop');title()}
function ring(){const b=host&&host.querySelector('.bellb');if(!b)return;b.classList.remove('ring');void b.offsetWidth;b.classList.add('ring')}
const txt=n=>n.payload?.preview||'';
const when=t=>ago(t);
/* ---------- list in the panel ---------- */
function rows(){const L=N.items.filter(n=>N.tab==='all'||KIND(n)==='mention');
  return L.map(n=>`<div class="ni ${n.read_at?'':'unread'}" data-id="${esc(n.id)}" role="button" tabindex="0">${'<span class="nic k-'+KIND(n)+'">'+icon(KIC[KIND(n)],16)+'</span>'}<span class="nbd"><b>${esc(n.title)}</b>${txt(n)?`<small dir="auto">${esc(txt(n))}</small>`:''}</span><span class="ntm">${esc(when(n.created_at))}</span>${n.read_at?'':'<i class="nd"></i>'}<span class="nacts"><button data-na="rd" title="${n.read_at?'Mark unread':'Mark read'}" aria-label="${n.read_at?'Mark unread':'Mark read'}">${icon(n.read_at?'bell':'check',14)}</button><button data-na="x" title="Ignore: clear from inbox" aria-label="Ignore">${icon('x',14)}</button></span></div>`).join('')
    ||`<div class="nempty">${icon('bell',34)}<span>${N.tab==='mention'?'Nobody has tagged you yet.':'You are all caught up.'}</span></div>`}
function draw(){if(!panel)return;const nm=N.items.filter(n=>KIND(n)==='mention'&&!n.read_at).length;
  panel.querySelector('.nlist').innerHTML=rows();panel.querySelector('[data-tab=mention] small').textContent=nm?nm:'';
  panel.querySelectorAll('.ntab').forEach(b=>b.classList.toggle('on',b.dataset.tab===N.tab));
  panel.querySelector('.nsnd').innerHTML=icon(P.on?'vol':'mute',16)+`<span>${P.on?'Sound on':'Sound off'}</span>`;
  panel.querySelectorAll('.ni').forEach(b=>{const n=()=>N.items.find(x=>x.id===b.dataset.id);
    b.onclick=e=>{const a=e.target.closest('[data-na]');if(!a)return go(n());e.stopPropagation();a.dataset.na==='x'?dismiss(n()):toggleRead(n())};
    b.onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target===b){e.preventDefault();go(n())}}})}
async function loadItems(){const{data,error}=await sb.from('notifications').select('id,kind,title,payload,created_at,read_at').eq('user_id',N.uid).order('created_at',{ascending:false}).limit(40);
  if(error){App.toast(error.message,1);return}N.items=data||[];N.loaded=true;draw()}
function build(){panel=document.createElement('div');panel.className='npanel glass';
  panel.innerHTML=`<div class="nh"><b>Notifications</b><span class="sp"></span><button class="ib" data-all>Mark all read</button><button class="ib" data-clr title="Remove every read notification">Clear read</button><button class="ib" data-cfg title="Sound settings" aria-label="Sound settings">${icon('vol',16)}</button></div>
  <div class="ntabs"><button class="ntab on" data-tab="all">All</button><button class="ntab" data-tab="mention">Tags <small></small></button></div><div class="nlist"></div>
  <div class="nf"><button class="ib nsnd"></button><span class="muted small">Alerts show here only. No emails or phone messages.</span></div>`;
  document.body.append(panel);
  panel.querySelectorAll('.ntab').forEach(b=>b.onclick=()=>{N.tab=b.dataset.tab;draw()});
  panel.querySelector('[data-all]').onclick=markAll;panel.querySelector('[data-clr]').onclick=clearRead;panel.querySelector('[data-cfg]').onclick=settings;
  panel.querySelector('.nsnd').onclick=()=>{P.on=!P.on;saveP();draw();if(P.on)play()}}
function toggle(force){const on=force??!N.open;if(on===N.open)return;N.open=on;
  if(on){if(!panel)build();stack&&stack.replaceChildren();draw();requestAnimationFrame(()=>panel.classList.add('in'));if(!N.loaded)loadItems();
    setTimeout(()=>document.addEventListener('pointerdown',away,true),0)}
  else{document.removeEventListener('pointerdown',away,true);panel&&panel.classList.remove('in')}
  host&&host.querySelector('.bellb')?.setAttribute('aria-expanded',on)}
const away=e=>{if(panel&&!panel.contains(e.target)&&!host.contains(e.target))toggle(false)};
/* ---------- reading ---------- */
async function markRead(n){if(!n||n.read_at||String(n.id).startsWith('local-'))return;n.read_at=new Date().toISOString();N.unread=Math.max(0,N.unread-1);badge();draw();
  const{error}=await sb.from('notifications').update({read_at:n.read_at}).eq('id',n.id);if(error)App.toast(error.message,1)}
async function markAll(){if(!N.unread)return;const now=new Date().toISOString();N.items.forEach(n=>n.read_at=n.read_at||now);N.unread=0;badge();draw();
  const{error}=await sb.from('notifications').update({read_at:now}).eq('user_id',N.uid).is('read_at',null);if(error)App.toast(error.message,1);document.dispatchEvent(new CustomEvent('rs-notify-read'))}
/* read / unread toggle and Ignore (removes the notification from this person's list) */
async function toggleRead(n){if(!n||String(n.id).startsWith('local-'))return;if(!n.read_at)return markRead(n);
  n.read_at=null;N.unread++;badge();draw();
  const{error}=await sb.from('notifications').update({read_at:null}).eq('id',n.id);if(error)App.toast(error.message,1)}
async function dismiss(n){if(!n)return;const i=N.items.indexOf(n);if(i>=0)N.items.splice(i,1);if(!n.read_at){N.unread=Math.max(0,N.unread-1)}badge();draw();
  if(String(n.id).startsWith('local-'))return;
  const{error}=await sb.from('notifications').delete().eq('id',n.id);
  if(error){if(i>=0)N.items.splice(i,0,n);if(!n.read_at)N.unread++;badge();draw();App.toast('Could not clear it: '+error.message+' (check the delete rule on the notifications table)',1)}}
async function clearRead(){const gone=N.items.filter(n=>n.read_at&&!String(n.id).startsWith('local-'));if(!gone.length)return App.toast('No read notifications to clear');
  const keep=N.items;N.items=N.items.filter(n=>!n.read_at);draw();
  const{error}=await sb.from('notifications').delete().eq('user_id',N.uid).not('read_at','is',null);
  if(error){N.items=keep;draw();return App.toast('Could not clear: '+error.message+' (check the delete rule on the notifications table)',1)}App.toast('Read notifications cleared')}
/* opening a thread clears the tags / assignments that pointed at it */
async function readFor(cid){if(!N.uid||!cid)return;const now=new Date().toISOString();
  const{data,error}=await sb.from('notifications').update({read_at:now}).eq('user_id',N.uid).is('read_at',null).filter('payload->>callout_id','eq',cid).select('id');
  if(error){App.toast('Could not mark this tag as read: '+error.message,1);return}
  if(data&&data.length){N.unread=Math.max(0,N.unread-data.length);N.items.forEach(i=>{if(data.some(d=>d.id===i.id))i.read_at=now});badge();draw()}}
function go(n){if(!n)return;markRead(n);toggle(false);const p=n.payload||{};
  if(App.me&&App.push)App.push.open(n)}
/* ---------- pop-up on arrival ---------- */
function pop(n){if(!stack){stack=document.createElement('div');stack.className='ntf-stack';document.body.append(stack)}
  while(stack.children.length>=4)stack.firstElementChild.remove();
  const e=document.createElement('div'),k=KIND(n);e.className='ntf';e.style.setProperty('--dur','6500ms');
  e.innerHTML=`<span class="nic k-${k}">${icon(KIC[k],18)}</span><div class="nbd"><b>${esc(n.title)}</b>${txt(n)?`<small dir="auto">${esc(txt(n))}</small>`:''}</div><button class="ntx" aria-label="Dismiss">${icon('x',14)}</button><i class="npr"></i>`;
  const kill=()=>{if(!e.isConnected||e.classList.contains('out'))return;e.classList.add('out');setTimeout(()=>e.remove(),320)};
  let t=setTimeout(kill,6500);e.onmouseenter=()=>{clearTimeout(t);e.classList.add('hold')};e.onmouseleave=()=>{e.classList.remove('hold');t=setTimeout(kill,2500)};
  e.querySelector('.ntx').onclick=ev=>{ev.stopPropagation();kill()};e.onclick=()=>{kill();go(N.items.find(x=>x.id===n.id)||n)};
  stack.append(e)}
function push(n){if(!n||n.user_id&&N.uid&&n.user_id!==N.uid)return;
  if(N.items.some(i=>i.id===n.id))return;
  N.items.unshift(n);if(N.items.length>60)N.items.length=60;if(!n.read_at)N.unread++;
  badge();ring();pop(n);play();draw();document.dispatchEvent(new CustomEvent('rs-notify',{detail:n}))}
/* a pop-up that is not saved (for example "your pages are due soon") */
function local(n){ring();pop({id:'local-'+Date.now(),kind:n.kind||'reminder',title:n.title,payload:{preview:n.preview||''}});play()}
/* ---------- sound settings ---------- */
function settings(){
  const cur=()=>P.tone==='custom'&&file()?'custom':P.tone,nameOf=()=>{try{return localStorage.getItem(FK+'.name')||'Your sound'}catch{return'Your sound'}};
  const m=App.modal(`<div class="list"><h2>Notification sound</h2><p class="muted small">Alerts appear inside the app with a sound. If phone alerts are on, the installed app also sends them to your phone. Nothing is sent by email. This sound choice is saved on this device.</p>
  <label class="check"><input type="checkbox" id="s1" ${P.on?'checked':''}><span><b>Play a sound</b></span></label>
  <label class="small muted">Volume<input id="s2" type="range" min="0.1" max="1" step="0.05" value="${P.vol}"></label>
  <div class="tones" id="s3"></div>
  <div class="row"><button class="btn" id="s4">Upload my own sound</button><input id="s5" type="file" accept="audio/*" hidden><span class="small muted" id="s6"></span></div>
  <div class="row"><span class="sp"></span><button class="btn primary" id="s7">Done</button></div></div>`);
  const q=s=>m.querySelector(s),tones=()=>{q('#s3').innerHTML=Object.entries(TONES).map(([k,v])=>`<button class="tn ${cur()===k?'on':''}" data-k="${k}">${esc(v.n)}<span>${icon('vol',14)}</span></button>`).join('')+(file()?`<button class="tn ${cur()==='custom'?'on':''}" data-k="custom">${esc(nameOf())}<span>${icon('vol',14)}</span></button>`:'');
    q('#s3').querySelectorAll('.tn').forEach(b=>b.onclick=()=>{P.tone=b.dataset.k;saveP();tones();play({force:1})});q('#s6').textContent=file()?'Using: '+nameOf():''};
  tones();q('#s1').onchange=e=>{P.on=e.target.checked;saveP();draw()};q('#s2').onchange=e=>{P.vol=+e.target.value;saveP();play({force:1})};
  q('#s4').onclick=()=>q('#s5').click();
  q('#s5').onchange=e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(!/^audio\//.test(f.type))return App.toast('Choose an audio file',1);if(f.size>400*1024)return App.toast('Keep the sound under 400 KB (a short clip)',1);
    const r=new FileReader();r.onload=()=>{try{localStorage.setItem(FK,r.result);localStorage.setItem(FK+'.name',f.name.slice(0,40));P.tone='custom';saveP();tones();play({force:1})}catch{App.toast('This device could not store that sound. Try a shorter clip',1)}};r.readAsDataURL(f)};
  q('#s7').onclick=()=>m.close()}
/* a phone that slept may have missed live events: recount when the app comes back */
document.addEventListener('visibilitychange',async()=>{if(document.visibilityState!=='visible'||!N.uid)return;
  const{count,error}=await sb.from('notifications').select('id',{count:'exact',head:true}).eq('user_id',N.uid).is('read_at',null);
  if(error)return;N.unread=count||0;badge();N.loaded=false;if(N.open)loadItems()});
/* ---------- thread / inbox unread count (small RPC, no row transfer) ---------- */
const INB={n:0,set(n){INB.n=Math.max(0,n|0);document.dispatchEvent(new CustomEvent('rs-inbox',{detail:INB.n}))},async refresh(){try{const{data,error}=await sb.rpc('inbox_unread');if(!error)INB.set(data)}catch{}}};
const tabBadge=(b,n)=>{if(!b)return;let i=b.querySelector('.badge');if(!n){i&&i.remove();return}if(!i){i=document.createElement('span');i.className='badge';b.append(i)}if(i.textContent!=n){i.textContent=n;i.classList.remove('pop');void i.offsetWidth;i.classList.add('pop')}};
/* ---------- public ---------- */
App.notify={push,local,play,settings,readFor,markAll,
  mount(h){host=h;h.innerHTML=`<button class="btn bellb" aria-label="Notifications" aria-expanded="false" title="Notifications">${icon('bell',19)}<i class="bn"></i></button>`;
    h.querySelector('.bellb').onclick=()=>toggle();badge();if(panel&&N.open){panel.remove();panel=null;N.open=false}},
  async start(me){if(N.uid===me.id)return;N.uid=me.id;N.items=[];N.unread=0;N.loaded=false;badge();
    const{count}=await sb.from('notifications').select('id',{count:'exact',head:true}).eq('user_id',me.id).is('read_at',null);N.unread=count||0;badge()},
  reset(){N.uid=null;N.items=[];N.unread=0;N.loaded=false;N.extra=0;panel&&panel.remove();panel=null;N.open=false;document.title=App.cfg?.title||'Research Space'},
  setExtra(n){N.extra=n||0;title()}};
App.inbox=INB;App.tabBadge=tabBadge;
})();
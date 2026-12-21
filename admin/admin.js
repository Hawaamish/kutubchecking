/* Admin workspace: Inbox (requests, submissions, threads), Pages (manage, overview), People (accounts, team), Settings (tools, usage). */
const Admin=(()=>{
const{sb,$,esc,toast,rpc,icon,ago}=App;
const PAL=['#E63946','#F4A261','#E9C46A','#2A9D8F','#457B9D','#8E44AD','#E83E8C','#16A085','#D35400','#2C3E50','#6C5CE7','#00B894','#FD79A8','#0984E3','#B8860B','#7F8C8D','#6D28D9'];
const S={people:[],projects:[],batches:[],tab:'inbox',batch:null,pop:false};
const fail=e=>toast(e.message||String(e),1);
const initials=Mention.initials;
/* four tabs: [icon, label, views]. S.tab still names the view on screen. */
const GROUPS={inbox:['inbox','Inbox',[['inbox','Requests'],['threads','Threads']]],pages:['layers','Pages',[['pages','Manage'],['overview','Overview']]],
  people:['users','People',[['people','Accounts'],['team','Team']]],settings:['disk','Settings',[['settings']]]};
const groupOf=t=>Object.keys(GROUPS).find(k=>GROUPS[k][2].some(x=>x[0]===t));
const threadBadge=()=>{App.tabBadge($('#sub [data-v=threads]'),App.inbox.n);App.tabBadge($('#tabs [data-t=inbox]'),(S.n||0)+(App.inbox.n||0))};
const L={};const on=(ev,fn)=>{document.removeEventListener(ev,L[ev]);L[ev]=fn;document.addEventListener(ev,fn)};

function home(me,v){
  v.innerHTML=`<div class="atop"><nav class="tabs glass" id="tabs">${Object.entries(GROUPS).map(([k,g])=>`<button data-t="${k}">${icon(g[0],16)}${g[1]}</button>`).join('')}</nav>
    <input type="search" id="gs" class="glass" dir="auto" placeholder="Search notes and pages" aria-label="Search notes and pages"></div><nav class="subt" id="sub"></nav><section id="panes"></section>`;
  $('#gs').onkeydown=e=>{if(e.key==='Enter'){Search.set(e.target.value);e.target.value='';show('search')}};
  S.select=App.tabbar($('#tabs'));$('#tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>show(b.dataset.t));  /* a group's key is also its first view */
  S.cur=S.tab;try{history.replaceState({tab:S.tab},'')}catch{}
  if(!S.pop){S.pop=true;addEventListener('popstate',e=>{if(App.popped||document.querySelector('.vw')||document.querySelector('.mdl'))return;const t=e.state&&e.state.tab;if(t&&document.getElementById('tabs'))show(t,true)})}
  load().then(()=>show(S.tab,true));
  on('rs-notify',()=>{badge();if(S.tab==='inbox'&&$('#pane'))inbox($('#pane'));else if(S.tab!=='threads')App.inbox.refresh()});
  on('rs-inbox',threadBadge);
  on('rs-page-deleted',()=>{if(S.tab==='pages'&&$('#grid'))grid()});
  App.inbox.refresh();
}
async function load(){
  const[p,b,pj]=await Promise.all([sb.from('profiles').select('*').order('created_at'),sb.from('batches').select('*').order('created_at'),sb.from('projects').select('*').order('created_at')]);
  S.people=p.data||[];S.batches=b.data||[];S.projects=pj.data||[];if(!S.batches.some(x=>x.id===S.batch))S.batch=S.batches[S.batches.length-1]?.id||null;
}
function show(t,nopush){
  S.tab=t;if(!nopush&&t!==S.cur){try{history.pushState({tab:t},'')}catch{}}S.cur=t;Hub.unmount();
  const g=groupOf(t),subs=g?GROUPS[g][2]:[];S.select(g);
  $('#gs').hidden=t==='search';$('#sub').innerHTML=subs.length>1?subs.map(([k,l])=>`<button type="button" class="fb ${k===t?'on':''}" data-v="${k}">${l}</button>`).join(''):'';
  $('#sub').querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>show(b.dataset.v));threadBadge();badge();
  const R_={inbox,threads:p=>Hub.mount(p),search:p=>Search.mount(p),team:p=>Assign.team(p,S.people),people,pages,settings:p=>{tools(p);Usage.mount(p)},overview:p=>Insights.mount(p,{fresh:!nopush,search:()=>show('search')})};
  return App.swap($('#panes'),'pane',R_[t]);
}
/* ----- badge: one small request for all three counts ----- */
async function badge(){
  let c;try{c=await rpc('admin_counts')}catch{return}
  const n=(c.edits||0)+(c.passwords||0)+(c.submitted||0)+(c.feedback||0);S.n=n;threadBadge();App.notify.setExtra((c.edits||0)+(c.passwords||0));  /* feedback already counts in the bell */
}
/* ----- Inbox ----- */
async function inbox(el){
  const[er,pr,sub,fb]=await Promise.all([
    sb.from('edit_requests').select('id,message,created_at,page_id,pages(page_number,batches(name)),who:profiles!researcher_id(full_name,email,color)').eq('status','pending').order('created_at',{ascending:false}),
    sb.from('password_requests').select('id,email,created_at,profile_id,who:profiles!profile_id(full_name,color)').eq('status','pending').order('created_at',{ascending:false}),
    sb.from('notifications').select('id,title,payload,created_at,read_at').eq('user_id',App.me.id).eq('kind','page_submitted').order('created_at',{ascending:false}).limit(25),
    sb.from('feedback').select('id,category,message,created_at,resolved_at,who:profiles!researcher_id(full_name,email,color)').order('resolved_at',{ascending:false,nullsFirst:true}).order('created_at',{ascending:false}).limit(30)]);
  const E=er.data||[],P=pr.data||[],U=sub.data||[],need=E.length+P.length,unr=U.filter(n=>!n.read_at).length;
  const F=fb.data||[],open=F.filter(f=>!f.resolved_at).length,all=need+unr+open;
  const nm=w=>esc(w?.full_name||w?.email||'Someone');
  const row=(who,title,meta,body,acts,unread,id)=>`<div class="ixr ${unread?'unread':''}" ${id?`data-n="${id}"`:''}><i class="av" style="background:${esc(who?.color||'#888')}">${esc(initials(who?.full_name||who?.email||'?'))}</i><div class="ixb"><div class="ixt"><b>${title}</b><span class="muted small">${meta}</span></div>${body?`<div class="quote" dir="auto">${esc(body)}</div>`:''}<div class="row ixa">${acts}</div></div>${unread?'<i class="ud" title="Unread"></i>':''}</div>`;
  el.innerHTML=`<div class="hban ${all?'has':''}">${all?`<span class="hbi">${icon('inbox',22)}</span><div class="hbt"><div><b class="hbn">${all}</b> need${all===1?'s':''} your attention</div><div class="small">${need} to decide · ${open} feedback · ${unr} new submission${unr===1?'':'s'}</div></div>`:`<span class="hbi ok">${icon('check',22)}</span><div class="hbt"><div><b>All caught up</b></div><div class="small">Nothing needs you right now</div></div>`}<span class="sp"></span>${unr?'<button class="btn" id="mr">Mark submissions read</button>':''}</div>
  <div class="sec">Needs your action · ${need}</div><div class="ixl">
  ${E.map(r=>row(r.who,`${nm(r.who)} asks to edit Page ${r.pages?.page_number??'?'}`,`${esc(r.pages?.batches?.name||'')} · ${ago(r.created_at)}`,r.message,
    `<button class="btn primary" data-ok="${r.id}">Approve</button><button class="btn bad" data-no="${r.id}">Decline</button><button class="btn" data-v="${r.page_id}">View page</button>`,1)).join('')}
  ${P.map(r=>row(r.who,`${nm(r.who)} asks for a password`,`${esc(r.email)} · ${ago(r.created_at)}`,'',`<button class="btn primary" data-pw="${r.profile_id}">Send new password</button>`,1)).join('')}
  ${need?'':'<div class="glass card empty">You are all caught up.</div>'}</div>
  <div class="sec">Researcher feedback · ${open}</div><div class="ixl fbk">
  ${F.map(f=>row(f.who,`${nm(f.who)} sent ${f.category==='other'?'feedback':'a '+esc(f.category)}`,`${ago(f.created_at)}${f.resolved_at?' · done':''}`,f.message,
    `<button class="btn" data-fb="${f.id}" data-done="${f.resolved_at?0:1}">${f.resolved_at?'Reopen':'Mark done'}</button>`,!f.resolved_at)).join('')||`<div class="glass card empty">${fb.error?'Feedback could not be loaded. Run supabase/schema.sql once.':'No feedback yet.'}</div>`}</div>
  <div class="sec">Recently submitted</div><div class="ixl">
  ${U.map(n=>row({color:'#2A9D8F',full_name:'✓'},esc(n.title),ago(n.created_at),'',n.payload?.page_id?`<button class="btn" data-v="${n.payload.page_id}">View page</button>`:'',!n.read_at,n.id)).join('')||'<div class="glass card empty">No submissions yet.</div>'}</div>`;
  const done=async f=>{try{await f();await Promise.all([badge(),inbox(el)])}catch(e){fail(e)}};
  el.querySelectorAll('[data-ok]').forEach(b=>b.onclick=()=>done(async()=>{await rpc('decide_edit_request',{p_id:b.dataset.ok,p_approve:true,p_note:null});toast('Page reopened for the researcher')}));
  el.querySelectorAll('[data-no]').forEach(b=>b.onclick=()=>done(async()=>{await rpc('decide_edit_request',{p_id:b.dataset.no,p_approve:false,p_note:null});toast('Request declined')}));
  el.querySelectorAll('[data-pw]').forEach(b=>b.onclick=()=>done(async()=>creds(await App.fn({action:'reset_password',user_id:b.dataset.pw}),'New password ready')));
  el.querySelectorAll('[data-fb]').forEach(b=>b.onclick=()=>done(async()=>{const d=b.dataset.done==='1',now=new Date().toISOString();
    const{error}=await sb.from('feedback').update({resolved_at:d?now:null}).eq('id',b.dataset.fb);if(error)throw error;
    if(d)await sb.from('notifications').update({read_at:now}).eq('user_id',App.me.id).is('read_at',null).filter('payload->>feedback_id','eq',b.dataset.fb)}));
  el.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{const r=b.closest('[data-n]');
    if(r&&r.classList.contains('unread')){r.classList.remove('unread');r.querySelector('.ud')?.remove();sb.from('notifications').update({read_at:new Date().toISOString()}).eq('id',r.dataset.n).then(()=>badge())}Review.open(b.dataset.v)});
  const mr=$('#mr',el);mr&&(mr.onclick=()=>done(async()=>{const{error}=await sb.from('notifications').update({read_at:new Date().toISOString()}).eq('user_id',App.me.id).eq('kind','page_submitted').is('read_at',null);if(error)throw error}));
}
function creds(r,title){
  if(r.emailed){const m=App.modal(`<h2>${esc(title)}</h2><p>A temporary password was emailed to <b>${esc(r.email)}</b>.</p><p class="muted small">They will be asked to choose their own password at first sign-in. They can set it only once. If they forget it, they send a request from the sign-in page and you will see it here in the Inbox.</p><div class="row"><span class="sp"></span><button class="btn primary" id="dn">Done</button></div>`);m.querySelector('#dn').onclick=()=>m.close();return}
  const txt=`Research Space login\nEmail: ${r.email}\nTemporary password: ${r.password}\nYou will choose your own password after signing in (you can set it only once).`;
  const m=App.modal(`<h2>${esc(title)}</h2><p class="warn small">The email could not be sent${r.email_error?': '+esc(r.email_error):''}. Share this password with ${esc(r.email)} yourself. It is shown only once.</p><div class="pwbox">${esc(r.password)}</div>
  <div class="row" style="margin-top:.9rem"><button class="btn primary" id="cp">Copy details</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt)}">WhatsApp</a><span class="sp"></span><button class="btn" id="dn">Done</button></div>`);
  m.querySelector('#cp').onclick=async()=>{try{await navigator.clipboard.writeText(txt);toast('Copied')}catch{toast('Copy failed. Select the password and copy it',1)}};m.querySelector('#dn').onclick=()=>m.close();
}
/* ----- People ----- */
const taken=ex=>new Set(S.people.filter(x=>x.color&&x.active&&x.id!==ex).map(x=>x.color.toLowerCase()));
const swatches=(sel,ex)=>{const tk=taken(ex);return PAL.map(c=>`<button type="button" class="sw ${c===sel?'on':''}" data-c="${c}" style="background:${c}" ${tk.has(c.toLowerCase())?'disabled title="Taken"':''} aria-label="${c}"></button>`).join('')};
function people(el){
  const order={admin:0,reviewer:1,researcher:2},Lp=[...S.people].sort((a,b)=>order[a.role]-order[b.role]);
  el.innerHTML=`<div class="row"><h2 class="sp">People · ${Lp.length}</h2><button class="btn primary" id="iv">+ Invite person</button></div>
  <div class="list" style="margin-top:.8rem">${Lp.map(u=>`<div class="glass card row"><i class="dot" style="background:${esc(u.color||'#888')}"></i>
    <div class="sp"><b>${esc(u.full_name||u.email)}</b><div class="muted small">${esc(u.email)}${u.role!=='researcher'?` · tag with <b>@${esc(Mention.handleOf(u))}</b>`:''}</div></div>
    <span class="chip">${esc(u.role)}</span><span class="chip">${u.active?'active':'paused'}</span>
    <button class="btn" data-ed="${u.id}">Edit</button><button class="btn" data-pw="${u.id}">New password</button>
    ${u.id===App.me.id?'':`<button class="btn ${u.active?'bad':''}" data-id="${u.id}" data-a="${u.active?0:1}">${u.active?'Pause':'Restore'}</button><button class="btn bad" data-rm="${u.id}" title="Delete this account (needs your admin code)">${icon('trash',14)} Delete</button>`}</div>`).join('')}</div>`;
  $('#iv',el).onclick=invite;
  el.querySelectorAll('[data-rm]').forEach(b=>b.onclick=async()=>{if(await Danger.deleteUser(S.people.find(x=>x.id===b.dataset.rm))){await load();people(el)}});
  el.querySelectorAll('[data-ed]').forEach(b=>b.onclick=()=>editPerson(S.people.find(x=>x.id===b.dataset.ed)));
  el.querySelectorAll('[data-pw]').forEach(b=>b.onclick=async()=>{try{creds(await App.fn({action:'reset_password',user_id:b.dataset.pw}),'New password ready')}catch(e){fail(e)}});
  el.querySelectorAll('[data-id]').forEach(b=>b.onclick=async()=>{try{await rpc('set_user_active',{p_user:b.dataset.id,p_active:b.dataset.a==='1'});await load();people(el)}catch(e){fail(e)}});
}
function editPerson(u){
  const m=App.modal(`<div class="list"><h2>Edit person</h2><input id="en" value="${esc(u.full_name||'')}" placeholder="Full name"><select id="er">${['researcher','reviewer','admin'].map(r=>`<option value="${r}" ${r===u.role?'selected':''}>${r[0].toUpperCase()+r.slice(1)}</option>`).join('')}</select>
  <div><div class="small muted" style="margin-bottom:.35rem">Colour on pages and notes</div><div class="sws">${swatches(u.color,u.id)}</div></div><div class="row"><button class="btn primary" id="ok">Save</button><button class="btn" id="cx">Cancel</button></div></div>`);
  let col=u.color;m.querySelectorAll('.sw').forEach(s=>s.onclick=()=>{col=s.dataset.c;m.querySelectorAll('.sw').forEach(x=>x.classList.toggle('on',x===s))});m.querySelector('#cx').onclick=()=>m.close();
  m.querySelector('#ok').onclick=async()=>{const{error}=await sb.from('profiles').update({full_name:m.querySelector('#en').value.trim(),role:m.querySelector('#er').value,color:col}).eq('id',u.id);
    if(error)return fail(error.message.includes('profiles_color')?new Error('That colour is already taken'):error);m.close();toast('Saved');await load();people($('#pane'))};
}
function invite(){
  const m=App.modal(`<div class="list"><h2>Invite a person</h2><p class="muted small">A temporary password is emailed to them (see Settings → Email for the sender address). They choose their own password at first sign-in and can set it only once.</p>
  <input id="nm" placeholder="Full name"><input id="em" type="email" placeholder="Email"><select id="ro"><option value="researcher">Researcher</option><option value="reviewer">Reviewer</option><option value="admin">Admin</option></select>
  <div><div class="small muted" style="margin-bottom:.35rem">Their colour on pages and notes</div><div class="sws">${swatches()}</div></div>
  <div class="row"><button class="btn primary" id="ok">Create access</button><button class="btn" id="cx">Cancel</button></div></div>`);
  let col=null;m.querySelectorAll('.sw').forEach(s=>s.onclick=()=>{col=s.dataset.c;m.querySelectorAll('.sw').forEach(x=>x.classList.toggle('on',x===s))});
  m.querySelector('#cx').onclick=()=>m.close();
  m.querySelector('#ok').onclick=async e=>{if(!col)return toast('Pick a colour first',1);e.target.disabled=true;
    try{const r=await App.fn({action:'invite',email:m.querySelector('#em').value,full_name:m.querySelector('#nm').value.trim(),role:m.querySelector('#ro').value,color:col});
      m.close();creds(r,'Access created');await load();if(S.tab==='people')people($('#pane'))}catch(er){fail(er);e.target.disabled=false}};
}
/* ----- Pages: projects, revisions, upload, assign ----- */
const bOf=id=>S.batches.find(b=>b.id===id);
function projectBar(){
  const b=bOf(S.batch),pid=b?.project_id,revs=S.batches.filter(x=>x.project_id===pid).sort((a,c)=>a.revision-c.revision);
  if(!b)return`<div class="row"><span class="muted sp">No project yet. Create one, then upload its pages.</span><button class="btn primary" id="np">+ New project</button></div>`;
  return`<div class="row prow"><label class="small muted">Project<select id="pj">${S.projects.map(p=>`<option value="${p.id}" ${p.id===pid?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
  <label class="small muted">Revision<select id="rv">${revs.map(r=>`<option value="${r.id}" ${r.id===S.batch?'selected':''}>v${r.revision}${r.name?' · '+esc(r.name):''}</option>`).join('')}</select></label>
  <span class="sp"></span><button class="btn" id="np">+ New project</button><button class="btn" id="nr" title="Upload updated pages that stay linked to the earlier ones by page number">+ New revision</button></div>`}
function wireBar(re){
  const pj=$('#pj'),rv=$('#rv');
  pj&&(pj.onchange=e=>{const r=S.batches.filter(x=>x.project_id===e.target.value).sort((a,c)=>c.revision-a.revision)[0];S.batch=r?.id||S.batch;re()});
  rv&&(rv.onchange=e=>{S.batch=e.target.value;re()});
  $('#np').onclick=()=>{const m=App.modal(`<form class="list"><h2>New project</h2><p class="muted small">A project is one set of pages (for example a book). It starts as revision 1. When the pages are updated later, add a new revision and upload them again. Every page stays linked to the earlier one by its page number.</p><input id="pn" placeholder="Project name, e.g. Kitab al-Tahara" required><div class="row"><button class="btn primary sp">Create</button><button type="button" class="btn" data-x>Cancel</button></div></form>`);
    m.querySelector('[data-x]').onclick=()=>m.close();
    m.querySelector('form').onsubmit=async e=>{e.preventDefault();try{const r=await rpc('create_project',{p_name:m.querySelector('#pn').value.trim()});S.batch=r.batch_id;m.close();await load();re();toast('Project created. Upload its pages next')}catch(er){fail(er)}}};
  const nr=$('#nr');nr&&(nr.onclick=()=>{const b=bOf(S.batch),p=S.projects.find(x=>x.id===b.project_id),next=Math.max(...S.batches.filter(x=>x.project_id===b.project_id).map(x=>x.revision))+1;
    const m=App.modal(`<form class="list"><h2>New revision of “${esc(p?.name||b.name)}”</h2><p class="muted small">Upload the updated pages into revision ${next}. Each page is linked to the same page number in the earlier revisions, so reviewers can switch between versions from the page view. Researchers and reviewers of the earlier pages can be carried over automatically.</p><input id="rn" placeholder="Name (optional)" value="${esc((p?.name||b.name)+' v'+next)}"><div class="row"><button class="btn primary sp">Create revision ${next}</button><button type="button" class="btn" data-x>Cancel</button></div></form>`);
    m.querySelector('[data-x]').onclick=()=>m.close();
    m.querySelector('form').onsubmit=async e=>{e.preventDefault();try{S.batch=await rpc('create_revision',{p_project:b.project_id,p_name:m.querySelector('#rn').value.trim()||null});m.close();await load();re();toast('Revision created. Upload the updated pages')}catch(er){fail(er)}}});
}
async function grid(){
  if(!S.batch)return Review.grid($('#grid'),[],'Create a project, then upload pages.');
  const[{data},dues]=await Promise.all([sb.from('page_overview').select('*').eq('batch_id',S.batch).order('page_number'),Review.dueMap(S.batch)]);
  const el=$('#grid');if(!el)return;
  Review.grid(el,data||[],'No pages in this revision yet. Use Upload pages.',{dues,del:true,onDeleted:grid});
}
/* focused pop-up for one task; only the close button or Esc closes it, so a stray tap loses nothing */
function popup(title,fill){
  const b=bOf(S.batch),m=App.modal(`<div class="ph row"><div class="sp"><h2>${title}</h2><span class="muted small">${b?esc(b.name||'')+' · revision '+b.revision:''}</span></div><button type="button" class="ib" data-x aria-label="Close">${icon('x',18)}</button></div><div class="list pb"></div>`,'pop');
  m.dataset.lock=1;
  const kd=e=>{if(e.key==='Escape'&&m===[...document.querySelectorAll('.mdl')].at(-1))close()},
    close=()=>{if(m.querySelector('[data-k]:disabled')&&m.querySelector('#pg')?.style.width!=='100%')return toast('Please wait for the upload to finish',1);document.removeEventListener('keydown',kd);m.close();grid()};
  document.addEventListener('keydown',kd);m.querySelector('[data-x]').onclick=close;fill(m.querySelector('.pb'))}
function pages(el){
  el.innerHTML=`<div class="glass card list">${projectBar()}<div class="row"><button class="btn" id="bu">Upload pages</button><button class="btn" id="ba">Assign pages</button></div></div><div id="grid" style="margin-top:1rem"></div>`;
  wireBar(()=>show('pages',true));
  $('#bu').onclick=()=>popup('Upload pages',uploadPanel);$('#ba').onclick=()=>popup('Assign pages',assignPanel);
  return grid();
}
async function enc(bmp,w,qq){const k=Math.min(1,w/bmp.width),c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  return{blob:await new Promise(r=>c.toBlob(r,'image/webp',qq)),w:c.width,h:c.height}}
/* PDF pages are turned into pictures in the browser; pdf.js is loaded only when a PDF is chosen */
const PDFJS='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/';
async function openPdf(file){
  const lib=await import(PDFJS+'pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc=PDFJS+'pdf.worker.min.mjs';
  return lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise}
async function pdfImage(doc,k){
  const pg=await doc.getPage(k),v=pg.getViewport({scale:1}),vp=pg.getViewport({scale:Math.min(2000/v.width,3600/v.height)}),c=document.createElement('canvas');
  c.width=Math.round(vp.width);c.height=Math.round(vp.height);
  await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;pg.cleanup();return c}
/* asks which page number the first page of the PDF is; resolves to null if cancelled */
const askFirst=(name,count,def)=>new Promise(ok=>{
  const m=App.modal(`<form class="list"><h2>First page number</h2><p class="muted small"><span dir="auto">${esc(name)}</span> has ${count} page${count===1?'':'s'}. What page number is its first page?</p>
    <input type="number" min="1" step="1" required value="${def}" aria-label="Page number of the first page"><p class="small" data-r></p>
    <div class="row"><button class="btn primary sp">Continue</button><button type="button" class="btn" data-c>Cancel</button></div></form>`),x=m.querySelector('input'),
    show=()=>{const f=+x.value;m.querySelector('[data-r]').textContent=f>=1?(count===1?`It will be saved as page ${f}.`:`Pages will be numbered ${f} to ${f+count-1}.`):''},
    done=v=>{m.close();ok(v)};
  m.dataset.lock=1;x.oninput=show;show();x.select();
  m.querySelector('[data-c]').onclick=()=>done(null);
  m.querySelector('form').onsubmit=e=>{e.preventDefault();done(Math.floor(+x.value))}});
async function uploadPanel(p){
  const b=bOf(S.batch);if(!b){p.innerHTML='<div class="muted">Create a project first.</div>';return}
  const{data:ex}=await sb.from('pages').select('page_number').eq('batch_id',S.batch),have=new Set((ex||[]).map(x=>x.page_number));
  let items=[],busy=false;
  p.innerHTML=`<div class="drop" id="dz" tabindex="0"><b>Drop page images or a PDF here</b><span class="muted small">many images at once, or one PDF</span><button type="button" class="btn" id="pick">Choose images or PDF</button><input id="fi" type="file" accept="image/*,application/pdf,.pdf" multiple hidden></div>
  <div class="row"><label class="check" id="bnw"><input type="checkbox" id="byname" checked><span>Take page numbers from file names (page_12.jpg is page 12)</span></label><label class="small muted"><span id="stl">Otherwise start at</span> <input id="st" type="number" min="1" value="${Math.max(0,...have)+1}" style="width:6rem;display:inline-block"></label></div>
  ${b.revision>1?'<label class="check"><input type="checkbox" id="carry" checked><span>Give each new page the same researchers and reviewers as the same page number in the previous revision</span></label>':''}
  <div class="ufl" id="fl"></div><div class="row"><button class="btn primary" id="up" disabled>Upload</button><div class="sp prog"><i id="pg"></i></div><span class="small muted" id="pt"></span></div>
  <div class="small muted">Pages that already exist in this revision are skipped. To replace pages, make a new revision. Each image is saved in up to 3 small sizes (the large zoom copy only when the scan is big enough to need it) to keep storage and downloads low.</div>`;
  const q=s=>p.querySelector(s),numOf=n=>{const m=/(\d+)(?!.*\d)/.exec(n.replace(/\.[^.]+$/,''));return m?+m[1]:null};
  function number(){const by=q('#byname').checked;let seq=+q('#st').value||1;const used=new Set();
    items.forEach(i=>{if(!i.manual)i.n=i.pdf?seq+i.k-1:by?numOf(i.name):null});items.forEach(i=>{if(i.n!=null)used.add(i.n)});
    items.forEach(i=>{if(i.n==null){while(used.has(seq)||have.has(seq))seq++;i.n=seq;used.add(seq)}})}
  function draw(){const cnt={};items.forEach(i=>cnt[i.n]=(cnt[i.n]||0)+1);
    items.forEach(i=>{i.s=have.has(i.n)?'exists':cnt[i.n]>1&&items.find(x=>x.n===i.n)!==i?'dup':'new'});
    q('#fl').innerHTML=items.map((i,k)=>{const s=i.st||i.s,lab={new:'new',exists:'already there, skipped',dup:'same number as another file, skipped',work:'uploading…',done:'uploaded',fail:'failed'}[s];
      return`<div class="ufr ${s}"><span class="un" title="${esc(i.name)}">${esc(i.name)}</span><label class="small muted">Page <input type="number" min="1" value="${i.n}" data-k="${k}" ${busy?'disabled':''}></label><span class="chip">${lab}${i.err?': '+esc(i.err):''}</span></div>`}).join('');
    q('#fl').querySelectorAll('input[data-k]').forEach(x=>x.onchange=()=>{const i=items[+x.dataset.k];i.n=Math.max(1,+x.value||1);i.manual=true;draw()});
    const n=items.filter(i=>i.s==='new'&&!i.st).length;q('#up').disabled=busy||!n;q('#up').textContent=n?`Upload ${n} page${n===1?'':'s'}`:'Upload'}
  const mode=pdf=>{q('#bnw').hidden=pdf;q('#bnw').style.display=pdf?'none':'';q('#stl').textContent=pdf?'First page of the PDF is page':'Otherwise start at'};
  const add=async files=>{if(busy)return;const all=[...files],pdfs=all.filter(f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name));
    if(pdfs.length){if(all.length>1)return toast('Choose one PDF on its own',1);
      const f=pdfs[0];let doc;busy=true;q('#up').disabled=true;q('#pt').textContent='Opening PDF…';
      try{doc=await openPdf(f)}catch(e){toast(e.name==='PasswordException'?'This PDF is password protected. Remove the password and try again.':'Could not open this PDF: '+e.message,1)}
      busy=false;q('#pt').textContent='';
      const first=doc&&await askFirst(f.name,doc.numPages,Math.max(0,...have)+1);
      if(first==null){doc&&doc.destroy();return draw()}
      mode(true);q('#st').value=first;q('#pg').style.width='0';
      items=Array.from({length:doc.numPages},(_,x)=>({pdf:doc,k:x+1,name:`${f.name} · PDF page ${x+1}`}));number();return draw()}
    const imgs=all.filter(f=>f.type.startsWith('image/')).sort((a,c)=>a.name.localeCompare(c.name,undefined,{numeric:true}));if(!imgs.length)return toast('Choose image files or a PDF',1);
    mode(false);items=imgs.map(f=>({f,name:f.name}));number();draw()};
  const dz=q('#dz'),fi=q('#fi');q('#pick').onclick=()=>fi.click();fi.onchange=()=>{add(fi.files);fi.value=''};
  ['dragenter','dragover'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('over')}));['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('over')}));
  dz.addEventListener('drop',e=>add(e.dataTransfer.files));
  q('#byname').onchange=q('#st').onchange=()=>{items.forEach(i=>i.manual=false);number();draw()};
  async function put(i){const bmp=i.pdf?await pdfImage(i.pdf,i.k):await createImageBitmap(i.f);try{const big=bmp.width>1500;/* a small scan needs no separate zoom copy */
      const[t,n,z]=await Promise.all([enc(bmp,240,.65),enc(bmp,1400,.8),big?enc(bmp,2000,.72):null]);
      const{data:row,error}=await sb.from('pages').insert({batch_id:S.batch,page_number:i.n}).select().single();if(error)throw error;
      const up=(nm,x)=>sb.storage.from('pages').upload(`${row.id}/${nm}.webp`,x.blob,{contentType:'image/webp',upsert:true,cacheControl:'31536000'});
      const files=[`${row.id}/thumb.webp`,`${row.id}/normal.webp`,...(z?[`${row.id}/zoom.webp`]:[])];
      const undo=async()=>{await sb.storage.from('pages').remove(files).catch(()=>{});await sb.from('pages').delete().eq('id',row.id)};
      const rs=await Promise.all([up('thumb',t),up('normal',n),z&&up('zoom',z)].filter(Boolean)),e2=rs.find(x=>x.error)?.error;
      if(e2){await undo();throw e2}
      const u2=await sb.from('pages').update({thumb_path:files[0],normal_path:files[1],zoom_path:z?files[2]:null,width:n.w,height:n.h}).eq('id',row.id);if(u2.error){await undo();throw u2.error}}
    finally{if(bmp.close)bmp.close();else bmp.width=bmp.height=0}}
  q('#up').onclick=async()=>{const todo=items.filter(i=>i.s==='new'&&!i.st),total=todo.length;let done=0,bad=0,fin=0;busy=true;draw();
    const work=async()=>{for(;;){const i=todo.shift();if(!i)return;i.st='work';draw();
      try{await put(i);i.st='done';have.add(i.n);done++}catch(e){i.st='fail';i.err=e.message;bad++}
      fin++;q('#pg').style.width=(fin/total*100)+'%';q('#pt').textContent=`${fin} of ${total}`;draw()}};
    await Promise.all([work(),work()]);busy=false;
    if(done&&q('#carry')?.checked){try{const n=await rpc('carry_over_assignments',{p_batch:S.batch});if(n)toast(`${n} assignment${n===1?'':'s'} carried over from the previous revision`)}catch(e){fail(e)}}
    toast(`${done} uploaded${bad?`, ${bad} failed`:''}`,bad&&!done);draw();grid()};
}
async function assignPanel(p){
  const r=await sb.from('pages').select('page_number').eq('batch_id',S.batch||'00000000-0000-0000-0000-000000000000').order('page_number',{ascending:false}).limit(1),mx=r.data?.[0]?.page_number||1;
  const act=S.people.filter(x=>x.active&&x.role!=='admin'),Rs=act.filter(x=>x.role==='researcher'),Vs=act.filter(x=>x.role==='reviewer'),sel=new Set();
  p.classList.add('asg');p.innerHTML=`<div class="sec">1. Pages</div><div class="grid2"><label class="small muted">From page<input id="f" type="number" min="1" value="1"></label><label class="small muted">To page<input id="t" type="number" min="1" value="${mx}"></label></div>
  <div class="sec">2. Researchers · tap cards to choose</div><div id="cr"></div><div class="sec">3. Reviewers · tap cards to choose</div><div id="cv"></div>
  <label class="small muted" id="duw">Due date for the researchers (optional)<input id="du" type="date"></label><div class="qk">${[[3,'In 3 days'],[7,'In 1 week'],[14,'In 2 weeks']].map(([n,l])=>`<button type="button" class="btn" data-due="${n}">${l}</button>`).join('')}</div>
  <div class="row asbar glass"><button class="btn primary" id="go">Assign pages</button><span class="muted small sp" id="as">Nobody chosen yet.</span></div>`;
  const sum=()=>{const nr=Rs.filter(x=>sel.has(x.id)).length,nv=Vs.filter(x=>sel.has(x.id)).length;$('#as').textContent=nr+nv?`${nr} researcher${nr===1?'':'s'}, ${nv} reviewer${nv===1?'':'s'} chosen`:'Nobody chosen yet.';$('#duw').hidden=!nr};
  p.querySelectorAll('[data-due]').forEach(b=>b.onclick=()=>{$('#du').value=Due.ymd(new Date(Date.now()+b.dataset.due*864e5))});
  const st=await Team.stats(),o={multi:true,sel,onPick:sum};
  Team.grid($('#cr'),Rs,st,o);Team.grid($('#cv'),Vs,st,o);sum();
  $('#go').onclick=async e=>{const rid=Rs.filter(x=>sel.has(x.id)).map(x=>x.id),vid=Vs.filter(x=>sel.has(x.id)).map(x=>x.id),f=+$('#f').value,t=+$('#t').value;
    if(!S.batch||!(rid.length+vid.length))return toast('Choose at least one person',1);
    e.target.disabled=true;
    try{let n=0;
      if(rid.length){n+=await rpc('assign_pages',{p_batch:S.batch,p_from:f,p_to:t,p_users:rid,p_role:'researcher'});
        try{await rpc('after_assign',{p_batch:S.batch,p_from:f,p_to:t,p_users:rid,p_due:$('#du').value||null})}catch(er){toast('Pages assigned, but the due date and alert need the database update: run supabase/schema.sql',1)}}
      if(vid.length)n+=await rpc('assign_pages',{p_batch:S.batch,p_from:f,p_to:t,p_users:vid,p_role:'reviewer'});
      toast(n?`${n} assignment${n===1?'':'s'} added`:'Everyone was already assigned');grid()}catch(er){fail(er)}e.target.disabled=false};
}

/* ----- Tools ----- */
function tools(el){
  el.innerHTML=`<div class="tgrid">
  <div class="glass card list"><h2><span class="ti">${icon('send',20)}</span>Email for passwords</h2><p class="muted small">New and reset passwords are emailed from this address. Nothing else is emailed: tags and alerts are never emailed.</p>
    <label class="small muted">Sender email<input id="mf" type="email" placeholder="name@yourdomain.com" autocomplete="off"></label><label class="small muted">Sender name (optional)<input id="mn" placeholder="Tanqeeh al Safahaat" autocomplete="off"></label>
    <div class="row"><button class="btn primary" id="ms">Save sender</button><button class="btn" id="te">Send test email to me</button></div><div id="ti" class="small"></div>
    <details class="small muted"><summary>How to turn email on</summary><ol><li>Make sure this mailbox can send mail (for Gmail or Google Workspace create an <b>App password</b>: Google Account → Security → 2-Step Verification → App passwords).</li><li>Supabase → Edge Functions → <b>Secrets</b>, add <code>SMTP_USER</code> (the same address as above), <code>SMTP_PASS</code>, <code>SMTP_HOST</code> and <code>SMTP_PORT</code>.</li><li>Save the sender here, then press the test button.</li></ol></details></div>
  <div class="glass card list"><h2><span class="ti">${icon('vol',20)}</span>Notification sound</h2><p class="muted small">Tags and assignments pop up inside the app with a sound. Phone alerts use your phone’s own sound. Pick a built-in tone or upload your own short clip. This is saved on this device.</p><div class="row"><button class="btn" id="sd">Sound settings</button><button class="btn" id="sp">Play test</button></div></div>
  <div class="glass card list"><h2><span class="ti">${icon('up',20)}</span>Push update</h2><p class="muted small">After you upload new files to your hosting, press this. Everyone who has the app open is offered a safe refresh and keeps their place and unsaved work.</p><input id="un" placeholder="Short note, e.g. New thread features"><label class="check"><input type="checkbox" id="ur"> Ask people to refresh as soon as it is safe</label><div class="row"><button class="btn primary" id="up">Push update</button></div></div>
  <div class="glass card list"><h2><span class="ti">${icon('lock',20)}</span>Your admin edit code</h2><p class="muted small">Needed to change a note after it has been submitted. Leave "current code" empty if you have not set one yet.</p><input id="cc" type="password" placeholder="Current code" autocomplete="off"><input id="nc" type="password" placeholder="New code (6+ characters)" autocomplete="off"><div class="row"><button class="btn" id="sc">Save code</button></div></div>
  <div class="glass card list"><h2><span class="ti">${icon('unlock',20)}</span>Your password</h2><div class="row"><button class="btn" id="mp">Change my password</button></div></div>
  <div class="glass card list"><h2><span class="ti">${icon('layers',20)}</span>Backup</h2><p class="muted small">Downloads every note, thread, assignment and the history log as one file. Page images are not included. Keep the file somewhere safe, for example your Google Drive.</p><div class="row"><button class="btn" id="bk">Download backup</button><span class="small muted" id="bs"></span></div></div>
  <div class="glass card list dz"><h2><span class="ti">${icon('trash',20)}</span>Danger zone</h2><p class="muted small">Erases every project, page image, note, thread, assignment and notification so you can start from new. People (accounts) and your admin code stay. It needs your admin code and cannot be undone, so download a backup first.</p><div class="row"><button class="btn bad" id="wp">${icon('trash',15)} Erase all data and start new</button></div></div></div>`;
  $('#wp',el).onclick=async()=>{if(await Danger.wipeAll()){await App.beforeReload();location.reload()}};
  rpc('get_mail_settings').then(s=>{$('#mf',el).value=s?.from_email||'';$('#mn',el).value=s?.from_name||''}).catch(()=>{$('#ti',el).innerHTML='<span class="muted">Run the database update (supabase/schema.sql) to save a sender address.</span>'});
  $('#ms',el).onclick=async e=>{e.target.disabled=true;try{await rpc('set_mail_settings',{p_from_email:$('#mf',el).value.trim(),p_from_name:$('#mn',el).value.trim()});toast('Sender saved')}catch(er){fail(er)}e.target.disabled=false};
  $('#sd',el).onclick=App.notify.settings;$('#sp',el).onclick=()=>App.notify.play({force:1});
  $('#up',el).onclick=async e=>{e.target.disabled=true;try{await rpc('push_update',{p_version:Date.now().toString(36),p_required:$('#ur',el).checked,p_note:$('#un',el).value.trim()||null});toast('Update pushed')}catch(er){fail(er)}e.target.disabled=false};
  $('#te',el).onclick=async e=>{e.target.disabled=true;$('#ti',el).textContent='Sending…';try{const r=await App.fn({action:'test_email'});$('#ti',el).innerHTML=r.emailed?`<span style="color:var(--ok)">Sent to ${esc(r.email)}. Email works.</span>`:`<span style="color:var(--bad)">Not sent: ${esc(r.email_error)}</span>`}catch(er){$('#ti',el).textContent=er.message}e.target.disabled=false};
  $('#sc',el).onclick=async()=>{try{await rpc('set_admin_code',{p_code:$('#nc',el).value,p_current:$('#cc',el).value||null});toast('Admin edit code saved');$('#nc',el).value=$('#cc',el).value=''}catch(er){fail(er)}};
  $('#mp',el).onclick=()=>App.pwModal('Change your password');
  $('#bk',el).onclick=async e=>{e.target.disabled=true;try{const T=['profiles','projects','batches','pages','researcher_assignments','researcher_assignment_history','reviewer_assignments','edit_requests','marks','callouts','messages','attachments','ink_layers','audit_log'],out={exported_at:new Date().toISOString()};
      /* a fixed order, or rows can be repeated or missed between blocks of 1000 */
      const ORD={researcher_assignments:['page_id','researcher_id'],reviewer_assignments:['page_id','reviewer_id'],ink_layers:['page_id','author_id']};
      for(const t of[...T,'feedback']){$('#bs',el).textContent='Reading '+t+'…';let rows=[],from=0,ord=ORD[t]||['id'];for(;;){let q=sb.from(t).select('*');ord.forEach(c=>q=q.order(c));const{data,error}=await q.range(from,from+999);
        if(error){if(ord.length&&error.code==='42703'){ord=[];continue}if(t==='researcher_assignment_history'||t==='feedback')break;throw error}rows.push(...data);if(data.length<1000)break;from+=1000}out[t]=rows}
      const a2=document.createElement('a');a2.href=URL.createObjectURL(new Blob([JSON.stringify(out)],{type:'application/json'}));a2.download='tanqeeh-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a2);a2.click();a2.remove();$('#bs',el).textContent='Downloaded';toast('Backup downloaded')}catch(er){fail(er);$('#bs',el).textContent=''}e.target.disabled=false};
}
return{home};
})();
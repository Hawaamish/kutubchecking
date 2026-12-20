/* Researcher home: the pages assigned to you now, the due-date calendar, "Submit all", and earlier pages kept for reading */
const Researcher=(()=>{
const{sb,esc,toast,icon}=App,LAB={assigned:'Not started',draft:'In progress',submitted:'Submitted',reopened:'Editing again'};
const SEL='pages(id,page_number,thumb_path,normal_path,zoom_path,batches(name))';
let hf=null,tmr=0,gen=0;
const label=r=>r.locked&&r.status!=='submitted'?'Locked':LAB[r.status]||r.status;
async function load(me){
  const q=(cols)=>sb.from('researcher_assignments').select(cols+SEL).eq('researcher_id',me.id);
  const [ra,h]=await Promise.all([q('status,due_date,locked,'),sb.from('researcher_assignment_history').select('prev_status,'+SEL).eq('researcher_id',me.id)]);
  let r=ra;
  /* before the database update 2 is run these columns do not exist yet */
  if(r.error&&/due_date|locked|column/i.test(r.error.message))r=await q('status,');
  if(r.error)throw r.error;
  const rows=(r.data||[]).filter(x=>x.pages).sort((a,b)=>a.pages.batches.name.localeCompare(b.pages.batches.name)||a.pages.page_number-b.pages.page_number);
  let prev=[];
  if(!h.error)prev=(h.data||[]).filter(x=>x.pages).map(x=>({status:x.prev_status||'submitted',history:true,locked:true,pages:x.pages}))
    .sort((a,b)=>a.pages.batches.name.localeCompare(b.pages.batches.name)||a.pages.page_number-b.pages.page_number);
  return{rows,prev}}
const pending=r=>r.status!=='submitted'&&!r.locked;
/* floating feedback button: the message goes to the admin inbox. The draft is kept if the box is closed before sending. */
let draft={kind:'suggestion',text:''};
const FBI='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4V5zM8 9h8M8 12h5"/></svg>';
function feedback(){
  const m=App.modal(`<form class="list"><h2>Send feedback to admin</h2>
    <label class="small muted">About<select id="fk">${[['suggestion','Suggestion'],['problem','Problem'],['question','Question'],['other','Other']].map(([k,l])=>`<option value="${k}" ${k===draft.kind?'selected':''}>${l}</option>`).join('')}</select></label>
    <textarea id="ft" rows="5" maxlength="2000" required placeholder="Write your feedback here" aria-label="Your feedback"></textarea>
    <div class="row"><button class="btn primary sp" id="fs">Send feedback</button><button type="button" class="btn" id="fx">Cancel</button></div></form>`,'fbm');
  const k=m.querySelector('#fk'),t=m.querySelector('#ft');t.value=draft.text;App.bidi(t);
  k.onchange=()=>draft.kind=k.value;t.oninput=()=>draft.text=t.value;m.querySelector('#fx').onclick=()=>m.close();
  m.querySelector('form').onsubmit=async e=>{e.preventDefault();const message=t.value.trim();if(!message)return toast('Write your feedback first',1);
    const b=m.querySelector('#fs');b.disabled=true;
    const{error}=await sb.from('feedback').insert({category:k.value,message});
    if(error){b.disabled=false;return toast('Feedback not sent: '+error.message,1)}
    draft={kind:'suggestion',text:''};m.close();toast('Feedback sent to your admin')}}
function fab(v){const b=document.createElement('button');b.type='button';b.className='fab';b.title='Send feedback';b.setAttribute('aria-label','Send feedback');b.innerHTML=FBI;b.onclick=feedback;v.append(b)}
/* small round-ended Submit button that floats at the bottom; the ring shows how much is already in */
function submitPill(done,total,left){
  const C=(2*Math.PI*15).toFixed(2),off=(C*(1-done/total)).toFixed(2);
  return`<button type="button" class="subfab ${left?'':'ok'}" id="sa" ${left?'':'disabled'} aria-label="${left?`Submit all: ${left} page${left===1?'':'s'} to submit, ${done} of ${total} submitted`:'All pages submitted'}">
    <span class="sf-ring"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15"/><circle class="v" cx="18" cy="18" r="15" style="--c:${C};--o:${off}"/></svg><span class="sf-ic">${icon(left?'send':'check',15)}</span></span>
    <span>${left?'Submit all':'All submitted'}</span>${left?`<b class="sf-n">${left}</b>`:''}</button>`}
function celebrate(){
  const b=document.createElement('div');b.className='burst';b.setAttribute('aria-hidden','true');
  b.innerHTML=`<span>${icon('check',30)}</span>`+Array.from({length:18},(_,i)=>`<i style="--a:${i*20}deg;--d:${60+(i%3)*28}px;--h:${(i*47)%360}"></i>`).join('');
  document.body.append(b);setTimeout(()=>b.remove(),1200)}
async function home(me,v,again){
  if(!again){document.removeEventListener('rs-notify',hf);hf=e=>{if(!v.isConnected)return document.removeEventListener('rs-notify',hf);if(/^(edit_|pages_|remind|due)/.test(e.detail.kind)&&!document.querySelector('.vw'))home(me,v,1)};document.addEventListener('rs-notify',hf)}
  clearInterval(tmr);const my=++gen;
  if(!again)v.innerHTML='<div class="empty">Loading your pages…</div>';/* a refresh keeps the screen until the new one is ready */
  let rows,prev;try{({rows,prev}=await load(me))}catch(e){if(my===gen&&!again){v.innerHTML='<div class="empty">Could not load your pages. <button class="btn" id="rt">Try again</button></div>';v.querySelector('#rt').onclick=()=>home(me,v)}return toast(e.message,1)}
  if(my!==gen||!v.isConnected)return;/* a newer refresh took over */
  if(!rows.length&&!prev.length){v.innerHTML='<div class="glass card empty">No pages are assigned to you yet. Your admin will assign some.</div>';fab(v);return}
  const by={};rows.forEach(r=>(by[r.pages.batches.name]??=[]).push(r));
  const total=rows.length,done=rows.filter(r=>r.status==='submitted').length,todo=rows.filter(pending),notStarted=todo.filter(r=>r.status==='assigned').length;
  const dueMap=new Map();rows.forEach(r=>{if(!r.due_date)return;const k=r.due_date.slice(0,10),d=dueMap.get(k)||{date:k,total:0,open:0};d.total++;if(pending(r))d.open++;dueMap.set(k,d)});
  const card=r=>{const i=r.due_date&&Due.info(r.due_date,pending(r));
    return`<div class="glass pc2 ${r.locked&&r.status!=='submitted'?'lockd':''}" data-id="${r.pages.id}"><img alt="" data-p="${esc(r.pages.thumb_path||'')}"><div class="row"><b>Page ${r.pages.page_number}</b><span class="chip">${r.locked&&r.status!=='submitted'?icon('lock',12)+' ':''}${label(r)}</span></div>${i?`<div class="small duel ${i.cls}">${icon('calendar',12)} ${esc(i.label)}</div>`:''}</div>`};
  v.innerHTML=`<section class="rh"><div class="glass card rh-sum"><h2>Hello, ${esc((me.full_name||me.email||'').split(' ')[0])}</h2>
    <div class="rh-stats"><span><b>${total}</b>pages</span><span><b>${done}</b>submitted</span><span><b>${todo.length}</b>to do</span></div>
    <div class="prog"><i style="width:${total?done/total*100:0}%"></i></div>
</div>
    <div class="glass card rh-cal"><div class="row"><b class="sp">${icon('calendar',16)} Due dates</b>${dueMap.size?'':'<span class="muted small">None set yet</span>'}</div><div id="cal"></div></div></section>
    <div id="gtb"></div><div id="duebn"></div><div id="dayl"></div>
    ${Object.entries(by).map(([b,L])=>`<h2>${esc(b)}</h2><div class="pg" style="margin-bottom:1.5rem">${L.map(card).join('')}</div>`).join('')}
    ${prev.length?`<details class="prevp"><summary>${icon('lock',15)} Previous pages <span class="chip">${prev.length}</span><span class="muted small"> · taken back by your admin. Your notes stay visible here, locked.</span></summary><div class="pg" style="margin-top:.8rem">${prev.map(r=>`<div class="glass pc2 lockd" data-h="${r.pages.id}"><img alt="" data-p="${esc(r.pages.thumb_path||'')}"><div class="row"><b>Page ${r.pages.page_number}</b><span class="chip">${icon('lock',12)} Previous</span></div><div class="small muted">${esc(r.pages.batches.name)}</div></div>`).join('')}</div></details>`:''}
    <div class="subpad"></div>${total?submitPill(done,total,todo.length):''}`;
  fab(v);
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){io.unobserve(e.target);R.imgUrl(e.target.dataset.p).then(u=>e.target.src=u).catch(()=>{})}}),{rootMargin:'250px'});
  v.querySelectorAll('img[data-p]').forEach(i=>i.dataset.p&&io.observe(i));
  const back=()=>home(me,v,1),open=id=>{const r=rows.find(r=>r.pages.id===id);R.openPage(r,back,rows.filter(x=>x.pages.batches.name===r.pages.batches.name))};
  v.querySelectorAll('.pc2[data-id]').forEach(c=>c.onclick=()=>open(c.dataset.id));
  Goto.bar(v.querySelector('#gtb'),rows.map(r=>({id:r.pages.id,n:r.pages.page_number,label:'Page '+r.pages.page_number+' · '+r.pages.batches.name})),x=>open(x.id));
  if(!again){const k=App.peek();if(k&&rows.some(r=>r.pages.id===k.id))open(k.id)}
  v.querySelectorAll('.pc2[data-h]').forEach(c=>c.onclick=()=>R.openPage(prev.find(r=>r.pages.id===c.dataset.h),back,prev));
  /* calendar: tap a day to list the pages due then */
  const dl=v.querySelector('#dayl');
  Due.calendar(v.querySelector('#cal'),{items:[...dueMap.values()],onPick:d=>{
    if(!d){dl.innerHTML='';return}
    const L=rows.filter(r=>r.due_date&&r.due_date.slice(0,10)===d);
    dl.innerHTML=`<div class="glass card dayl"><b>${esc(Due.long(d))}</b> · ${L.length} page${L.length===1?'':'s'}<div class="row" style="margin-top:.5rem">${L.map(r=>`<button class="btn" data-o="${r.pages.id}">Page ${r.pages.page_number} <span class="chip">${esc(label(r))}</span></button>`).join('')}</div></div>`;
    dl.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>open(b.dataset.o))}});
  /* due-date reminder inside the app: a banner, and one pop-up per day and level */
  const check=()=>{if(!v.isConnected){clearInterval(tmr);return}
    const L=todo.filter(r=>r.due_date).map(r=>({r,i:Due.info(r.due_date,true)})).filter(x=>Due.needsAttention(x.i)),bn=v.querySelector('#duebn');
    if(!L.length){bn.innerHTML='';return}
    const over=L.filter(x=>x.i.cls==='over').length,today=L.filter(x=>x.i.cls==='today').length,soon=L.length-over-today,lvl=over?'over':today?'today':'soon';
    const first=L.map(x=>x.r.due_date.slice(0,10)).sort()[0],head=over?`${over} page${over===1?' is':'s are'} overdue`:today?`${today} page${today===1?' is':'s are'} due today`:`${soon} page${soon===1?' is':'s are'} due soon`;
    const rest=[over&&lvl!=='over'?`${over} overdue`:'',today&&lvl!=='today'?`${today} due today`:'',soon&&lvl!=='soon'?`${soon} due soon`:''].filter(Boolean).join(' · ');
    bn.innerHTML=`<div class="duebn ${lvl}" role="alert"><span class="dbi">${icon('clock',22)}</span><div><b>${head}</b><div class="small">${esc(Due.info(first,true).label)}${rest?' · '+rest:''}. Submit when they are ready.</div></div></div>`;
    const key='rs.due.'+me.id,stamp=Due.ymd(new Date())+'|'+lvl+'|'+L.length;let last=null;try{last=localStorage.getItem(key)}catch{}
    if(last!==stamp){try{localStorage.setItem(key,stamp)}catch{}App.notify.local({kind:'reminder',title:head,preview:Due.info(first,true).label})}};
  check();tmr=setInterval(check,30*6e4);
  /* submit: the researcher picks the pages and confirms; nothing is sent before that */
  const sa=v.querySelector('#sa');if(sa)sa.onclick=()=>{if(!todo.length)return;
    const m=App.modal(`<div class=\"list sub-dlg\" role=\"alertdialog\" aria-labelledby=\"sdt\"><h2 id=\"sdt\">Submit these pages?</h2><p class=\"muted\">Submitted pages are <b>locked</b>. To change one later you must ask your admin to reopen it.</p>
      <label class=\"sub-all\"><input type=\"checkbox\" id=\"sal\" checked> <b>Select all</b></label>
      <div class=\"sub-l\">${todo.map(r=>`<label class=\"sub-r\"><input type=\"checkbox\" data-id=\"${r.pages.id}\" checked><span><b>Page ${r.pages.page_number}</b> <small class=\"muted\">${esc(r.pages.batches.name)}</small></span>${r.status==='assigned'?'<span class=\"chip warn\">Not started</span>':''}</label>`).join('')}</div>
      <p class=\"small sub-w\" id=\"sdw\" hidden></p>
      <div class=\"row\"><button class=\"btn primary sp\" id=\"go\"></button><button class=\"btn\" id=\"no\">Not yet</button></div></div>`);
    const boxes=[...m.querySelectorAll('input[data-id]')],all=m.querySelector('#sal'),go=m.querySelector('#go'),wn=m.querySelector('#sdw');
    const chosen=()=>boxes.filter(b=>b.checked).map(b=>todo.find(r=>r.pages.id===b.dataset.id));
    const sync=()=>{const c=chosen(),ns=c.filter(r=>r.status==='assigned').length;go.disabled=!c.length;go.textContent=c.length?`Yes, submit ${c.length} page${c.length===1?'':'s'}`:'Choose a page';
      all.checked=c.length===boxes.length;all.indeterminate=c.length>0&&c.length<boxes.length;wn.hidden=!ns;wn.textContent=ns?`${ns} selected page${ns===1?' has':'s have'} not been started and will be submitted empty.`:''};
    boxes.forEach(b=>b.onchange=sync);all.onchange=()=>{boxes.forEach(b=>b.checked=all.checked);sync()};sync();
    m.querySelector('#no').onclick=()=>m.close();
    go.onclick=async()=>{const q=chosen(),N=q.length;if(!N)return;go.disabled=true;m.dataset.lock=1;m.querySelectorAll('input,#no').forEach(x=>x.disabled=true);let n=0,bad=0,msg='';
      const work=async()=>{for(;;){const r=q.shift();if(!r)return;try{await App.rpc('submit_page',{p_page:r.pages.id});n++}catch(er){bad++;msg=er.message}go.textContent=`Submitting ${n+bad} of ${N}…`}};
      await Promise.all([work(),work(),work()]);m.close();toast(bad?`${n} submitted, ${bad} could not be submitted: ${msg}`:`${n} page${n===1?'':'s'} submitted`,!!bad&&!n);if(n)celebrate();home(me,v,1)}};
}
return{home};
})();
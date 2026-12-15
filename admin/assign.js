/* Admin team: researchers and reviewers as cards. Open a person to see their pages, take pages back, give earlier pages back,
   open locked pages, set a due date and send a reminder. */
const Assign=(()=>{
const{sb,$,esc,toast,rpc,icon}=App,fail=e=>toast(e.message||String(e),1);
const LAB={assigned:'Not started',draft:'In progress',submitted:'Submitted',reopened:'Editing again'};
const NEED='Run supabase/schema.sql in Supabase first (see README).';
const missing=e=>/function|relation|column|schema cache|does not exist/i.test(e?.message||'');
const mist=e=>fail(missing(e)?new Error(NEED):e);
/* PostgREST returns at most 1000 rows; read all pages of a query */
async function all(make){const out=[];for(let from=0;;from+=1000){const{data,error}=await make().range(from,from+999);if(error)throw error;out.push(...data);if(data.length<1000)break}return out}
const byBatch=rows=>{const by=new Map();rows.forEach(r=>{const k=r.pages.batches?.name||'Pages';(by.get(k)||by.set(k,[]).get(k)).push(r)});
  return[...by.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([k,L])=>[k,L.sort((x,y)=>x.pages.page_number-y.pages.page_number)])};
const ask=(title,body,action,ok)=>{const m=App.modal(`<form class="list"><h2>${esc(title)}</h2>${body}<div class="row"><button class="btn primary sp">${esc(action)}</button><button type="button" class="btn" data-x>Cancel</button></div></form>`);
  m.querySelector('[data-x]').onclick=()=>m.close();
  m.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=m.querySelector('.primary');b.disabled=true;try{await ok(m);m.close()}catch(er){mist(er);b.disabled=false}};return m};
const when=(d,pend)=>{const i=d&&Due.info(String(d).slice(0,10),pend);return i?`<span class="chip due ${i.cls}">${icon('calendar',11)} ${esc(i.label)}</span>`:''};

/* ---------- the Team tab ---------- */
async function team(el,people){
  const act=people.filter(p=>p.active&&p.role!=='admin'),Rs=act.filter(p=>p.role==='researcher'),Vs=act.filter(p=>p.role==='reviewer');
  el.innerHTML=`<div class="row"><h2 class="sp">Team</h2><button class="btn" id="rm">${icon('send',16)} Remind researchers</button></div>
    <div class="team-layout"><div class="team-directory"><div class="sec">Researchers · ${Rs.length}</div><div id="tr"></div><div class="sec">Reviewers · ${Vs.length}</div><div id="tv"></div></div>
    <aside id="td" class="tdet team-detail" role="dialog" aria-modal="true" aria-label="Team member details" aria-hidden="true" tabindex="-1"></aside></div>`;
  let st=await Team.stats(),cur=null;
  if(st.missing)el.insertAdjacentHTML('afterbegin',`<div class="glass card warn small">${NEED} Until then the cards show no numbers.</div>`);
  const panel=el.querySelector('#td');
  const close=()=>{panel.classList.remove('open');panel.setAttribute('aria-hidden','true');el.querySelector(`.tcard[data-id="${cur?.id}"]`)?.focus()};
  panel.addEventListener('click',e=>{if(e.target===panel||e.target.closest('[data-act=close]')){e.preventDefault();close()}});
  panel.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();close();return}
    if(e.key==='Tab'){
      const f=[...panel.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)')].filter(x=>x.offsetParent!==null);
      if(!f.length)return;const first=f[0],last=f[f.length-1];
      if(e.shiftKey&&(document.activeElement===first||document.activeElement===panel)){e.preventDefault();last.focus()}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
    }
  });
  const pick=(p,b)=>{cur=p;el.querySelectorAll('.tcard').forEach(x=>x.classList.toggle('on',x===b));panel.classList.add('open');panel.setAttribute('aria-hidden','false');panel.focus();detail(panel,p,refresh).then(()=>panel.querySelector('[data-act=close]')?.focus())};
  const paint=()=>{Team.grid(el.querySelector('#tr'),Rs,st,{onPick:pick});Team.grid(el.querySelector('#tv'),Vs,st,{onPick:pick});
    if(cur)el.querySelector(`.tcard[data-id="${cur.id}"]`)?.classList.add('on')};
  async function refresh(){st=await Team.stats();paint();if(cur)detail(el.querySelector('#td'),cur,refresh)}
  paint();
  el.querySelector('#rm').onclick=()=>remindMany(Rs,st);
}
/* ---------- reminders ---------- */
const QUICK=[['Gentle','A gentle reminder to continue your assigned pages when you can.'],['Due soon','Your pages are due soon. Please finish them and press Submit all.'],['Overdue','Your pages are past the due date. Please submit them today.']];
function dress(m){const t=m.querySelector('#rmsg'),q=document.createElement('div');q.className='qk';
  QUICK.forEach(([l,x])=>{const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=l;b.onclick=()=>{t.value=x;t.dispatchEvent(new Event('input'))};q.append(b)});t.before(q);
  const boxes=[...m.querySelectorAll('input[type=checkbox]')];if(boxes.length){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Select all / none';b.onclick=()=>{const on=!boxes.every(x=>x.checked);boxes.forEach(x=>x.checked=on)};q.append(b)}
  m.firstElementChild.classList.add('rmd');App.bidi(t)}
const DEFAULT_MSG='Please finish your assigned pages and press Submit all on your main page when you are done.';
function remindMany(Rs,st){
  const open=Rs.filter(p=>{const s=st.get(p.id);return s&&s.pages>s.submitted}),list=open.length?open:Rs;
  const m=ask('Remind researchers',`<p class="muted small">They get an alert inside the app with a sound. ${open.length?'People who still have pages to finish are ticked.':'Everyone is listed.'}</p>
    <div class="list" style="max-height:14rem;overflow:auto">${list.map(p=>{const s=st.get(p.id)||{};return`<label class="check"><input type="checkbox" value="${p.id}" checked><i class="dot" style="background:${esc(p.color||'#888')}"></i>${esc(p.full_name||p.email)}<span class="muted small">${s.pages?`${s.submitted}/${s.pages}`:''}</span></label>`}).join('')}</div>
    <textarea id="rmsg" rows="3" dir="auto" style="width:100%;border-radius:12px;border:1px solid var(--bd);background:var(--gl);color:inherit;padding:.6rem;font:inherit">${esc(DEFAULT_MSG)}</textarea>`,'Send reminder',async m=>{
    const ids=[...m.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value);if(!ids.length)throw new Error('Choose at least one person');
    const n=await rpc('send_reminder',{p_users:ids,p_message:m.querySelector('#rmsg').value});toast(`Reminder sent to ${n} ${n===1?'person':'people'}`)});dress(m)}
function remindOne(p,note){
  const m=ask(`Remind ${p.full_name||p.email}`,`<p class="muted small">An alert with a sound appears inside their app.</p><textarea id="rmsg" rows="3" dir="auto" style="width:100%;border-radius:12px;border:1px solid var(--bd);background:var(--gl);color:inherit;padding:.6rem;font:inherit">${esc(note||DEFAULT_MSG)}</textarea>`,'Send reminder',async m=>{
    await rpc('send_reminder',{p_users:[p.id],p_message:m.querySelector('#rmsg').value});toast('Reminder sent')});dress(m)}

/* ---------- one person ---------- */
async function detail(host,p,refresh){
  host._t=(host._t||0)+1;host.innerHTML='<div class="glass card empty">Loading…</div>';
  try{p.role==='researcher'?await researcher(host,p,refresh):await reviewer(host,p,refresh)}catch(e){host.innerHTML=`<div class="glass card warn">${esc(missing(e)?NEED:e.message)}</div>`}}
const head=(p,extra)=>`<div class="row tdh"><span class="tav sm" style="--c:${esc(p.color||'#888')}">${esc(Mention.initials(p.full_name||p.email))}</span><div class="sp"><h2 style="margin:0">${esc(p.full_name||p.email)}</h2><div class="muted small">${esc(p.email)} · ${esc(p.role)}</div></div>${extra||''}<button type="button" class="ib" data-act="close" title="Close details" aria-label="Close details">${icon('x',16)}</button></div>`;
const chipsFor=(groups,cls)=>groups.map(([b,L])=>`<div class="pgrp"><div class="pgn">${esc(b)} <span class="muted small">· ${L.length}</span></div><div class="pchips">${L.map(cls).join('')}</div></div>`).join('')||'<div class="muted small">Nothing here.</div>';
async function researcher(host,p,refresh){
  const tok=host._t;
  let rows,hist=[];
  try{rows=await all(()=>sb.from('researcher_assignments').select('page_id,status,due_date,locked,pages(id,page_number,batch_id,batches(name))').eq('researcher_id',p.id).order('page_id'))}
  catch(e){if(!missing(e))throw e;rows=await all(()=>sb.from('researcher_assignments').select('page_id,status,pages(id,page_number,batch_id,batches(name))').eq('researcher_id',p.id).order('page_id'))}
  let canHide=true;const HS=cols=>all(()=>sb.from('researcher_assignment_history').select(cols+',pages(id,page_number,batch_id,batches(name))').eq('researcher_id',p.id).order('page_id'));
  try{hist=await HS('page_id,prev_status,due_date,removed_at,hidden')}catch{canHide=false;try{hist=await HS('page_id,prev_status,due_date,removed_at')}catch{}}
  rows=rows.filter(r=>r.pages);hist=hist.filter(r=>r.pages);
  const A=new Set(),H=new Set(),pend=r=>r.status!=='submitted'&&!r.locked;
  const chipA=r=>{const i=r.due_date&&Due.info(String(r.due_date).slice(0,10),pend(r));
    return`<button type="button" class="pchip ${r.status==='submitted'?'sub':''} ${r.locked&&r.status!=='submitted'?'lck':''} ${i&&i.cls==='over'?'ovd':''}" data-a="${r.pages.id}" title="Page ${r.pages.page_number} · ${r.locked&&r.status!=='submitted'?'Locked':LAB[r.status]||r.status}${i?' · '+i.label:''}">${r.pages.page_number}${r.locked&&r.status!=='submitted'?icon('lock',10):''}</button>`};
  const chipH=r=>`<button type="button" class="pchip ${r.hidden?'hid':''}" data-h="${r.pages.id}" title="Page ${r.pages.page_number} · taken back ${new Date(r.removed_at).toLocaleDateString()} · ${r.hidden?'hidden from them':'visible to them'}">${r.pages.page_number}${r.hidden?icon('clean',11):''}</button>`;
  const lockedN=rows.filter(r=>r.locked&&r.status!=='submitted').length,dueN=rows.filter(r=>r.due_date).length;
  if(host._t!==tok)return;
  host.innerHTML=`<div class="glass card list">${head(p,`<button class="btn" data-act="rem">${icon('send',15)} Remind</button>`)}
    <div class="rh-stats"><span><b>${rows.length}</b>assigned now</span><span><b>${rows.filter(r=>r.status==='submitted').length}</b>submitted</span><span><b>${lockedN}</b>locked</span><span><b>${hist.length}</b>taken back</span></div>
    <div class="sec" style="margin-top:.2rem">Assigned now · ${rows.length}</div>
    ${rows.length?`<div class="selbar"><label class="small muted">From page<input id="sf" type="number" min="1" placeholder="1"></label><label class="small muted">To page<input id="st" type="number" min="1" placeholder="last"></label>
      <div class="seltools"><button class="btn" data-act="rng">Select range</button><button class="btn" data-act="all">Select all</button><button class="btn" data-act="none">Clear</button></div></div>`:''}
    <div id="ca">${chipsFor(byBatch(rows),chipA)}</div>
    <div class="team-actions"><button class="btn bad" data-act="take" disabled>Take back</button><button class="btn" data-act="due" disabled>Set due date</button><button class="btn" data-act="open" disabled>${icon('unlock',14)} Open for editing</button><span class="muted small sel-count" id="sel">Click pages to select them.</span></div>
    ${hist.length?`<div class="sec">Taken back earlier · ${hist.length}</div><p class="muted small" style="margin:0">Visible pages show under “Previous pages” for ${esc(p.full_name||p.email)}, locked. Pages with a crossed eye are hidden from them (${hist.filter(r=>r.hidden).length} now).</p><div class="row"><button type="button" class="ib" data-act="hall">Select all taken back</button></div><div id="ch">${chipsFor(byBatch(hist),chipH)}</div>
      <div class="team-actions history-actions"><button class="btn primary" data-act="rea" disabled>Give selected back</button><button class="btn" data-act="reaall">Give all ${hist.length} back</button><button class="btn" data-act="hide" disabled>${icon('clean',14)} Hide from them</button><button class="btn" data-act="unhide" disabled>${icon('eye',14)} Show to them</button></div>`:''}</div>`;
  const q=s=>host.querySelector(s),upd=()=>{
    q('[data-act=take]').disabled=!A.size;q('[data-act=due]').disabled=!A.size;q('[data-act=open]').disabled=!A.size;
    q('#sel').textContent=A.size?`${A.size} page${A.size===1?'':'s'} selected`:'Click pages to select them.';
    q('[data-act=take]').textContent=A.size?`Take back ${A.size}`:'Take back';const ra=q('[data-act=rea]');if(ra){ra.disabled=!H.size;ra.textContent=H.size?`Give ${H.size} back`:'Give selected back'}
    const sel=hist.filter(r=>H.has(r.pages.id)),hb=q('[data-act=hide]'),ub=q('[data-act=unhide]');if(hb){hb.disabled=!sel.some(r=>!r.hidden);ub.disabled=!sel.some(r=>r.hidden)}};
  host.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{const id=b.dataset.a;A.has(id)?A.delete(id):A.add(id);b.classList.toggle('on',A.has(id));upd()});
  host.querySelectorAll('[data-h]').forEach(b=>b.onclick=()=>{const id=b.dataset.h;H.has(id)?H.delete(id):H.add(id);b.classList.toggle('on',H.has(id));upd()});
  const mark=f=>{A.clear();rows.forEach(r=>{if(f(r))A.add(r.pages.id)});host.querySelectorAll('[data-a]').forEach(b=>b.classList.toggle('on',A.has(b.dataset.a)));upd()};
  const act=(k,f)=>{const b=q(`[data-act=${k}]`);b&&(b.onclick=f)};
  act('all',()=>mark(()=>true));act('none',()=>mark(()=>false));
  act('rng',()=>{const f=+q('#sf').value||0,t=+q('#st').value||1e9;mark(r=>r.pages.page_number>=f&&r.pages.page_number<=t)});
  act('rem',()=>remindOne(p,rows.some(pend)?`You still have ${rows.filter(pend).length} page${rows.filter(pend).length===1?'':'s'} to finish. ${DEFAULT_MSG}`:DEFAULT_MSG));
  const NEED6='Hiding needs the database update: run supabase/schema.sql once in Supabase. Nothing was changed.';
  act('take',()=>{const n=A.size,who=esc(p.full_name||p.email);ask(`Take back ${n} page${n===1?'':'s'}?`,`<p class="muted small">They leave ${who}'s list. Their notes are kept, and you can give the pages back later.</p>
    <label class="check hidechk"><input type="checkbox" id="hd" ${canHide?'':'disabled'}><span><b>Also hide from ${who}</b><span class="muted small">${canHide?'The pages will not appear under “Previous pages”. You can show them again later.':'Run supabase/schema.sql to turn this on.'}</span></span></label><input id="nt" placeholder="Short message for them (optional)">`,'Take back',async m=>{
    const hide=m.querySelector('#hd').checked,args={p_researcher:p.id,p_pages:[...A],p_note:m.querySelector('#nt').value.trim()||null};
    try{await rpc(hide?'take_back_pages_hidden':'take_back_pages',args)}catch(e){if(hide&&missing(e))return toast(NEED6,1);throw e}
    toast(`${n} page${n===1?'':'s'} taken back${hide?' and hidden':''}`);refresh()})});
  const setHidden=async hidden=>{try{const n=await rpc('set_history_hidden',{p_researcher:p.id,p_pages:[...H],p_hidden:hidden});toast(`${n} page${n===1?'':'s'} ${hidden?'hidden':'shown again'}`);refresh()}catch(e){missing(e)?toast(NEED6,1):fail(e)}};
  act('hide',()=>setHidden(true));act('unhide',()=>setHidden(false));
  act('hall',()=>{hist.forEach(r=>H.add(r.pages.id));host.querySelectorAll('[data-h]').forEach(b=>b.classList.add('on'));upd()});
  act('due',()=>{ask(`Due date for ${A.size} page${A.size===1?'':'s'}`,`<p class="muted small">${esc(p.full_name||p.email)} sees it in the calendar and gets a reminder in the app when it is near. Leave it empty to remove the date.</p><input id="dd" type="date">`,'Save',async m=>{
    const v=m.querySelector('#dd').value||null;await rpc('set_due_date',{p_researcher:p.id,p_pages:[...A],p_due:v});toast(v?'Due date set':'Due date removed');refresh()})});
  act('open',async()=>{try{const n=await rpc('open_pages',{p_researcher:p.id,p_pages:[...A]});toast(`${n} page${n===1?'':'s'} opened for editing`);refresh()}catch(e){mist(e)}});
  const give=ids=>{ask(`Give ${ids.length} page${ids.length===1?'':'s'} back`,`<label class="check"><input type="checkbox" id="op"><span>Open for editing now <span class="muted small">(otherwise they come back locked, with their notes visible, until you open them)</span></span></label><label class="small muted">New due date (optional)<input id="dd" type="date"></label>`,'Give back',async m=>{
    const n=await rpc('reassign_pages',{p_researcher:p.id,p_pages:ids,p_open:m.querySelector('#op').checked,p_due:m.querySelector('#dd').value||null});toast(`${n} page${n===1?'':'s'} given back`);refresh()})};
  act('rea',()=>give([...H]));act('reaall',()=>give(hist.map(r=>r.pages.id)));
}
async function reviewer(host,p,refresh){
  const tok=host._t;let rows=null;
  for(const c of['reviewer_id','user_id','profile_id']){try{rows=await all(()=>sb.from('reviewer_assignments').select('page_id,pages(id,page_number,batch_id,batches(name))').eq(c,p.id).order('page_id'));break}catch(e){if(c==='profile_id')throw e}}
  rows=(rows||[]).filter(r=>r.pages);const A=new Set();
  if(host._t!==tok)return;
  host.innerHTML=`<div class="glass card list">${head(p)}<div class="sec" style="margin-top:.2rem">Pages to review · ${rows.length}</div>
    ${rows.length?`<div class="selbar"><label class="small muted">From page<input id="sf" type="number" min="1" placeholder="1"></label><label class="small muted">To page<input id="st" type="number" min="1" placeholder="last"></label>
      <div class="seltools"><button class="btn" data-act="rng">Select range</button><button class="btn" data-act="all">Select all</button><button class="btn" data-act="none">Clear</button></div></div>`:''}
    <div id="ca">${chipsFor(byBatch(rows),r=>`<button type="button" class="pchip" data-a="${r.pages.id}" title="Page ${r.pages.page_number}">${r.pages.page_number}</button>`)}</div>
    <div class="team-actions"><button class="btn bad" data-act="take" disabled>Remove from reviewer</button><span class="muted small sel-count" id="sel">Click pages to select them.</span></div></div>`;
  const q=s=>host.querySelector(s),upd=()=>{q('[data-act=take]').disabled=!A.size;q('#sel').textContent=A.size?`${A.size} selected`:'Click pages to select them.'};
  host.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{const id=b.dataset.a;A.has(id)?A.delete(id):A.add(id);b.classList.toggle('on',A.has(id));upd()});
  const mark=f=>{A.clear();rows.forEach(r=>{if(f(r))A.add(r.pages.id)});host.querySelectorAll('[data-a]').forEach(b=>b.classList.toggle('on',A.has(b.dataset.a)));upd()};
  const act=(k,f)=>{const b=q(`[data-act=${k}]`);b&&(b.onclick=f)};
  act('all',()=>mark(()=>true));act('none',()=>mark(()=>false));act('rng',()=>{const f=+q('#sf').value||0,t=+q('#st').value||1e9;mark(r=>r.pages.page_number>=f&&r.pages.page_number<=t)});
  act('take',()=>ask(`Remove ${A.size} page${A.size===1?'':'s'} from ${p.full_name||p.email}?`,'<p class="muted small">They will no longer see these pages. Their threads and replies stay.</p>','Remove',async()=>{const n=await rpc('unassign_reviewer_pages',{p_reviewer:p.id,p_pages:[...A]});toast(`${n} removed`);refresh()}));
}
return{team,remindOne};
})();

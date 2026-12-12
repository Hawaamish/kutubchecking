/* Team cards: people shown as cards with their progress and due date. Used by reviewers (researchers) and by the admin (researchers and reviewers). */
const Team=(()=>{
const{sb,esc,icon}=App,ini=Mention.initials,LAB={assigned:'Not started',draft:'In progress',submitted:'Submitted',reopened:'Editing again'};
/* one small request per list; if the database update 2 has not been run the cards still show, without numbers */
async function stats(){const m=new Map();
  const[a,b]=await Promise.all([sb.rpc('team_stats'),sb.rpc('reviewer_stats')]);
  (a.data||[]).forEach(r=>m.set(r.user_id,{...r}));(b.data||[]).forEach(r=>m.set(r.user_id,{...(m.get(r.user_id)||{}),rpages:r.pages}));
  m.missing=!!(a.error&&b.error);return m}
function card(p,st={},o={}){
  const isR=p.role==='researcher',pr=isR&&st.pages?Math.round(st.submitted/st.pages*100):0,di=isR&&st.next_due?Due.info(String(st.next_due).slice(0,10),true):null;
  return`<button type="button" class="glass tcard ${o.on?'on':''} ${p.active===false?'off':''}" data-id="${p.id}" style="--c:${esc(p.color||'#888')}">
    <span class="tav">${esc(ini(p.full_name||p.email))}</span><span class="tnm"><b>${esc(p.full_name||p.email)}</b><small>${esc(p.role)}${p.active===false?' · paused':''}</small></span>${o.check?`<i class="tck">${icon('check',14)}</i>`:''}
    ${isR?`<span class="tprog" title="${pr}% submitted"><i style="width:${pr}%"></i></span><span class="tmeta"><span>${st.submitted||0}/${st.pages||0} submitted</span>${st.locked?`<span>${icon('lock',11)} ${st.locked} locked</span>`:''}${st.history?`<span>${st.history} taken back</span>`:''}</span>${di?`<span class="tdue ${di.cls}">${icon('calendar',12)} ${esc(di.label)}</span>`:''}`
      :`<span class="tmeta"><span>${st.rpages||0} page${st.rpages===1?'':'s'} to review</span></span>`}</button>`}
/* o = {multi, sel:Set, onPick(person, element)} */
function grid(el,people,st,o={}){
  el.innerHTML=`<div class="tgrid">${people.map(p=>card(p,st.get(p.id)||{},{on:o.sel&&o.sel.has(p.id),check:o.multi})).join('')||'<div class="glass card empty">Nobody here yet.</div>'}</div>`;
  el.querySelectorAll('.tcard').forEach(b=>b.onclick=()=>{const p=people.find(x=>x.id===b.dataset.id);
    if(o.multi){o.sel.has(p.id)?o.sel.delete(p.id):o.sel.add(p.id);b.classList.toggle('on')}
    else{el.querySelectorAll('.tcard').forEach(x=>x.classList.toggle('on',x===b))}
    o.onPick&&o.onPick(p,b)})}
/* the pages one researcher has right now, as page cards (click opens the page) */
async function pagesOf(el,uid,open){
  el.innerHTML='<div class="empty">Loading pages…</div>';
  let r=await sb.from('researcher_assignments').select('status,due_date,locked,pages(id,page_number,thumb_path,batches(name))').eq('researcher_id',uid);
  if(r.error)r=await sb.from('researcher_assignments').select('status,pages(id,page_number,thumb_path,batches(name))').eq('researcher_id',uid);
  const rows=(r.data||[]).filter(x=>x.pages).sort((a,b)=>(a.pages.batches?.name||'').localeCompare(b.pages.batches?.name||'')||a.pages.page_number-b.pages.page_number);
  if(!rows.length){el.innerHTML='<div class="glass card empty">No pages are assigned to this researcher right now.</div>';return}
  const by={};rows.forEach(x=>(by[x.pages.batches?.name||'Pages']??=[]).push(x));
  el.innerHTML=Object.entries(by).map(([b,L])=>`<h3 class="tph">${esc(b)}</h3><div class="pg">${L.map(x=>{const pend=x.status!=='submitted'&&!x.locked,i=x.due_date?Due.info(String(x.due_date).slice(0,10),pend):null;
    return`<div class="glass pc2" data-id="${x.pages.id}"><img alt="" data-p="${esc(x.pages.thumb_path||'')}"><div class="row"><b>Page ${x.pages.page_number}</b><span class="chip">${x.locked&&x.status!=='submitted'?icon('lock',12)+' Locked':LAB[x.status]||x.status}</span></div>${i?`<div class="small duel ${i.cls}">${icon('calendar',12)} ${esc(i.label)}</div>`:''}</div>`}).join('')}</div>`).join('');
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){io.unobserve(e.target);const p=e.target.dataset.p;p&&R.imgUrl(p).then(u=>e.target.src=u)}}),{rootMargin:'250px'});
  el.querySelectorAll('img[data-p]').forEach(i=>io.observe(i));el.querySelectorAll('.pc2').forEach(c=>c.onclick=()=>open(c.dataset.id))}
/* reviewer's "Researchers" tab */
async function researchers(el,open){
  el.innerHTML='<div class="empty">Loading researchers…</div>';
  const[pp,st]=await Promise.all([sb.from('profiles').select('id,full_name,email,color,role,active').eq('role','researcher').eq('active',true).order('full_name'),stats()]);
  const L=(pp.data||[]);
  el.innerHTML='<div id="tg"></div><div id="td" class="tdet"></div>';
  grid(el.querySelector('#tg'),L,st,{onPick:(p)=>{const d=el.querySelector('#td');d.innerHTML=`<div class="row tdh"><span class="dot" style="background:${esc(p.color||'#888')}"></span><h2 class="sp">${esc(p.full_name||p.email)}</h2></div><div id="tp"></div>`;
    pagesOf(d.querySelector('#tp'),p.id,open);d.scrollIntoView({behavior:'smooth',block:'nearest'})}})}
return{stats,card,grid,pagesOf,researchers};
})();

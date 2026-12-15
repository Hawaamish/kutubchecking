/* Threads inbox: one compact row per conversation, unread ones highlighted until opened, a total-unread banner,
   filters (mine, tagged, my pages, a page, a revision) and live arrival.
   Low data use: the server sends one short row per thread; a live event refreshes only that thread. */
const Hub=(()=>{
const{sb,esc,toast,icon,ago}=App,LIM=300;
let cur=null;
const initials=Mention.initials;
const dayKey=t=>{const d=new Date(t),n=new Date(),s=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime(),df=(s(n)-s(d))/864e5;return df<=0?'Today':df<=1?'Yesterday':df<7?'This week':'Earlier'};
const FL=me=>({all:()=>true,unread:r=>r.unread,mine:r=>r.assigned_to===me.id,mentions:r=>r.mentionsMe,mypages:r=>r.mine,open:r=>r.status!=='resolved',resolved:r=>r.status==='resolved',unassigned:r=>!r.assigned_to&&r.status!=='resolved'});
const LB={all:'All',unread:'Unread',mine:'Assigned to me',mentions:'Tagged me',mypages:'My pages',open:'Open',resolved:'Resolved',unassigned:'Unassigned'};
const map=r=>({id:r.id,page_id:r.page_id,batch_id:r.batch_id,author_id:r.author_id,number:r.number,body_text:r.body_text||'',status:r.status,assigned_to:r.assigned_to,admin_edited_at:r.admin_edited_at,
  pageNo:r.page_number,batchName:r.batch_name||'',rev:r.revision||1,project:r.project_name||r.batch_name||'',
  last:r.last_id?{author_id:r.last_author,body_text:r.last_text||'',created_at:r.last_at}:null,count:r.reply_count||0,mentionsMe:!!r.mentions_me,unread:!!r.unread,mine:!!r.mine_page,
  lastAt:r.last_at||r.updated_at||r.created_at,total:r.total_unread});

async function mount(el){
  cur&&cur.destroy();
  const me=App.me,FM=FL(me),token={};let rows=[],ppl={},team=[],F='all',Q='',REV='',PG='',GRP=false,sel=null,unreadAll=0,more=false,cursor=null,ch=null,timer=0;const seen=new Set(),dirty=new Set();
  el.innerHTML=`<div class="hub"><section class="hl"><div class="hban" id="hban"></div>
    <div class="htool"><input class="hq" type="search" placeholder="Search notes, replies, people or page numbers" aria-label="Search threads"><select id="hrev" title="Project revision"></select><select id="hpg" title="Page"></select><button class="btn" id="hgrp" title="Group threads by page">${icon('layers',16)}<span>By page</span></button></div>
    <div class="hf" id="hf"></div><div class="hscroll"><div class="hlist"></div></div></section>
    <aside class="hdet glass"><div class="hempty">${icon('inbox',44)}<b>Select a thread</b><span class="small">Read it, reply, tag a teammate with @, or jump to the page. J and K move up and down.</span></div></aside></div>`;
  const q=s=>el.querySelector(s),hub=q('.hub');
  const col=a=>ppl[a]?.color||'#888',nm=a=>ppl[a]?.full_name||ppl[a]?.email||'Someone';
  const fitH=()=>{if(!hub.isConnected)return;const t=hub.getBoundingClientRect().top,vh=window.visualViewport?.height||innerHeight;hub.style.height=Math.max(360,vh-t-24)+'px'};
  addEventListener('resize',fitH);window.visualViewport?.addEventListener('resize',fitH);fitH();
  const setTotal=n=>{unreadAll=Math.max(0,n);App.inbox.set(unreadAll)};
  const sortRows=()=>rows.sort((a,b)=>new Date(b.lastAt)-new Date(a.lastAt));
  const flip=(c,u)=>{if(c.unread===u)return;c.unread=u;setTotal(unreadAll+(u?1:-1))};
  /* ----- data ----- */
  async function load(older){
    const args={p_limit:LIM};if(older&&cursor)args.p_before=cursor;
    const[r,pp]=await Promise.all([sb.rpc('inbox_threads',args),Object.keys(ppl).length?null:sb.from('profiles').select('id,full_name,email,color,role,active')]);
    if(r.error)throw r.error;
    if(pp){if(pp.error)throw pp.error;(pp.data||[]).forEach(p=>ppl[p.id]=p);team=(pp.data||[]).filter(p=>p.active&&['admin','reviewer'].includes(p.role))}
    const got=(r.data||[]).map(map);more=got.length>=LIM;if(got.length)cursor=got[got.length-1].lastAt;
    if(older){const have=new Set(rows.map(x=>x.id));rows.push(...got.filter(x=>!have.has(x.id)))}else{rows=got;setTotal(got.length?got[0].total:0)}}
  async function setRead(c,read){
    const u=!read&&(c.last?c.last.author_id!==me.id:c.assigned_to===me.id);flip(c,u);
    const{error}=await sb.from('thread_reads').upsert({user_id:me.id,callout_id:c.id,last_read_at:read?new Date().toISOString():new Date(0).toISOString()});if(error){flip(c,!u);toast(error.message,1)}}
  /* Ignore: clears the thread from this person's inbox only. It comes back by itself if someone writes in it again. */
  async function ignore(c){const was=c.unread;
    const{error}=await sb.rpc('ignore_thread',{p_callout:c.id});
    if(error)return toast(/ignore_thread|ignored_at/.test(error.message)?'Ignore is not set up in the database: the ignore_thread function is missing':error.message,1);
    const i=rows.findIndex(x=>x.id===c.id);if(i>=0)rows.splice(i,1);if(was)setTotal(unreadAll-1);
    if(sel===c.id){sel=null;const d=q('.hdet');if(d&&!App.compact())d.innerHTML=`<div class="hempty">${icon('inbox',44)}<b>Select a thread</b><span class="small">Read it, reply, tag a teammate with @, or jump to the page. J and K move up and down.</span></div>`;document.querySelector('.hubd .bk')?.click()}
    list();toast('Cleared from your inbox. It returns if someone replies.')}
  async function resolve(c){const to=c.status==='resolved'?(c.count?'in_discussion':'open'):'resolved',{error}=await sb.from('callouts').update({status:to}).eq('id',c.id);if(error)return toast(error.message,1);c.status=to;(c.rf||[]).forEach(f=>f());toast(to==='resolved'?'Thread resolved':'Thread reopened');
    const r=q(`.hrow[data-c="${c.id}"]`);if(r&&!FM[F](c)){r.classList.add('out');setTimeout(list,240)}else list()}
  /* ----- list ----- */
  const visible=()=>rows.filter(FM[F]).filter(r=>!REV||r.batch_id===REV).filter(r=>!PG||r.page_id===PG).filter(r=>!Q||`${r.body_text} ${nm(r.author_id)} ${r.last?.body_text||''} page ${r.pageNo} ${r.project}`.toLowerCase().includes(Q));
  function banner(){const un=rows.filter(r=>r.unread),tg=un.filter(r=>r.mentionsMe).length,as=un.filter(r=>r.assigned_to===me.id).length,n=Math.max(unreadAll,un.length),b=q('#hban'),was=b.dataset.n;
    b.classList.toggle('has',n>0);b.dataset.n=n;
    b.innerHTML=n?`<span class="hbi">${icon('inbox',22)}</span><div class="hbt"><div><b class="hbn ${was!==undefined&&was!=n?'bump':''}">${n}</b> unread thread${n===1?'':'s'}</div><div class="small">${tg?`${tg} tag${tg===1?'':'s'} you`:'Open a thread to mark it read'}${as?` · ${as} assigned to you`:''}</div></div><span class="sp"></span><button class="btn" id="hmr">Mark all read</button>`
      :`<span class="hbi ok">${icon('check',22)}</span><div class="hbt"><div><b>All caught up</b></div><div class="small">No unread threads</div></div>`;
    const m=q('#hmr');m&&(m.onclick=markAll)}
  async function markAll(){const{error}=await sb.rpc('mark_all_threads_read');if(error)return toast(error.message,1);rows.forEach(r=>r.unread=false);setTotal(0);list();toast('All marked as read')}
  function selects(){const revs=[...new Map(rows.map(r=>[r.batch_id,r])).values()].sort((a,b)=>a.project.localeCompare(b.project)||a.rev-b.rev);
    const hr=q('#hrev');hr.hidden=revs.length<2;hr.innerHTML='<option value="">All projects</option>'+revs.map(r=>`<option value="${r.batch_id}" ${r.batch_id===REV?'selected':''}>${esc(r.project)}${revs.filter(x=>x.project===r.project).length>1?` · v${r.rev}`:''}</option>`).join('');
    const pgs=[...new Map(rows.filter(r=>!REV||r.batch_id===REV).map(r=>[r.page_id,r])).values()].sort((a,b)=>a.pageNo-b.pageNo),cnt={};rows.forEach(r=>cnt[r.page_id]=(cnt[r.page_id]||0)+1);
    if(PG&&!pgs.some(p=>p.page_id===PG))PG='';
    q('#hpg').innerHTML='<option value="">All pages</option>'+pgs.map(r=>`<option value="${r.page_id}" ${r.page_id===PG?'selected':''}>Page ${r.pageNo} (${cnt[r.page_id]})</option>`).join('')}
  const rowHtml=(c,i)=>{const fresh=!seen.has(c.id);seen.add(c.id);
    return`<div class="hrow ${c.id===sel?'on':''} ${c.unread?'unread':''} ${c.status==='resolved'?'done':''} ${c.flash?'flash':''} ${fresh?'fresh':''}" data-c="${c.id}" style="--i:${Math.min(i,12)};--c:${esc(col(c.author_id))}"><div class="hr-in"><span class="av" style="background:${esc(col(c.author_id))}">${esc(initials(nm(c.author_id)))}</span>
      <div class="hb"><div class="hl1"><b class="hpgn">Page ${c.pageNo??'?'}</b><span class="hnum">#${c.number}</span>${c.status==='resolved'?`<span class="hdone big" title="Resolved: no longer in discussion">${icon('tick',20)}</span>`:''}<span class="hwho">${esc(nm(c.author_id))}</span><span class="sp"></span>${c.mentionsMe?`<span class="hic tg" title="Tagged you">${icon('at',13)}</span>`:''}${c.assigned_to===me.id?`<span class="hic" title="Assigned to you">${icon('go',13)}</span>`:''}<span class="htime">${ago(c.lastAt)}</span></div>
      <div class="hl2" dir="auto">${c.last?`<b>${esc(nm(c.last.author_id))}:</b> ${esc(c.last.body_text)}`:esc(c.body_text||'(empty note)')}</div>
      <div class="hl3">${c.status==='resolved'?`<span class="hdone" title="Resolved">${icon('tick',17)}</span>`:`<i class="sd2 st-${esc(c.status)}"></i>`}<span>${esc(Thread.stText[c.status]||c.status)}</span>${c.count?`<span>· ${c.count} repl${c.count===1?'y':'ies'}</span>`:''}${c.assigned_to&&c.assigned_to!==me.id?`<span>· → ${esc(nm(c.assigned_to))}</span>`:''}</div></div>
      ${c.unread?'<i class="ud" title="Unread"></i>':''}<div class="hact"><button data-a="res" title="${c.status==='resolved'?'Reopen':'Resolve'}" aria-label="Resolve">${icon('check',16)}</button><button data-a="rd" title="${c.unread?'Mark read':'Mark unread'}" aria-label="Toggle read">${icon('eye',16)}</button><button data-a="go" title="Go to page" aria-label="Go to page">${icon('go',16)}</button><button data-a="ig" title="Ignore: clear from inbox" aria-label="Ignore">${icon('x',16)}</button></div></div></div>`};
  /* several changes in one moment (a reply, a status, a read mark) redraw the inbox once */
  let lq=0,qt=0;const listSoon=()=>{lq||(lq=requestAnimationFrame(()=>{lq=0;list()}))};
  function list(){
    if(!hub.isConnected)return destroy();
    banner();selects();
    q('#hf').innerHTML=Object.keys(LB).filter(k=>k!=='mypages'||rows.some(r=>r.mine)||F===k).map(k=>`<button class="fb ${k===F?'on':''} ${k==='unread'?'fu':''}" data-f="${k}">${LB[k]}<small>${rows.filter(FM[k]).length}</small></button>`).join('');
    q('#hf').querySelectorAll('.fb').forEach(b=>b.onclick=()=>{F=b.dataset.f;list()});
    q('#hgrp').classList.toggle('on',GRP);
    const L=visible();let html='',i=0;
    if(GRP){const by=new Map();L.forEach(r=>{if(!by.has(r.page_id))by.set(r.page_id,[]);by.get(r.page_id).push(r)});
      [...by.values()].sort((a,b)=>a[0].pageNo-b[0].pageNo||a[0].rev-b[0].rev).forEach(g=>{const u=g.filter(r=>r.unread).length;html+=`<div class="hdate grp"><span>Page ${g[0].pageNo} <small>${esc(g[0].project)}${g[0].rev>1?' · v'+g[0].rev:''}</small></span><span class="sp"></span><small>${g.length} thread${g.length===1?'':'s'}${u?` · <b class="un">${u} unread</b>`:''}</small></div>`+g.map(c=>rowHtml(c,i++)).join('')})}
    else{let g='';L.forEach(c=>{const k=dayKey(c.lastAt);if(k!==g){html+=`<div class="hdate">${k}</div>`;g=k}html+=rowHtml(c,i++)})}
    if(more&&!Q&&F==='all'&&!REV&&!PG)html+='<button class="btn hmore">Load older threads</button>';
    q('.hlist').innerHTML=html||`<div class="hempty">${icon('inbox',40)}<b>${F==='all'&&!Q&&!REV&&!PG?'No threads yet':'Nothing here'}</b><span class="small">${F==='all'&&!Q&&!REV&&!PG?'Replies and assigned notes show up here.':'Try another filter or clear the search.'}</span></div>`;
    const mo=q('.hmore');mo&&(mo.onclick=async e=>{e.target.disabled=true;try{await load(true);list()}catch(er){toast(er.message,1);e.target.disabled=false}});
    const byId=new Map(rows.map(x=>[x.id,x]));
    q('.hlist').querySelectorAll('.hrow').forEach(r=>{const c=byId.get(r.dataset.c);c.flash=false;swipe(r,c);
      r.onclick=e=>{if(r._m){r._m=false;return}const b=e.target.closest('[data-a]');if(!b)return pick(c.id);e.stopPropagation();
        if(b.dataset.a==='res')resolve(c);else if(b.dataset.a==='rd')setRead(c,c.unread).then(list);else if(b.dataset.a==='ig')ignore(c);else Review.open(c.page_id,{cid:c.id})}})}
  function swipe(r,c){let x0=null,dx=0;const inn=r.querySelector('.hr-in');
    r.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;x0=e.clientX;dx=0;r._m=false});
    r.addEventListener('pointermove',e=>{if(x0===null)return;dx=e.clientX-x0;if(Math.abs(dx)<12)return;r._m=true;inn.style.transition='none';inn.style.transform=`translateX(${Math.max(-110,Math.min(110,dx))}px)`;r.dataset.sw=dx>45?'r':dx<-45?'l':''});
    const end=()=>{if(x0===null)return;const d=dx;x0=null;inn.style.transition='';inn.style.transform='';delete r.dataset.sw;if(d>85)resolve(c);else if(d<-85)setRead(c,c.unread).then(list)};
    r.addEventListener('pointerup',end);r.addEventListener('pointercancel',end)}
  /* ----- reading pane ----- */
  async function detail(host,c){
    const ctx={pageId:c.page_id,team:()=>team,col,nm,who:id=>ppl[id],loc:(c.loc??={}),changed:()=>listSoon()};
    host.hidden=false;host.classList.remove('in');void host.offsetWidth;host.classList.add('in');
    host.innerHTML=`<div class="list"><div class="row"><span class="nb" style="--c:${esc(col(c.author_id))}">${c.number}</span><b>Page ${c.pageNo??'?'}</b><span class="muted small">${esc(c.project)}${c.rev>1?' · v'+c.rev:''} · by ${esc(nm(c.author_id))}</span><span class="sp"></span><button class="btn" data-rd>${c.unread?'Mark read':'Mark unread'}</button><button class="btn" data-ig>Ignore</button><button class="btn" data-en>Enlarge</button><button class="btn primary" data-gp>Go to page</button></div><div class="nt hnote" dir="auto"></div><div class="fl"></div><div class="thr" style="border:0;margin:0;padding:0"></div></div>`;
    const nt=host.querySelector('.hnote');nt.textContent=c.body_text||'(empty note)';
    if(!c.body){const{data}=await sb.from('callouts').select('body,body_text').eq('id',c.id).single();if(data){c.body=data.body||{};c.body_text=data.body_text||c.body_text}}
    if(sel!==c.id||!host.isConnected)return;
    nt.textContent=c.body_text||'(empty note)';nt.classList.toggle('edited',!!c.admin_edited_at);Thread.chips(host.querySelector('.fl'),c.body?.files,ctx.loc);
    Thread.mount(host.querySelector('.thr'),c,ctx);
    host.querySelector('[data-gp]').onclick=()=>Review.open(c.page_id,{cid:c.id});
    const rdb=host.querySelector('[data-rd]');rdb.onclick=async()=>{await setRead(c,c.unread);rdb.textContent=c.unread?'Mark read':'Mark unread';list()};
    host.querySelector('[data-ig]').onclick=()=>ignore(c);
    host.querySelector('[data-en]').onclick=()=>Bubble.show({key:'hub'+c.id,color:col(c.author_id),number:c.number,title:nm(c.author_id),sub:'Page '+(c.pageNo??''),
      build:box=>{box.innerHTML='<div class="nt" dir="auto"></div><div class="fl nf"></div><div class="thr big" style="border:0;margin:0;padding:0"></div>';box.querySelector('.nt').textContent=c.body_text||'(empty note)';Thread.chips(box.querySelector('.nf'),c.body?.files,ctx.loc);Thread.mount(box.querySelector('.thr'),c,ctx)}});
  }
  function pick(cid){sel=cid;const c=rows.find(x=>x.id===cid);if(!c)return;
    if(c.unread)setRead(c,true);App.notify.readFor(cid);list();
    if(App.compact()){Bubble.sync&&Bubble.sync();const w=document.createElement('div');w.className='vw hubd';w.innerHTML='<button class="btn bk glass" id="hb">‹ Threads</button><div class="hubbody"></div>';document.body.append(w);
      const ov=App.overlay(w,()=>{sel=null;list()});w.querySelector('#hb').onclick=()=>ov.close();detail(w.querySelector('.hubbody'),c)}
    else detail(q('.hdet'),c)}
  /* ----- inputs ----- */
  q('.hq').oninput=e=>{Q=e.target.value.trim().toLowerCase();clearTimeout(qt);qt=setTimeout(list,120)};
  q('#hrev').onchange=e=>{REV=e.target.value;PG='';list()};q('#hpg').onchange=e=>{PG=e.target.value;list()};q('#hgrp').onclick=()=>{GRP=!GRP;list()};
  const key=e=>{if(!hub.isConnected)return destroy();if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.ctrlKey||e.metaKey||document.querySelector('.vw,.mdl'))return;
    const k=e.key.toLowerCase();if(k!=='j'&&k!=='k')return;const L=[...q('.hlist').querySelectorAll('.hrow')],i=L.findIndex(r=>r.dataset.c===sel),n=L[Math.max(0,Math.min(L.length-1,i+(k==='j'?1:-1)))];if(n){pick(n.dataset.c);q(`.hrow[data-c="${n.dataset.c}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'})}};
  document.addEventListener('keydown',key);
  /* ----- live: refresh only the thread that changed ----- */
  async function flush(){if(!hub.isConnected)return destroy();const ids=[...dirty];dirty.clear();if(!ids.length)return;
    const{data,error}=await sb.rpc('inbox_threads',{p_ids:ids,p_limit:ids.length});if(error){ids.forEach(i=>dirty.add(i));clearTimeout(timer);timer=setTimeout(flush,3000);return}
    const got=new Map((data||[]).map(r=>[r.id,map(r)]));let open=null;
    ids.forEach(id=>{const n=got.get(id),i=rows.findIndex(x=>x.id===id);
      if(!n){if(i>=0){if(rows[i].unread)setTotal(unreadAll-1);rows.splice(i,1)}return}
      if(i<0){rows.push(n);n.flash=true;if(n.unread)setTotal(unreadAll+1);return}
      const o=rows[i];if(o.unread!==n.unread)setTotal(unreadAll+(n.unread?1:-1));
      n.flash=n.lastAt!==o.lastAt;if(o.body)n.body_text=o.body_text;delete n.total;Object.assign(o,n);
      if(id===sel)open=o});
    sortRows();list();
    if(open&&open.msgs){await Thread.load(open).catch(()=>{});(open.rf||[]).forEach(f=>f());if(open.unread)setRead(open,true)}}
  const queue=id=>{if(!id)return;dirty.add(id);clearTimeout(timer);timer=setTimeout(flush,500)};
  function destroy(){clearTimeout(timer);ch&&sb.removeChannel(ch);ch=null;document.removeEventListener('keydown',key);removeEventListener('resize',fitH);window.visualViewport?.removeEventListener('resize',fitH);if(cur&&cur.id===token)cur=null}
  cur={id:token,destroy};
  try{await load();sortRows()}catch(e){q('.hlist').innerHTML=`<div class="hempty"><b>Could not load threads</b><span class="small">${esc(e.message||e)}</span></div>`;return}
  if(cur?.id!==token)return;/* the tab was left while loading */
  list();
  ch=sb.channel('hub-'+me.id+'-'+Date.now())
    .on('postgres_changes',{event:'*',schema:'public',table:'messages'},p=>queue(p.new?.callout_id||p.old?.callout_id))
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'callouts'},p=>queue(p.new?.id)).subscribe();
}
return{mount,unmount:()=>cur&&cur.destroy()};
})();
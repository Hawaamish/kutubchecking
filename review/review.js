/* Review workspace (reviewers and admin): page library + read-only viewer with every researcher's work overlaid. */
const Review=(()=>{
const{sb,$,esc,toast,btn,icon}=App,{MG,MT,MB,CW}=Geo,L={};
const on=(ev,fn)=>{document.removeEventListener(ev,L[ev]);L[ev]=fn;document.addEventListener(ev,fn)};
function grid(el,rows,empty,o={}){
  if(!rows.length){el.innerHTML=`<div class="glass card empty">${esc(empty||'No pages yet.')}</div>`;return}
  const dues=o.dues||new Map();
  el.innerHTML=`<div class="pg">${rows.map(r=>{const d=dues.get(r.id),i=d&&d.due?Due.info(String(d.due).slice(0,10),d.pending):null;
    return`<div class="glass pc2" data-id="${r.id}">${o.del?`<button class="gdel" data-del="${r.id}" data-n="${r.page_number}" title="Delete this page (needs your admin code)" aria-label="Delete page ${r.page_number}">${icon('trash',15)}</button>`:''}<img alt="" data-p="${esc(r.thumb_path||'')}"><div class="row"><b>Page ${r.page_number}</b><span class="chip">${r.researchers_total?`${r.researchers_submitted}/${r.researchers_total} submitted`:'Unassigned'}</span></div><div class="small muted">${r.callouts_total} notes · ${r.callouts_open} open</div>${i?`<div class="small duel ${i.cls}">${icon('calendar',12)} ${esc(i.label)}</div>`:''}</div>`}).join('')}</div>`;
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){io.unobserve(e.target);const p=e.target.dataset.p;p&&R.imgUrl(p).then(u=>e.target.src=u)}}),{rootMargin:'250px'});
  el.querySelectorAll('img[data-p]').forEach(i=>io.observe(i));
  el.querySelectorAll('.pc2').forEach(c=>c.onclick=()=>open(c.dataset.id));
  el.querySelectorAll('[data-del]').forEach(b=>b.onclick=async ev=>{ev.stopPropagation();if(await Danger.deletePage(b.dataset.del,b.dataset.n)){b.closest('.pc2').remove();o.onDeleted&&o.onDeleted()}});
}
const dueMap=async batch=>{const{data,error}=await sb.rpc('page_dues',{p_batch:batch||null});return new Map(error?[]:(data||[]).map(d=>[d.page_id,d]))};
async function home(me,v){
  v.innerHTML=`<nav class="tabs glass" id="rtabs"><button data-t="p">Pages</button><button data-t="s">${icon('search',16)}Search</button><button data-t="r">Researchers</button><button data-t="t">Threads</button></nav><section id="rpanes"></section>`;
  let tab='p';const tb=()=>$('#rtabs [data-t=t]'),select=App.tabbar($('#rtabs'));
  const show=t=>{tab=t;select(t);Hub.unmount();return App.swap($('#rpanes'),'rpane',pn=>t==='p'?pages(me,pn):t==='s'?Search.mount(pn):t==='r'?Team.researchers(pn,id=>open(id)):Hub.mount(pn))};
  document.querySelectorAll('#rtabs button').forEach(b=>b.onclick=()=>show(b.dataset.t));show('p');
  on('rs-inbox',()=>{const b=tb();b&&App.tabBadge(b,App.inbox.n)});
  on('rs-notify',()=>{if(tab!=='t')App.inbox.refresh()});
  App.inbox.refresh();
}
async function pages(me,v){
  v.innerHTML='<div class="empty">Loading pages…</div>';
  const[o,b,dues]=await Promise.all([sb.from('page_overview').select('*').order('page_number'),sb.from('batches').select('*').order('created_at'),dueMap()]);
  const old=new Set((b.data||[]).filter(x=>x.archived).map(x=>x.id));
  const rows=(o.data||[]).filter(r=>!old.has(r.batch_id));if(!rows.length){v.innerHTML='<div class="glass card empty">No pages are assigned to you yet.</div>';return}
  const inProj={};(b.data||[]).forEach(x=>inProj[x.project_id]=(inProj[x.project_id]||0)+1);
  v.innerHTML=(b.data||[]).filter(x=>rows.some(r=>r.batch_id===x.id)).map(x=>`<h2>${esc(x.name)}${inProj[x.project_id]>1?` <span class="chip">revision ${x.revision}</span>`:''}</h2><div id="g${x.id}" style="margin-bottom:1.5rem"></div>`).join('');
  (b.data||[]).forEach(x=>{const el=v.querySelector('[id="g'+x.id+'"]');el&&grid(el,rows.filter(r=>r.batch_id===x.id),'',{dues})});
}
const chips=Thread.chips;
/* page lists for next / previous: one small query per project revision, kept for 5 minutes */
const navCache=new Map();
async function navList(batchId){const c=navCache.get(batchId);if(c&&Date.now()-c.t<3e5)return c.list;
  const{data}=await sb.from('pages').select('id,page_number').eq('batch_id',batchId).order('page_number');const list=data||[];navCache.set(batchId,{t:Date.now(),list});return list}
async function open(id,opts={}){
  const el=document.createElement('div');el.className='vw rv';
  el.innerHTML=`<div class="stg hand" id="stg"><div class="wd" id="wd"><img id="pi" alt=""><svg id="sv"></svg><div id="cd"></div></div></div>
  <button class="btn bk glass" id="bk">‹ Back</button><div class="ttl glass"><button class="pn" id="pv" title="Previous page ( [ )" aria-label="Previous page" disabled>${icon('prev',16)}</button><b id="tt">Page</b><span class="muted small" id="ps"></span><button class="pn" id="nx" title="Next page ( ] )" aria-label="Next page" disabled>${icon('next',16)}</button><span class="chip tx">Review</span><button class="pn" id="vr" title="Other versions of this page" aria-label="Other versions" hidden>${icon('layers',16)}</button></div>
  <aside class="rp glass" id="rp" hidden><div class="sec" style="margin-top:0">Researchers and their notes</div><div id="pp"></div></aside>
  <div class="tb glass"><div class="grp">${btn('zo','minus','Zoom out')}<span class="pc" id="pc">100%</span>${btn('zi','plus','Zoom in')}${btn('ft','fit','Fit')}${btn('zl','lock','Lock zoom')}</div><i></i><div class="grp">${btn('tg','panel','Researchers')}${btn('oa','expandall','Open all')}${btn('ca','collapseall','Collapse')}${btn('hd','clean','Hide all')}</div>${App.me.role==='admin'?`<i></i><div class="grp">${btn('dp','trash','Delete page','','dgr')}</div>`:''}</div>`;
  if(opts.swap)el.style.cssText='visibility:hidden;animation:none';
  document.body.append(el);
  let swap=opts.swap,going=false;const reveal=()=>{if(!swap)return;el.style.visibility='';swap();swap=null};
  if(swap)setTimeout(reveal,8000);
  const g=s=>el.querySelector(s),stg=g('#stg'),wd=g('#wd'),pi=g('#pi'),ptr=new Map(),cds=new Map();
  const V={s:1,tx:0,ty:0,zl:false,W:1400,H:1900,on:{},open:new Set(),ink:[],mk:[],co:[],who:{},st:{},due:{},tags:new Set(),team:[],loc:{}};
  let pinch=null,drag=null,pageId=id,rt=null,unlockUntil=0,nav=[],pg=null;
  const kd=e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.ctrlKey||e.metaKey||document.querySelector('.mdl'))return;
    if(e.key==='['||(e.altKey&&e.key==='ArrowLeft'))step(-1);else if(e.key===']'||(e.altKey&&e.key==='ArrowRight'))step(1)};
  document.addEventListener('keydown',kd);
  /* a new tag arriving while the page is open puts a star on that note */
  const onTag=ev=>{const n=ev.detail,p=n&&n.payload;if(!p||!/^mention|^tag/.test(n.kind)||p.page_id!==pageId||!p.callout_id)return;
    if(V.open.has(p.callout_id)||Bubble.isOpen(p.callout_id)){App.notify.readFor(p.callout_id);return}
    V.tags.add(p.callout_id);const c=V.co.find(x=>x.id===p.callout_id),e=c&&cds.get(c.id);e&&fill(e,c);people()};
  document.addEventListener('rs-notify',onTag);
  const ov=App.overlay(el,()=>{rt&&sb.removeChannel(rt);removeEventListener('resize',onRs);document.removeEventListener('keydown',kd);document.removeEventListener('rs-notify',onTag);document.querySelectorAll('.bub [data-x]').forEach(b=>b.click())},{replace:opts.replace});g('#bk').onclick=()=>ov.close();
  /* next / previous page without leaving the viewer */
  const go=pid=>{if(!pid||pid===pageId||going)return;going=true;open(pid,{replace:true,swap:ov.swap}).catch(e=>{going=false;toast(e.message,1)})};
  const step=d=>{const i=nav.findIndex(p=>p.id===pageId),n=nav[i+d];n&&go(n.id)};
  g('#pv').onclick=()=>step(-1);g('#nx').onclick=()=>step(1);
  const[pgR,ik,mk,co,as0,tm,rv,tg]=await Promise.all([sb.from('pages').select('id,batch_id,page_number,normal_path,zoom_path').eq('id',id).single(),sb.from('ink_layers').select('author_id,data').eq('page_id',id),
    sb.from('marks').select('id,author_id,kind,geometry').eq('page_id',id).is('deleted_at',null),sb.from('callouts').select('id,author_id,mark_id,number,side,body,body_text,status,assigned_to,admin_edited_at').eq('page_id',id).is('deleted_at',null),
    sb.from('researcher_assignments').select('researcher_id,status,due_date,locked').eq('page_id',id),sb.from('profiles').select('id,full_name,email,color,role').in('role',['admin','reviewer']).eq('active',true),
    sb.rpc('page_revisions',{p_page:id}),
    sb.from('notifications').select('payload').eq('user_id',App.me.id).in('kind',['mention','tag']).is('read_at',null).filter('payload->>page_id','eq',id)]);
  /* before the database update 2 the due date and lock columns do not exist */
  const as=as0.error?await sb.from('researcher_assignments').select('researcher_id,status').eq('page_id',id):as0;
  if(pgR.error){reveal();ov.close();return toast(pgR.error.message,1)}
  if(!el.isConnected)return;/* closed while still loading: do not subscribe */
  pg=pgR.data;
  g('#tt').textContent='Page '+pg.page_number;V.ink=ik.data||[];V.mk=mk.data||[];V.co=co.data||[];as.data?.forEach(a=>{V.st[a.researcher_id]=a.locked&&a.status!=='submitted'?'locked':a.status;V.due[a.researcher_id]=a.due_date?{d:String(a.due_date).slice(0,10),pend:a.status!=='submitted'&&!a.locked}:null});V.team=tm.data||[];
  (tg.data||[]).forEach(n=>n.payload?.callout_id&&V.tags.add(n.payload.callout_id));
  V.team.forEach(p=>V.who[p.id]=p);
  navList(pg.batch_id).then(l=>{nav=l;const i=l.findIndex(p=>p.id===pageId);g('#ps').textContent=i>=0?`${i+1} / ${l.length}`:'';g('#pv').disabled=i<=0;g('#nx').disabled=i<0||i>=l.length-1});
  const revs=rv.error?[]:(rv.data||[]);
  if(revs.length>1){const b=g('#vr');b.hidden=false;b.onclick=()=>{const old=el.querySelector('.vpop');if(old)return old.remove();
    const pp=document.createElement('div');pp.className='vpop glass';pp.innerHTML='<div class="sec" style="margin:0 0 .4rem">Versions of page '+pg.page_number+'</div>'+revs.map(r=>`<button class="vi ${r.page_id===pageId?'on':''}" data-p="${r.page_id}"><b>${esc(r.batch_name)}</b><span class="muted small">revision ${r.revision} · ${r.callouts_total} notes · ${r.callouts_open} open</span></button>`).join('');
    el.append(pp);pp.querySelectorAll('.vi').forEach(x=>x.onclick=()=>go(x.dataset.p))}}
  const ids=[...new Set([...V.ink.map(x=>x.author_id),...V.mk.map(x=>x.author_id),...V.co.map(x=>x.author_id),...Object.keys(V.st)])];
  const need=ids.filter(x=>!V.who[x]);
  if(need.length)((await sb.from('profiles').select('id,full_name,email,color,role').in('id',need)).data||[]).forEach(p=>V.who[p.id]=p);
  ids.forEach(a=>V.on[a]=true);
  const u=await R.imgUrl(pg.normal_path);pi.src=u;await pi.decode().catch(()=>{});
  if(!el.isConnected)return;
  requestAnimationFrame(reveal);
  V.W=Math.min(pi.naturalWidth||1400,1400);V.H=(pi.naturalHeight||1900)*V.W/(pi.naturalWidth||1400);
  wd.style.cssText+=`width:${V.W+2*MG}px;height:${V.H+MT+MB}px`;pi.style.cssText=`left:${MG}px;top:${MT}px;width:${V.W}px;height:${V.H}px`;g('#sv').setAttribute('width',V.W+2*MG);g('#sv').setAttribute('height',V.H+MT+MB);
  const col=a=>esc(V.who[a]?.color||'#888'),nm=a=>V.who[a]?.full_name||V.who[a]?.email||'Someone';
  let tq=0,zs=0;const pcEl=g('#pc');
  const setT=()=>{if(V.zl&&V.s!==zs){zs=V.s;try{localStorage.setItem('rv.zoom',V.s)}catch{}}
    if(tq)return;tq=requestAnimationFrame(()=>{tq=0;wd.style.transform=`translate(${V.tx}px,${V.ty}px) scale(${V.s})`;pcEl.textContent=Math.round(V.s*100)+'%'})};
  const zoomAt=(f,cx,cy)=>{const n=Math.min(6,Math.max(.1,V.s*f)),k=n/V.s;V.tx=cx-(cx-V.tx)*k;V.ty=cy-(cy-V.ty)*k;V.s=n;setT()};
  const mark=c=>V.mk.find(x=>x.id===c.mark_id),vis=c=>V.on[c.author_id]&&mark(c);
  const cards=()=>[...cds.values()].filter(e=>!e.classList.contains('leave'));
  /* page only (phones), or the page with every note around it */
  const fit=m=>{const r=stg.getBoundingClientRect(),pw=(m??V.fm)===1;V.fm=pw?1:0;const ex=Geo.extent(cards(),V.W,V.H,pw),p=pw?0:14,x0=ex.x0-p,x1=ex.x1+p,y0=ex.y0-p,y1=ex.y1+p,ww=x1-x0,hh=y1-y0;
    V.s=Math.min(r.width/ww,(r.height-62-(App.compact()?120:104))/hh);V.tx=(r.width-ww*V.s)/2-x0*V.s;V.ty=62+(r.height-62-(App.compact()?120:104)-hh*V.s)/2-y0*V.s;setT()};
  const sh=(m,c)=>{const[x,y,w,h]=Geo.bb(m,V.W),a=`stroke="${c}" stroke-width="3.4" fill="none" stroke-linecap="round"`;
    return m.kind==='circle'?`<ellipse ${a} cx="${x+w/2}" cy="${y+h/2}" rx="${w/2}" ry="${h/2}"/>`:m.kind==='box'?`<rect ${a} x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/>`:`<line ${a} x1="${MG+m.geometry.x1*V.W}" y1="${MT+m.geometry.y1*V.W}" x2="${MG+m.geometry.x2*V.W}" y2="${MT+m.geometry.y2*V.W}"/>`};
  /* ---- svg: ink, shapes (no number badges), branches ---- */
  function draw(){
    const Lc=V.co.filter(vis),SC=V.co.find(c=>c.id===V.sel&&vis(c)),SM=SC&&SC.mark_id;if(!SC)V.sel=null;
    g('#sv').innerHTML=Object.keys(V.who).filter(a=>V.on[a]).map(a=>
      V.ink.filter(i=>i.author_id===a).flatMap(i=>i.data).map(s=>`<path d="M${s.map(p=>(MG+p[0]*V.W).toFixed(1)+' '+(MT+p[1]*V.W).toFixed(1)).join('L')}" stroke="${col(a)}" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('')+
      V.mk.filter(m=>m.author_id===a).map(m=>{const t=sh(m,col(a));if(!SC)return t;return m.id===SM?t.replace('stroke-width="3.4"','stroke-width="14" stroke-opacity=".2"')+t.replace('stroke-width="3.4"','stroke-width="5"'):t.replace(' stroke="',' opacity=".4" stroke="')}).join('')).join('')+
    Lc.map(c=>{const e=cds.get(c.id);if(!e||e.classList.contains('leave'))return'';const sd=Geo.eff(c,e),a=Geo.anchor(mark(c),sd,V.W),b=Geo.attach(e,sd),o=V.open.has(c.id);
      const s=c.id===V.sel,dm=V.sel&&!s,dd=Geo.branch(a,b,sd);return(s?`<path d="${dd}" fill="none" stroke="${col(c.author_id)}" stroke-width="12" stroke-linecap="round" opacity=".18"/>`:'')+`<path d="${dd}" fill="none" stroke="${col(c.author_id)}" stroke-width="${s?3.6:o?2.6:1.8}" stroke-linecap="round" opacity="${s?1:dm?.3:o?.95:.6}"/><circle cx="${b[0]}" cy="${b[1]}" r="${s?6:4}" fill="${col(c.author_id)}" opacity="${dm?.3:1}"/>`+
        (s?(()=>{const[x,y,w,h]=Geo.bb(mark(c),V.W);return`<rect class="ring" x="${x-8}" y="${y-8}" width="${w+16}" height="${h+16}" rx="10" fill="none" stroke="${col(c.author_id)}" stroke-width="2" stroke-dasharray="6 5"/>`})():'')}).join('');
  }
  /* ---- cards ---- */
  let raf=0;const ro=new ResizeObserver(()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(layout)});
  const stText=Thread.stText;
  function fill(e,c){e.querySelector('.pv').textContent=c.body_text||'(empty note)';e.querySelector('.nt').textContent=c.body_text||'(empty note)';e.querySelector('.nt').classList.toggle('edited',!!c.admin_edited_at);
    const done=c.status==='resolved',st=e.querySelector('.st');st.textContent=stText[c.status]||c.status;e.classList.toggle('done',done);e.querySelector('.rtk').hidden=!done;e.querySelector('.stz').hidden=!V.tags.has(c.id);
    e.classList.toggle('open',V.open.has(c.id));Thread.strip(e.querySelector('.mst'),c.body?.files,V.loc);chips(e.querySelector('.fl'),c.body?.files,V.loc)}
  /* opening a note you were tagged in takes its star away (and marks the tag as read) */
  function seen(c){if(!V.tags.has(c.id))return;V.tags.delete(c.id);App.notify.readFor(c.id);const e=cds.get(c.id);e&&fill(e,c);people()}
  /* double-click a mark: zoom so it and its callout fill the screen */
  function zoomPair(b,e){const r=stg.getBoundingClientRect(),top=60,h=r.height-top-(App.compact()?130:100),p=14,R=[[b[0],b[1],b[0]+b[2],b[1]+b[3]]];
    if(e&&e.offsetWidth)R.push([e.offsetLeft,e.offsetTop,e.offsetLeft+e.offsetWidth,e.offsetTop+e.offsetHeight]);
    const x0=Math.min(...R.map(q=>q[0]))-p,y0=Math.min(...R.map(q=>q[1]))-p,x1=Math.max(...R.map(q=>q[2]))+p,y1=Math.max(...R.map(q=>q[3]))+p,s=Math.min(6,r.width/(x1-x0),h/(y1-y0)),lock=V.zl;
    V.zl=false;V.s=s;V.tx=r.width/2-(x0+x1)/2*s;V.ty=top+h/2-(y0+y1)/2*s;wd.classList.add('anim');setT();setTimeout(()=>wd.classList.remove('anim'),430);V.zl=lock}
  const hitAt=(ev,list,box)=>{const r=stg.getBoundingClientRect(),x=(ev.clientX-r.left-V.tx)/V.s,y=(ev.clientY-r.top-V.ty)/V.s,p=14/V.s;
    return list.map(i=>({i,b:box(i)})).filter(({b})=>b&&x>=b[0]-p&&x<=b[0]+b[2]+p&&y>=b[1]-p&&y<=b[1]+b[3]+p).sort((a,b)=>a.b[2]*a.b[3]-b.b[2]*b.b[3])[0]};
  stg.addEventListener('dblclick',ev=>{if(ev.target.closest('.card2,.rc,.chip2,.vpop'))return;
    const h=hitAt(ev,V.co.filter(vis),c=>Geo.bb(mark(c),V.W));if(!h)return;const c=h.i;
    toggle(c.id,true,1);V.sel=c.id;layout();const e=cardEl(c),go=()=>{if(V.sel===c.id)zoomPair(h.b,e)};go();setTimeout(go,450)});
  function frame(c){const m=mark(c),e=cds.get(c.id);if(!m||!e)return;const r=stg.getBoundingClientRect(),b=Geo.bb(m,V.W),pad=28;
    if(V.zl){const x=b[0]+b[2]/2,y=b[1]+b[3]/2,sx=V.tx+x*V.s,sy=V.ty+y*V.s,bot=r.height-(App.compact()?150:130);
      if(sx<0||sx>r.width||sy<60||sy>bot){V.tx=r.width/2-x*V.s;V.ty=(60+bot)/2-y*V.s;wd.classList.add('anim');setT();setTimeout(()=>wd.classList.remove('anim'),430)}return}
    const
      x0=Math.min(b[0],e.offsetLeft)-pad,y0=Math.min(b[1],e.offsetTop)-pad,x1=Math.max(b[0]+b[2],e.offsetLeft+e.offsetWidth)+pad,y1=Math.max(b[1]+b[3],e.offsetTop+e.offsetHeight)+pad,
      availH=r.height-(App.compact()?150:130),fitS=Math.min(r.width/(x1-x0),availH/(y1-y0),1.4),s=V.s>fitS?fitS:(App.compact()&&V.s<.6?Math.min(fitS,.8):V.s);
    const sx0=V.tx+x0*s,sx1=V.tx+x1*s,sy0=V.ty+y0*s,sy1=V.ty+y1*s;if(s===V.s&&sx0>=0&&sx1<=r.width&&sy0>=0&&sy1<=availH+60)return;
    V.s=s;V.tx=r.width/2-(x0+x1)/2*s;V.ty=availH/2+8-(y0+y1)/2*s;wd.classList.add('anim');setT();setTimeout(()=>wd.classList.remove('anim'),430)}
  function toggle(cid,force,bulk){const c=V.co.find(x=>x.id===cid);if(!c)return;const on=force??!V.open.has(cid);on?V.open.add(cid):V.open.delete(cid);V.sel=on?cid:(V.sel===cid?null:V.sel);const e=cardEl(c);fill(e,c);if(on&&!bulk)seen(c);if(on&&!e._t){e._t=1;thread(e.querySelector('.thr'),c)}layout();if(on){frame(c);setTimeout(()=>{if(V.sel===cid)frame(c)},400)}}
  function cardEl(c){let e=cds.get(c.id);if(e)return e;e=document.createElement('div');e.className='card2 rc';e.style.setProperty('--c',col(c.author_id));
    e.innerHTML=`<div class="ch"><b class="nb">${c.number}</b><span class="stz" hidden title="You were tagged in this thread">${icon('star',16)}</span><span class="rtk" hidden title="Resolved: no longer in discussion" aria-label="Resolved">${icon('check',16)}</span><span class="who">${esc(nm(c.author_id))}</span><span class="sp"></span><span class="chip st"></span><button class="ib ex" title="Enlarge" aria-label="Enlarge"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg><span style="margin-inline-start:.25rem;font-size:.75rem">Enlarge</span></button></div><div class="cbody"><div class="pvr"><span class="mst" hidden title="Attachments: tap to enlarge"></span><div class="pv" dir="auto"></div></div><div class="rx"><div><div class="rcnote"><div class="nt" dir="auto"></div><div class="fl"></div></div>${App.me.role==='admin'?'<button class="ib ae" title="Edit this note (needs your admin code)">Edit as admin</button>':''}<div class="thr"></div></div></div></div>`;
    e.onclick=ev=>{if(ev.target.closest('.thr,.ex,.th,.chip,textarea,select,button'))return;toggle(c.id)};
    e.querySelector('.mst').onclick=ev=>{ev.stopPropagation();enlarge(c,e)};
    e.querySelector('.ex').onclick=ev=>{ev.stopPropagation();enlarge(c,e)};const ae=e.querySelector('.ae');ae&&(ae.onclick=ev=>{ev.stopPropagation();adminEdit(c)});e.ondblclick=ev=>{if(!ev.target.closest('textarea,select,button,.th'))enlarge(c,e)};e.onpointerdown=ev=>{ev.stopPropagation();if(V.sel!==c.id){V.sel=c.id;layout()}};e.onwheel=ev=>ev.stopPropagation();
    ro.observe(e);cds.set(c.id,e);g('#cd').append(e);fill(e,c);return e}
  function layout(){
    for(const[id,e]of cds)if(!V.co.some(c=>c.id===id&&vis(c))&&!e.classList.contains('leave')){e.classList.add('leave');ro.unobserve(e);setTimeout(()=>{if(e.classList.contains('leave')){e.remove();cds.delete(id);draw()}},230)}
    const items=V.co.filter(vis).map(c=>{const e=cardEl(c);e.classList.remove('leave');ro.observe(e);return{c,m:mark(c),e}});
    Geo.layout(items,V.W,V.H);
    cds.forEach((e,id)=>{e.classList.toggle('sel',id===V.sel);e.classList.toggle('dimc',!!V.sel&&id!==V.sel)});
    draw();
  }
  /* ---- thread (used inside the card and inside the bubble) ---- */
  const ctx={pageId:id,team:()=>V.team,col:a=>col(a),nm:a=>nm(a),who:a=>V.who[a],loc:V.loc,changed:c=>{const e=cds.get(c.id);e&&fill(e,c)}};
  const thread=(host,c)=>Thread.mount(host,c,ctx);
  function enlarge(c,e){const r=e.getBoundingClientRect();seen(c);
    Bubble.show({key:c.id,color:col(c.author_id),number:c.number,title:nm(c.author_id),sub:'Page '+pg.page_number,from:{x:r.left+r.width/2,y:r.top+20},onClose:()=>{if(App.compact()){V.open.delete(c.id);if(V.sel===c.id)V.sel=null;draw()}},
      build:box=>{box.innerHTML=`<div class="chat"><div class="cm note" style="--c:${esc(col(c.author_id))}"><div class="cmh"><b>${esc(nm(c.author_id))}</b><span class="muted small">Note ${c.number} · Page ${pg.page_number}</span>${c.status==='resolved'?`<span class="chip st-resolved">${Thread.tick(12)} resolved</span>`:''}</div><div class="nt" dir="auto">${esc(c.body_text||'(empty note)')}</div><div class="fl nf"></div></div></div><div class="thr big" style="border:0;margin:0;padding:0"></div>`;chips(box.querySelector('.nf'),c.body?.files,V.loc);thread(box.querySelector('.thr'),c)}})}
  /* ---- panel + toolbar + gestures ---- */
  V.exp=new Set();
  function people(){
    const box=g('#pp');
    box.innerHTML=Object.keys(V.on).map(a=>{const Ln=V.co.filter(c=>c.author_id===a&&mark(c)).sort((x,y)=>(x.number||0)-(y.number||0)),o=V.exp.has(a);
      return`<div class="acc ${o?'open':''}"><div class="ah"><button class="chev" data-x="${a}" aria-label="Expand or collapse" aria-expanded="${o}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg></button>
        <label class="sp row" style="gap:.5rem;cursor:pointer"><input type="checkbox" data-v="${a}" ${V.on[a]?'checked':''}><i class="dot" style="background:${esc(col(a))}"></i><b>${esc(nm(a))}</b></label><span class="chip">${Ln.length}</span><span class="chip">${esc(V.st[a]||'notes')}</span>${V.due[a]?(i=>`<span class="chip due ${i.cls}" title="Submission due date">${icon('calendar',11)} ${esc(i.label)}</span>`)(Due.info(V.due[a].d,V.due[a].pend)):''}</div>
        <div class="ab"><div><div class="aa row" style="gap:.35rem"><button class="ib" data-oa="${a}">Open all</button><button class="ib" data-ca="${a}">Collapse</button><button class="ib" data-only="${a}">Only this</button></div>
        ${Ln.map(c=>`<div class="nr ${c.id===V.sel?'open':''}" data-c="${c.id}"><div class="row" style="gap:.5rem"><span class="nb" style="--c:${esc(col(a))}">${c.number}</span>${V.tags.has(c.id)?`<span class="stz" title="You were tagged here">${icon('star',15)}</span>`:''}<span class="sp small muted">${c.status==='resolved'?Thread.tick(13)+' ':''}${esc(Thread.stText[c.status]||c.status)}</span><button class="ib" data-en="${c.id}">Enlarge</button></div><div class="nt" dir="auto">${esc((c.body_text||'(empty note)').slice(0,90))}</div></div>`).join('')||'<div class="muted small" style="padding:.3rem">No notes yet.</div>'}</div></div></div>`}).join('')||'<div class="muted small">Nobody has added work yet.</div>';
    box.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{const a=b.dataset.x;V.exp.has(a)?V.exp.delete(a):V.exp.add(a);b.closest('.acc').classList.toggle('open');b.setAttribute('aria-expanded',V.exp.has(a))});
    box.querySelectorAll('.ah').forEach(h=>h.addEventListener('click',e=>{if(!e.target.closest('label,input,button'))h.querySelector('.chev').click()}));
    box.querySelectorAll('[data-v]').forEach(i=>i.onchange=()=>{V.on[i.dataset.v]=i.checked;layout()});
    box.querySelectorAll('[data-only]').forEach(b=>b.onclick=()=>{Object.keys(V.on).forEach(a=>V.on[a]=a===b.dataset.only);layout();people()});
    box.querySelectorAll('[data-oa]').forEach(b=>b.onclick=()=>{const a=b.dataset.oa;V.on[a]=true;layout();V.co.filter(c=>c.author_id===a&&mark(c)).forEach(c=>toggle(c.id,true,1));V.sel=null;layout();people()});
    box.querySelectorAll('[data-ca]').forEach(b=>b.onclick=()=>{V.co.filter(c=>c.author_id===b.dataset.ca).forEach(c=>toggle(c.id,false));layout()});
    box.querySelectorAll('.nr').forEach(n=>n.onclick=ev=>{if(ev.target.closest('[data-en]'))return;const c=V.co.find(x=>x.id===n.dataset.c);if(!V.on[c.author_id]){V.on[c.author_id]=true;layout();people()}if(App.compact())g('#rp').hidden=true;toggle(c.id,true)});
    box.querySelectorAll('[data-en]').forEach(b=>b.onclick=ev=>{ev.stopPropagation();const c=V.co.find(x=>x.id===b.dataset.en);if(!V.on[c.author_id]){V.on[c.author_id]=true;layout()}enlarge(c,cardEl(c))});
  }
  g('#tg').onclick=e=>{const p=g('#rp');p.hidden=!p.hidden;e.currentTarget.classList.toggle('on',!p.hidden)};
  g('#oa').onclick=()=>{V.co.filter(vis).forEach(c=>toggle(c.id,true,1));V.sel=null;layout()};g('#ca').onclick=()=>{[...V.open].forEach(i=>toggle(i,false))};
  const dp=g('#dp');dp&&(dp.onclick=async()=>{if(await Danger.deletePage(pageId,pg.page_number)){document.dispatchEvent(new CustomEvent('rs-page-deleted',{detail:pageId}));ov.close()}});
  g('#hd').onclick=e=>e.currentTarget.classList.toggle('on',el.classList.toggle('hideall'));
  g('#zi').onclick=()=>{const r=stg.getBoundingClientRect();zoomAt(1.25,r.width/2,r.height/2)};g('#zo').onclick=()=>{const r=stg.getBoundingClientRect();zoomAt(.8,r.width/2,r.height/2)};g('#ft').onclick=()=>fit(App.compact()?(V.fm?0:1):0);
  g('#zl').onclick=e=>{V.zl=!V.zl;zs=0;e.currentTarget.classList.toggle('on',V.zl);try{V.zl?localStorage.setItem('rv.zoom',V.s):localStorage.removeItem('rv.zoom')}catch{}if(V.zl)zs=V.s;toast(V.zl?'Zoom locked':'Zoom unlocked')};
  stg.onwheel=e=>{e.preventDefault();const r=stg.getBoundingClientRect();if(e.ctrlKey||e.metaKey||(e.deltaX===0&&Number.isInteger(e.deltaY)&&Math.abs(e.deltaY)>=50))zoomAt(Math.exp(-e.deltaY*(e.ctrlKey?.01:.0015)),e.clientX-r.left,e.clientY-r.top);else{V.tx-=e.deltaX;V.ty-=e.deltaY;setT()}};
  stg.onpointerdown=e=>{el.querySelector('.vpop')?.remove();stg.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);
    if(ptr.size===2){drag=null;const[a,b]=[...ptr.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),s:V.s,tx:V.tx,ty:V.ty,cx:(a[0]+b[0])/2,cy:(a[1]+b[1])/2}}else drag={x:e.clientX,y:e.clientY,tx:V.tx,ty:V.ty,m:0}};
  stg.onpointermove=e=>{if(!ptr.has(e.pointerId))return;ptr.set(e.pointerId,[e.clientX,e.clientY]);
    if(pinch&&ptr.size===2){const[a,b]=[...ptr.values()],r=stg.getBoundingClientRect(),n=Math.min(6,Math.max(.1,pinch.s*Math.hypot(a[0]-b[0],a[1]-b[1])/pinch.d)),k=n/pinch.s;V.tx=(a[0]+b[0])/2-r.left-(pinch.cx-r.left-pinch.tx)*k;V.ty=(a[1]+b[1])/2-r.top-(pinch.cy-r.top-pinch.ty)*k;V.s=n;setT();return}
    if(drag){V.tx=drag.tx+e.clientX-drag.x;V.ty=drag.ty+e.clientY-drag.y;drag.m=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);setT()}};
  stg.onpointerup=stg.onpointercancel=e=>{ptr.delete(e.pointerId);if(ptr.size<2)pinch=null;const d=drag;drag=null;
    if(d&&d.m<5){const r=stg.getBoundingClientRect(),x=(e.clientX-r.left-V.tx)/V.s,y=(e.clientY-r.top-V.ty)/V.s,pad=12/V.s;
      const hit=V.co.filter(vis).map(c=>({c,b:Geo.bb(mark(c),V.W)})).filter(({b})=>x>=b[0]-pad&&x<=b[0]+b[2]+pad&&y>=b[1]-pad&&y<=b[1]+b[3]+pad).sort((a,b)=>a.b[2]*a.b[3]-b.b[2]*b.b[3])[0];if(hit)toggle(hit.c.id);else if(V.sel){V.sel=null;layout()}}};
  function onRs(){el.classList.toggle('compact',App.compact());if(!V.zl)fit();layout()}addEventListener('resize',onRs);el.classList.toggle('compact',App.compact());stg.oncontextmenu=e=>e.preventDefault();

  /* ---- admin: edit a locked note after confirming the personal code ---- */
  async function adminEdit(c){
    const unlocked=async()=>{if(Date.now()<unlockUntil)return true;
      const code=async(msg,placeholder)=>new Promise(res=>{const m=App.modal(`<form class="list"><h2>${msg}</h2><p class="muted small">Locked notes change only after you confirm your personal admin code. It stays unlocked for 5 minutes and every change is logged.</p><input type="password" placeholder="${placeholder}" required autocomplete="off" minlength="1"><div class="row"><button class="btn primary sp">Continue</button><button type="button" class="btn" data-x>Cancel</button></div></form>`);m.dataset.lock=1;
        m.querySelector('[data-x]').onclick=()=>{m.close();res(null)};m.querySelector('form').onsubmit=e=>{e.preventDefault();const v=m.querySelector('input').value;m.close();res(v)}});
      let v=await code('Admin edit code','Your admin code');if(v===null)return false;
      let{data,error}=await sb.rpc('unlock_admin_edit',{p_code:v});if(error){toast(error.message,1);return false}
      if(!data.ok&&data.reason==='no_code_set'){const n=await code('Create your admin edit code','New code (6+ characters)');if(!n)return false;
        const r=await sb.rpc('set_admin_code',{p_code:n});if(r.error){toast(r.error.message,1);return false}
        ({data,error}=await sb.rpc('unlock_admin_edit',{p_code:n}));if(error){toast(error.message,1);return false}}
      if(!data.ok){toast(data.reason==='locked'?'Too many attempts. Try again in 15 minutes.':`Wrong code. ${data.attempts_left??0} tries left.`,1);return false}
      unlockUntil=Date.now()+280000;toast('Unlocked for 5 minutes');return true};
    if(!await unlocked())return;
    const m=App.modal(`<form class="list"><h2>Edit note ${c.number}</h2><textarea dir="auto" style="min-height:10rem;font:16px/1.7 var(--ui),var(--ar)">${esc(c.body_text||'')}</textarea><div class="row"><button class="btn primary sp">Save change</button><button type="button" class="btn" data-x>Cancel</button></div></form>`);m.dataset.lock=1;
    m.querySelector('[data-x]').onclick=()=>m.close();App.bidi(m.querySelector('textarea'));
    m.querySelector('form').onsubmit=async e=>{e.preventDefault();const t=m.querySelector('textarea').value,{error}=await sb.from('callouts').update({body:{...c.body,text:t},body_text:t}).eq('id',c.id);
      if(error){unlockUntil=0;return toast(error.message,1)}c.body={...c.body,text:t};c.body_text=t;c.admin_edited_at=new Date().toISOString();m.close();const el2=cds.get(c.id);el2&&fill(el2,c);toast('Note updated and marked as edited by admin')}}
  /* ---- go straight to a note (used by the Threads inbox and notifications) ---- */
  function goTo(cid){const c=V.co.find(x=>x.id===cid);if(!c)return toast('That note is no longer on this page',1);V.on[c.author_id]=true;people();layout();toggle(cid,true);App.notify.readFor(cid)}
  /* ---- live updates: new notes, replies and status changes appear without reopening.
         Only this page's messages are streamed (filtered by page), not every message in the project. ---- */
  const ensureWho=async a=>{if(!V.who[a]){const{data}=await sb.from('profiles').select('id,full_name,email,color,role').eq('id',a).single();if(data)V.who[a]=data}};
  rt=sb.channel('rv-'+id+'-'+Date.now())
    .on('postgres_changes',{event:'*',schema:'public',table:'messages',filter:'page_id=eq.'+id},async p=>{const cid=p.new?.callout_id||p.old?.callout_id,c=V.co.find(x=>x.id===cid);if(!c||!c.msgs)return;await Thread.load(c).catch(()=>{});(c.rf||[]).forEach(f=>f());const e=cds.get(c.id);e&&fill(e,c)})
    .on('postgres_changes',{event:'*',schema:'public',table:'callouts',filter:'page_id=eq.'+id},async p=>{const n=p.new;if(!n||!n.id)return;const i=V.co.findIndex(x=>x.id===n.id);
      if(n.deleted_at){if(i>=0){V.co.splice(i,1);V.open.delete(n.id);if(V.sel===n.id)V.sel=null;layout()}return}
      await ensureWho(n.author_id);if(V.on[n.author_id]===undefined)V.on[n.author_id]=true;
      if(i<0)V.co.push({...n,body:{text:'',files:[],...n.body}});else{const c=V.co[i];Object.assign(c,n,{body:{text:'',files:[],...n.body}});(c.rf||[]).forEach(f=>f());const e=cds.get(c.id);e&&fill(e,c)}
      people();layout()})
    .on('postgres_changes',{event:'*',schema:'public',table:'marks',filter:'page_id=eq.'+id},p=>{const n=p.new;if(!n||!n.id)return;const i=V.mk.findIndex(x=>x.id===n.id);if(n.deleted_at){if(i>=0)V.mk.splice(i,1)}else if(i<0)V.mk.push(n);else Object.assign(V.mk[i],n);layout()})
    .on('postgres_changes',{event:'*',schema:'public',table:'ink_layers',filter:'page_id=eq.'+id},async()=>{const{data}=await sb.from('ink_layers').select('author_id,data').eq('page_id',id);if(data){V.ink=data;layout()}})
    .subscribe();
  people();layout();fit();
  /* a locked zoom stays the same on every page */
  {let z=0;try{z=+localStorage.getItem('rv.zoom')}catch{}if(z){V.zl=true;zs=z;V.s=z;V.tx=stg.clientWidth/2-(MG+V.W/2)*z;V.ty=62-MT*z;setT();g('#zl').classList.add('on')}}
  {const k=App.take(id);if(k){V.s=k.s;V.tx=k.tx;V.ty=k.ty;setT()}App.cur={id,V}}
  if(opts.cid)goTo(opts.cid);
}
return{home,grid,open,dueMap};
})();
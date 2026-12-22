/* Read-only offline viewer. Uses the app's own note layout, zoom, pop-up and voice player. */
(()=>{
const A=window.ARCHIVE,T=A.tables,esc=App.esc,{MG,MT,MB}=Geo,$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
App.me={id:A.me};
const map=r=>new Map(r.map(x=>[x.id,x])),P=map(T.profiles),B=map(T.batches),PG=map(T.pages),PR=map(T.projects);
const nm=a=>P.get(a)?.full_name||P.get(a)?.email||'Someone',col=a=>esc(P.get(a)?.color||'#888');
const when=t=>t?new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'';
const url=(b,p)=>{const f=A.files[b+'/'+p];return f?f.split('/').map(encodeURIComponent).join('/'):''};
const live=T.callouts.filter(c=>!c.deleted_at&&PG.has(c.page_id)),CO=map(live);
const replies=c=>T.messages.filter(m=>m.callout_id===c.id).sort((a,b)=>a.created_at<b.created_at?-1:1);
const ST={open:'open',in_discussion:'discussing',resolved:'resolved'};
const proj=b=>PR.get(b?.project_id)?.name||b?.name||'';
const label=id=>{const p=PG.get(id),b=B.get(p?.batch_id);return p?`${proj(b)} · revision ${b?.revision||1} · page ${p.page_number}`:''};
function box(src,name){const m=document.createElement('div');m.className='lbx';m.innerHTML=`<img src="${src}" alt=""><button class="lbc">×</button><div class="lbn">${esc(name||'')}</div>`;m.onclick=e=>{if(e.target.tagName!=='IMG')m.remove()};document.body.append(m)}
function chips(host,files){host.innerHTML='';(files||[]).forEach(f=>{const u=url('attachments',f.p),mm=String(f.m||'');
  if(!u){host.insertAdjacentHTML('beforeend',`<span class="chip">⚠ ${esc(f.n)} (file missing)</span>`);return}
  if(mm.startsWith('audio/'))host.append(Voice.player(f,()=>Promise.resolve(u)));
  else if(mm.startsWith('image/')){const i=new Image();i.className='th';i.src=u;i.alt=f.n||'';i.onclick=e=>{e.stopPropagation();box(u,f.n)};host.append(i)}
  else host.insertAdjacentHTML('beforeend',`<a class="chip" href="${u}" target="_blank">📎 ${esc(f.n)}</a>`)})}
/* the conversation under one note, read only */
function thread(host,c){const L=replies(c),done=c.status==='resolved';host.classList.toggle('is-resolved',done);
  host.innerHTML=`<div class="tr-h"><span class="chip st-${esc(c.status)}">${esc(ST[c.status]||c.status)}</span>${c.assigned_to?`<span class="chip">assigned: ${esc(nm(c.assigned_to))}</span>`:''}</div><div class="msgs">${done?'<div class="rsv"><span>Resolved.</span></div>':''}</div>`;
  L.forEach(m=>{const d=document.createElement('div');if(m.deleted_at){d.className='msg gone';d.textContent='Message removed'}else{d.className='msg'+(m.author_id===A.me?' mine':'');d.style.setProperty('--c',P.get(m.author_id)?.color||'#888');
      d.innerHTML=`<div class="mh"><b>${esc(nm(m.author_id))}</b><span>${when(m.created_at)}${m.edited_at?' · edited':''}</span></div><div class="mt" dir="auto">${Mention.html(m.body_text,(m.mentions||[]).map(i=>P.get(i)).filter(Boolean))}</div><div class="fl"></div>`;chips($('.fl',d),m.body?.files)}
    $('.msgs',host).append(d)})}
function enlarge(c){Bubble.show({key:c.id,color:P.get(c.author_id)?.color,number:c.number,title:nm(c.author_id),sub:label(c.page_id),build:b=>{
  b.innerHTML=`<div class="chat"><div class="cm note" style="--c:${col(c.author_id)}"><div class="nt" dir="auto">${esc(c.body_text||'(empty note)')}</div><div class="fl"></div></div></div><div class="thr big" style="border:0;margin:0;padding:0"></div>`;chips($('.fl',b),c.body?.files);thread($('.thr',b),c)}})}
const thumbs=ids=>`<div class="pg">${ids.map(id=>{const p=PG.get(id),n=live.filter(c=>c.page_id===id),as=T.researcher_assignments.filter(a=>a.page_id===id);
  return`<a class="glass pc2" href="#page/${id}" style="color:inherit;text-decoration:none"><img loading="lazy" alt="" src="${url('pages',p.thumb_path||p.normal_path)}"><div class="row"><b>Page ${p.page_number}</b><span class="chip">${as.length?`${as.filter(a=>a.status==='submitted').length}/${as.length} submitted`:'Unassigned'}</span></div><div class="small muted">${n.length} notes · ${n.filter(c=>c.status!=='resolved').length} open</div></a>`}).join('')}</div>`;
const sorted=b=>T.pages.filter(p=>p.batch_id===b).sort((a,c)=>a.page_number-c.page_number);
/* ---- list screens ---- */
const views={
  pages(v){v.innerHTML=[...T.batches].sort((a,b)=>proj(a).localeCompare(proj(b))||a.revision-b.revision).map(b=>`<h2 dir="auto">${esc(b.name)} <span class="chip">revision ${b.revision||1}</span>${b.archived?' <span class="chip">archived</span>':''}</h2>${thumbs(sorted(b.id).map(p=>p.id))}`).join('')||'<div class="empty">No pages.</div>'},
  threads(v){v.innerHTML=`<div class="hub"><section class="hl"><div class="htool"><input class="hq" type="search" placeholder="Search notes, replies, people, page numbers"><select id="fs"><option value="">All</option><option value="open">Open</option><option value="in_discussion">Discussing</option><option value="resolved">Resolved</option></select></div><div class="hscroll"><div class="hlist"></div></div></section><aside class="hdet glass"><div class="hempty"><b>Select a thread</b></div></aside></div>`;
    const list=()=>{const q=$('.hq',v).value.toLowerCase(),s=$('#fs',v).value,L=live.filter(c=>(!s||c.status===s)&&(!q||[c.body_text,nm(c.author_id),label(c.page_id),...replies(c).filter(m=>!m.deleted_at).map(m=>m.body_text+' '+nm(m.author_id))].join(' ').toLowerCase().includes(q)));
      $('.hlist',v).innerHTML=L.map(c=>`<div class="hrow ${c.status==='resolved'?'done':''}" data-c="${c.id}" style="--c:${col(c.author_id)}"><div class="hr-in"><div class="hb"><div class="hl1"><b>${esc(label(c.page_id))}</b><span class="hnum">#${c.number}</span></div><div class="hl2" dir="auto">${esc(c.body_text||'(empty note)')}</div><div class="hl3"><span>${esc(nm(c.author_id))} · ${esc(ST[c.status]||c.status)} · ${replies(c).filter(m=>!m.deleted_at).length} replies</span></div></div></div></div>`).join('')||'<div class="empty">Nothing found.</div>';
      $$('.hrow',v).forEach(r=>r.onclick=()=>{const c=CO.get(r.dataset.c),d=$('.hdet',v);$$('.hrow',v).forEach(x=>x.classList.toggle('on',x===r));
        d.innerHTML=`<p><a class="btn" href="#page/${c.page_id}/${c.id}">Go to page</a></p><b>${esc(nm(c.author_id))}</b><div class="nt" dir="auto">${esc(c.body_text||'(empty note)')}</div><div class="fl"></div><div class="thr big"></div>`;chips($('.fl',d),c.body?.files);thread($('.thr',d),c)})};
    $('.hq',v).oninput=$('#fs',v).onchange=list;list()},
  files(v){const L=[];live.forEach(c=>{(c.body?.files||[]).forEach(f=>L.push({f,c,by:c.author_id,at:c.created_at}));replies(c).forEach(m=>!m.deleted_at&&(m.body?.files||[]).forEach(f=>L.push({f,c,by:m.author_id,at:m.created_at})))});
    v.innerHTML=`<div class="ar-files">${L.map(x=>`<div class="glass"><div class="fl"></div><b dir="auto">${esc(x.f.n)}</b><span class="small muted">${esc(nm(x.by))} · ${when(x.at)}</span><a class="small" href="#page/${x.c.page_id}/${x.c.id}">${esc(label(x.c.page_id))}</a></div>`).join('')||'<div class="empty">No attachments.</div>'}</div>`;
    $$('.ar-files .fl',v).forEach((h,i)=>chips(h,[L[i].f]))},
  people(v){v.innerHTML=T.profiles.map(p=>{const R=T.researcher_assignments.filter(a=>a.researcher_id===p.id),V=T.reviewer_assignments.filter(a=>a.reviewer_id===p.id),list=(L,s)=>L.filter(a=>PG.has(a.page_id)).map(a=>`<a class="chip" href="#page/${a.page_id}">${esc(label(a.page_id))}${s?' · '+esc(a.status||''):''}</a>`).join(' ');
    return`<div class="glass card" style="margin-bottom:.6rem"><i class="dot" style="background:${col(p.id)}"></i> <b>${esc(nm(p.id))}</b> <span class="chip">${esc(p.role)}</span> <span class="small muted">${esc(p.email||'')}</span>${R.length?`<p>Researching: ${list(R,1)}</p>`:''}${V.length?`<p>Reviewing: ${list(V)}</p>`:''}</div>`}).join('')},
  records(v){const cell=x=>x==null?'':typeof x==='object'?JSON.stringify(x):P.has(x)?nm(x):PG.has(x)?label(x):/^\d{4}-\d\d-\d\dT/.test(x)?when(x):String(x);
    v.innerHTML=['feedback','admin_messages','edit_requests','researcher_assignment_history','audit_log'].map(t=>{const R=T[t]||[],K=Object.keys(R[0]||{}).filter(k=>k!=='id');
      return`<details class="glass card" style="margin-bottom:.6rem"><summary><b>${t.replace(/_/g,' ')}</b> <span class="chip">${R.length}</span></summary><div class="ar-scroll"><table class="ar-t"><tr>${K.map(k=>`<th>${esc(k.replace(/_/g,' '))}</th>`).join('')}</tr>${R.map(r=>`<tr>${K.map(k=>`<td dir="auto">${esc(cell(r[k]))}</td>`).join('')}</tr>`).join('')}</table></div></details>`}).join('')}
};
/* ---- page viewer ---- */
let cur=null;
function page(id,cid){
  const pg=PG.get(id);if(!pg)return;
  const el=document.createElement('div');el.className='vw rv';el.classList.toggle('compact',App.compact());
  const nav=sorted(pg.batch_id),i=nav.findIndex(p=>p.id===id),proj_=B.get(pg.batch_id)?.project_id;
  const revs=T.pages.filter(p=>p.page_number===pg.page_number&&(p.batch_id===pg.batch_id||(proj_&&B.get(p.batch_id)?.project_id===proj_))).sort((a,b)=>B.get(a.batch_id).revision-B.get(b.batch_id).revision);
  el.innerHTML=`<div class="stg hand"><div class="wd"><img id="pi" alt="Page image"><svg id="sv"></svg><div id="cd"></div></div></div><button class="btn bk glass" id="bk">‹ Back</button>
  <div class="ttl glass"><button class="pn" id="pv" ${i?'':'disabled'}>‹</button><b>Page ${pg.page_number}</b><span class="small muted">${i+1} / ${nav.length}</span><button class="pn" id="nx" ${i<nav.length-1?'':'disabled'}>›</button><select id="go" style="width:auto" title="Go to page">${nav.map(p=>`<option value="${p.id}" ${p.id===id?'selected':''}>Page ${p.page_number}</option>`).join('')}</select>${revs.length>1?`<select id="vr" style="width:auto" title="Versions">${revs.map(p=>`<option value="${p.id}" ${p.id===id?'selected':''}>Revision ${B.get(p.batch_id).revision}</option>`).join('')}</select>`:''}<span class="chip">Archive</span></div>
  <aside class="rp glass" id="rp" hidden></aside><div class="tb glass"><button class="btn" data-a="zo">−</button><span class="pc" id="pc"></span><button class="btn" data-a="zi">+</button><button class="btn" data-a="ft">Fit</button><button class="btn" data-a="rs">Researchers</button><button class="btn" data-a="oa">Open all</button><button class="btn" data-a="ca">Collapse</button><button class="btn" data-a="hd">Hide all</button></div>`;
  document.body.append(el);
  const stg=$('.stg',el),wd=$('.wd',el),pi=$('#pi',el),sv=$('#sv',el),cds=new Map(),open=new Set(),ptr=new Map();
  const V={s:1,tx:0,ty:0,zl:false,W:1400,H:1900},marks=T.marks.filter(m=>m.page_id===id&&!m.deleted_at),ink=T.ink_layers.filter(x=>x.page_id===id),notes=live.filter(c=>c.page_id===id);
  const mk=c=>marks.find(m=>m.id===c.mark_id),authors=[...new Set([...notes,...marks,...ink].map(x=>x.author_id).concat(T.researcher_assignments.filter(a=>a.page_id===id).map(a=>a.researcher_id)))],on=new Set(authors);
  let sel=null,drag=null,pinch=null;
  const vis=()=>notes.filter(c=>on.has(c.author_id)&&mk(c)),Z=App.stage({V,stg,wd,pc:$('#pc',el),key:'ar.zoom'});
  const shape=m=>{const[x,y,w,h]=Geo.bb(m,V.W),a=`stroke="${col(m.author_id)}" stroke-width="3.4" fill="none" stroke-linecap="round"`,g=m.geometry,L=Geo.lpts(m,V.W);
    return m.kind==='circle'?`<ellipse ${a} cx="${x+w/2}" cy="${y+h/2}" rx="${w/2}" ry="${h/2}"/>`:m.kind==='box'?`<rect ${a} x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/>`:L?`<path ${a} d="${Geo.smoothD(L)}"/>`:`<line ${a} x1="${MG+g.x1*V.W}" y1="${MT+g.y1*V.W}" x2="${MG+g.x2*V.W}" y2="${MT+g.y2*V.W}"/>`};
  function draw(){sv.innerHTML=`<g id="ik">${ink.filter(x=>on.has(x.author_id)).map(x=>(x.data||[]).map(s=>`<path d="M${s.map(p=>(MG+p[0]*V.W)+' '+(MT+p[1]*V.W)).join('L')}" stroke="${col(x.author_id)}" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('')).join('')+marks.filter(m=>on.has(m.author_id)).map(shape).join('')}</g><g id="br">${vis().map(c=>{const e=cds.get(c.id),sd=Geo.eff(c,e),a=Geo.anchor(mk(c),sd,V.W),b=Geo.attach(e,sd);return`<path d="${Geo.branch(a,b,sd)}" fill="none" stroke="${col(c.author_id)}" stroke-width="${c.id===sel?3.6:1.8}"/><circle cx="${b[0]}" cy="${b[1]}" r="4" fill="${col(c.author_id)}"/>`}).join('')}</g>`}
  function card(c){let e=cds.get(c.id);if(e)return e;e=document.createElement('div');e.className='card2 rc'+(c.status==='resolved'?' done':'');e.style.setProperty('--c',P.get(c.author_id)?.color||'#888');const n=replies(c).filter(m=>!m.deleted_at).length;
    e.innerHTML=`<div class="ch"><b class="nb">${c.number}</b>${c.status==='resolved'?'<span class="rtk">✓</span>':''}<span class="who">${esc(nm(c.author_id))}</span><span class="sp"></span><span class="chip st">${esc(ST[c.status]||c.status)}${n?' · '+n:''}</span><button class="ib ex">Enlarge</button></div><div class="cbody"><div class="pvr"><div class="pv" dir="auto">${esc(c.body_text||'(empty note)')}</div>${c.body?.files?.length?`<span class="mst">📎 ${c.body.files.length}</span>`:''}</div><div class="rx"><div><div class="rcnote"><div class="nt ${c.admin_edited_at?'edited':''}" dir="auto">${esc(c.body_text||'(empty note)')}</div><div class="fl"></div></div><div class="thr"></div></div></div></div>`;
    chips($('.rcnote .fl',e),c.body?.files);thread($('.thr',e),c);
    e.onclick=ev=>{if(!ev.target.closest('.thr,.ex,.th,.chip,.vn-p'))toggle(c)};$('.ex',e).onclick=ev=>{ev.stopPropagation();enlarge(c)};e.onpointerdown=ev=>ev.stopPropagation();e.onwheel=ev=>ev.stopPropagation();
    cds.set(c.id,e);$('#cd',el).append(e);return e}
  function layout(){const L=vis();cds.forEach((e,k)=>e.hidden=!L.some(c=>c.id===k));const items=L.map(c=>({c,m:mk(c),e:card(c)}));items.forEach(x=>x.e.classList.toggle('open',open.has(x.c.id)));Geo.layout(items,V.W,V.H);cds.forEach((e,k)=>{e.classList.toggle('sel',k===sel);e.classList.toggle('dimc',!!sel&&k!==sel)});draw()}
  function toggle(c,force){const o=force??!open.has(c.id);o?open.add(c.id):open.delete(c.id);sel=o?c.id:null;layout();setTimeout(()=>{layout();if(o)Z.frame(Geo.bb(mk(c),V.W),card(c))},350)}
  const fit=()=>Z.fit(App.compact()?1:0,[...cds.values()].filter(e=>!e.hidden));
  function panel(){const p=$('#rp',el);p.innerHTML='<div class="sec" style="margin-top:0">Researchers and their notes</div>'+(authors.map(a=>{const as=T.researcher_assignments.find(x=>x.page_id===id&&x.researcher_id===a);
      return`<div class="acc open"><div class="ah row"><label class="sp"><input type="checkbox" data-v="${a}" ${on.has(a)?'checked':''} style="width:auto"> <i class="dot" style="background:${col(a)}"></i> <b>${esc(nm(a))}</b></label><span class="chip">${esc(as?.status||'notes')}</span>${as?.due_date?`<span class="chip">due ${esc(String(as.due_date).slice(0,10))}</span>`:''}</div>${notes.filter(c=>c.author_id===a).map(c=>`<div class="nr" data-c="${c.id}"><span class="nb" style="--c:${col(a)}">${c.number}</span> <span class="nt" dir="auto">${esc((c.body_text||'(empty note)').slice(0,90))}</span></div>`).join('')}</div>`}).join('')||'<div class="small muted">No work on this page.</div>');
    $$('[data-v]',p).forEach(x=>x.onchange=()=>{x.checked?on.add(x.dataset.v):on.delete(x.dataset.v);layout()});
    $$('[data-c]',p).forEach(x=>x.onclick=()=>{const c=CO.get(x.dataset.c);on.add(c.author_id);if(App.compact())p.hidden=true;mk(c)?toggle(c,true):enlarge(c)})}
  const act={zo:()=>Z.zoomBy(.8),zi:()=>Z.zoomBy(1.25),ft:fit,rs:()=>{const p=$('#rp',el);p.hidden=!p.hidden},oa:()=>{vis().forEach(c=>open.add(c.id));sel=null;layout();setTimeout(layout,350)},ca:()=>{open.clear();sel=null;layout()},hd:()=>el.classList.toggle('hideall')};
  $$('[data-a]',el).forEach(b=>b.onclick=act[b.dataset.a]);
  const to=p=>p&&(location.hash='page/'+p);
  $('#bk',el).onclick=()=>location.hash='pages';$('#pv',el).onclick=()=>to(nav[i-1]?.id);$('#nx',el).onclick=()=>to(nav[i+1]?.id);$$('#go,#vr',el).forEach(s=>s.onchange=()=>to(s.value));
  stg.onwheel=Z.wheel;
  stg.onpointerdown=e=>{stg.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);if(ptr.size===2){drag=null;pinch=Z.pinchStart(...ptr.values())}else drag={x:e.clientX,y:e.clientY,tx:V.tx,ty:V.ty,m:0}};
  stg.onpointermove=e=>{if(!ptr.has(e.pointerId))return;ptr.set(e.pointerId,[e.clientX,e.clientY]);if(pinch&&ptr.size===2)Z.pinchMove(pinch,...ptr.values());else if(drag){V.tx=drag.tx+e.clientX-drag.x;V.ty=drag.ty+e.clientY-drag.y;drag.m=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);Z.setT()}};
  stg.onpointerup=stg.onpointercancel=e=>{ptr.delete(e.pointerId);if(ptr.size<2)pinch=null;const d=drag;drag=null;
    if(d&&d.m<5){const r=stg.getBoundingClientRect(),x=(e.clientX-r.left-V.tx)/V.s,y=(e.clientY-r.top-V.ty)/V.s,c=vis().find(c=>{const b=Geo.bb(mk(c),V.W);return x>=b[0]-12&&x<=b[0]+b[2]+12&&y>=b[1]-12&&y<=b[1]+b[3]+12});if(c)toggle(c)}};
  const ready=()=>{if(!el.isConnected)return;V.W=Math.min(pi.naturalWidth||1400,1400);V.H=(pi.naturalHeight||1900)*V.W/(pi.naturalWidth||1400);
    wd.style.cssText+=`width:${V.W+2*MG}px;height:${V.H+MT+MB}px`;pi.style.cssText=`left:${MG}px;top:${MT}px;width:${V.W}px;height:${V.H}px`;sv.setAttribute('width',V.W+2*MG);sv.setAttribute('height',V.H+MT+MB);
    panel();layout();fit();const c=cid&&CO.get(cid);if(c)mk(c)?toggle(c,true):enlarge(c)};
  pi.onload=pi.onerror=ready;pi.src=url('pages',pg.zoom_path)||url('pages',pg.normal_path)||'missing';
  cur=el}
/* ---- shell + routing (the browser Back button works) ---- */
$('#app').innerHTML=`<header class="bar glass"><b class="brand">${esc(A.title)}</b><span class="sp"></span><span class="chip">Read-only archive · ${when(A.made)}</span></header><main class="ar-body"><nav class="tabs glass">${['pages','threads','files','people','records'].map(k=>`<button data-t="${k}">${k[0].toUpperCase()+k.slice(1)}</button>`).join('')}</nav><section id="v"></section></main>`;
$$('.tabs button').forEach(b=>b.onclick=()=>location.hash=b.dataset.t);
let shown='';
function route(){const[h,id,cid]=location.hash.slice(1).split('/');cur?.remove();cur=null;$$('.bub,.lbx,.mn').forEach(x=>{x.querySelector('[data-x]')?.click();x.remove()});
  if(h==='page')return page(id,cid);
  const k=views[h]?h:'pages';$$('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===k));if(shown!==k){shown=k;views[k]($('#v'))}}
addEventListener('hashchange',route);route();
})();

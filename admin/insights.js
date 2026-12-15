/* Admin overview: one card per job, like Settings. Opening a card shows that job alone, with a way back. */
const Insights=(()=>{
const {sb,$,esc,ago,icon,toast}=App;
async function all(t,cols,order){const ord=[].concat(order||[]);
  const page=f=>{let q=sb.from(t).select(cols,f?{}:{count:'exact'});ord.forEach(o=>q=q.order(o));return q.range(f,f+999)};
  const first=await page(0);if(first.error)throw first.error;
  const out=first.data||[],n=first.count||0;if(out.length<1000||n<=1000)return out;
  const rest=await Promise.all(Array.from({length:Math.ceil(n/1000)-1},(_,i)=>page((i+1)*1000)));
  rest.forEach(r=>{if(r.error)throw r.error;out.push(...r.data)});return out}
const meter=(label,used,max)=>{const p=Math.min(100,used/max*100);return`<div class="ovm"><div class="row small"><span class="sp">${label}</span><b>${(used/1048576).toFixed(1)} of ${Math.round(max/1048576)} MB</b></div><div class="ubar ${p>=80?'hot':''}"><i style="width:${p}%"></i></div>${p>=80?`<b class="small warn">${p>=95?'Almost full. Download a backup and delete old pages now.':'Filling up. Plan to clear finished pages.'}</b>`:''}</div>`};
async function pdf(id,title,name){
  const w=open('','_blank');if(!w)return App.toast('Allow pop-ups to export',1);w.document.write('Preparing…');
  try{const res=await Promise.all([sb.from('pages').select('normal_path,width,height').eq('id',id).single(),sb.from('marks').select('id,kind,geometry').eq('page_id',id).is('deleted_at',null),sb.from('callouts').select('author_id,mark_id,number,status,body_text').eq('page_id',id).order('number'),sb.from('ink_layers').select('data').eq('page_id',id)]);
    const bad=res.find(r=>r.error);if(bad)throw bad.error;const[pg,mk,co,ink]=res.map(r=>r.data),W=1000,H=W*(pg.height||1900)/(pg.width||1400),st='fill="none" stroke="#c0262d" stroke-width="2.5"';
    const marks=co.map(c=>{const m=mk.find(x=>x.id===c.mark_id);if(!m)return'';const[ox,oy]=Geo.bb({kind:'box',geometry:{x:0,y:0,w:0,h:0}},W),b=Geo.bb(m,W),x=b[0]-ox,y=b[1]-oy,bw=b[2],bh=b[3];return(m.kind==='underline'||m.kind==='line'?`<path ${st} d="M${x} ${y+bh}h${bw}"/>`:`<rect ${st} x="${x}" y="${y}" width="${bw}" height="${bh}"/>`)+`<text x="${x+bw+4}" y="${y+4}" fill="#c0262d" font-size="18">${esc(c.number)}</text>`}).join('');
    const pen=ink.flatMap(i=>i.data||[]).map(s=>`<path ${st} d="M${s.map(p=>p[0]*W+' '+p[1]*W).join('L')}"/>`).join('');
    const url=await R.imgUrl(pg.normal_path),d=w.document;d.open();d.write(`<title>${title}</title><style>body{font:14px sans-serif;margin:0}svg{width:100%;max-height:96vh}li{margin:.5rem 0;white-space:pre-wrap}ol{break-before:page}</style>`);d.close();
    d.body.innerHTML=`<svg viewBox="0 0 ${W} ${H}"><image href="${esc(url)}" width="${W}" height="${H}"/>${marks}${pen}</svg><ol>${co.map(c=>`<li value="${+c.number}" dir="auto">${esc(c.body_text)} <small>(${name.get(c.author_id)||''}, ${esc(c.status)})</small></li>`).join('')}</ol>`;
    const img=new w.Image();img.onload=()=>w.print();img.src=url}
  catch(e){w.close();App.toast(e.message,1)}
}
/* new file names, so devices do not keep showing the cached old image */
async function replaceImage(id,file){
  const{data:pg,error}=await sb.from('pages').select('thumb_path,normal_path,zoom_path,width,height').eq('id',id).single();if(error)throw error;
  const bmp=await createImageBitmap(file),v=Date.now().toString(36),row={zoom_path:null},added=[];
  if(pg.width&&Math.abs(bmp.height/bmp.width-pg.height/pg.width)>.02&&!await sure('The new image has a different shape, so existing marks may sit in the wrong places.')){bmp.close&&bmp.close();return false}
  try{for(const[n,w,q]of[['thumb',240,.65],['normal',1400,.8],...(bmp.width>1500?[['zoom',2000,.72]]:[])]){
    const k=Math.min(1,w/bmp.width),c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
    const path=`${id}/${n}-${v}.webp`,up=await sb.storage.from('pages').upload(path,await new Promise(r=>c.toBlob(r,'image/webp',q)),{contentType:'image/webp',cacheControl:'31536000'});if(up.error)throw up.error;
    added.push(path);row[n+'_path']=path;if(n==='normal'){row.width=c.width;row.height=c.height}}
    const u=await sb.from('pages').update(row).eq('id',id);if(u.error)throw u.error}
  catch(e){added.length&&await sb.storage.from('pages').remove(added);throw e}
  finally{bmp.close&&bmp.close()}
  await sb.storage.from('pages').remove([pg.thumb_path,pg.normal_path,pg.zoom_path].filter(Boolean));return true}
const sure=text=>new Promise(ok=>{const m=App.modal(`<div class="list"><p>${esc(text)}</p><div class="row"><button class="btn primary sp" data-y>Replace anyway</button><button class="btn" data-n>Cancel</button></div></div>`);m.dataset.lock=1;
  m.onclick=e=>{const y=e.target.closest('[data-y]');if(y||e.target.closest('[data-n]')){m.close();ok(!!y)}}});
const lazy=root=>{root._io&&root._io.disconnect();const io=root._io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){io.unobserve(e.target);R.imgUrl(e.target.dataset.p).then(u=>e.target.src=u).catch(()=>{})}}),{rootMargin:'200px'});
  root.querySelectorAll('img[data-p]').forEach(i=>i.dataset.p&&io.observe(i))};

/* ----- data ----- */
async function load(){
  const[P,U,RA,VA,C,B]=await Promise.all([all('pages','id,page_number,batch_id,thumb_path,batches(name)','id'),all('profiles','id,full_name,email,color','id'),all('researcher_assignments','researcher_id,page_id,status',['page_id','researcher_id']),all('reviewer_assignments','reviewer_id,page_id',['page_id','reviewer_id']),all('callouts','id,page_id,status,deleted_at','id'),all('batches','*','created_at')]);
  const user=new Map(U.map(u=>[u.id,u])),name=new Map(U.map(u=>[u.id,esc(u.full_name||u.email)])),co=C.filter(c=>!c.deleted_at);
  const group=(list,key)=>list.reduce((m,x)=>((m.get(x[key])||m.set(x[key],[]).get(x[key])).push(x),m),new Map());
  const ra=group(RA,'page_id'),va=group(VA,'page_id'),cp=group(co,'page_id');
  const label=p=>`${p.batches?.name||'Pages'}, page ${p.page_number}`;
  const pages=P.map(p=>{const r=ra.get(p.id)||[],v=va.get(p.id)||[],c=cp.get(p.id)||[],done=c.filter(x=>x.status==='resolved').length;
    const state=c.length&&done===c.length&&r.every(x=>x.status==='submitted')?'final':!r.length?'none':r.every(x=>x.status==='submitted')?'review':'work';
    return{...p,r,v,notes:c.length,done,state,label:label(p)}}).sort((a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true}));
  return{pages,byId:new Map(pages.map(p=>[p.id,p])),user,name,RA,VA,co,batches:B};
}
const ST={work:'With researcher',review:'In review',final:'Final',none:'Unassigned'};
function peopleRows(D,list,key){return[...new Set(list.map(x=>x[key]))].map(id=>{const m=list.filter(x=>x[key]===id),ids=new Set(m.map(x=>x.page_id)),c=D.co.filter(x=>ids.has(x.page_id));
  const a=key==='researcher_id'?m.filter(x=>x.status==='submitted').length:c.filter(x=>x.status==='resolved').length,b=key==='researcher_id'?m.length:c.length;
  return{u:D.user.get(id),n:m.length,a,b,text:key==='researcher_id'?`${a} of ${b} submitted`:`${a} of ${b} notes resolved`}}).sort((x,y)=>(x.u?.full_name||'').localeCompare(y.u?.full_name||''))}

/* ----- screen ----- */
const S={view:null,filter:'all',page:null,batch:'',num:''};
let root=null,D=null,ctx={},at=0;
const go=view=>{S.view=view;return paint()};
const paint=()=>App.swap(root,'ovv',p=>{if(!S.view)return home(p);
  const[title,fn]=VIEWS[S.view];p.innerHTML=`<div class="ovh"><button type="button" class="btn" data-back>${icon('prev',16)} Overview</button><h2>${title}</h2></div><div class="ovb"></div>`;
  p.querySelector('[data-back]').onclick=()=>go(null);return fn(p.querySelector('.ovb'))});
const reload=async()=>{D=await load();at=Date.now();await paint()};

function home(el){
  const n=k=>D.pages.filter(p=>p.state===k).length,T=D.pages.length||1;
  const Rs=peopleRows(D,D.RA,'researcher_id'),Vs=peopleRows(D,D.VA,'reviewer_id'),sum=(L,k)=>L.reduce((s,x)=>s+x[k],0);
  const card=(key,ic,title,desc,figure,extra='')=>`<button type="button" class="glass card ovc" data-go="${key}"><span class="ovt"><span class="ti">${icon(ic,20)}</span><b>${title}</b></span><span class="muted small">${desc}</span>${figure?`<span class="ovf">${figure}</span>`:''}${extra}<span class="ovo">Open ${icon('next',14)}</span></button>`;
  const archived=D.batches.filter(b=>b.archived).length;
  el.innerHTML=`<div class="ovg">
    ${card('pages','layers','Pages','Where every page stands.',`<b>${D.pages.length}</b> page${D.pages.length===1?'':'s'}`,
      `<span class="ovbar">${Object.keys(ST).map(k=>`<i class="s-${k}" style="width:${n(k)/T*100}%"></i>`).join('')}</span><span class="ovl">${Object.keys(ST).map(k=>`<span><i class="s-${k}"></i>${ST[k]} ${n(k)}</span>`).join('')}</span>`)}
    ${card('researchers','pen','Researchers','Who has pages, and how far they are.',`<b>${Rs.length}</b> working`,`<span class="small muted">${sum(Rs,'a')} of ${sum(Rs,'b')} assignments submitted</span>`)}
    ${card('reviewers','users','Reviewers','Who is checking which pages.',`<b>${Vs.length}</b> reviewing`,`<span class="small muted">Open notes: ${D.co.filter(c=>c.status!=='resolved').length}</span>`)}
    ${card('manage','expand','Manage a page','Open, replace the image, print or delete.','')}
    ${card('search','search','Search notes','Find any note or reply and jump to its page.',`<b>${D.co.length}</b> note${D.co.length===1?'':'s'}`)}
    ${card('archive','inbox','Archive','Hide finished projects from the team.',`<b>${archived}</b> archived`)}
    ${card('history','clock','History log','The latest 200 changes.','')}
    <div class="glass card ovc flat"><span class="ovt"><span class="ti">${icon('disk',20)}</span><b>Storage</b></span><div class="ovst small muted">Checking…</div></div></div>`;
  el.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>b.dataset.go==='search'?ctx.search():go(b.dataset.go));
  const st=el.querySelector('.ovst');
  App.rpc('usage_report').then(u=>{const l=(u||[]).at(-1)||{};st.innerHTML=meter('Images and files',l.storage_bytes||0,1073741824)+meter('Database',l.db_bytes||0,524288000)}).catch(()=>{st.textContent='Run supabase/schema.sql to see storage.'});
}
const who=(D,list,key,withStatus)=>list.map(x=>(D.name.get(x[key])||'?')+(withStatus?` <span class="muted">(${esc(x.status)})</span>`:'')).join(', ')||'<span class="muted">nobody</span>';
function pagesView(el){
  const L=D.pages.filter(p=>S.filter==='all'||p.state===S.filter);
  el.innerHTML=`<div class="hf">${[['all','All'],...Object.entries(ST)].map(([k,l])=>`<button type="button" class="fb ${S.filter===k?'on':''}" data-f="${k}">${l}<small>${k==='all'?D.pages.length:D.pages.filter(p=>p.state===k).length}</small></button>`).join('')}</div>
    <div class="ovrows">${L.map(p=>`<button type="button" class="glass ovr" data-p="${p.id}"><span class="ovr-m"><b dir="auto">${esc(p.label)}</b><span class="small">Researchers: ${who(D,p.r,'researcher_id',1)}</span><span class="small">Reviewers: ${who(D,p.v,'reviewer_id')}</span></span><span class="small muted">${p.done}/${p.notes} resolved</span><span class="chip s-${p.state}">${ST[p.state]}</span></button>`).join('')||'<div class="glass card empty">No pages here.</div>'}</div>`;
  el.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{S.filter=b.dataset.f;pagesView(el)});
  el.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>Review.open(b.dataset.p));
}
const peopleView=key=>el=>{const L=peopleRows(D,key==='researcher_id'?D.RA:D.VA,key);
  el.innerHTML=`<div class="ovg">${L.map(x=>`<div class="glass card ovc flat" style="--c:${esc(x.u?.color||'#888')}"><span class="ovt"><span class="tav sm">${esc(Mention.initials(x.u?.full_name||x.u?.email||'?'))}</span><b dir="auto">${esc(x.u?.full_name||x.u?.email||'?')}</b></span><span class="ovf"><b>${x.n}</b> page${x.n===1?'':'s'}</span><div class="ubar"><i style="width:${x.b?x.a/x.b*100:0}%;background:var(--c)"></i></div><span class="small muted">${x.text}</span></div>`).join('')||'<div class="glass card empty">Nobody has pages yet.</div>'}</div>`};

function manageView(el){
  const books=D.batches.filter(b=>D.pages.some(p=>p.batch_id===b.id));
  if(!books.length){el.innerHTML='<div class="glass card empty">Upload pages first.</div>';return}
  if(!books.some(b=>b.id===S.batch))S.batch=D.byId.get(S.page)?.batch_id||books.at(-1).id;
  el.innerHTML=`<div class="mpg"><section class="glass card list mpl"><div class="mpf"><select aria-label="Project">${books.map(b=>`<option value="${b.id}" ${b.id===S.batch?'selected':''}>${esc(b.name)}${b.revision>1?' · v'+b.revision:''}</option>`).join('')}</select><input type="number" min="1" placeholder="Page no." aria-label="Find a page number" value="${esc(S.num)}"></div><div class="mpt"></div></section><section class="glass card list mpd"></section></div>`;
  const q=s=>el.querySelector(s),grid=q('.mpt'),det=q('.mpd');
  function thumbs(){const L=D.pages.filter(p=>p.batch_id===S.batch&&(!S.num||String(p.page_number).startsWith(S.num)));
    grid.innerHTML=L.map(p=>`<button type="button" class="mpb ${p.id===S.page?'on':''}" data-p="${p.id}"><img alt="" data-p="${esc(p.thumb_path||'')}"><span>${p.page_number}</span></button>`).join('')||'<div class="muted small">No page with that number.</div>';
    grid.querySelectorAll('button').forEach(b=>b.onclick=()=>{S.page=b.dataset.p;grid.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));detail();if(innerWidth<760)det.scrollIntoView({behavior:'smooth'})});lazy(grid)}
  function detail(){const p=D.byId.get(S.page);
    if(!p||p.batch_id!==S.batch){det.innerHTML=`<div class="sidle">${icon('layers',40)}<b>Choose a page</b><span class="small">Its details and actions show here.</span></div>`;return}
    det.innerHTML=`<div class="mph"><img alt="" data-p="${esc(p.thumb_path||'')}"><div><h2 dir="auto">${esc(p.label)}</h2><span class="chip s-${p.state}">${ST[p.state]}</span><p class="small">Researchers: ${who(D,p.r,'researcher_id',1)}<br>Reviewers: ${who(D,p.v,'reviewer_id')}<br>${p.notes} note${p.notes===1?'':'s'}, ${p.done} resolved</p></div></div>
      <div class="mpa"><button type="button" class="btn primary" data-a="open">${icon('go',16)} Open page</button><button type="button" class="btn" data-a="pdf">${icon('down',16)} Print or save PDF</button></div>
      <label class="drop" tabindex="0"><b>Replace the image</b><span class="muted small">Drop a new image here, or click to choose one. Notes stay on the page.</span><input type="file" accept="image/*" hidden></label>
      <button type="button" class="btn bad" data-a="del">${icon('trash',15)} Delete this page</button>`;
    lazy(det);
    det.querySelector('[data-a=open]').onclick=()=>Review.open(p.id);
    det.querySelector('[data-a=pdf]').onclick=()=>pdf(p.id,esc(p.label),D.name);
    det.querySelector('[data-a=del]').onclick=async()=>{if(await Danger.deletePage(p.id,p.page_number)){S.page=null;reload()}};
    const dz=det.querySelector('.drop'),fi=dz.querySelector('input');let busy=false;
    const put=async file=>{if(!file||busy)return;if(!file.type.startsWith('image/'))return toast('Choose an image file',1);busy=true;dz.classList.add('over');dz.querySelector('b').textContent='Replacing…';
      try{if(await replaceImage(p.id,file)){toast(`Image replaced for page ${p.page_number}`);return reload()}}catch(e){toast(e.message,1)}busy=false;detail()};
    fi.onchange=()=>put(fi.files[0]);dz.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fi.click()}};
    ['dragenter','dragover'].forEach(v=>dz.addEventListener(v,e=>{e.preventDefault();dz.classList.add('over')}));dz.ondragleave=()=>dz.classList.remove('over');
    dz.ondrop=e=>{e.preventDefault();put(e.dataTransfer.files[0])};
  }
  q('select').onchange=e=>{S.batch=e.target.value;S.page=null;thumbs();detail()};
  let nt=0;q('input').oninput=e=>{S.num=e.target.value.trim();clearTimeout(nt);nt=setTimeout(()=>{const x=D.pages.find(p=>p.batch_id===S.batch&&String(p.page_number)===S.num);if(x)S.page=x.id;thumbs();if(x)detail()},150)};
  thumbs();detail();
}
function archiveView(el){
  if(!D.batches.length){el.innerHTML='<div class="glass card empty">No projects yet.</div>';return}
  el.innerHTML=`<p class="muted small">Archived projects are hidden from researchers and reviewers. Nothing is deleted and no storage is freed.</p><div class="ovrows">${D.batches.map(b=>`<div class="glass ovr flat"><span class="ovr-m"><b dir="auto">${esc(b.name)}</b><span class="small muted">Revision ${b.revision||1} · ${D.pages.filter(p=>p.batch_id===b.id).length} pages${b.archived?' · archived':''}</span></span><button type="button" class="btn" data-id="${b.id}">${b.archived?'Restore':'Archive'}</button></div>`).join('')}</div>`;
  el.querySelectorAll('[data-id]').forEach(x=>x.onclick=async()=>{const b=D.batches.find(v=>v.id===x.dataset.id);x.disabled=true;
    const r=await sb.from('batches').update({archived:!b.archived}).eq('id',b.id);
    if(r.error){x.disabled=false;return toast(/archived/.test(r.error.message)?'Archiving needs the "archived" column on batches (the update5.sql the app refers to).':r.error.message,1)}
    b.archived=!b.archived;archiveView(el)});
}
async function historyView(el){
  const{data,error}=await sb.from('audit_log').select('*').limit(200).order('id',{ascending:false});
  if(error){el.innerHTML=`<div class="glass card empty">${esc(error.message)}</div>`;return}
  const show=(k,v)=>v&&D.name.has(v)?D.name.get(v):/_at$/.test(k)?esc(ago(v)):esc((typeof v==='object'?JSON.stringify(v):String(v)).slice(0,200));
  const keys=Object.keys(data[0]||{}).filter(k=>k!=='id');
  el.innerHTML=data.length?`<div class="glass card ovtb"><table><tr>${keys.map(k=>`<th>${esc(k.replace(/_/g,' '))}</th>`).join('')}</tr>${data.map(d=>`<tr>${keys.map(k=>`<td dir="auto">${d[k]==null?'':show(k,d[k])}</td>`).join('')}</tr>`).join('')}</table></div>`:'<div class="glass card empty">Nothing logged yet.</div>';
}
const VIEWS={pages:['Pages',pagesView],researchers:['Researchers',peopleView('researcher_id')],reviewers:['Reviewers',peopleView('reviewer_id')],
  manage:['Manage a page',manageView],archive:['Archive',archiveView],history:['History log',historyView]};

/* o = {search(), fresh: start at the cards} */
async function mount(el,o={}){
  ctx=o;if(o.fresh)S.view=null;
  /* show what we already have at once, then refresh quietly */
  if(D){el.innerHTML='';root=el;await paint().catch(()=>{});
    if(Date.now()-at>5000)load().then(d=>{D=d;at=Date.now();if(root===el&&el.isConnected&&!S.view)paint()}).catch(()=>{});return}
  el.innerHTML='<p class="muted">Loading…</p>';
  try{D=await load();at=Date.now();el.innerHTML='';root=el;await paint()}
  catch(e){el.innerHTML=`<div class="glass card empty">Could not load the overview: ${esc(e.message)}</div>`}
}
document.addEventListener('rs-page-deleted',()=>{if(root?.isConnected&&root.closest('.tp.live'))reload().catch(()=>{})});
return{mount}})();

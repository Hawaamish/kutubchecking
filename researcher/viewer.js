/* Researcher viewer: zoom/pan, pen with shape snapping, margin callouts with branches, autosave */
const R=(()=>{
const{sb,toast,rpc,btn,icon}=App,{MG,MT,MB,CW}=Geo,uid=()=>crypto.randomUUID(),ok=async p=>{const r=await p;if(r&&r.error)throw r.error;return r};
const urls=new Map(),MAXURLS=60,MAXCACHE=250;
/* many thumbnails arrive together: report their size in one request */
let egress=0,egT=0;
const logEgress=n=>{egress+=n;egT||(egT=setTimeout(()=>{const p=Math.min(egress,2e7);egress=egT=0;sb.rpc('log_egress',{p_bytes:p}).then(()=>{})},4000))};
/* Each file is downloaded once per device: kept in the browser's own cache, so opening it again costs no egress.
   Old blob URLs are released, and the cache is kept to a fixed number of files. */
function imgUrl(path,bucket='pages'){const key=bucket+'/'+path;let p=urls.get(key);
  if(p){urls.delete(key);urls.set(key,p);return p}
  p=load(path,bucket);urls.set(key,p);p.then(u=>{if(!u||!u.startsWith('blob:'))urls.delete(key)},()=>urls.delete(key));
  while(urls.size>MAXURLS){const[k,old]=urls.entries().next().value;urls.delete(k);old.then(u=>{u&&u.startsWith('blob:')&&setTimeout(()=>URL.revokeObjectURL(u),30000)},()=>{})}
  return p}
async function load(path,bucket){
  const sign=async t=>(await sb.storage.from(bucket).createSignedUrl(path,t)).data?.signedUrl,name=bucket==='pages'?'pages-v1':'att-v1';
  try{const c=await caches.open(name),k=new Request('https://cache.local/'+bucket+'/'+path);let r=await c.match(k);
    if(!r){const f=await fetch(await sign(300));if(!f.ok)throw 0;f.clone().blob().then(b=>logEgress(b.size));await c.put(k,f.clone());r=f;
      c.keys().then(L=>{if(L.length>MAXCACHE)return Promise.all(L.slice(0,L.length-MAXCACHE).map(x=>c.delete(x)))}).catch(()=>{})}
    return URL.createObjectURL(await r.blob())}catch{return sign(3600)}
}
/* shortcut list: [icon, button, what it does, key] */
const KEYS=[['move','Move','Drag the page around','V'],['pen','Pen','Write with the pen. Draw a line from the page out into the grey area to make a smooth pointer line with a note. A finger moves the page and pinches to zoom','P'],['erase','Eraser','Rub out ink and shapes, with their notes','E'],
  ['undo','Undo','Take back the last change','Ctrl+Z'],['redo','Redo','Put it back','Ctrl+Y'],['snap','Snap','Hold the pen still at the end of a stroke to make a neat shape',''],
  ['auto','Auto-note','Open a note as soon as a shape is made',''],['focus','Focus','Dim everything except the lines you are reading','F'],['clean','Clean','Hide your marks and notes to see the plain page','C'],
  ['theme','Night / Paper','Switch between dark and light','T'],['plus','Zoom in','Make the page bigger','+'],['minus','Zoom out','Make the page smaller','-'],['fit','Fit','Fit the page to the screen','0'],['goto','Go to page','Type a page number to jump straight to that page','G'],
  ['lock','Lock zoom','Keep the same zoom on every page',''],['finger','Finger draws','Off: a finger only moves the page, the pen writes. On: a finger can write too (no stylus)',''],['down','Hide','Hide the toolbar. Tap Tools to bring it back','']];
const MORE=[['Move while using the pen','Space + drag'],['Previous / next page','[ and ]'],['Previous / next page','Alt + ← →'],['Zoom with the mouse','Ctrl + scroll'],
  ['Zoom to a mark and its note','Double-click'],['Paste a picture into a note','Ctrl+V'],['Unselect a note, close this list','Esc'],['Open or close this list','?']];
const KBI='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M17 14h.01M7 14h.01M10 14h4"/></svg>';
const kbd=k=>k?`<kbd>${k}</kbd>`:'';
const keysHtml=()=>`<div class="ksh"><b>Buttons and shortcuts</b><button class="ib" data-kx aria-label="Close">${icon('x',16)}</button></div>
  ${KEYS.map(([i,n,d,k])=>`<div class="ksr">${icon(i,18)}<div><b>${n}</b><small>${d}</small></div>${kbd(k)}</div>`).join('')}
  <h3>More shortcuts</h3>${MORE.map(([d,k])=>`<div class="ksr more"><div>${d}</div>${kbd(k)}</div>`).join('')}
  <p class="muted small">Keys do not work while you are typing in a note. On a Mac, use ⌘ instead of Ctrl.</p>
  <button class="btn primary" data-kx>Got it</button>`;
async function openPage(row,back,nav,swap,backLabel){
  const pg=row.pages,me=App.me,col=App.esc(me.color||'#6D28D9');
  const V={s:1,tx:0,ty:0,tool:'pen',snap:true,auto:false,ink:[],marks:[],co:[],W:1400,H:1900,locked:row.status==='submitted'||!!row.locked||!!row.history,loc:{},rv:new Set()};
  const el=document.createElement('div');el.className='vw';
  el.innerHTML=`<div class="stg" id="stg"><div class="wd" id="wd"><img id="pi" alt=""><svg id="sv"><defs><clipPath id="pgc"><rect id="cpr"/></clipPath></defs><g id="ik"></g><g id="mk"></g><g id="br"></g><g id="lv"></g></svg><div id="rl"></div><div id="cd"></div></div></div>
  <button class="btn bk glass" id="bk">${App.esc(backLabel||'‹ Pages')}</button>
  <div class="ttl glass"><button class="pn" id="pv" title="Previous page ( [ )" aria-label="Previous page" disabled>${icon('prev',16)}</button><b>Page ${pg.page_number}</b><span class="muted small" id="ps"></span><button class="pn" id="nx" title="Next page ( ] )" aria-label="Next page" disabled>${icon('next',16)}</button><button class="pn" id="gt" title="Go to page ( G )" aria-label="Go to page">${icon('goto',16)}</button><span class="chip tx" id="stt"></span><span class="chip due tx" id="dc" hidden></span><span class="muted small tx" id="sa"></span><span class="muted small tx" id="tm"></span></div>
  <div class="lk glass" id="lk" hidden><span id="lt">Submitted. This page is locked.</span><button class="btn" id="rq">Request edit</button></div>
  <div class="tb glass" id="tb"><div class="grp">${btn('pn','pen','Pen','data-t="pen"')}${btn('er','erase','Eraser','data-t="er"')}${btn('un','undo','Undo')}</div><i></i>
  <div class="grp">${btn('zo','minus','Zoom out')}<button class="pc" id="pc" title="Fit page">100%</button>${btn('zi','plus','Zoom in')}</div><i></i>${btn('mb','more','More','aria-expanded="false"')}</div>
  <div class="tbm glass" id="mm" hidden>${btn('mv','move','Move','data-t="hand"')}${btn('re','redo','Redo')}${btn('ft','fit','Fit')}${btn('gp','goto','Go to page')}${btn('zl','lock','Lock zoom')}${btn('sn','snap','Snap','','on')}${btn('au','auto','Auto-note')}${btn('fd','finger','Finger draws')}${btn('fc','focus','Focus')}${btn('cl','clean','Clean')}${btn('th','theme','Night')}<button class="ib2" id="ks" title="Keyboard shortcuts ( ? )" aria-label="Keyboard shortcuts" aria-expanded="false">${KBI}<small>Shortcuts</small></button>${btn('hd','down','Hide')}</div>
  <aside class="rp ksp glass" id="kp" aria-label="Buttons and shortcuts" hidden></aside>
  <button class="ib2 tbt glass" id="tt" hidden title="Show tools" aria-label="Show tools"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="${'M4 7h16M4 12h16M4 17h16'}"/></svg><small>Tools</small></button>`;
  if(swap){el.style.cssText='visibility:hidden;animation:none'}
  document.body.append(el);
  const $=s=>el.querySelector(s),stg=$('#stg'),wd=$('#wd'),pi=$('#pi'),cds=new Map(),ptrs=new Map();
  let g=null,pinch=null,chipEl=null,space=false,hi=false,tm={},fns={},idleT=0,rt=null;const rl=$('#rl'),t0=Date.now(),tmr=setInterval(()=>{$('#tm').textContent=Math.floor((Date.now()-t0)/6e4)+' min'},20000);
  const px=p=>[MG+p[0]*V.W,MT+p[1]*V.W],un=p=>[(p[0]-MG)/V.W,(p[1]-MT)/V.W],r4=n=>Math.round(n*1e4)/1e4;
  /* world position of a pointer, measured from the page element itself: still right if the stage was scrolled by a focused note or the page is mid-animation */
  const wp=(e,r=wd.getBoundingClientRect())=>[(e.clientX-r.left)/V.s,(e.clientY-r.top)/V.s];
  /* a running zoom animation or a browser scroll must never move the page under the pen */
  const stopAnim=()=>{if(!wd.classList.contains('anim'))return;try{const m=new DOMMatrix(getComputedStyle(wd).transform);V.tx=m.e;V.ty=m.f;V.s=m.a}catch{}
    wd.classList.remove('anim');wd.style.transform=`translate(${V.tx}px,${V.ty}px) scale(${V.s})`;$('#pc').textContent=Math.round(V.s*100)+'%'};
  const noScroll=n=>n.addEventListener('scroll',()=>{if(n.scrollLeft||n.scrollTop){n.scrollLeft=0;n.scrollTop=0}});
  const D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const status=(t,bad)=>{$('#sa').textContent=t;$('#sa').style.color=bad?'var(--bad)':''};
  const track=p=>{status('Saving…');return p.then(x=>{status('Saved');return x},e=>{status('Not saved',1);toast(e.message,1);throw e})};
  const chain={},fails={};let busy=0;
  const run=k=>{const f=fns[k];clearTimeout(tm[k]);if(!f)return chain[k];delete fns[k];busy++;
    const p=chain[k]=(chain[k]||Promise.resolve()).catch(()=>{}).then(f).finally(()=>busy--);
    return p.then(()=>{fails[k]=0;status('Saved')},e=>{status('Not saved',1);if(!fails[k])toast(e.message,1);
      /* keep the change and try again, unless a newer one is already waiting */
      if(chain[k]===p&&!fns[k]&&(fails[k]=(fails[k]||0)+1)<=5){fns[k]=f;tm[k]=setTimeout(()=>run(k).catch(()=>{}),3000*fails[k])}throw e})};
  const later=(k,f,ms=800)=>{fns[k]=f;status('Saving…');clearTimeout(tm[k]);tm[k]=setTimeout(()=>run(k).catch(()=>{}),ms)};
  const flush=()=>Promise.allSettled([...Object.keys({...chain,...fns}).map(run),...[...V.marks,...V.co].flatMap(o=>[o.p,o.q])]);
  /* save at once when the app is put in the background; warn if the tab is closed too early */
  const onHide=()=>{if(document.visibilityState==='hidden')flush()};
  const onLeave=e=>{if(busy||Object.keys(fns).length){flush();e.preventDefault();e.returnValue=''}};
  document.addEventListener('visibilitychange',onHide);addEventListener('beforeunload',onLeave);
  const saveInk=()=>ok(sb.from('ink_layers').upsert({page_id:pg.id,author_id:me.id,data:V.ink}));
  const saveCo=async c=>{if(inReview(c))return;await c.p;
    try{return await ok(sb.from('callouts').update({body:c.body,body_text:c.body_text}).eq('id',c.id))}
    catch(e){if(!/in review|is locked/i.test(e.message||''))throw e;
      lockReview(c);/* show the saved version again, so what is on screen is what reviewers see */
      const r=await sb.from('callouts').select('body,body_text').eq('id',c.id).maybeSingle();
      if(r.data){c.body={text:'',files:[],...r.data.body};c.body_text=r.data.body_text;const e2=cds.get(c.id);if(e2){e2.querySelector('textarea').value=c.body.text||'';meta(c,e2);fileList(e2.querySelector('.fl'),c)}if(c.bt)c.bt.value=c.body.text||''}
      reviewNotice(c);layoutSoon()}};

  /* ----- geometry ----- */
  const bb=m=>Geo.bb(m,V.W);
  function outl(m){const[x,y,w,h]=bb(m),o=[],n=28;
    if(m.kind==='circle')for(let i=0;i<n;i++){const t=i/n*6.283;o.push([x+w/2+w/2*Math.cos(t),y+h/2+h/2*Math.sin(t)])}
    else if(m.kind==='box')for(let i=0;i<=n;i++){const t=i/n;o.push([x+w*t,y],[x+w*t,y+h],[x,y+h*t],[x+w,y+h*t])}
    else if(Geo.lpts(m,V.W)){const L=Geo.lpts(m,V.W);for(let k=1;k<L.length;k++)for(let i=0;i<=8;i++)o.push([L[k-1][0]+(L[k][0]-L[k-1][0])*i/8,L[k-1][1]+(L[k][1]-L[k-1][1])*i/8])}
    else{const g=m.geometry,a=px([g.x1,g.y1]),b=px([g.x2,g.y2]);for(let i=0;i<=n;i++)o.push([a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n])}
    return o}
  /* ----- pull-out line: a stroke that starts on the page and ends in the grey area becomes a smooth line plus a note ----- */
  const segD=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;if(!l)return D(p,a);const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l));return D(p,[a[0]+t*dx,a[1]+t*dy])};
  const rdp=(P,e)=>{if(P.length<3)return P;let m=0,k=0;const a=P[0],b=P[P.length-1];for(let i=1;i<P.length-1;i++){const d=segD(P[i],a,b);if(d>m){m=d;k=i}}
    return m>e?[...rdp(P.slice(0,k+1),e).slice(0,-1),...rdp(P.slice(k),e)]:[a,b]};
  /* how far a world point is outside the page rectangle, and which side it is on */
  const outBy=w=>{const l=MG-w[0],r=w[0]-MG-V.W,t=MT-w[1],b=w[1]-MT-V.H,m=Math.max(l,r,t,b);return{d:Math.max(0,m),side:m===l?'left':m===r?'right':m===t?'top':'bottom'}};
  const GREY=44;/* the line ends this far into the grey area, so the note card has room beside it */
  function leader(P){
    if(P.length<4||!inPage(P[0]))return null;
    let i=P.findIndex(p=>outBy(p).d>0);if(i<1)return null;
    let j=P.findIndex((p,k)=>k>=i&&outBy(p).d>=GREY);if(j<0)j=P.length-1;
    const end=P[j],o=outBy(end);if(o.d<10/V.s)return null;
    let Q=P.slice(0,j+1),L=0;for(let k=1;k<Q.length;k++)L+=D(Q[k-1],Q[k]);if(L<30)return null;
    /* even out hand shake first (ends stay put), then keep only the points that matter */
    Q=Q.map((p,k)=>k===0||k===Q.length-1?p:[0,1,2,3,4].reduce((s,n)=>{const q=Q[Math.min(Q.length-1,Math.max(0,k-2+n))];return[s[0]+q[0]/5,s[1]+q[1]/5]},[0,0]));
    let e=7,S=rdp(Q,e);while(S.length>10){e*=1.4;S=rdp(Q,e)}
    const n=S.map(p=>un(p).map(r4));
    return{world:S,side:o.side,geo:{x1:n[0][0],y1:n[0][1],x2:n.at(-1)[0],y2:n.at(-1)[1],pts:n}}}
  /* Square or circle: which outline does the whole stroke follow more closely? Points are spaced evenly first, so
     slowing down at corners (or holding still to snap) does not skew the result, and a slightly tilted shape is straightened. */
  function fitShape(P,L){
    const Q=[],step=L/72;let need=0;
    for(let i=1;i<P.length;i++){const p=P[i-1],q=P[i],d=D(p,q);let at=need;for(;at<d;at+=step)Q.push([p[0]+(q[0]-p[0])*at/d,p[1]+(q[1]-p[1])*at/d]);need=at-d}
    let box=1e9,round=1e9,B,E;
    for(let deg=-20;deg<=20;deg+=4){const t=deg*Math.PI/180,cs=Math.cos(t),sn=Math.sin(t),R=Q.map(([x,y])=>[x*cs+y*sn,y*cs-x*sn]),
      X=R.map(p=>p[0]),Y=R.map(p=>p[1]),ax=Math.min(...X),bx=Math.max(...X),ay=Math.min(...Y),by=Math.max(...Y),mx=(ax+bx)/2,my=(ay+by)/2,w=bx-ax||1,h=by-ay||1;
      let eb=0,er=0;R.forEach(([x,y])=>{const u=(x-mx)*2/w,v=(y-my)*2/h;eb+=Math.abs(Math.max(Math.abs(u),Math.abs(v))-1);er+=Math.abs(Math.hypot(u,v)-1)});
      const at={cx:mx*cs-my*sn,cy:mx*sn+my*cs,w,h};
      if(eb<box){box=eb;B=at}if(er<round){round=er;E=at}}
    return box<round?{...B,box:true}:{...E,box:false}}
  function recog(P){
    const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),w=x1-x0,h=y1-y0,a=P[0],b=P.at(-1);
    if(Math.max(w,h)<14)return null;let L=0;for(let i=1;i<P.length;i++)L+=D(P[i-1],P[i]);
    if(Math.min(w,h)>14&&D(a,b)<.35*Math.max(w,h)){
      const f=fitShape(P,L),c=un([f.cx,f.cy]),t=un([f.cx-f.w/2,f.cy-f.h/2]);
      return f.box?{kind:'box',geo:{x:r4(t[0]),y:r4(t[1]),w:r4(f.w/V.W),h:r4(f.h/V.W)}}:{kind:'circle',geo:{cx:r4(c[0]),cy:r4(c[1]),rx:r4(f.w/2/V.W),ry:r4(f.h/2/V.W)}}}
    if(L>30&&D(a,b)/L>.8){
      if(Math.abs(b[1]-a[1])<.3*Math.abs(b[0]-a[0])){const ym=ys.reduce((s,v)=>s+v,0)/ys.length,p1=un([x0,ym]),p2=un([x1,ym]);return{kind:'underline',geo:{x1:r4(p1[0]),y1:r4(p1[1]),x2:r4(p2[0]),y2:r4(p2[1])}}}
      const p1=un(a),p2=un(b);return{kind:'line',geo:{x1:r4(p1[0]),y1:r4(p1[1]),x2:r4(p2[0]),y2:r4(p2[1])}}}
    return null}
  const shape=(m,cls='')=>{const a=`class="${cls}" stroke="${col}" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"`,[x,y,w,h]=bb(m);
    if(m.kind==='circle')return`<ellipse ${a} cx="${x+w/2}" cy="${y+h/2}" rx="${w/2}" ry="${h/2}"/>`;
    if(m.kind==='box')return`<rect ${a} x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/>`;
    const Lp=Geo.lpts(m,V.W);if(Lp)return`<path ${a} d="${Geo.smoothD(Lp)}"/>`;
    const g=m.geometry,p=px([g.x1,g.y1]),q=px([g.x2,g.y2]);return`<line ${a} x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}"/>`};
  const paths=new WeakMap(),pathD=s=>{let d=paths.get(s);if(!d)paths.set(s,d='M'+s.map(p=>px(p).map(v=>v.toFixed(1)).join(' ')).join('L'));return d};
  const anchor=(m,side)=>Geo.anchor(m,side,V.W);

  /* ----- drawing ----- */
  function draw(){
    $('#ik').innerHTML=V.ink.map(s=>`<path d="${pathD(s)}" stroke="${col}" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
    const live=V.marks.filter(m=>!m.del);
    const sc=V.co.find(c=>c.id===V.sel&&!c.del),sm=sc&&sc.mark_id;if(!sc)V.sel=null;
    $('#mk').innerHTML=live.map(m=>{const s=shape(m,m.id===V.pop?'snap':'');if(!sc)return s;return m.id===sm?s.replace('stroke-width="3.4"','stroke-width="14" stroke-opacity=".2"')+s.replace('stroke-width="3.4"','stroke-width="5"'):s.replace('class="','class="dim ')}).join('')+V.co.filter(c=>!c.del).map(c=>{const m=live.find(x=>x.id===c.mark_id);if(!m)return'';const a=anchor(m,Geo.side(c));
      return`<g opacity="${sc&&c.id!==V.sel?.45:1}"><circle cx="${a[0]}" cy="${a[1]}" r="${c.id===V.sel?15:11}" fill="${col}" stroke="#fff" stroke-width="1.5"/><text x="${a[0]}" y="${a[1]+4}" text-anchor="middle" font-size="12" font-weight="700" fill="#fff" style="paint-order:stroke;stroke:rgba(0,0,0,.35);stroke-width:2px">${c.number}</text>${c.status==='resolved'?`<g transform="translate(${a[0]+14},${a[1]-14}) scale(1.8)"><circle r="7.5" fill="#2a9d6f" stroke="#fff" stroke-width="1.4"/><path d="M-3.4 .2l2.3 2.3 4.2-4.6" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></g>`:''}</g>`}).join('');
    V.pop=null;
  }
  /* the live stroke is one persistent path that only grows, redrawn at most once per frame */
  let lp=null,ld='',lend=0,lraf=0;
  function liveDraw(){if(lraf)return;lraf=requestAnimationFrame(()=>{lraf=0;const lv=$('#lv');
    if(!g){lv.textContent='';lp=null;return}
    if(g.shape){lv.innerHTML=shape({kind:g.shape.kind,geometry:g.shape.geo},'snap');lp=null;return}
    if(g.out){const L=leader(g.pts);if(L){lv.innerHTML=`<path stroke="${col}" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round" d="${Geo.smoothD(L.world)}"/>`;lp=null;return}}
    if(!lp||!lv.contains(lp)){lv.innerHTML=`<path clip-path="url(#pgc)" stroke="${col}" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;lp=lv.firstChild;ld='';lend=0}
    if(lend>g.pts.length){ld='';lend=0}
    for(;lend<g.pts.length;lend++){const p=g.pts[lend];ld+=(lend?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)}
    lp.setAttribute('d',ld)})}
  const H={u:[],r:[]},hUpd=()=>{$('#un').disabled=V.locked||!H.u.length;$('#re').disabled=V.locked||!H.r.length},hPush=e=>{H.u.push(e);H.r.length=0;hUpd()};
  const undo=()=>{if(V.locked)return;const e=H.u.pop();if(e){e.undo();H.r.push(e);hUpd()}},redo=()=>{if(V.locked)return;const e=H.r.pop();if(e){e.redo();H.u.push(e);hUpd()}};
  /* a note whose thread already has replies is in review: it stays exactly where it is and cannot be deleted or edited */
  const REVIEW='This note is in review: a reviewer has already replied, so it stays where it is and can no longer be deleted or edited.';
  const inReview=c=>!!c&&V.rv.has(c.id),markInReview=m=>V.co.some(c=>c.mark_id===m.id&&!c.del&&V.rv.has(c.id));
  let rvAt=0;
  function reviewNotice(c){const e=c&&cds.get(c.id);if(e){e.classList.remove('rvshake');void e.offsetWidth;e.classList.add('rvshake');e.querySelector('.rvw')&&(e.querySelector('.rvw').hidden=false)}
    if(Date.now()-rvAt>1500){rvAt=Date.now();toast(REVIEW,1)}}
  /* makes the note read-only everywhere it is shown (card and enlarged view) */
  function applyReview(c,e=cds.get(c.id)){
    if(e){const t=e.querySelector('textarea');t&&(t.readOnly=true);e.querySelectorAll('.at,.vn').forEach(b=>b.hidden=true);const w=e.querySelector('.rvw');w&&(w.hidden=false)}
    if(c.bt){c.bt.readOnly=true;const bx=c.bt.closest('.chat')?.parentElement;bx&&bx.querySelectorAll('.at2,.vn2').forEach(b=>b.style.display='none')}}
  function lockReview(c){const first=!V.rv.has(c.id);V.rv.add(c.id);delete fns['c'+c.id];clearTimeout(tm['c'+c.id]);applyReview(c);return first}
  async function setDel(t,o,f){
    if(f&&t==='callouts'&&inReview(o)){reviewNotice(o);return}
    if(f&&t==='marks'&&markInReview(o)){reviewNotice(V.co.find(c=>c.mark_id===o.id&&V.rv.has(c.id)));return}
    o.del=f;render();
    o.q=(o.q||o.p||Promise.resolve()).catch(()=>{}).then(()=>ok(sb.from(t).update({deleted_at:f?new Date().toISOString():null}).eq('id',o.id)).catch(e=>{
      if(f&&/in review|is locked/i.test(e.message||'')){const c=t==='callouts'?o:V.co.find(x=>x.mark_id===o.id&&!x.del);c&&lockReview(c);e.message=REVIEW;e.inReview=c||o}throw e}));
    try{await track(o.q)}catch(e){o.del=!f;render();e&&e.inReview&&reviewNotice(e.inReview)}}
  function erase(w,b){const r=14/V.s;let ch=false;const gone=V.ink.filter(s=>s.some(p=>D(px(p),w)<r));
    if(gone.length){V.ink=V.ink.filter(s=>!gone.includes(s));b.ink.push(...gone);later('ink',saveInk);ch=true}
    V.marks.filter(m=>!m.del&&outl(m).some(q=>D(q,w)<r)).forEach(m=>{if(markInReview(m)){reviewNotice(V.co.find(c=>c.mark_id===m.id&&V.rv.has(c.id)));return}b.marks.push(m);V.co.filter(c=>c.mark_id===m.id&&!c.del).forEach(c=>{b.co.push(c);setDel('callouts',c,true)});setDel('marks',m,true);ch=true});
    if(ch)render()}
  const eraseEntry=b=>({undo:()=>{V.ink.push(...b.ink);later('ink',saveInk);b.marks.forEach(m=>setDel('marks',m,false));b.co.forEach(c=>setDel('callouts',c,false));draw()},
    redo:()=>{V.ink=V.ink.filter(s=>!b.ink.includes(s));later('ink',saveInk);b.marks.forEach(m=>setDel('marks',m,true));b.co.forEach(c=>setDel('callouts',c,true));draw()}});

  /* ----- callout cards ----- */
  function files(e,c){fileList(e.querySelector('.fl'),c);c.onFiles&&c.onFiles();meta(c,e)}
  function fileList(f,c){Thread.chips(f,c.body.files,V.loc,{onload:layout})}
  /* what stays visible when a note is collapsed: first line, a few tiny pictures, the resolved tick */
  function meta(c,e){const l=(c.body.text||'').trim().split('\n')[0];e.querySelector('.mpv').textContent=l||'Empty note';Thread.strip(e.querySelector('.mst'),c.body.files,V.loc);
    e.querySelector('.rtk').hidden=c.status!=='resolved';e.classList.toggle('done',c.status==='resolved')}
  async function attach(c,e,f){if(V.locked||!f)return;if(inReview(c))return reviewNotice(c);let blob=f,mime=f.type,ext='pdf';
    if(f.type.startsWith('image/')){const b=await createImageBitmap(f),k=Math.min(1,1400/Math.max(b.width,b.height)),cv=document.createElement('canvas');cv.width=Math.round(b.width*k);cv.height=Math.round(b.height*k);
      cv.getContext('2d').drawImage(b,0,0,cv.width,cv.height);b.close&&b.close();blob=await new Promise(r=>cv.toBlob(r,'image/webp',.78));mime='image/webp';ext='webp'}
    else if(f.type.startsWith('audio/')){mime=f.type.split(';')[0];ext=Voice.ext(mime);if(blob.size>Voice.MAX_BYTES)return toast('That voice note is too large',1)}
    else if(f.type!=='application/pdf')return toast('Only images, PDFs and voice notes can be attached',1);
    if(blob.size>5e6)return toast('That file is over 5 MB',1);
    const p=`${pg.id}/${me.id}/${uid()}.${ext}`,n=f.name||'Pasted image';
    try{await c.p;await track(ok(sb.storage.from('attachments').upload(p,blob,{contentType:mime,cacheControl:'31536000'})));
      const ins=await sb.from('attachments').insert({callout_id:c.id,owner_id:me.id,storage_path:p,name:n,mime,size_bytes:blob.size});
      if(ins.error){await sb.storage.from('attachments').remove([p]).catch(()=>{});throw ins.error}
      V.loc[p]=URL.createObjectURL(blob);c.body.files.push({p,n,m:mime,...(f.dur?{d:f.dur}:{})});files(e,c);later('c'+c.id,()=>saveCo(c),200);layout()}catch(er){toast(er.message,1)}}
  /* voice note: tap the mic, speak, tap send. The bar shows inside `host` (the note card or the enlarged note's footer) */
  async function voice(c,e,host){if(V.locked||host.classList.contains('vn-on'))return;if(inReview(c))return reviewNotice(c);const r=await Voice.record(host,{onChange:layout});if(r)await attach(c,e,r)}
  function cardEl(c){let e=cds.get(c.id);if(e)return e;
    e=document.createElement('div');e.className='card2'+(V.mini?' mini':'');e.style.setProperty('--c',col);
    e.innerHTML=`<div class="ch"><b class="nb">${c.number}</b><span class="rtk" hidden title="Resolved: no longer in discussion" aria-label="Resolved">${App.icon('check',16)}</span><span class="sdg" title="Where this note sits around the page">${Geo.sideBtns()}</span><span class="rvw" hidden title="A reviewer has replied: this note stays where it is" aria-label="In review">In review</span><span class="sp"></span><button class="ib ex" title="Enlarge to focus">Enlarge</button><button class="ib at">Attach</button><button class="ib vn" title="Record a voice note" aria-label="Record a voice note">${Voice.icon('mic',15)}</button><button class="ib tg" title="Collapse">–</button><button class="ib dl" title="Delete note">×</button></div><div class="cbody"><div class="mrow"><span class="mst" hidden title="Attachments: tap to enlarge"></span><span class="mpv" dir="auto"></span></div><textarea dir="auto" rows="3" placeholder="Write your research… (paste images here)"></textarea><div class="fl"></div></div><input type="file" hidden accept="image/*,application/pdf">`;
    const t=e.querySelector('textarea'),fi=e.querySelector('input'),fit=()=>{t.style.height='auto';t.style.height=t.scrollHeight+'px'};
    t.value=c.body.text||'';t.readOnly=V.locked||inReview(c);App.bidi(t);e.querySelectorAll('.at,.vn,.dl,.sdg').forEach(b=>b.hidden=V.locked);if(!Voice.ok)e.querySelector('.vn').hidden=true;
    e.querySelectorAll('.sd').forEach(b=>b.onclick=()=>setSide(c,b.dataset.sd));
    t.oninput=()=>{if(inReview(c)){t.value=c.body.text||'';return reviewNotice(c)}c.body.text=c.body_text=t.value;if(c.bt)c.bt.value=t.value;meta(c,e);fit();layoutSoon();later('c'+c.id,()=>saveCo(c))};
    t.onpaste=ev=>{const f=[...ev.clipboardData.files].find(x=>x.type.startsWith('image/'));if(f){ev.preventDefault();attach(c,e,f)}};
    e.querySelector('.ex').onclick=()=>bubbleFor(c,e);e.querySelector('.mst').onclick=ev=>{ev.stopPropagation();bubbleFor(c,e)};e.querySelector('.at').onclick=()=>fi.click();fi.onchange=()=>{attach(c,e,fi.files[0]);fi.value=''};
    e.querySelector('.vn').onclick=ev=>{ev.stopPropagation();voice(c,e,e)};
    e.querySelector('.tg').onclick=()=>{e.classList.toggle('mini');layout()};
    e.querySelector('.dl').onclick=async()=>{if(V.locked)return;if(inReview(c))return reviewNotice(c);await setDel('callouts',c,true);if(c.del)hPush({undo:()=>setDel('callouts',c,false),redo:()=>setDel('callouts',c,true)})};
    e.onpointerdown=ev=>{ev.stopPropagation();select(c.id)};e.onwheel=ev=>ev.stopPropagation();e.onclick=ev=>{if(App.compact()&&!ev.target.closest('button,input,.mst'))bubbleFor(c,e)};
    cds.set(c.id,e);$('#cd').append(e);inReview(c)&&applyReview(c,e);files(e,c);requestAnimationFrame(fit);return e}
  function bubbleFor(c,e){select(c.id);const ed=!V.locked,r=e.getBoundingClientRect();
    Bubble.show({key:c.id,color:col,number:c.number,title:'Note '+c.number+(c.status==='resolved'?' · ✓ Resolved':''),sub:'Page '+pg.page_number,from:{x:r.left+r.width/2,y:r.top+20},onClose:()=>{c.onFiles=null;c.bt=null},
      build:box=>{box.innerHTML=`<div class="chat"><div class="cm note" style="--c:${col}"><div class="cmh"><b>${App.esc(me.full_name||me.email||'You')}</b><span class="muted small">Note ${c.number} · Page ${pg.page_number}</span></div><textarea dir="auto" placeholder="Write your research… take your time."></textarea><div class="fl"></div></div></div>${ed?'<div class="bf"><button class="btn at2">Attach</button>'+(Voice.ok?'<button class="btn vn2" title="Record a voice note">Voice note</button>':'')+'<button class="btn dl2">Delete note</button><span class="muted small">Paste images with Ctrl+V</span></div><input type="file" hidden accept="image/*,application/pdf">':''}`;
        const t=box.querySelector('textarea'),ct=e.querySelector('textarea');t.value=c.body.text||'';t.readOnly=!ed||inReview(c);c.bt=t;App.bidi(t);if(inReview(c))applyReview(c,e);
        t.oninput=()=>{if(inReview(c)){t.value=c.body.text||'';return reviewNotice(c)}c.body.text=c.body_text=t.value;ct.value=t.value;ct.dir=t.dir;ct.style.height='auto';ct.style.height=ct.scrollHeight+'px';meta(c,e);layoutSoon();later('c'+c.id,()=>saveCo(c))};
        t.onpaste=ev=>{const f=[...ev.clipboardData.files].find(x=>x.type.startsWith('image/'));if(f){ev.preventDefault();attach(c,e,f)}};
        c.onFiles=()=>fileList(box.querySelector('.fl'),c);c.onFiles();
        if(ed){box.querySelector('.dl2').onclick=async()=>{if(inReview(c))return reviewNotice(c);await setDel('callouts',c,true);if(c.del){hPush({undo:()=>setDel('callouts',c,false),redo:()=>setDel('callouts',c,true)});box.closest('.bub').querySelector('[data-x]').click()}};const fi=box.querySelector('input'),vb=box.querySelector('.vn2');if(vb)vb.onclick=()=>voice(c,e,box.querySelector('.bf'));box.querySelector('.at2').onclick=()=>fi.click();fi.onchange=()=>{attach(c,e,fi.files[0]);fi.value=''}}
        setTimeout(()=>t.focus({preventScroll:true}),60)}})}
  let lq=0;const layoutSoon=()=>{lq||(lq=requestAnimationFrame(()=>{lq=0;layout()}))};
  function layout(){
    for(const[id,e]of cds)if(!V.co.some(c=>c.id===id&&!c.del)){e.classList.add('leave');cds.delete(id);setTimeout(()=>e.remove(),230)}
    const items=V.co.filter(c=>!c.del).map(c=>({c,m:V.marks.find(m=>m.id===c.mark_id)})).filter(x=>x.m).map(x=>({...x,e:cardEl(x.c)}));
    Z.steady(()=>Geo.layout(items,V.W,V.H));
    const sv=V.co.some(c=>c.id===V.sel&&!c.del)?V.sel:null;cds.forEach((e,id)=>{e.classList.toggle('sel',id===sv);e.classList.toggle('dimc',!!sv&&id!==sv)});
    items.forEach(({c,e})=>e.querySelectorAll('.sd').forEach(b=>b.classList.toggle('on',b.dataset.sd===Geo.side(c))));
    $('#br').innerHTML=V.co.filter(c=>!c.del).map(c=>{const m=V.marks.find(x=>x.id===c.mark_id),e=cds.get(c.id);if(!m||m.del||!e)return'';
      const sd=Geo.eff(c,e),a=anchor(m,sd),b=Geo.attach(e,sd),on=c.id===V.sel,dm=V.sel&&!on,dd=Geo.branch(a,b,sd);
      return(on?`<path d="${dd}" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" opacity=".18"/>`:'')+`<path d="${dd}" fill="none" stroke="${col}" stroke-width="${on?3.6:2.2}" stroke-linecap="round" opacity="${on?1:dm?.3:.8}"/><circle cx="${b[0]}" cy="${b[1]}" r="${on?6:4}" fill="${col}" opacity="${dm?.3:1}"/>`}).join('')}
  /* a note can sit left, right, above or below the page; the choice is saved and can be undone */
  function setSide(c,s){if(V.locked||Geo.side(c)===s)return;const old=Geo.side(c),apply=v=>{c.side=v;render();later('s'+c.id,async()=>{await c.p;return ok(sb.from('callouts').update({side:v}).eq('id',c.id))},200)};apply(s);hPush({undo:()=>apply(old),redo:()=>apply(s)})}
  const render=()=>{draw();layout()};
  function select(id){if(V.sel===id)return;V.sel=id;render()}
  /* double-click a mark: zoom so it and its callout fill the screen */
  function zoomPair(b,e){const r=stg.getBoundingClientRect(),top=60,h=r.height-top-(App.compact()?130:100),p=14,R=[[b[0],b[1],b[0]+b[2],b[1]+b[3]]];
    if(e&&e.offsetWidth)R.push([e.offsetLeft,e.offsetTop,e.offsetLeft+e.offsetWidth,e.offsetTop+e.offsetHeight]);
    const x0=Math.min(...R.map(q=>q[0]))-p,y0=Math.min(...R.map(q=>q[1]))-p,x1=Math.max(...R.map(q=>q[2]))+p,y1=Math.max(...R.map(q=>q[3]))+p,s=Math.min(6,r.width/(x1-x0),h/(y1-y0)),lock=V.zl;
    V.zl=false;V.s=s;V.tx=r.width/2-(x0+x1)/2*s;V.ty=top+h/2-(y0+y1)/2*s;wd.classList.add('anim');setT();setTimeout(()=>wd.classList.remove('anim'),430);V.zl=lock}
  const hitAt=(ev,list,box)=>{const r=stg.getBoundingClientRect(),x=(ev.clientX-r.left-V.tx)/V.s,y=(ev.clientY-r.top-V.ty)/V.s,p=14/V.s;
    return list.map(i=>({i,b:box(i)})).filter(({b})=>b&&x>=b[0]-p&&x<=b[0]+b[2]+p&&y>=b[1]-p&&y<=b[1]+b[3]+p).sort((a,b)=>a.b[2]*a.b[3]-b.b[2]*b.b[3])[0]};
  stg.addEventListener('dblclick',ev=>{if(ev.target.closest('.card2,.rc,.chip2'))return;
    const h=hitAt(ev,V.marks.filter(m=>!m.del),bb);if(!h)return;const c=V.co.find(c=>c.mark_id===h.i.id&&!c.del);if(!c)return;
    clearTimeout(V.tap);select(c.id);const e=cardEl(c);e.classList.remove('mini');layout();zoomPair(h.b,e);setTimeout(()=>{if(V.sel===c.id)zoomPair(h.b,e)},450)});
  function frame(c){const m=V.marks.find(x=>x.id===c.mark_id),e=cds.get(c.id);if(m&&e)Z.frame(bb(m),e)}
  function focus(c,fresh){select(c.id);const e=cardEl(c);e.classList.remove('mini');layout();
    Z.center(e);
    if(App.compact())return bubbleFor(c,e);
    e.querySelector('textarea').focus({preventScroll:true})}
  /* arriving from a notification: show that callout at 100% */
  function goNote(cid){if(!cid)return;const c=V.co.find(x=>x.id===cid&&!x.del);if(!c)return toast('That note is no longer on this page',1);
    if(el.classList.contains('clean'))$('#cl').click();
    select(c.id);const e=cardEl(c);e.classList.remove('mini');layout();
    const go=()=>Z.center(e);go();setTimeout(go,450)}
  async function mkCallout(m,sideOv){if(V.locked)return;const ex=V.co.find(c=>c.mark_id===m.id&&!c.del);if(ex)return focus(ex,0);
    const row={id:uid(),page_id:pg.id,author_id:me.id,mark_id:m.id,number:Math.max(0,...V.co.map(c=>c.number||0))+1,side:sideOv||Geo.autoSide(m,V.W,V.H),body:{text:'',files:[]},body_text:'',dir:'auto'};
    const c={...row};V.co.push(c);render();focus(c,1);hPush({undo:()=>setDel('callouts',c,true),redo:()=>setDel('callouts',c,false)});
    c.p=(async()=>{await m.p;await track(ok(sb.from('callouts').insert(row)))})();c.p.catch(()=>{V.co=V.co.filter(x=>x!==c);render()})}
  const clearChip=()=>{chipEl?.remove();chipEl=null};
  function chip(m){clearChip();const[x,y,w,h]=bb(m),e=document.createElement('button');e.className='chip2 glass';e.textContent='+ Note';
    e.style.left=(V.tx+(x+w)*V.s+10)+'px';e.style.top=(V.ty+(y+h/2)*V.s-16)+'px';e.onclick=()=>{clearChip();mkCallout(m)};stg.append(e);chipEl=e;setTimeout(()=>e===chipEl&&clearChip(),6000)}

  /* ----- zoom / pan ----- */
  const Z=App.stage({V,stg,wd,pc:$('#pc'),key:'rs.zoom',onZoom:()=>{if(V.s>2&&!hi&&pg.zoom_path){hi=true;imgUrl(pg.zoom_path).then(u=>{const i=new Image();i.onload=()=>{pi.src=u};i.src=u})}}});
  const{setT,zoomAt}=Z,fit=m=>Z.fit(m,[...cds.values()]);
  const ctr=()=>{const r=stg.getBoundingClientRect();return[r.width/2,r.height/2]};
  stg.onwheel=Z.wheel;

  /* ----- pointer handling ----- */
  const inPage=w=>w[0]>=MG&&w[0]<=MG+V.W&&w[1]>=MT&&w[1]<=MT+V.H;
  function commit(s){const row={id:uid(),page_id:pg.id,author_id:me.id,kind:s.kind,geometry:s.geo},m={...row};V.marks.push(m);V.pop=m.id;
    m.p=track(ok(sb.from('marks').insert(row)));hPush({undo:()=>setDel('marks',m,true),redo:()=>setDel('marks',m,false)});m.p.catch(()=>{m.del=true;render()});render();return m}
  const arm=()=>{const gg=g;clearTimeout(gg.h);if(V.snap&&gg.pts.length>8)gg.h=setTimeout(()=>{if(g!==gg)return;const s=recog(gg.pts.filter(inPage));if(s){gg.shape=s;liveDraw()}},420)};
  /* Pen writes, finger moves. pointerType tells them apart: 'pen' draws, 'touch' pans (two fingers pinch), 'mouse' follows the selected tool.
     While the pen is down, or just after it lifts, touches are treated as a resting palm and ignored. */
  let penId=null,penAt=0;
  const touches=()=>[...ptrs.values()].filter(p=>p[2]==='touch');
  stg.onpointerdown=e=>{
    if(e.target.closest('.chip2'))return;
    const pen=e.pointerType==='pen',touch=e.pointerType==='touch';
    if(touch&&(penId!==null||performance.now()-penAt<300))return;
    stopAnim();
    if(pen){penId=e.pointerId;[...ptrs].forEach(([id,q])=>{if(q[2]==='touch')ptrs.delete(id)});pinch=null;if(g&&g.m==='pan'&&g.fing){g=null}}
    clearChip();
    try{stg.setPointerCapture(e.pointerId)}catch{}ptrs.set(e.pointerId,[e.clientX,e.clientY,e.pointerType]);
    if(touch&&touches().length===2){clearTimeout(g?.h);g=null;liveDraw();const[a,b]=touches();pinch=Z.pinchStart(a,b);return}
    if(touch&&touches().length>2)return;
    const canDraw=pen||e.pointerType==='mouse'||(touch&&V.fd);
    if(!canDraw||V.tool==='hand'||V.locked||(e.pointerType==='mouse'&&e.button===1)||space||el.classList.contains('clean')){g={m:'pan',x:e.clientX,y:e.clientY,tx:V.tx,ty:V.ty,moved:0,fing:touch};return}
    if(V.tool==='pen'){const w=wp(e);if(!inPage(w)){select(null);return}g={m:'pen',pts:[w],id:e.pointerId,hold:w,drawn:1}}else if(V.tool==='er'){g={m:'er',b:{ink:[],marks:[],co:[]},id:e.pointerId};erase(wp(e),g.b)}};
  stg.onpointermove=e=>{
    if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,[e.clientX,e.clientY,e.pointerType]);
    const T=touches();
    if(pinch&&T.length===2){const[a,b]=T;Z.pinchMove(pinch,a,b);return}
    if(!g||(g.id!=null&&g.id!==e.pointerId))return;
    if(g.m==='pan'){V.tx=g.tx+e.clientX-g.x;V.ty=g.ty+e.clientY-g.y;g.moved=Math.hypot(e.clientX-g.x,e.clientY-g.y);setT()}
    else if(g.m==='pen'&&!g.shape){/* pen strokes arrive in bursts: use every coalesced point so fast writing stays smooth */
      const L=e.getCoalescedEvents?e.getCoalescedEvents():[];let mv=false;const rc=wd.getBoundingClientRect();for(const c of(L.length?L:[e])){const w=wp(c,rc);if(D(w,g.pts.at(-1))>1.2/V.s){g.pts.push(w);if(D(w,g.hold)>3.5/V.s){g.hold=w;mv=true}}}
      /* a resting pen keeps sending tiny pressure/tilt events: only real movement restarts the hold-to-snap timer */
      g.out=outBy(g.pts.at(-1)).d>0;
      if(mv){liveDraw();g.out?clearTimeout(g.h):arm()}else if(g.pts.length!==g.drawn){liveDraw()}g.drawn=g.pts.length}
    else if(g.m==='er')erase(wp(e),g.b)};
  /* finishing a pen stroke: a recognised shape becomes a mark, anything else stays as ink */
  function finishPen(x){const P=x.pts.filter(inPage),ink=()=>{if(P.length>1){const st=P.map(p=>un(p).map(r4));V.ink.push(st);later('ink',saveInk);draw();hPush({undo:()=>{V.ink=V.ink.filter(s=>s!==st);later('ink',saveInk);draw()},redo:()=>{V.ink.push(st);later('ink',saveInk);draw()}})}};
    const pl=!x.shape&&leader(x.pts);
    if(pl){const m=commit({kind:'line',geo:pl.geo});mkCallout(m,pl.side)}
    else if(x.shape){const m=commit(x.shape);V.auto?mkCallout(m):chip(m)}else ink()}
  stg.onpointerup=stg.onpointercancel=e=>{
    if(!ptrs.delete(e.pointerId))return;if(e.pointerId===penId){penId=null;penAt=performance.now()}
    if(touches().length<2)pinch=null;const x=g;if(!x||(x.id!=null&&x.id!==e.pointerId))return;g=null;clearTimeout(x.h);$('#lv').innerHTML='';
    if(x.m==='pan'&&x.moved<4){const w=wp(e),m=V.marks.find(m=>!m.del&&outl(m).some(q=>D(q,w)<16/V.s));if(m){const open=()=>{if(V.locked){const c=V.co.find(c=>c.mark_id===m.id&&!c.del);c&&(App.compact()?focus(c):select(c.id))}else mkCallout(m)};
      clearTimeout(V.tap);App.compact()?V.tap=setTimeout(open,300):open()}else select(null)}
    else if(x.m==='er'){if(x.b.ink.length||x.b.marks.length)hPush(eraseEntry(x.b))}
    else if(x.m==='pen'&&e.type==='pointerup')finishPen(x)};
  stg.onlostpointercapture=e=>{ptrs.delete(e.pointerId)};
  /* Space bar: hold it and drag to move around the page, even with the pen on (also while a stroke is in progress) */
  const isSp=e=>e.code==='Space'||e.key===' ';
  /* shortcut list: opens by itself the first time, afterwards from the Shortcuts button or the ? key */
  const showKeys=on=>{const p=$('#kp');if(on&&!p.firstChild){p.innerHTML=keysHtml();p.querySelectorAll('[data-kx]').forEach(b=>b.onclick=()=>showKeys(false))}
    p.hidden=!on;$('#ks').classList.toggle('on',on);$('#ks').setAttribute('aria-expanded',on)};
  $('#ks').onclick=()=>showKeys($('#kp').hidden);
  const spaceOn=()=>{if(space)return;space=true;el.classList.add('spc');
    if(g&&g.m==='pen'){const x=g,last=[...ptrs.values()][0]||[0,0];g=null;clearTimeout(x.h);$('#lv').innerHTML='';finishPen(x);g={m:'pan',x:last[0],y:last[1],tx:V.tx,ty:V.ty,moved:9}}};
  const spaceOff=()=>{space=false;el.classList.remove('spc')};
  const kd=e=>{if(/TEXTAREA|INPUT|SELECT/.test(e.target.tagName)||e.target.isContentEditable||document.querySelector('.mdl'))return;
    if(isSp(e)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();spaceOn();return}
    const k=e.key.toLowerCase();if(k==='escape'){$('#kp').hidden?select(null):showKeys(false);return}
    if(e.key==='?'){showKeys($('#kp').hidden);return}
    if(e.key==='['||(e.altKey&&e.key==='ArrowLeft')){$('#pv').click();return}if(e.key===']'||(e.altKey&&e.key==='ArrowRight')){$('#nx').click();return}
    if((e.ctrlKey||e.metaKey)&&k==='z'){e.preventDefault();e.shiftKey?redo():undo();return}if((e.ctrlKey||e.metaKey)&&k==='y'){e.preventDefault();redo();return}if(e.ctrlKey||e.metaKey)return;
    if(k==='p')tool('pen');else if(k==='v')tool('hand');else if(k==='e')tool('er');else if(k==='0')fit();else if(k==='g'){e.preventDefault();gotoDlg()}else if(k==='f')$('#fc').click();else if(k==='c')$('#cl').click();else if(k==='t')$('#th').click();else if(k==='+'||k==='=')zoomAt(1.25,...ctr());else if(k==='-')zoomAt(.8,...ctr())};
  const ku=e=>{if(isSp(e)){if(!/TEXTAREA|INPUT|SELECT/.test(e.target.tagName))e.preventDefault();spaceOff()}};
  document.addEventListener('keydown',kd);document.addEventListener('keyup',ku);addEventListener('blur',spaceOff);

  /* ----- toolbar / state ----- */
  function tool(t){if(V.locked||el.classList.contains('clean'))t='hand';V.tool=t;stg.className='stg '+(t==='hand'?'hand':t==='er'?'er':'');el.querySelectorAll('[data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===t))}
  el.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>tool(b.dataset.t));
  /* pens and fingers have no mouse cursor, so show the eraser's reach as a ring under them while rubbing */
  const ring=document.createElement('div');ring.style.cssText='position:fixed;left:0;top:0;width:28px;height:28px;margin:-14px 0 0 -14px;border:1.5px solid #000;box-shadow:inset 0 0 0 1px #fff;border-radius:50%;background:#fff5;pointer-events:none;z-index:50;display:none';el.append(ring);
  const showRing=e=>{const on=g?.m==='er'&&g.id===e.pointerId&&e.pointerType!=='mouse';if(on){ring.style.display='block';ring.style.transform=`translate(${e.clientX}px,${e.clientY}px)`}else if(!g||g.m!=='er')ring.style.display='none'};
  ['pointerdown','pointermove','pointerup','pointercancel'].forEach(t=>stg.addEventListener(t,showRing));
  $('#sn').onclick=e=>e.currentTarget.classList.toggle('on',V.snap=!V.snap);$('#au').onclick=e=>e.currentTarget.classList.toggle('on',V.auto=!V.auto);
  $('#sn').classList.add('on');
  try{V.fd=localStorage.getItem('rs.fd')==='1'}catch{}$('#fd').classList.toggle('on',!!V.fd);
  $('#fd').onclick=e=>{V.fd=!V.fd;e.currentTarget.classList.toggle('on',V.fd);try{localStorage.setItem('rs.fd',V.fd?'1':'0')}catch{}toast(V.fd?'Finger can write now':'Finger moves the page, pen writes')};
  const wake=()=>{};
  stg.addEventListener('pointermove',e=>{if(el.classList.contains('focus')){const w=wp(e);rl.style.setProperty('--y',(w[1]-MT)+'px');rl.style.setProperty('--h',Math.max(36,80/V.s)+'px')}});
  const more=on=>{$('#mm').hidden=!on;$('#mb').classList.toggle('on',on);$('#mb').setAttribute('aria-expanded',on)};
  $('#mb').onclick=()=>more($('#mm').hidden);stg.addEventListener('pointerdown',()=>more(false),true);$('#ks').addEventListener('click',()=>more(false));$('#pc').onclick=()=>$('#ft').click();
  $('#hd').onclick=()=>{more(false);$('#tb').hidden=true;$('#tt').hidden=false};$('#tt').onclick=()=>{$('#tb').hidden=false;$('#tt').hidden=true};
  $('#un').onclick=()=>undo();$('#re').onclick=()=>redo();
  $('#fc').onclick=e=>e.currentTarget.classList.toggle('on',el.classList.toggle('focus'));
  $('#cl').onclick=e=>{const on=el.classList.toggle('clean');e.currentTarget.classList.toggle('on',on);if(on)tool('hand')};
  const setTheme=n=>{document.body.classList.toggle('night',n);$('#th small').textContent=n?'Paper':'Night';try{localStorage.setItem('zen',n?'n':'p')}catch{}};
  $('#th').onclick=()=>setTheme(!document.body.classList.contains('night'));setTheme(document.body.classList.contains('night'));
$('#zl').onclick=e=>{V.zl=!V.zl;e.currentTarget.classList.toggle('on',V.zl);try{V.zl?localStorage.setItem('rs.zoom',V.s):localStorage.removeItem('rs.zoom')}catch{}toast(V.zl?'Zoom locked':'Zoom unlocked')};
$('#zi').onclick=()=>zoomAt(1.25,...ctr());$('#zo').onclick=()=>zoomAt(.8,...ctr());$('#ft').onclick=()=>fit(App.compact()?(V.fm?0:1):0);
  const LAB={assigned:'Not started',draft:'In progress',submitted:'Submitted',reopened:'Editing again'};
  /* locked because: submitted, or the admin gave an earlier page back (locked until opened), or it is a taken-back page kept for reading */
  const reLocked=()=>!row.history&&row.locked&&row.status!=='submitted';
  function lockUI(pend){const rd=row.history||reLocked();
    $('#stt').textContent=row.history?'Previous page':reLocked()?'Locked':V.locked?'Submitted':LAB[row.status==='assigned'?'draft':row.status]||'In progress';
    $('#lk').hidden=!V.locked;$('#rq').hidden=rd;$('#rq').disabled=pend;
    $('#lt').textContent=row.history?'Earlier work, kept for reading. It is locked and can no longer be changed.':reLocked()?'This page was given back to you. It stays locked until your admin opens it.':pend?'Edit request sent. Your admin will reopen the page if approved.':'Submitted. This page is locked.';
    const dc=$('#dc'),di=row.due_date&&!row.history?Due.info(row.due_date,!V.locked||reLocked()):null;dc.hidden=!di;if(di){dc.textContent=di.label;dc.className='chip due tx '+di.cls}
    if(V.locked){H.u=[];H.r=[]}hUpd();el.querySelectorAll('#pn,#er,#sn,#au,#fd').forEach(b=>b.disabled=V.locked);el.querySelectorAll('.at,.dl,.sdg').forEach(b=>b.hidden=V.locked);tool(V.locked?'hand':'pen');cds.forEach(e=>e.querySelector('textarea').readOnly=V.locked)}
  $('#rq').onclick=async()=>{try{await rpc('request_edit',{p_page:pg.id});lockUI(true)}catch(er){toast(er.message,1)}};
  const ov=App.overlay(el,async sw=>{clearInterval(tmr);removeEventListener('resize',onRs);removeEventListener('blur',spaceOff);rt&&sb.removeChannel(rt);document.querySelectorAll('.bub [data-x]').forEach(b=>b.click());document.removeEventListener('keydown',kd);document.removeEventListener('keyup',ku);await flush();document.removeEventListener('visibilitychange',onHide);removeEventListener('beforeunload',onLeave);if(!sw)back()},{replace:!!swap});
  const reveal=()=>{if(!swap)return;el.style.visibility='';swap();swap=null};
  $('#bk').onclick=()=>ov.close();
  /* next / previous page: same viewer, pending saves are flushed first */
  const idx=nav?nav.findIndex(r=>r.pages.id===pg.id):-1,step=d=>{const n=nav&&nav[idx+d];if(n&&!V.going){V.going=true;openPage(n,back,nav,ov.swap).catch(e=>{toast(e.message,1);V.going=false})}};
  if(idx>=0){$('#ps').textContent=`${idx+1} / ${nav.length}`;$('#pv').disabled=idx<=0;$('#nx').disabled=idx>=nav.length-1;$('#pv').onclick=()=>step(-1);$('#nx').onclick=()=>step(1)}
  else el.querySelectorAll('#pv,#nx,#gt,#gp').forEach(b=>b.hidden=true);
  /* go to any page of this project by its number */
  const gotoDlg=()=>{if(!nav||idx<0||V.going)return;
    Goto.dialog(nav.map(r=>({id:r.pages.id,n:r.pages.page_number,label:r.pages.batches.name})),{current:pg.page_number,onGo:x=>{const n=nav.find(r=>r.pages.id===x.id);
      if(n&&n.pages.id!==pg.id&&!V.going){V.going=true;openPage(n,back,nav,ov.swap).catch(e=>{toast(e.message,1);V.going=false})}}})};
  $('#gt').onclick=gotoDlg;$('#gp').onclick=()=>{more(false);gotoDlg()};
  new ResizeObserver(()=>layout()).observe(wd);
  let rw=innerWidth;const onRs=()=>{el.classList.toggle('compact',App.compact());if(Math.abs(innerWidth-rw)>40){rw=innerWidth;if(!V.zl&&!document.querySelector('.bub')&&!Z.typingIn())fit()}layout()};addEventListener('resize',onRs);noScroll(stg);noScroll(el);el.classList.toggle('compact',App.compact());stg.oncontextmenu=e=>e.preventDefault();

  /* ----- load ----- */
  const f=(t,s)=>sb.from(t).select(s).eq('page_id',pg.id).eq('author_id',me.id);
  setTimeout(()=>{if(el.isConnected)reveal()},8000);
  const[ik,mk,co,rq,u]=await Promise.all([f('ink_layers','data').maybeSingle(),f('marks','id,kind,geometry').is('deleted_at',null),f('callouts','id,mark_id,number,side,body,body_text,status').is('deleted_at',null),
    row.history?{data:[]}:sb.from('edit_requests').select('id').eq('page_id',pg.id).eq('researcher_id',me.id).eq('status','pending'),imgUrl(pg.normal_path)]);
  if(!el.isConnected)return;/* closed while still loading */
  if(ik.error||mk.error||co.error){reveal();ov.close();return toast('This page could not be loaded, so nothing was changed. Check your connection and open it again.',1)}
  pi.src=u;await pi.decode().catch(()=>{});
  if(!el.isConnected)return;
  V.W=Math.min(pi.naturalWidth||1400,1400);V.H=(pi.naturalHeight||1900)*V.W/(pi.naturalWidth||1400);
  wd.style.cssText+=`width:${V.W+2*MG}px;height:${V.H+MT+MB}px`;pi.style.cssText=`left:${MG}px;top:${MT}px;width:${V.W}px;height:${V.H}px`;
  $('#sv').setAttribute('width',V.W+2*MG);['x','y','width','height'].forEach((k,i)=>$('#cpr').setAttribute(k,[MG,MT,V.W,V.H][i]));$('#sv').setAttribute('height',V.H+MT+MB);
  V.rv=new Set();try{const r=await sb.rpc('callouts_in_review',{p_page:pg.id});if(!r.error)(r.data||[]).forEach(i=>V.rv.add(i))}catch{}
  if(!el.isConnected)return;
  V.ink=ik.data?.data||[];V.marks=mk.data||[];V.co=(co.data||[]).map(c=>({...c,body:{text:'',files:[],...c.body}}));
  rl.style.width=V.W+'px';rl.style.height=V.H+'px';rl.style.top=MT+'px';render();lockUI(!!rq.data?.length);fit();layout();wake();
  let z=0;try{z=+localStorage.getItem('rs.zoom')}catch{}
  if(z){V.zl=true;V.s=z;V.tx=stg.clientWidth/2-(MG+V.W/2)*z;V.ty=62-MT*z;setT();$('#zl').classList.add('on')}
  {const k=App.take(pg.id);if(k){V.s=k.s;V.tx=k.tx;V.ty=k.ty;setT()}App.cur={id:pg.id,V,flush,el,go:goNote}}
  reveal();
  if(App.want&&App.want.page===pg.id){const{cid}=App.want;App.want=null;goNote(cid)}
  const seen='rs.keys.seen.'+me.id;let first=true;try{first=!localStorage.getItem(seen)}catch{}
  if(first&&el.isConnected){showKeys(true);try{localStorage.setItem(seen,'1')}catch{}}
  /* the next page is fetched only when it is opened: no downloads for pages that are never viewed */
  /* a thread resolved (or reopened) by a reviewer shows up here without reopening the page */
  rt=sb.channel('rco-'+pg.id+'-'+Date.now()).on('postgres_changes',{event:'UPDATE',schema:'public',table:'callouts',filter:'page_id=eq.'+pg.id},p=>{const c=V.co.find(x=>x.id===p.new?.id);
    if(c&&p.new.status&&c.status!==p.new.status){c.status=p.new.status;const e=cds.get(c.id);e&&meta(c,e);draw()}})
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:'page_id=eq.'+pg.id},p=>{const c=V.co.find(x=>x.id===p.new?.callout_id);if(c&&lockReview(c))toast('A reviewer replied to note '+c.number+'. It is now in review and can no longer be edited or deleted.')}).subscribe();
}
function initTheme(){document.body.classList.add('zen');let s=null;try{s=localStorage.getItem('zen')}catch{}document.body.classList.toggle('night',s?s==='n':matchMedia('(prefers-color-scheme:dark)').matches)}
return{openPage,imgUrl,initTheme};
})();
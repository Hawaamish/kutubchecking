/* Focus bubble: a pop-up for writing or reading one note. Turns see-through when you click outside it.
   Everyone can drag it by its header and resize it from any edge or corner; the size and place are remembered on the device.
   On phones and tablets it opens as a bottom sheet: drag the header up or sideways (or press the button) to let it float. */
const Bubble=(()=>{
const open={},root=document.documentElement,vv=window.visualViewport,mq=matchMedia('(max-width:999.98px)'),compact=()=>mq.matches;
/* Real visible screen size. On iPhone/iPad the keyboard does not shrink the page, so the sheet is sized from visualViewport instead.
   Publishes --vvh (visible height), --vvt (offset), --kb (keyboard height) and the class html.kb-open for mobile.css. */
let base=0,raf=0,wasKb=false,lastW=0,L={h:-1,t:-1,kb:-1,on:null};
/* only touch the page's CSS variables when a value really changed (changing them restyles the whole page) */
function metrics(){raf=0;const w=innerWidth,h=vv?vv.height:innerHeight,t=vv?vv.offsetTop:0;
  if(Math.abs(w-lastW)>40)base=0;lastW=w;base=Math.max(base,innerHeight,h);
  const kb=Math.max(0,Math.round(innerHeight-h-t)),typing=/^(TEXTAREA|INPUT)$/.test(document.activeElement?.tagName||''),on=compact()&&typing&&h<base*.78,rh=Math.round(h),rt=Math.round(t);
  if(rh!==L.h){root.style.setProperty('--vvh',rh+'px');L.h=rh}
  if(rt!==L.t){root.style.setProperty('--vvt',rt+'px');L.t=rt}
  if(kb!==L.kb){root.style.setProperty('--kb',kb+'px');L.kb=kb}
  if(on!==L.on){root.classList.toggle('kb-open',on);L.on=on}
  if(on&&!wasKb)setTimeout(()=>document.querySelectorAll('.bub .msgs,.hubd .msgs').forEach(m=>{m.scrollTop=m.scrollHeight}),120);
  Object.values(open).forEach(e=>e.refit());
  wasKb=on}
const needs=()=>!!document.querySelector('.bub,.hubd')||root.classList.contains('kb-open');
const sched=()=>{if(raf||!needs())return;raf=requestAnimationFrame(metrics)};
if(vv){vv.addEventListener('resize',sched);vv.addEventListener('scroll',sched)}
addEventListener('resize',sched);addEventListener('orientationchange',sched);document.addEventListener('focusin',sched);document.addEventListener('focusout',()=>setTimeout(sched,150));metrics();
const sheetState=()=>root.classList.toggle('has-sheet',compact()&&Object.values(open).some(e=>!e.classList.contains('free')));
const MINW=260,MINH=200,KEY='rs.bub',clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mode=()=>compact()?'c':'d';
const saved=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return{}}};
const remember=(m,r)=>{try{const s=saved();if(r)s[m]=r;else delete s[m];localStorage.setItem(KEY,JSON.stringify(s))}catch{}};
/* the part of the screen that is really visible (without the keyboard) */
const view=()=>vv&&vv.scale<1.01?{w:innerWidth,t:vv.offsetTop,h:vv.height}:{w:innerWidth,t:0,h:innerHeight};
let top=150;
const svg=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
function show(o){
  if(open[o.key]){open[o.key].classList.remove('ghost');return open[o.key]}
  metrics();
  const{esc}=App,el=document.createElement('div');el.className='bub';el.style.setProperty('--c',o.color||'#888');
  el.innerHTML=`<div class="bh"><span class="nb">${esc(o.number??'')}</span><b class="bt">${esc(o.title||'')}</b><span class="bsub muted small">${esc(o.sub||'')}</span><span class="sp"></span>
  <button class="bi" data-g title="See-through (click the page freely)" aria-label="See-through"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
  <button class="bi" data-dock></button>
  <button class="bi" data-x title="Close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="bb"></div>${['n','s','e','w','ne','nw','sw','se'].map(k=>`<i class="rz" data-r="${k}"></i>`).join('')}`;
  /* r = the wanted place and size (null: docked as a bottom sheet), P = what is on screen after fitting it to the visible area */
  let r=null,P=null,m=mode();const db=el.querySelector('[data-dock]');
  const home=()=>{const v=view(),c=compact(),w=Math.min(c?440:560,v.w-24),h=Math.min(520,v.h*(c?.6:.72));
    return{w,h,x:clamp((v.w-w)/2+(v.w>900?120:0),12,v.w-w-12),y:v.t+Math.max(12,(v.h-h)/3)}};
  const start=n=>{const s=saved()[mode()];if(!s&&compact())return null;
    const v=view(),b=s||home(),w=clamp(b.w,MINW,v.w),h=clamp(b.h,MINH,v.h);
    return{w,h,x:clamp(b.x+n*28,0,v.w-w),y:clamp(b.y+n*28,v.t,Math.max(v.t,v.t+v.h-h))}};
  const paint=()=>{el.classList.toggle('free',!!r);
    if(r){const v=view(),w=Math.min(r.w,v.w),h=Math.min(r.h,v.h),up=root.classList.contains('kb-open')&&el.contains(document.activeElement);
      P={w,h,x:clamp(r.x,80-w,v.w-80),y:clamp(r.y,v.t,v.t+v.h-(up?h:48))};
      el.style.left=P.x+'px';el.style.top=P.y+'px';el.style.width=w+'px';el.style.height=h+'px'}
    else{P=null;['left','top','width','height'].forEach(k=>el.style[k]='')}
    el.classList.toggle('short',!!P&&compact()&&P.h<600);
    const dock=r&&compact(),t=dock?'Dock at the bottom':r?'Reset size and position':'Float: move and resize';
    if(db.title!==t){db.title=t;db.setAttribute('aria-label',t);db.innerHTML=svg(dock?'M4 4h16v16H4zM4 14h16':r?'M4 5v5h5M4.6 10A8 8 0 1 1 4 13':'M4 9V4h16v12h-5M4 12h9v8H4z')}
    db.hidden=!compact()&&!saved().d;sheetState()};
  el.refit=()=>{if(m!==mode()){m=mode();r=start(0)}paint()};
  const front=()=>{if(+el.style.zIndex===top)return;if(top>190){top=150;Object.values(open).forEach(e=>e.style.zIndex=150)}el.style.zIndex=++top};
  r=start(Object.keys(open).length);
  document.body.append(el);open[o.key]=el;paint();front();
  if(o.from&&P)el.style.transformOrigin=`${o.from.x-P.x}px ${o.from.y-P.y}px`;
  const outside=e=>{if(compact()||e.target.closest('.mn,.lbx,.npanel,.ntf-stack,.mdl'))return;if(!el.contains(e.target))el.classList.add('ghost')};
  document.addEventListener('pointerdown',outside,true);
  el.addEventListener('pointerdown',()=>{el.classList.remove('ghost');front()},true);el.addEventListener('focusin',()=>el.classList.remove('ghost'));
  let ov=null,gone=false;
  const finish=()=>{if(gone)return;gone=true;ov=null;delete open[o.key];document.removeEventListener('pointerdown',outside,true);el.classList.add('out');setTimeout(()=>{el.remove();sheetState()},230);sheetState();o.onClose&&o.onClose()};
  /* on phones/tablets the browser Back button closes the sheet (instead of leaving the page behind it) */
  const close=()=>{if(gone)return;if(ov){const x=ov;ov=null;x.close()}else finish()};
  if(compact())ov=App.overlay(document.createElement('i'),()=>finish());
  sheetState();
  el.querySelector('[data-x]').onclick=close;
  el.querySelector('[data-g]').onclick=e=>{e.stopPropagation();el.classList.toggle('ghost')};
  el.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
  db.onclick=()=>{if(r){remember(m,null);r=start(0)}else{r=home();remember(m,r)}paint()};
  /* move: drag the header. A docked sheet pulled down closes; pulled up or sideways it comes loose and floats */
  const hd=el.querySelector('.bh'),keep=()=>{if(P){r={...P};remember(m,r);paint()}};let g=null;
  const grab=(n,e)=>{try{n.setPointerCapture(e.pointerId)}catch{}};
  const loosen=e=>{const b=el.getBoundingClientRect(),v=view(),w=Math.min(b.width,520,v.w-32),h=Math.min(b.height,v.h*.65);
    r={w,h,x:e.clientX-w*(e.clientX-b.left)/b.width,y:e.clientY-24};el.classList.add('moved');paint();g={id:e.pointerId,k:'move',x:e.clientX,y:e.clientY,o:{...r}}};
  hd.addEventListener('mousedown',e=>{if(!e.target.closest('button'))e.preventDefault()});   /* keeps the caret and the keyboard */
  hd.onpointerdown=e=>{if(g||e.button>0||e.target.closest('button'))return;grab(hd,e);g={id:e.pointerId,k:r?'move':'',x:e.clientX,y:e.clientY,o:P&&{...P},t:performance.now(),dy:0}};
  hd.onpointermove=e=>{if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!g.k){if(dy>8&&dy>Math.abs(dx)){g.k='swipe';el.style.transition='none'}else if(dy<-8||Math.abs(dx)>10)return loosen(e);else return}
    if(g.k==='swipe'){g.dy=Math.max(0,dy);el.style.transform=`translateY(${g.dy}px)`}
    else if(g.on||Math.hypot(dx,dy)>3){g.on=true;r={...r,x:g.o.x+dx,y:g.o.y+dy};paint()}};
  hd.onpointerup=hd.onpointercancel=e=>{if(!g||g.id!==e.pointerId)return;const{k,dy,t,on}=g;g=null;
    if(k==='move')return(on||el.classList.contains('moved'))&&keep();
    if(k!=='swipe')return;const v=dy/Math.max(1,performance.now()-t);
    if(dy>100||(dy>40&&v>.6)){el.style.transition='';el.classList.add('swiped');close()}
    else{el.style.transition='transform .2s';el.style.transform='';setTimeout(()=>{el.style.transition=''},220)}};
  /* resize: drag any edge or corner */
  el.querySelectorAll('.rz').forEach(n=>{const k=n.dataset.r;let z=null;
    n.addEventListener('mousedown',e=>e.preventDefault());
    n.onpointerdown=e=>{if(z||e.button>0||!P)return;grab(n,e);z={id:e.pointerId,x:e.clientX,y:e.clientY,o:{...P}}};
    n.onpointermove=e=>{if(!z||z.id!==e.pointerId)return;const v=view(),dx=e.clientX-z.x,dy=e.clientY-z.y,q=z.o;let l=q.x,t=q.y,R=q.x+q.w,B=q.y+q.h;
      if(k.includes('w'))l=clamp(l+dx,Math.min(0,l),R-MINW);if(k.includes('e'))R=clamp(R+dx,l+MINW,Math.max(v.w,R));
      if(k.includes('n'))t=clamp(t+dy,v.t,Math.max(v.t,B-MINH));if(k.includes('s'))B=clamp(B+dy,t+MINH,Math.max(v.t+v.h,B));
      r={x:l,y:t,w:R-l,h:B-t};paint()};
    n.onpointerup=n.onpointercancel=e=>{if(z&&z.id===e.pointerId){z=null;keep()}}});
  const api={box:el.querySelector('.bb'),el,close};o.build(api.box,api);return el;
}
const isOpen=k=>!!open[k];
return{show,isOpen,compact,sync:metrics};
})();
/* Focus bubble: a draggable, resizable pop-up for writing or reading one note. Turns see-through when you click outside it. */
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
  wasKb=on}
const needs=()=>!!document.querySelector('.bub,.hubd')||root.classList.contains('kb-open');
const sched=()=>{if(raf||!needs())return;raf=requestAnimationFrame(metrics)};
if(vv){vv.addEventListener('resize',sched);vv.addEventListener('scroll',sched)}
addEventListener('resize',sched);addEventListener('orientationchange',sched);document.addEventListener('focusin',sched);document.addEventListener('focusout',()=>setTimeout(sched,150));metrics();
const sheetState=()=>root.classList.toggle('has-sheet',compact()&&Object.keys(open).length>0);
function show(o){
  if(open[o.key]){open[o.key].classList.remove('ghost');return open[o.key]}
  metrics();
  const{esc}=App,w=Math.min(560,innerWidth-24),h=Math.min(520,innerHeight*.72);
  const el=document.createElement('div');el.className='bub';el.style.setProperty('--c',o.color||'#888');
  el.style.width=w+'px';el.style.height=h+'px';
  el.style.left=Math.max(12,Math.min(innerWidth-w-12,(innerWidth-w)/2+(innerWidth>900?120:0)))+'px';el.style.top=Math.max(12,(innerHeight-h)/3)+'px';
  if(o.from)el.style.transformOrigin=`${o.from.x-parseFloat(el.style.left)}px ${o.from.y-parseFloat(el.style.top)}px`;
  el.innerHTML=`<div class="bh"><span class="nb">${esc(o.number??'')}</span><b class="bt">${esc(o.title||'')}</b><span class="bsub muted small">${esc(o.sub||'')}</span><span class="sp"></span>
  <button class="bi" data-g title="See-through (click the page freely)" aria-label="See-through"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
  <button class="bi" data-x title="Close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="bb"></div>`;
  document.body.append(el);open[o.key]=el;
  const outside=e=>{if(compact()||e.target.closest('.mn,.lbx,.npanel,.ntf-stack,.mdl'))return;if(!el.contains(e.target))el.classList.add('ghost')};
  document.addEventListener('pointerdown',outside,true);
  el.addEventListener('pointerdown',()=>el.classList.remove('ghost'),true);el.addEventListener('focusin',()=>el.classList.remove('ghost'));
  let ov=null,gone=false;
  const finish=()=>{if(gone)return;gone=true;ov=null;delete open[o.key];document.removeEventListener('pointerdown',outside,true);el.classList.add('out');setTimeout(()=>{el.remove();sheetState()},230);sheetState();o.onClose&&o.onClose()};
  /* on phones/tablets the browser Back button closes the sheet (instead of leaving the page behind it) */
  const close=()=>{if(gone)return;if(ov){const x=ov;ov=null;x.close()}else finish()};
  if(compact())ov=App.overlay(document.createElement('i'),()=>finish());
  sheetState();
  el.querySelector('[data-x]').onclick=close;
  el.querySelector('[data-g]').onclick=e=>{e.stopPropagation();el.classList.toggle('ghost')};
  el.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
  const hd=el.querySelector('.bh');let d=null;
  hd.onpointerdown=e=>{if(e.target.closest('button')||compact())return;hd.setPointerCapture(e.pointerId);d={x:e.clientX-el.offsetLeft,y:e.clientY-el.offsetTop}};
  hd.onpointermove=e=>{if(!d)return;el.style.left=Math.max(-el.offsetWidth+80,Math.min(innerWidth-80,e.clientX-d.x))+'px';el.style.top=Math.max(0,Math.min(innerHeight-48,e.clientY-d.y))+'px'};
  hd.onpointerup=hd.onpointercancel=()=>d=null;
  /* swipe the sheet's top edge down to dismiss it */
  let sw=null;
  hd.addEventListener('pointerdown',e=>{if(!compact()||e.target.closest('button'))return;sw={y:e.clientY,t:performance.now(),dy:0};try{hd.setPointerCapture(e.pointerId)}catch{}el.style.transition='none'});
  hd.addEventListener('pointermove',e=>{if(!sw)return;sw.dy=Math.max(0,e.clientY-sw.y);el.style.transform=`translateY(${sw.dy}px)`});
  const swEnd=()=>{if(!sw)return;const{dy,t}=sw;sw=null;const v=dy/Math.max(1,performance.now()-t);
    if(dy>100||(dy>40&&v>.6)){el.style.transition='';el.classList.add('swiped');close()}
    else{el.style.transition='transform .2s';el.style.transform='';setTimeout(()=>{el.style.transition=''},220)}};
  hd.addEventListener('pointerup',swEnd);hd.addEventListener('pointercancel',swEnd);
  const api={box:el.querySelector('.bb'),el,close};o.build(api.box,api);return el;
}
const isOpen=k=>!!open[k];
return{show,isOpen,compact,sync:metrics};
})();
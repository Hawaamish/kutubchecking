/* Focus bubble: a draggable, resizable pop-up for writing or reading one note. Turns see-through when you click outside it. */
const Bubble=(()=>{
const open={};
function show(o){
  if(open[o.key]){open[o.key].classList.remove('ghost');return open[o.key]}
  const{esc}=App,w=Math.min(560,innerWidth-24),h=Math.min(520,innerHeight*.72);
  const el=document.createElement('div');el.className='bub';el.style.setProperty('--c',o.color||'#888');
  el.style.width=w+'px';el.style.height=h+'px';
  el.style.left=Math.max(12,Math.min(innerWidth-w-12,(innerWidth-w)/2+(innerWidth>900?120:0)))+'px';el.style.top=Math.max(12,(innerHeight-h)/3)+'px';
  if(o.from)el.style.transformOrigin=`${o.from.x-parseFloat(el.style.left)}px ${o.from.y-parseFloat(el.style.top)}px`;
  el.innerHTML=`<div class="bh"><span class="nb">${esc(o.number??'')}</span><b class="bt">${esc(o.title||'')}</b><span class="bsub muted small">${esc(o.sub||'')}</span><span class="sp"></span>
  <button class="bi" data-g title="See-through (click the page freely)" aria-label="See-through"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
  <button class="bi" data-x title="Close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="bb"></div>`;
  document.body.append(el);open[o.key]=el;
  const outside=e=>{if(!el.contains(e.target))el.classList.add('ghost')};
  document.addEventListener('pointerdown',outside,true);
  el.addEventListener('pointerdown',()=>el.classList.remove('ghost'),true);el.addEventListener('focusin',()=>el.classList.remove('ghost'));
  const close=()=>{if(!open[o.key])return;delete open[o.key];document.removeEventListener('pointerdown',outside,true);el.classList.add('out');setTimeout(()=>el.remove(),230);o.onClose&&o.onClose()};
  el.querySelector('[data-x]').onclick=close;
  el.querySelector('[data-g]').onclick=e=>{e.stopPropagation();el.classList.toggle('ghost')};
  el.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
  const hd=el.querySelector('.bh');let d=null;
  hd.onpointerdown=e=>{if(e.target.closest('button')||innerWidth<700)return;hd.setPointerCapture(e.pointerId);d={x:e.clientX-el.offsetLeft,y:e.clientY-el.offsetTop}};
  hd.onpointermove=e=>{if(!d)return;el.style.left=Math.max(-el.offsetWidth+80,Math.min(innerWidth-80,e.clientX-d.x))+'px';el.style.top=Math.max(0,Math.min(innerHeight-48,e.clientY-d.y))+'px'};
  hd.onpointerup=hd.onpointercancel=()=>d=null;
  const api={box:el.querySelector('.bb'),el,close};o.build(api.box,api);return el;
}
const isOpen=k=>!!open[k];
return{show,isOpen};
})();

/* Snapshot: a small picture of the word or line a thread is about, cut out of the page image with the mark drawn on it.
   Made in the browser from the page picture (kept on the device after its first download): nothing is uploaded or stored,
   so it also works for old threads.
   A thread opens with the picture in full; it then glides into a small thumbnail zoomed in on the mark, which takes no room of its own.
   Back at the start of the thread it grows again; a tap opens it large. */
const Snap=(()=>{
const{MG,MT}=Geo,cache=new Map(),MAX=60,OUT=720,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
/* the part of the page to show, in page pixels: the mark plus enough text around it to read */
function area(m,W,H){
  const L=Geo.lpts(m,W);let[x,y,w,h]=Geo.bb(m,W);x-=MG;y-=MT;
  if(L){x=L[0][0]-MG;y=L[0][1]-MT;w=h=0}                    /* a pull-out line starts at the word it is about */
  else if(m.kind==='underline'){y-=W*.045;h+=W*.045}        /* the text sits above an underline */
  const p=W*.04,cx=x+w/2,cy=y+h/2;
  w=Math.min(W,Math.max(w+2*p,W*.5));h=Math.min(H,Math.max(h+2*p,W*.16,w/3.2));
  return{x:clamp(cx-w/2,0,W-w),y:clamp(cy-h/2,0,H-h),w,h}}
function trace(g,m,W){
  const[x,y,w,h]=Geo.bb(m,W),L=Geo.lpts(m,W),q=m.geometry;
  if(m.kind==='circle'){const p=new Path2D();p.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,7);return p}
  if(m.kind==='box'){const p=new Path2D();p.rect(x,y,w,h);return p}
  return new Path2D(L?Geo.smoothD(L):`M${MG+q.x1*W} ${MT+q.y1*W}L${MG+q.x2*W} ${MT+q.y2*W}`)}
async function make(path,m,color){
  const u=await R.imgUrl(path),img=new Image();if(!/^blob:/.test(u))img.crossOrigin='anonymous';
  img.src=u;await img.decode();
  const W=Math.min(img.naturalWidth,1400),f=img.naturalWidth/W,H=img.naturalHeight/f,a=area(m,W,H),k=Math.min(1,OUT/a.w);
  const cv=document.createElement('canvas');cv.width=Math.round(a.w*k);cv.height=Math.round(a.h*k);
  const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.imageSmoothingQuality='high';
  g.drawImage(img,a.x*f,a.y*f,a.w*f,a.h*f,0,0,cv.width,cv.height);
  g.scale(k,k);g.translate(-MG-a.x,-MT-a.y);
  const s=trace(g,m,W);
  /* everything outside a circle or box steps back a little */
  if(m.kind==='circle'||m.kind==='box'){const o=new Path2D();o.rect(MG+a.x,MT+a.y,a.w,a.h);o.addPath(s);g.fillStyle='rgba(30,24,10,.16)';g.fill(o,'evenodd')}
  g.lineCap=g.lineJoin='round';g.strokeStyle=color;
  g.globalAlpha=.22;g.lineWidth=14;g.stroke(s);g.globalAlpha=1;g.lineWidth=4;g.stroke(s);
  /* where the mark is in the picture, and how far the thumbnail can zoom in on it */
  const L=Geo.lpts(m,W);let[x,y,w,h]=Geo.bb(m,W);if(L){[x,y]=L[0];w=h=0}else if(m.kind==='underline'){y-=W*.03;h+=W*.03}
  const at=(v,o,n)=>clamp((v-o)/n,0,1);
  return{src:cv.toDataURL('image/jpeg',.55),ar:cv.width/cv.height,fx:at(x+w/2,MG+a.x,a.w),fy:at(y+h/2,MT+a.y,a.h),zoom:clamp(.8/Math.max(w/a.w,h/a.h,.01),1,2.1)}}
function get(path,m,color){const k=[path,color,m.kind,JSON.stringify(m.geometry)].join('|');let p=cache.get(k);
  if(!p){p=make(path,m,color);cache.set(k,p);p.catch(()=>cache.delete(k));if(cache.size>MAX)cache.delete(cache.keys().next().value)}
  return p}
/* full <-> thumbnail. Two layouts:
   sticky: the whole pane scrolls; the picture keeps its place at the start and only its button shrinks, so nothing jumps
   flow:   only the messages scroll (phones, tablets); shrinking gives its height to the messages */
const HOLD=1500;
function shrinker(host){
  const root=host.closest('.hdet,.bub,.hubd');if(!root)return;
  const ac=new AbortController(),on=(t,f)=>root.addEventListener(t,f,{capture:true,passive:true,signal:ac.signal});
  let hold=true,hand=0;const set=v=>host.classList.toggle('mini',v),sticky=()=>getComputedStyle(host).position==='sticky';
  const check=()=>{if(!host.isConnected){ac.abort();ro.disconnect();return}
    const mini=host.classList.contains('mini'),mine=Date.now()-hand<900;if(hold&&!mine)return;
    if(sticky()){const n=host.nextElementSibling,H=host.offsetHeight,over=n?host.getBoundingClientRect().bottom-n.getBoundingClientRect().top:0;   /* how much has scrolled under it */
      if(!mini&&over>H*.4)set(true);else if(mini&&over<H*.15)set(false)}
    else{const t=root.querySelector('.msgs')?.scrollTop||0;
      if(!mini&&t>24)set(true);else if(mini&&t<4&&mine&&!document.documentElement.classList.contains('kb-open'))set(false)}};   /* only a person's own scroll reopens it, or it would flip back and forth */
  const ro=new ResizeObserver(check);ro.observe(root);
  ['wheel','touchmove'].forEach(t=>on(t,()=>{hand=Date.now()}));on('pointerdown',e=>{if(!host.contains(e.target))hand=Date.now()});
  on('scroll',check);on('focusin',e=>{if(e.target.matches('textarea')&&!sticky()){hold=false;set(true)}});
  setTimeout(()=>{hold=false;check()},HOLD)}
/* source: async () => ({path: page image, mark: {kind, geometry}}). Without a mark the box is removed. */
async function mount(host,source,{color='#888',label=''}={}){
  host.className='snap wait';host.innerHTML='<button type="button" title="The annotated text on the page. Tap to enlarge" aria-label="Enlarge the annotated text"></button>';
  const b=host.firstChild;
  try{const s=await source();if(!s||!s.path||!s.mark||!s.mark.geometry)return host.remove();
    const i=new Image();i.alt='The annotated text on the page';const p=await get(s.path,s.mark,color);i.src=p.src;
    for(const[k,v]of[['--ar',Math.min(3.2,p.ar)],['--fx',p.fx*100+'%'],['--fy',p.fy*100+'%'],['--z',p.zoom]])host.style.setProperty(k,v);
    b.append(i);b.onclick=e=>{e.stopPropagation();App.lightbox(i.src,label,b)};shrinker(host)}
  catch{host.classList.add('bad');b.textContent='The page picture could not be loaded. Tap to try again';b.onclick=e=>{e.stopPropagation();mount(host,source,{color,label})}}
  host.classList.remove('wait')}
return{mount};
})();

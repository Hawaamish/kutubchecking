/* Page stage shared by the researcher, reviewer and archive viewers: zoom, pan, pinch, fit and keeping a note card in view.
   Every gesture works everywhere on the stage, also when it starts on a note card (see `gestures`). */
App.stage=({V,stg,wd,pc,key,onZoom})=>{
  let tq=0,zs=0,an=0;
  const rect=()=>stg.getBoundingClientRect(),clamp=s=>Math.min(6,Math.max(Math.min(.1,V.s),s)),low=()=>App.compact()?150:130;
  let zt=0;
  const setT=()=>{if(V.zl&&V.s!==zs){zs=V.s;clearTimeout(zt);zt=setTimeout(()=>{try{localStorage.setItem(key,zs)}catch{}},300)}
    if(!tq)tq=requestAnimationFrame(()=>{tq=0;wd.style.transform=`translate(${V.tx}px,${V.ty}px) scale(${V.s})`;wd.style.setProperty('--k',Math.min(1,1/V.s));pc.textContent=Math.round(V.s*100)+'%'});onZoom&&onZoom()};
  const glide=()=>{cancelAnimationFrame(mo);mo=0;zm=null;wd.classList.add('anim');setT();clearTimeout(an);an=setTimeout(()=>wd.classList.remove('anim'),430)};
  /* ---- motion: one running movement at a time (soft zoom or the glide after a swipe) ---- */
  let mo=0,zm=null,R=null,B=null;
  const calm=matchMedia('(prefers-reduced-motion:reduce)');
  /* stop everything exactly where it is on the screen: nothing may move under a finger or a pen */
  const stop=()=>{cancelAnimationFrame(mo);mo=0;zm=null;if(!wd.classList.contains('anim'))return;
    try{const m=new DOMMatrix(getComputedStyle(wd).transform);V.tx=m.e;V.ty=m.f;V.s=m.a}catch{}
    wd.classList.remove('anim');wd.style.transform=`translate(${V.tx}px,${V.ty}px) scale(${V.s})`;pc.textContent=Math.round(V.s*100)+'%'};
  const run=f=>{let t0=performance.now();const step=t=>{const dt=Math.min(40,Math.max(1,t-t0));t0=t;mo=stg.isConnected&&f(dt)?requestAnimationFrame(step):0};mo=requestAnimationFrame(step)};
  /* the page (with its notes) can never be lost off the screen: a part of it always stays in view */
  const measure=()=>{R=rect();B=Geo.extent([...wd.querySelectorAll('.card2:not(.leave)')].filter(e=>e.offsetWidth),V.W,V.H)};
  const keep=()=>{const mx=Math.min(R.width*.3,(B.x1-B.x0)*V.s),my=Math.min(R.height*.3,(B.y1-B.y0)*V.s);
    V.tx=Math.min(R.width-mx-B.x0*V.s,Math.max(mx-B.x1*V.s,V.tx));V.ty=Math.min(R.height-my-B.y0*V.s,Math.max(my-B.y1*V.s,V.ty))};
  const zoomNow=(f,cx,cy)=>{const n=clamp(V.s*f),k=n/V.s;V.tx=cx-(cx-V.tx)*k;V.ty=cy-(cy-V.ty)*k;V.s=n;keep();setT()};
  /* soft zoom around a point; more wheel steps or clicks while it runs simply add up */
  const zoomAt=(f,cx,cy)=>{const to=clamp((zm?zm.to:V.s)*f);if(zm){zm={to,cx,cy};return}
    stop();measure();if(calm.matches)return zoomNow(to/V.s,cx,cy);zm={to,cx,cy};
    run(dt=>{const L=Math.log(zm.to/V.s),end=Math.abs(L)<.003;zoomNow(Math.exp(end?L:L*(1-Math.exp(-dt/55))),zm.cx,zm.cy);if(end)zm=null;return!end})};
  const zoomBy=f=>{const r=rect();zoomAt(f,r.width/2,r.height/2)};
  /* zoom button: a tap is one step, keeping it pressed zooms until it is released */
  const hold=(b,dir)=>{let t=0,on=false,skip=false;
    const end=()=>{clearTimeout(t);if(on){on=false;stop()}};
    b.addEventListener('pointerdown',e=>{if(e.button>0)return;skip=false;clearTimeout(t);t=setTimeout(()=>{on=skip=true;stop();measure();run(dt=>{if(on)zoomNow(Math.exp(dir*dt*.0013),R.width/2,R.height/2);return on})},350)});
    ['pointerup','pointercancel','pointerleave'].forEach(k=>b.addEventListener(k,end));b.addEventListener('contextmenu',e=>e.preventDefault());
    b.onclick=e=>{if(skip&&e.detail){skip=false;return}zoomBy(dir>0?1.25:.8)}};
  const fit=(m,cards)=>{stop();const r=rect(),pw=(m??V.fm)===1;V.fm=pw?1:0;
    const ex=Geo.extent(cards.filter(e=>!e.classList.contains('leave')),V.W,V.H,pw),p=pw?0:14,x0=ex.x0-p,x1=ex.x1+p,y0=ex.y0-p,y1=ex.y1+p,ww=x1-x0,hh=y1-y0,h=r.height-62-(App.compact()?120:104);
    V.s=Math.min(r.width/ww,h/hh);V.tx=(r.width-ww*V.s)/2-x0*V.s;V.ty=62+(h-hh*V.s)/2-y0*V.s;setT()};
  /* mouse wheel zooms, two fingers on a trackpad move, trackpad pinch or Ctrl + wheel zooms, Shift + wheel moves sideways.
     Mouse or trackpad is decided once, at the start of a scroll: a fast trackpad swipe never turns into a zoom halfway */
  const ws={t:0,mouse:false,sc:null};
  const wheel=e=>{const now=performance.now(),dy=e.deltaY*(e.deltaMode===1?33:e.deltaMode===2?400:1),dx=e.deltaX*(e.deltaMode===1?33:e.deltaMode===2?400:1);
    if(now-ws.t>220){measure();const n=Math.abs(e.wheelDeltaY||0);ws.sc=scroller(e.target);
      ws.mouse=e.deltaMode!==0||(!e.deltaX&&((n>=120&&n%120===0)||(Number.isInteger(e.deltaY)&&Math.abs(e.deltaY)>=50)))}
    ws.t=now;const ctrl=e.ctrlKey||e.metaKey;
    if(ws.sc&&!ws.sc.contains(e.target))ws.sc=null;
    if(ws.sc&&!ctrl&&!e.shiftKey)return;/* long text in the selected note: scroll it */
    e.preventDefault();const x=e.clientX-R.left,y=e.clientY-R.top;
    if(e.shiftKey&&!ctrl){stop();V.tx-=dx||dy;keep();return setT()}
    if(ws.mouse&&dy)return zoomAt(Math.exp(-Math.max(-240,Math.min(240,dy))*.0018),x,y);
    stop();if(ctrl)zoomNow(Math.exp(-Math.max(-60,Math.min(60,dy))*.01),x,y);else{V.tx-=dx;V.ty-=dy;keep();setT()}};
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const pinchStart=(a,b)=>({d:Math.max(20,dist(a,b)),s:V.s,tx:V.tx,ty:V.ty,cx:(a[0]+b[0])/2,cy:(a[1]+b[1])/2});
  const pinchMove=(p,a,b)=>{const r=rect(),n=clamp(p.s*Math.max(20,dist(a,b))/p.d),k=n/p.s;
    V.tx=(a[0]+b[0])/2-r.left-(p.cx-r.left-p.tx)*k;V.ty=(a[1]+b[1])/2-r.top-(p.cy-r.top-p.ty)*k;V.s=n;keep();setT()};
  /* ---- fingers, mouse and pen. The viewer says when a pointer moves the page (pan), and what a tap or double tap does ----
       one finger: move   two fingers: zoom and move together   double tap: zoom in / back to fit   swipe: the page glides on
       A drag that starts on a note moves the page; inside the selected note an up/down drag scrolls its text. A plain tap still reaches the note. */
  const world=e=>{const r=rect();return[(e.clientX-r.left-V.tx)/V.s,(e.clientY-r.top-V.ty)/V.s]};
  const scroller=t=>{const c=t.closest('.card2');if(!c||!(c.classList.contains('sel')||c.contains(document.activeElement)))return null;
    for(let n=t;n&&n!==c.parentNode;n=n.parentElement)if(n.scrollHeight>n.clientHeight+2&&/auto|scroll/.test(getComputedStyle(n).overflowY))return n;return null};
  let own=false,grab=()=>{};
  const owns=()=>own;
  const toggle=(e,refit)=>{const r=rect(),h=r.height-62-(App.compact()?120:104),T=clamp(Math.min(r.width/V.W,h/V.H)*2.2);
    if(V.s>T*.8){refit();return glide()}
    const x=e.clientX-r.left,y=e.clientY-r.top,k=T/V.s;measure();V.tx=x-(x-V.tx)*k;V.ty=y-(y-V.ty)*k;V.s=T;keep();glide()};
  const gestures=o=>{
    const P=new Map();let g=null,pn=null,drag=false,last=null,pinchAt=0;
    const cap=id=>{try{stg.setPointerCapture(id)}catch{}},two=()=>{const[a,b]=[...P.values()];return[a,b]};
    grab=(id,x,y)=>{stop();measure();g={id,x,y,on:true,v:[]};drag=own=true;cap(id)};
    stg.addEventListener('pointerdown',e=>{const touch=e.pointerType==='touch',id=e.pointerId,x=e.clientX,y=e.clientY,t=e.target;
      if((touch&&o.busy&&o.busy())||t.closest('.chip2'))return;
      stop();drag=own=false;if(!touch||e.isPrimary){P.clear();g=pn=null}
      if(touch){P.set(id,[x,y]);if(P.size>2){own=true;return}
        if(P.size===2){o.drop&&o.drop();g=null;last=null;measure();pn=pinchStart(...two());[...P.keys()].forEach(cap);drag=own=true;return}}
      const card=t.closest('.card2'),force=e.button===1||!!(o.force&&o.force());
      if(card){if(!force&&(touch?t.closest('.vn-wave,select')||(t===document.activeElement&&t.matches('textarea,input')):t.closest('textarea,input,select,button,a,.vn-p,.th')))return}
      else if(!force&&o.pan&&!o.pan(e))return;
      own=!card||force;measure();g={id,x,y,card,force,touch,btn:e.button,t,on:false,v:[]};if(own)cap(id)},true);
    stg.addEventListener('mousedown',e=>{if(g&&g.force)e.preventDefault()},true);
    stg.addEventListener('pointermove',e=>{const id=e.pointerId,x=e.clientX,y=e.clientY;if(P.has(id))P.set(id,[x,y]);
      if(pn){if(P.has(id)&&P.size>1)pinchMove(pn,...two());return}
      if(!g||g.id!==id)return;
      if(!g.on){const dx=x-g.x,dy=y-g.y,far=Math.hypot(dx,dy),slop=g.touch?8:4;if(far<slop)return;
        g.on=drag=true;last=null;cap(id);const sc=g.touch&&g.card&&Math.abs(dy)>Math.abs(dx)&&scroller(g.t);
        if(sc&&(dy<0?sc.scrollTop+sc.clientHeight<sc.scrollHeight-1:sc.scrollTop>0))g.sc=sc;g.x+=dx*slop/far;g.y+=dy*slop/far}
      const mx=x-g.x,my=y-g.y;g.x=x;g.y=y;g.v.push([e.timeStamp,x,y]);while(e.timeStamp-g.v[0][0]>90)g.v.shift();
      if(g.sc)g.sc.scrollTop-=my/V.s;else{V.tx+=mx;V.ty+=my;keep();setT()}},true);
    const fling=(q,e)=>{const a=q.v[0],b=q.v.at(-1);if(!q.touch||calm.matches||!a||b[0]-a[0]<16||e.timeStamp-b[0]>60||e.timeStamp-pinchAt<150)return;
      let vx=(b[1]-a[1])/(b[0]-a[0]),vy=(b[2]-a[2])/(b[0]-a[0]);const v=Math.hypot(vx,vy),k=Math.min(1,3.5/v);if(v<.25)return;vx*=k;vy*=k;
      run(dt=>{if(q.sc)q.sc.scrollTop-=vy*dt/V.s;else{V.tx+=vx*dt;V.ty+=vy*dt;keep();setT()}const f=Math.exp(-dt/260);vx*=f;vy*=f;return Math.hypot(vx,vy)>.03})};
    const up=e=>{const id=e.pointerId;P.delete(id);
      /* one finger lifted after a pinch: the other one keeps moving the page */
      if(pn){pn=null;if(P.size>1)pn=pinchStart(...two());else if(P.size){const[[i,p]]=[...P];pinchAt=e.timeStamp;g={id:i,x:p[0],y:p[1],on:true,touch:true,v:[]}}return}
      if(!g||g.id!==id)return;const q=g;g=null;
      if(q.on){if(e.type==='pointerup')fling(q,e);return}
      if(e.type!=='pointerup'||q.card||q.btn>0)return;
      const now=performance.now(),w=world(e);
      if(last&&now-last.t<320&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<(q.touch?36:8)){const l=last;last=null;if(!(o.dbl&&o.dbl(l.w)))toggle(e,o.fit);return}
      last={t:now,x:e.clientX,y:e.clientY,w};o.tap&&o.tap(w)};
    stg.addEventListener('pointerup',up,true);stg.addEventListener('pointercancel',up,true);
    /* the click that ends a drag must not press the note or button under it */
    stg.addEventListener('click',e=>{if(drag&&e.detail){drag=false;e.stopPropagation();e.preventDefault()}},true);
    /* the browser's own zoom would blow up the whole app instead of the page (trackpad pinch over the bars, Safari on Mac) */
    const box=stg.parentElement;let gs=1;
    box.addEventListener('wheel',e=>{if(e.ctrlKey)e.preventDefault()},{passive:false});
    box.addEventListener('gesturestart',e=>{e.preventDefault();gs=1;if(!P.size){stop();measure()}});
    box.addEventListener('gesturechange',e=>{e.preventDefault();if(!P.size&&R){zoomNow(e.scale/gs,e.clientX-R.left,e.clientY-R.top);gs=e.scale}});
    stg.onwheel=wheel};
  /* keyboard: arrows move, + and - zoom, 0 fits. Returns true when the key was used */
  const key_=(e,refit)=>{if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,textarea,select,.bub,.rp,.mdl'))return false;
    const d={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
    if(d){measure();V.tx+=d[0]*90;V.ty+=d[1]*90;keep();glide()}
    else if(e.key==='+'||e.key==='=')zoomBy(1.25);else if(e.key==='-')zoomBy(.8);else if(e.key==='0'){refit();glide()}else return false;
    e.preventDefault();return true};
  /* keep a mark (box b) and its note card e on screen */
  const frame=(b,e)=>{const r=rect(),pad=28,bot=r.height-low();
    if(V.zl){const x=b[0]+b[2]/2,y=b[1]+b[3]/2,sx=V.tx+x*V.s,sy=V.ty+y*V.s;
      if(sx<0||sx>r.width||sy<60||sy>bot){V.tx=r.width/2-x*V.s;V.ty=(60+bot)/2-y*V.s;glide()}return}
    const x0=Math.min(b[0],e.offsetLeft)-pad,y0=Math.min(b[1],e.offsetTop)-pad,x1=Math.max(b[0]+b[2],e.offsetLeft+e.offsetWidth)+pad,y1=Math.max(b[1]+b[3],e.offsetTop+e.offsetHeight)+pad,
      fitS=Math.min(r.width/(x1-x0),bot/(y1-y0),1.4),s=V.s>fitS?fitS:(App.compact()&&V.s<.6?Math.min(fitS,.8):V.s);
    if(s===V.s&&V.tx+x0*s>=0&&V.tx+x1*s<=r.width&&V.ty+y0*s>=0&&V.ty+y1*s<=bot+60)return;
    V.s=s;V.tx=r.width/2-(x0+x1)/2*s;V.ty=bot/2+8-(y0+y1)/2*s;glide()};
  /* ---- focus one callout at exactly 100%: used while typing in it and when arriving from a notification ---- */
  let held=null,until=0,ft=0;
  /* visible height of the stage: an on-screen keyboard covers the page without resizing it on iPhone / iPad */
  const seen=()=>{const r=rect(),v=window.visualViewport;return v?Math.min(r.height,v.offsetTop+v.height-r.top):r.height};
  const typingIn=()=>{const a=document.activeElement;return a&&/^(TEXTAREA|INPUT)$/.test(a.tagName)&&stg.contains(a)?a.closest('.card2'):null};
  const center=e=>{if(!e||!e.isConnected)return;const r=rect(),top=62,bot=App.compact()?20:90,free=seen()-top-bot,h=e.offsetHeight||160;
    held=e;until=Date.now()+2500;
    V.s=zs=1;/* zs: do not overwrite the person's locked zoom */
    V.tx=Math.round(r.width/2-(e.offsetLeft+e.offsetWidth/2));
    V.ty=Math.round((h<free?top+(free-h)/2:top)-e.offsetTop);glide()};
  /* re-arranging the notes must not slide the one being read or written away from the screen */
  const steady=move=>{const e=typingIn()||(Date.now()<until?held:null),x=e&&e.offsetLeft,y=e&&e.offsetTop;move();
    if(e&&(e.offsetLeft!==x||e.offsetTop!==y)){V.tx-=(e.offsetLeft-x)*V.s;V.ty-=(e.offsetTop-y)*V.s;setT()}};
  /* a note opened by a click grows where it is: the view does not move, and neither does the note */
  const pin=e=>{held=e;until=Date.now()+900};
  /* a growing note stays above the bottom edge / keyboard */
  const follow=e=>{const over=V.ty+(e.offsetTop+e.offsetHeight)*V.s-(seen()-12);if(over>0){V.ty-=over;setT()}};
  const refocus=ms=>{clearTimeout(ft);ft=setTimeout(()=>{const e=typingIn();e&&center(e)},ms)};
  stg.addEventListener('focusin',e=>{if(e.target.matches('textarea,input:not([type=file]):not([type=checkbox])'))refocus(280)});
  stg.addEventListener('input',()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const e=typingIn();e&&follow(e)})));
  const vv=window.visualViewport,onVV=()=>{if(!stg.isConnected)return vv.removeEventListener('resize',onVV);typingIn()&&refocus(120)};
  vv&&vv.addEventListener('resize',onVV);
  ['pointerdown','wheel'].forEach(t=>stg.addEventListener(t,()=>{until=0},{capture:true,passive:true}));
  return{setT,glide,stop,zoomAt,zoomBy,hold,fit,gestures,owns,grab:(...a)=>grab(...a),key:key_,frame,center,pin,steady,typingIn};
};
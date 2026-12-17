/* Page stage shared by the researcher and reviewer viewers: zoom, pan, pinch, fit and keeping a note card in view. */
App.stage=({V,stg,wd,pc,key,onZoom})=>{
  let tq=0,zs=0,an=0;
  const rect=()=>stg.getBoundingClientRect(),clamp=s=>Math.min(6,Math.max(.1,s)),low=()=>App.compact()?150:130;
  let zt=0;
  const setT=()=>{if(V.zl&&V.s!==zs){zs=V.s;clearTimeout(zt);zt=setTimeout(()=>{try{localStorage.setItem(key,zs)}catch{}},300)}
    if(!tq)tq=requestAnimationFrame(()=>{tq=0;wd.style.transform=`translate(${V.tx}px,${V.ty}px) scale(${V.s})`;wd.style.setProperty('--k',Math.min(1,1/V.s));pc.textContent=Math.round(V.s*100)+'%'});onZoom&&onZoom()};
  const glide=()=>{wd.classList.add('anim');setT();clearTimeout(an);an=setTimeout(()=>wd.classList.remove('anim'),430)};
  const zoomAt=(f,cx,cy)=>{const n=clamp(V.s*f),k=n/V.s;V.tx=cx-(cx-V.tx)*k;V.ty=cy-(cy-V.ty)*k;V.s=n;setT()};
  const zoomBy=f=>{const r=rect();zoomAt(f,r.width/2,r.height/2)};
  const fit=(m,cards)=>{const r=rect(),pw=(m??V.fm)===1;V.fm=pw?1:0;
    const ex=Geo.extent(cards.filter(e=>!e.classList.contains('leave')),V.W,V.H,pw),p=pw?0:14,x0=ex.x0-p,x1=ex.x1+p,y0=ex.y0-p,y1=ex.y1+p,ww=x1-x0,hh=y1-y0,h=r.height-62-(App.compact()?120:104);
    V.s=Math.min(r.width/ww,h/hh);V.tx=(r.width-ww*V.s)/2-x0*V.s;V.ty=62+(h-hh*V.s)/2-y0*V.s;setT()};
  const wheel=e=>{e.preventDefault();const r=rect();
    if(e.ctrlKey||e.metaKey||(e.deltaX===0&&Number.isInteger(e.deltaY)&&Math.abs(e.deltaY)>=50))zoomAt(Math.exp(-e.deltaY*(e.ctrlKey?.01:.0015)),e.clientX-r.left,e.clientY-r.top);
    else{V.tx-=e.deltaX;V.ty-=e.deltaY;setT()}};
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const pinchStart=(a,b)=>({d:dist(a,b)||1,s:V.s,tx:V.tx,ty:V.ty,cx:(a[0]+b[0])/2,cy:(a[1]+b[1])/2});
  const pinchMove=(p,a,b)=>{const r=rect(),n=clamp(p.s*dist(a,b)/p.d),k=n/p.s;
    V.tx=(a[0]+b[0])/2-r.left-(p.cx-r.left-p.tx)*k;V.ty=(a[1]+b[1])/2-r.top-(p.cy-r.top-p.ty)*k;V.s=n;setT()};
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
  /* a growing note stays above the bottom edge / keyboard */
  const follow=e=>{const over=V.ty+(e.offsetTop+e.offsetHeight)*V.s-(seen()-12);if(over>0){V.ty-=over;setT()}};
  const refocus=ms=>{clearTimeout(ft);ft=setTimeout(()=>{const e=typingIn();e&&center(e)},ms)};
  stg.addEventListener('focusin',e=>{if(e.target.matches('textarea,input:not([type=file]):not([type=checkbox])'))refocus(280)});
  stg.addEventListener('input',()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const e=typingIn();e&&follow(e)})));
  const vv=window.visualViewport,onVV=()=>{if(!stg.isConnected)return vv.removeEventListener('resize',onVV);typingIn()&&refocus(120)};
  vv&&vv.addEventListener('resize',onVV);
  ['pointerdown','wheel'].forEach(t=>stg.addEventListener(t,()=>{until=0},{capture:true,passive:true}));
  return{setT,glide,zoomAt,zoomBy,fit,wheel,pinchStart,pinchMove,frame,center,steady,typingIn};
};
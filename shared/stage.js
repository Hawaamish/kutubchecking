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
  return{setT,glide,zoomAt,zoomBy,fit,wheel,pinchStart,pinchMove,frame};
};

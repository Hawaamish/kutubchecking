/* Geometry shared by the researcher and reviewer viewers.
   The page sits in a world that has room on all four sides, so callouts can go left, right, above or below the page. */
const Geo=(()=>{
const MG=380,MT=300,MB=300,CW=300,SIDES=['left','right','top','bottom'];
const side=c=>SIDES.includes(c.side)?c.side:'right';
/* A pull-out line (drawn from the page out into the grey area) is a 'line' mark that also keeps its smoothed points in geometry.pts.
   Older marks have no pts and stay straight lines. */
const lpts=(m,W)=>{const p=m.kind==='line'&&m.geometry&&m.geometry.pts;return Array.isArray(p)&&p.length>1?p.map(q=>[MG+q[0]*W,MT+q[1]*W]):null};
/* smooth curve through the points (Catmull-Rom turned into cubic curves); two points stay a straight line */
function smoothD(P){const f=n=>n.toFixed(1),n=P.length;let d='M'+f(P[0][0])+' '+f(P[0][1]);
  if(n<3)return d+'L'+f(P[n-1][0])+' '+f(P[n-1][1]);
  for(let i=0;i<n-1;i++){const a=P[Math.max(0,i-1)],b=P[i],c=P[i+1],e=P[Math.min(n-1,i+2)];
    d+='C'+f(b[0]+(c[0]-a[0])/6)+' '+f(b[1]+(c[1]-a[1])/6)+' '+f(c[0]-(e[0]-b[0])/6)+' '+f(c[1]-(e[1]-b[1])/6)+' '+f(c[0])+' '+f(c[1])}
  return d}
/* a mark's box in world pixels: [x, y, w, h] */
function bb(m,W){const g=m.geometry;let r;const L=lpts(m,W);
  if(L){const X=L.map(p=>p[0]),Y=L.map(p=>p[1]),x=Math.min(...X),y=Math.min(...Y);return[x,y,Math.max(...X)-x,Math.max(...Y)-y]}
  if(m.kind==='circle')r=[g.cx-g.rx,g.cy-g.ry,g.rx*2,g.ry*2];else if(m.kind==='box')r=[g.x,g.y,g.w,g.h];else r=[Math.min(g.x1,g.x2),Math.min(g.y1,g.y2),Math.abs(g.x2-g.x1),Math.abs(g.y2-g.y1)];
  return[MG+r[0]*W,MT+r[1]*W,r[2]*W,r[3]*W]}
/* a pull-out line is joined to its note at the grey-area end of the line */
const anchor=(m,sd,W)=>{const L=lpts(m,W);if(L)return L.at(-1);const[x,y,w,h]=bb(m,W);return sd==='left'?[x,y+h/2]:sd==='top'?[x+w/2,y]:sd==='bottom'?[x+w/2,y+h]:[x+w,y+h/2]};
/* the nearest page edge for a new note: top / bottom only when the mark sits at the very top or bottom */
function autoSide(m,W,H){const[x,y,w,h]=bb(m,W),cy=y+h/2-MT;return cy<H*.06?'top':cy>H*.94?'bottom':x+w/2<MG+W/2?'left':'right'}
const attach=(e,sd)=>sd==='left'?[e.offsetLeft+CW,e.offsetTop+20]:sd==='top'?[e.offsetLeft+CW/2,e.offsetTop+e.offsetHeight]:sd==='bottom'?[e.offsetLeft+CW/2,e.offsetTop]:[e.offsetLeft,e.offsetTop+20];
function branch(a,b,sd){if(sd==='top'||sd==='bottom'){const dy=(b[1]-a[1])/2;return`M${a[0]} ${a[1]}C${a[0]} ${a[1]+dy} ${b[0]} ${b[1]-dy} ${b[0]} ${b[1]}`}
  const dx=(b[0]-a[0])/2;return`M${a[0]} ${a[1]}C${a[0]+dx} ${a[1]} ${b[0]-dx} ${b[1]} ${b[0]} ${b[1]}`}
/* items: [{c, m, e}] (callout, mark, card element).
   Scattered, nearest-first placement: no columns and no order. Every card goes to the free spot (left, right, above or below the page,
   never on it) where its branch line to the annotation is shortest. A card never touches another card. Marks close to a page edge
   are placed first, so they get the closest spots. The side you chose with the arrows is preferred (PREF) but a clearly closer spot wins.
   Every card has a maximum height (--cmax in features.css); longer content scrolls inside the card.
   The card remembers where it really ended up in e.dataset.sd, so the branch line joins the right edge (see Geo.eff). */
const GAP=28,EDGE=56,STEP=30,PREF=.8;
const eff=(c,e)=>(e&&e.dataset.sd)||side(c);
const cut=(x,y,w,h)=>({l:x,t:y,r:x+w,b:y+h});
function layout(items,W,H){
  const placed=[],hit=(l,t,r,b)=>placed.find(q=>l<q.r+GAP&&q.l<r+GAP&&t<q.b+GAP&&q.t<b+GAP);
  const pg={l:MG,t:MT,r:MG+W,b:MT+H};
  const list=items.map(x=>{const[bx,by,bw,bh]=bb(x.m,W),cx=bx+bw/2,cy=by+bh/2;
    return{...x,h:x.e.offsetHeight||120,near:Math.min(cx-pg.l,pg.r-cx,cy-pg.t,pg.b-cy),cy}}).sort((a,b)=>a.near-b.near||a.cy-b.cy);
  list.forEach(x=>{
    const{h}=x,pref=side(x.c);let best=null;
    ['left','right','top','bottom'].forEach(sd=>{
      const[ax,ay]=anchor(x.m,sd,W),k=sd===pref?PREF:1,vert=sd==='left'||sd==='right';
      for(let s=0,n=0;n<160;n++,s=n%2?(n+1)/2:-n/2){          /* 0, +1, -1, +2, -2 ... steps along the page edge */
        const off=s*STEP;if(best&&Math.abs(off)*k>=best.cost)continue;
        let px,py;
        if(vert){py=ay-20+off;px=sd==='right'?MG+W+EDGE:MG-EDGE-CW;
          for(let g=0,q;g<60&&(q=hit(px,py,px+CW,py+h));g++)px=sd==='right'?q.r+GAP:q.l-GAP-CW}
        else{px=ax-CW/2+off;py=sd==='bottom'?MT+H+EDGE:MT-EDGE-h;
          for(let g=0,q;g<60&&(q=hit(px,py,px+CW,py+h));g++)py=sd==='bottom'?q.b+GAP:q.t-GAP-h}
        const t=sd==='left'?[px+CW,py+20]:sd==='right'?[px,py+20]:sd==='top'?[px+CW/2,py+h]:[px+CW/2,py],cost=Math.hypot(t[0]-ax,t[1]-ay)*k;
        if(!best||cost<best.cost)best={cost,sd,px,py}}});
    x.e.style.left=best.px+'px';x.e.style.top=best.py+'px';x.e.dataset.sd=best.sd;placed.push(cut(best.px,best.py,CW,h))});
}
/* what has to be in view: the page, plus every card unless only the page is wanted */
function extent(els,W,H,pageOnly){let x0=MG,x1=MG+W,y0=MT,y1=MT+H;
  if(!pageOnly)els.forEach(e=>{x0=Math.min(x0,e.offsetLeft);x1=Math.max(x1,e.offsetLeft+CW);y0=Math.min(y0,e.offsetTop);y1=Math.max(y1,e.offsetTop+e.offsetHeight)});
  return{x0,x1,y0,y1}}
const sideBtns=()=>['top','left','right','bottom'].map(s=>`<button class="ib sd" data-sd="${s}" title="Place this note ${s==='top'?'above':s==='bottom'?'below':'on the '+s+' of'} the page" aria-label="Place note ${s}">${App.icon('up',13)}</button>`).join('');
return{MG,MT,MB,CW,side,eff,bb,lpts,smoothD,anchor,autoSide,attach,branch,layout,extent,sideBtns};
})();

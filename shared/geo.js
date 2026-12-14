/* Geometry shared by the researcher and reviewer viewers.
   The page sits in a world that has room on all four sides, so callouts can go left, right, above or below the page. */
const Geo=(()=>{
const MG=380,MT=300,MB=300,CW=300,SIDES=['left','right','top','bottom'];
const side=c=>SIDES.includes(c.side)?c.side:'right';
/* a mark's box in world pixels: [x, y, w, h] */
function bb(m,W){const g=m.geometry;let r;
  if(m.kind==='circle')r=[g.cx-g.rx,g.cy-g.ry,g.rx*2,g.ry*2];else if(m.kind==='box')r=[g.x,g.y,g.w,g.h];else r=[Math.min(g.x1,g.x2),Math.min(g.y1,g.y2),Math.abs(g.x2-g.x1),Math.abs(g.y2-g.y1)];
  return[MG+r[0]*W,MT+r[1]*W,r[2]*W,r[3]*W]}
const anchor=(m,sd,W)=>{const[x,y,w,h]=bb(m,W);return sd==='left'?[x,y+h/2]:sd==='top'?[x+w/2,y]:sd==='bottom'?[x+w/2,y+h]:[x+w,y+h/2]};
/* the nearest page edge for a new note: top / bottom only when the mark sits at the very top or bottom */
function autoSide(m,W,H){const[x,y,w,h]=bb(m,W),cy=y+h/2-MT;return cy<H*.06?'top':cy>H*.94?'bottom':x+w/2<MG+W/2?'left':'right'}
const attach=(e,sd)=>sd==='left'?[e.offsetLeft+CW,e.offsetTop+20]:sd==='top'?[e.offsetLeft+CW/2,e.offsetTop+e.offsetHeight]:sd==='bottom'?[e.offsetLeft+CW/2,e.offsetTop]:[e.offsetLeft,e.offsetTop+20];
function branch(a,b,sd){if(sd==='top'||sd==='bottom'){const dy=(b[1]-a[1])/2;return`M${a[0]} ${a[1]}C${a[0]} ${a[1]+dy} ${b[0]} ${b[1]-dy} ${b[0]} ${b[1]}`}
  const dx=(b[0]-a[0])/2;return`M${a[0]} ${a[1]}C${a[0]+dx} ${a[1]} ${b[0]-dx} ${b[1]} ${b[0]} ${b[1]}`}
/* items: [{c, m, e}] (callout, mark, card element).
   Compact grid, built for many callouts (100+):
   - Left and right: up to KMAX columns ("lanes") per side, only as many as needed, kept beside the page (never below it).
   - A note that does not fit beside the page moves to the band above or below the page, which is laid out in rows
     (as many rows as needed, filled across the whole width, including the space over the side columns).
   - Every card has a maximum height (see --cmax in features.css); longer content scrolls inside the card.
   The card remembers where it really ended up in e.dataset.sd, so the branch line joins the right edge (see Geo.eff). */
const GAP=12,PITCH=CW+GAP,KMAX=4,EDGE=40,SLACK=30;
const eff=(c,e)=>(e&&e.dataset.sd)||side(c);
const sumH=l=>l.reduce((s,x)=>s+x.h+GAP,0);
function layout(items,W,H){
  const top0=MT-24,bot0=MT+H+SLACK,avail=bot0-top0,used={left:0,right:0},spill=[];
  const info=(x,sd)=>({...x,h:x.e.offsetHeight||120,ay:anchor(x.m,sd,W)[1],ax:anchor(x.m,sd,W)[0]});
  /* ---- columns beside the page ---- */
  ['left','right'].forEach(sd=>{
    const list=items.filter(x=>side(x.c)===sd).map(x=>info(x,sd)).sort((a,b)=>a.ay-b.ay);if(!list.length)return;
    const split=L=>{const b=Array.from({length:L},()=>[]);list.forEach((x,i)=>b[i%L].push(x));return b};
    let L=Math.min(KMAX,Math.max(1,Math.ceil(sumH(list)/avail))),bk=split(L);
    while(L<KMAX&&!bk.every(b=>sumH(b)<=avail)){L++;bk=split(L)}
    /* still too tall with KMAX columns: the notes nearest the top or bottom edge go to the band above or below */
    bk.forEach(b=>{while(b.length&&sumH(b)>avail)spill.push((b[0].ay-MT)<(MT+H-b[b.length-1].ay)?b.shift():b.pop())});
    used[sd]=bk.filter(b=>b.length).length;
    bk.forEach((b,k)=>{if(!b.length)return;let prev=top0-GAP;
      b.forEach(x=>{x.t=Math.max(x.ay-24,top0,prev+GAP);prev=x.t+x.h});
      let lim=bot0;for(let i=b.length-1;i>=0;i--){b[i].t=Math.min(b[i].t,lim-b[i].h);lim=b[i].t-GAP}
      b.forEach(x=>{x.e.style.top=x.t+'px';x.e.style.left=(sd==='right'?MG+W+EDGE+k*PITCH:MG-EDGE-CW-k*PITCH)+'px';x.e.dataset.sd=sd})})});
  /* ---- rows above and below the page ---- */
  const band={top:[],bottom:[]};
  items.forEach(x=>{const sd=side(x.c);if(sd==='top'||sd==='bottom')band[sd].push(info(x,sd))});
  spill.forEach(x=>band[x.ay<MT+H/2?'top':'bottom'].push({...x,ax:anchor(x.m,x.ay<MT+H/2?'top':'bottom',W)[0]}));
  const x0=MG-EDGE-CW-(Math.max(1,used.left)-1)*PITCH,x1=MG+W+EDGE+CW+(Math.max(1,used.right)-1)*PITCH,cap=Math.max(1,Math.floor((x1-x0+GAP)/PITCH));
  ['top','bottom'].forEach(sd=>{
    const list=band[sd].sort((a,b)=>a.ax-b.ax);if(!list.length)return;
    const R=Math.ceil(list.length/cap),rows=Array.from({length:R},()=>[]);
    list.forEach((x,i)=>rows[i%R].push(x));          /* alternate rows so every card stays close to its own mark */
    let edge=sd==='top'?MT-44:MT+H+44;
    rows.forEach(row=>{
      let prev=x0-PITCH;row.forEach(x=>{x.l=Math.max(Math.min(Math.max(x.ax-CW/2,x0),x1-CW),prev+PITCH);prev=x.l});
      let lim=x1-CW;for(let i=row.length-1;i>=0;i--){row[i].l=Math.min(row[i].l,lim);lim=row[i].l-PITCH}
      const rh=Math.max(...row.map(x=>x.h));
      row.forEach(x=>{x.e.style.left=x.l+'px';x.e.style.top=(sd==='top'?edge-x.h:edge)+'px';x.e.dataset.sd=sd});
      edge+=sd==='top'?-(rh+GAP):rh+GAP})});
}
/* what has to be in view: the page, plus every card unless only the page is wanted */
function extent(els,W,H,pageOnly){let x0=MG,x1=MG+W,y0=MT,y1=MT+H;
  if(!pageOnly)els.forEach(e=>{x0=Math.min(x0,e.offsetLeft);x1=Math.max(x1,e.offsetLeft+CW);y0=Math.min(y0,e.offsetTop);y1=Math.max(y1,e.offsetTop+e.offsetHeight)});
  return{x0,x1,y0,y1}}
const sideBtns=()=>['top','left','right','bottom'].map(s=>`<button class="ib sd" data-sd="${s}" title="Place this note ${s==='top'?'above':s==='bottom'?'below':'on the '+s+' of'} the page" aria-label="Place note ${s}">${App.icon('up',13)}</button>`).join('');
return{MG,MT,MB,CW,side,eff,bb,anchor,autoSide,attach,branch,layout,extent,sideBtns};
})();

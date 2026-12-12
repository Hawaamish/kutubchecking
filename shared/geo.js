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
/* items: [{c, m, e}] (callout, mark, card element). Cards on the left and right stack downwards;
   cards above and below sit in rows along the page edge and wrap to a second row when they run out of room. */
function layout(items,W,H){
  ['left','right'].forEach(sd=>{let bottom=-1e9;
    items.filter(x=>side(x.c)===sd).sort((a,b)=>anchor(a.m,sd,W)[1]-anchor(b.m,sd,W)[1]).forEach(({m,e})=>{
      const top=Math.max(anchor(m,sd,W)[1]-24,bottom+12);e.style.top=top+'px';e.style.left=(sd==='right'?MG+W+40:MG-40-CW)+'px';bottom=top+e.offsetHeight})});
  ['top','bottom'].forEach(sd=>{const rows=[];
    items.filter(x=>side(x.c)===sd).sort((a,b)=>anchor(a.m,sd,W)[0]-anchor(b.m,sd,W)[0]).forEach(({m,e})=>{
      const want=Math.max(0,anchor(m,sd,W)[0]-CW/2);let r=0;
      for(;;r++){rows[r]??={right:-1e9,els:[]};if(rows[r].right+12<=want||rows[r].right+12-want<CW*.6)break}
      const L=Math.max(want,rows[r].right+12);rows[r].right=L+CW;rows[r].els.push(e);e.style.left=L+'px'});
    let edge=sd==='top'?MT-44:MT+H+44;
    rows.forEach(row=>{const h=Math.max(...row.els.map(e=>e.offsetHeight));
      row.els.forEach(e=>e.style.top=(sd==='top'?edge-e.offsetHeight:edge)+'px');edge+=sd==='top'?-(h+12):h+12})});
}
/* what has to be in view: the page, plus every card unless only the page is wanted */
function extent(els,W,H,pageOnly){let x0=MG,x1=MG+W,y0=MT,y1=MT+H;
  if(!pageOnly)els.forEach(e=>{x0=Math.min(x0,e.offsetLeft);x1=Math.max(x1,e.offsetLeft+CW);y0=Math.min(y0,e.offsetTop);y1=Math.max(y1,e.offsetTop+e.offsetHeight)});
  return{x0,x1,y0,y1}}
const sideBtns=()=>['top','left','right','bottom'].map(s=>`<button class="ib sd" data-sd="${s}" title="Place this note ${s==='top'?'above':s==='bottom'?'below':'on the '+s+' of'} the page" aria-label="Place note ${s}">${App.icon('up',13)}</button>`).join('');
return{MG,MT,MB,CW,side,bb,anchor,autoSide,attach,branch,layout,extent,sideBtns};
})();

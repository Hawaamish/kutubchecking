/* Phone helper (screens up to 700px; on wider screens it does nothing visible).
   It never changes what the app does. It only presses the buttons that are already in the page:
     1. a pill at the bottom shows the current section; tapping it opens a sheet of big tiles, one per section
     2. a round initials button in the top bar opens an account sheet (feedback, install, sign out)
     3. the researcher's due-date calendar folds open and shut
   Everything is redrawn by one observer, so it survives the app re-rendering its screens. */
(()=>{
const mq=matchMedia('(max-width:700px)');
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const svg=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const P={up:'M6 15l6-6 6 6',feedback:'M4 5h16v11H9l-5 4V5zM8 9h8M8 12h5',install:'M12 4v11M7 11l5 5 5-5M5 20h14',out:'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  layers:'M12 3l9 5-9 5-9-5 9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',users:'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.300 2.700-6 6-6s6 2.700 6 6M17 11a2.500 2.500 0 1 0 0-5M17.500 14.200c2.200.5 3.500 2.400 3.500 5.800',
  inbox:'M4 13l2.500-8h11L20 13M4 13v6h16v-6M4 13h5l1 2h4l1-2h5'};
const TAB_IC={p:'layers',r:'users',t:'inbox'};      /* the reviewer's tabs have no icon of their own */
const SKIP=new Set(['s','search']);                  /* search is not offered on phones */
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let ov=null,sheetEl=null,after=null,closing=false;

/* ---------- the existing tab buttons are the single source of truth ---------- */
const nav=()=>{const n=$('#tabs')||$('#rtabs');return n?{n,btns:$$('button',n).filter(b=>!SKIP.has(b.dataset.t))}:null};
const labelOf=b=>{const c=b.cloneNode(true);c.querySelectorAll('.badge,svg,.tpill').forEach(x=>x.remove());return c.textContent.trim()};
const iconOf=b=>b.querySelector('svg')?.outerHTML||svg(P[TAB_IC[b.dataset.t]]||P.layers);
const badgeOf=b=>b.querySelector('.badge')?.textContent||'';
const current=N=>N.btns.find(b=>b.classList.contains('on'))||N.btns[0];

/* ---------- 1. the bottom pill ---------- */
function dock(){
  const N=nav();let d=$('#pdock');
  if(!N||!N.btns.length){d&&d.remove();return}
  const cur=current(N);
  if(!d){d=document.createElement('nav');d.id='pdock';d.setAttribute('aria-label','Sections');
    d.innerHTML=`<button type="button" class="pd-main" aria-haspopup="dialog"><span class="pd-ic"></span><span class="pd-t"></span><i class="pd-n" hidden></i><span class="pd-ch">${svg(P.up)}</span></button>`;
    $('.pd-main',d).onclick=openMenu;document.body.append(d)}
  /* badge on the pill = every section's count except the one you are in */
  const others=N.btns.filter(b=>b!==cur).reduce((s,b)=>s+(parseInt(badgeOf(b),10)||0),0);
  const key=labelOf(cur)+'|'+iconOf(cur).length+'|'+others;
  if(d.dataset.k===key)return;d.dataset.k=key;
  $('.pd-ic',d).innerHTML=iconOf(cur);$('.pd-t',d).textContent=labelOf(cur);
  const n=$('.pd-n',d);n.hidden=!others;n.textContent=others>99?'99+':others;
}

/* ---------- 2. the round account button ---------- */
function acct(){
  const bar=$('#app .bar');if(!bar)return;
  let b=$('#pacct',bar);
  const name=($('.wn',bar)?.textContent||'').trim(),color=$('.who .dot',bar)?.style.background||'#888';
  const ini=name.split(/\s+/).filter(Boolean).slice(0,2).map(w=>[...w][0]).join('').toUpperCase()||'?';
  if(!b){b=document.createElement('button');b.id='pacct';b.type='button';b.className='pacct';b.setAttribute('aria-label','Account');b.onclick=openAccount;bar.append(b)}
  const k=ini+'|'+color;if(b.dataset.k===k)return;b.dataset.k=k;
  const i=document.createElement('i');i.textContent=ini;i.style.background=color;b.replaceChildren(i);
}

/* ---------- sheet (shares the browser Back button through App.overlay) ---------- */
function sheet(html,wire){
  if(sheetEl)return;
  const el=document.createElement('div');el.className='ps-wrap';
  el.innerHTML=`<div class="ps-bd"></div><section class="ps-panel" role="dialog" aria-modal="true"><i class="ps-grab"></i>${html}</section>`;
  document.body.append(el);sheetEl=el;closing=false;
  $('.ps-bd',el).onclick=()=>closeSheet();
  const done=()=>{sheetEl=null;ov=null;closing=false;const f=after;after=null;if(f)setTimeout(f,60)};   /* wait until the Back step has finished */
  ov=App.overlay(el,done);
  wire($('.ps-panel',el),el);drag($('.ps-panel',el));
}
function closeSheet(){
  if(!sheetEl||closing)return;closing=true;sheetEl.classList.add('out');
  setTimeout(()=>ov&&ov.close(),170);
}
const choose=fn=>{if(!sheetEl){fn();return}after=fn;closeSheet()};
/* pull the sheet down to close it */
function drag(p){
  let y0=null,dy=0;
  p.addEventListener('touchstart',e=>{if(p.scrollTop>0||e.touches.length!==1)return;y0=e.touches[0].clientY;dy=0},{passive:true});
  p.addEventListener('touchmove',e=>{if(y0==null)return;dy=e.touches[0].clientY-y0;if(dy>0){p.style.animation='none';p.style.transform=`translateY(${dy}px)`}else dy=0},{passive:true});
  p.addEventListener('touchend',()=>{if(y0==null)return;y0=null;if(dy>90)closeSheet();else{p.style.transition='transform .18s';p.style.transform='';setTimeout(()=>p.style.transition='',200)}});
}
addEventListener('keydown',e=>{if(e.key==='Escape'&&sheetEl)closeSheet()});

function openMenu(){
  const N=nav();if(!N)return;const cur=current(N);
  sheet(`<h2 class="ps-h">Go to</h2><div class="ps-grid">${N.btns.map((b,i)=>`<button type="button" class="ps-tile${b===cur?' on':''}" data-i="${i}"${b===cur?' aria-current="true"':''}><span class="ps-ti">${iconOf(b)}</span><b>${esc(labelOf(b))}</b>${badgeOf(b)?`<i class="ps-tn">${esc(badgeOf(b))}</i>`:''}</button>`).join('')}</div>`,
    p=>$$('.ps-tile',p).forEach(t=>t.onclick=()=>{const b=N.btns[+t.dataset.i];choose(()=>b&&b.isConnected&&b.click())}));
}
function openAccount(){
  const bar=$('#app .bar');if(!bar)return;
  const name=($('.wn',bar)?.textContent||'').trim(),role=($('.who .chip',bar)?.textContent||'').trim(),color=$('.who .dot',bar)?.style.background||'#888';
  const ini=$('#pacct i',bar)?.textContent||'?';
  const rows=[];
  if($('#app .fab'))rows.push(['fab','feedback','Send feedback to admin',()=>$('#app .fab')?.click()]);
  const ib=$('#install-app');if(ib&&!ib.hidden)rows.push(['ins','install','Install app',()=>ib.click()]);
  rows.push(['out','out','Sign out',()=>$('#so')?.click(),'bad']);
  sheet(`<div class="ps-me"><i style="background:${esc(color)}">${esc(ini)}</i><div><b>${esc(name||'Account')}</b>${role?`<span class="chip">${esc(role)}</span>`:''}</div></div>
    <div class="ps-list">${rows.map(([k,ic,l,,c],i)=>`<button type="button" class="ps-row ${c||''}" data-i="${i}">${svg(P[ic])}<span>${esc(l)}</span></button>`).join('')}</div>`,
    p=>$$('.ps-row',p).forEach(r=>r.onclick=()=>choose(rows[+r.dataset.i][3])));
}

/* ---------- 3. small touches inside the screens ---------- */
const stateOf=t=>{const m=/(\d+)\s*\/\s*(\d+)/.exec(t);if(m)return +m[1]===+m[2]?'done':+m[1]?'work':'new';
  return/submitted/i.test(t)?'done':/progress|editing/i.test(t)?'work':/lock|previous/i.test(t)?'lock':'new'};
function enhance(){
  dock();acct();
  const cal=$('#app .rh-cal');
  if(cal&&!cal.dataset.pc){cal.dataset.pc='1';const h=cal.firstElementChild;
    if(h){h.setAttribute('role','button');h.tabIndex=0;h.setAttribute('aria-expanded','false');
      const t=()=>h.setAttribute('aria-expanded',cal.classList.toggle('pc-open'));
      h.onclick=t;h.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();t()}}}}
  $$('#app .pc2 .chip:not([data-s])').forEach(c=>c.dataset.s=stateOf(c.textContent));
}

let raf=0;
const schedule=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;if(mq.matches)enhance()})};
const app=$('#app');
if(app)new MutationObserver(schedule).observe(app,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden']});
const onMq=()=>{if(mq.matches)schedule();else{closeSheet();$('#pdock')?.remove()}};
mq.addEventListener?mq.addEventListener('change',onMq):mq.addListener(onMq);
schedule();
})();

/* @ tagging: type @ in a reply to pick a teammate from a small list near the cursor.
   Tags are coloured inside the box while typing and again in the conversation. */
const Mention=(()=>{
const{esc}=App;
const handleOf=p=>{const l=String(p.email||'').split('@')[0].toLowerCase().replace(/[^\p{L}\p{N}_.-]/gu,'');return l||String(p.full_name||'user').toLowerCase().replace(/\s+/g,'')};
const nameOf=p=>p.full_name||p.email||'Someone';
const rx=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const needles=p=>[...new Set(['@'+handleOf(p),p.full_name?'@'+p.full_name.trim():null].filter(Boolean))];
/* one pattern for a set of people: "@handle" or "@Full Name", not glued to other letters (so e-mail addresses are left alone) */
function pattern(people){const L=[];people.forEach(p=>needles(p).forEach(n=>L.push({n:esc(n),p})));if(!L.length)return null;L.sort((a,b)=>b.n.length-a.n.length);
  return{re:new RegExp('(^|[^\\p{L}\\p{N}_.])('+L.map(x=>rx(x.n)).join('|')+')(?![\\p{L}\\p{N}_])','giu'),by:new Map(L.map(x=>[x.n.toLowerCase(),x.p]).reverse())}}
const pat=pattern;
/* safe HTML for a message with the tagged names coloured */
function html(text,people){const P=people&&people.length?pat(people):null,s=esc(text).replace(/(^|\s)#([\p{L}\p{M}\p{N}_]+)/gu,(x,a,t)=>`${a}<span class="hs" data-h="#${t}">#${t}</span>`);if(!P)return s;
  return s.replace(P.re,(m,pre,tok)=>{const p=P.by.get(tok.toLowerCase());return p?`${pre}<span class="tg" style="--tc:${esc(p.color||'#888')}">${tok}</span>`:m})}
/* who is tagged in this text */
function find(text,people){const P=people.length?pat(people):null,out=new Set();if(!P)return[];
  esc(text).replace(P.re,(m,pre,tok)=>{const p=P.by.get(tok.toLowerCase());p&&out.add(p.id);return m});return[...out]}
const initials=n=>{const w=String(n||'?').trim().split(/\s+/);return((w[0]?.[0]||'?')+(w[1]?.[0]||'')).toUpperCase()};

const TAGS=new Set();let got=false;
const learn=t=>(String(t||'').match(/#[\p{L}\p{M}\p{N}_]+/gu)||[]).forEach(x=>TAGS.add(x.slice(1)));
async function loadTags(){if(got)return;got=true;try{JSON.parse(localStorage.getItem('rs.tags')||'[]').forEach(t=>TAGS.add(t))}catch{}
  const{data}=await App.sb.from('messages').select('body_text').like('body_text','%#%').limit(300);(data||[]).forEach(r=>learn(r.body_text))}
document.addEventListener('click',e=>{const t=e.target.closest('.hs'),q=document.querySelector('.hq');if(t&&q){q.value=t.dataset.h;q.dispatchEvent(new Event('input'))}});
/* ta = the textarea, mir = the layer behind it that paints the coloured text, o.team() = people who can be tagged */
function attach(ta,mir,o){
  let dd=null,list=[],ix=0,start=-1;const ruler=document.createElement('div');ruler.className='mir ruler';ruler.setAttribute('aria-hidden','true');mir.after(ruler);
  const bidi=App.bidi(ta,mir,ruler);
  const team=()=>o.team().filter(p=>p.id!==App.me.id);
  const fit=()=>{ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight+2,170)+'px';mir.scrollTop=ta.scrollTop};
  const sync=()=>{mir.innerHTML=html(ta.value,team())+'\n';mir.scrollTop=ta.scrollTop};
  const close=()=>{if(dd){dd.hidden=true}start=-1};
  function place(car){ruler.innerHTML=esc(ta.value.slice(0,car))+'<span class="car">\u200b</span>';ruler.scrollTop=ta.scrollTop;
    const r=ruler.querySelector('.car').getBoundingClientRect(),w=Math.min(300,innerWidth-16),h=dd.offsetHeight||190,
      vv=window.visualViewport,vt=vv?vv.offsetTop:0,vb=vv?vt+vv.height:innerHeight;   /* the keyboard is not part of the visible area */
    dd.style.width=w+'px';dd.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left))+'px';
    const below=vb-r.bottom>h+16;dd.style.top=(below?r.bottom+6:Math.max(vt+8,r.top-h-6))+'px';dd.classList.toggle('up',!below)}
  function draw(){dd.innerHTML=list.map((p,i)=>p.tag?`<button type="button" class="mi ${i===ix?'on':''}" data-i="${i}"><b>#${esc(p.tag)}</b></button>`:`<button type="button" class="mi ${i===ix?'on':''}" data-i="${i}"><i class="av2" style="background:${esc(p.color||'#888')}">${esc(initials(nameOf(p)))}</i><span><b>${esc(nameOf(p))}</b><small>@${esc(handleOf(p))} · ${esc(p.role||'')}</small></span></button>`).join('');
    dd.querySelectorAll('.mi').forEach(b=>{b.onpointerdown=e=>{e.preventDefault();pick(list[+b.dataset.i])};b.onmousedown=e=>e.preventDefault();b.onmouseenter=()=>{ix=+b.dataset.i;dd.querySelectorAll('.mi').forEach((x,i)=>x.classList.toggle('on',i===ix))}})}
  function update(){if(!ta.isConnected)return destroy();
    const car=ta.selectionStart,m=/(?:^|[\s(])([@#])([\p{L}\p{M}\p{N}_.-]*)$/u.exec(ta.value.slice(0,car));if(!m||document.activeElement!==ta)return close();
    const q=m[2].toLowerCase();start=car-m[2].length-1;
    list=m[1]==='#'?[...TAGS].filter(t=>t.toLowerCase().startsWith(q)&&t.toLowerCase()!==q).slice(0,6).map(t=>({tag:t})):team().filter(p=>!q||nameOf(p).toLowerCase().includes(q)||handleOf(p).includes(q)).sort((a,b)=>(handleOf(b).startsWith(q)||nameOf(b).toLowerCase().startsWith(q))-(handleOf(a).startsWith(q)||nameOf(a).toLowerCase().startsWith(q))).slice(0,6);
    if(!list.length)return close();
    if(!dd){dd=document.createElement('div');dd.className='mn';document.body.append(dd)}
    ix=Math.min(ix,list.length-1);dd.hidden=false;draw();place(car)}
  function pick(p){if(!p||start<0)return;const car=ta.selectionStart,ins=(p.tag?'#'+p.tag:'@'+handleOf(p))+' ';
    ta.value=ta.value.slice(0,start)+ins+ta.value.slice(car);const c=start+ins.length;ta.setSelectionRange(c,c);close();sync();fit();ta.focus()}
  ta.addEventListener('input',()=>{sync();fit();update()});
  ta.addEventListener('keyup',e=>{if(!/^(Arrow(Up|Down)|Enter|Tab|Escape)$/.test(e.key))update()});
  ta.addEventListener('click',update);ta.addEventListener('blur',()=>setTimeout(close,120));
  ta.addEventListener('scroll',()=>{mir.scrollTop=ta.scrollTop});
  ta.addEventListener('keydown',e=>{if(!dd||dd.hidden)return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();ix=(ix+(e.key==='ArrowDown'?1:-1)+list.length)%list.length;draw()}
    else if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();e.stopPropagation();pick(list[ix])}
    else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}});
  function destroy(){close();dd&&dd.remove();dd=null;ruler.remove()}
  sync();fit();loadTags();
  return{sync,fit,destroy,mentions:()=>find(ta.value,team()),
    clear(){learn(ta.value);try{localStorage.setItem('rs.tags',JSON.stringify([...TAGS].slice(-200)))}catch{}ta.value='';bidi();sync();fit();close()},
    openAt(){const c=ta.selectionStart??ta.value.length,pre=ta.value.slice(0,c);ta.value=pre+(pre&&!/\s$/.test(pre)?' ':'')+'@'+ta.value.slice(c);const n=pre.length+(pre&&!/\s$/.test(pre)?1:0)+1;ta.focus();ta.setSelectionRange(n,n);sync();fit();update()}};
}
return{attach,html,find,handleOf,nameOf,initials};
})();

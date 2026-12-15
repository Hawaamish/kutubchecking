/* Search every note and reply (admin and reviewers). Arabic is matched without vowel marks, and أ إ آ ا / ى ي / ة ه count as the same letter.
   Choosing a result opens the page at that note; closing the page brings you back to the same results. */
const Search=(()=>{
const{sb,esc,toast,icon}=App,STEP=40;
const S={q:'',status:'all',who:'',batch:'',data:null,at:0};
const SKIP=/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/,SAME={'أ':'ا','إ':'ا','آ':'ا','ٱ':'ا','ى':'ي','ة':'ه'};
/* folded text, plus where each folded character came from in the original */
function fold(s){let n='';const at=[];for(let i=0;i<s.length;i++){const c=s[i];if(SKIP.test(c))continue;n+=SAME[c]||c.toLowerCase()[0];at.push(i)}return{n,at}}
const norm=s=>fold(String(s||'')).n;
/* escaped HTML of a short piece of the text around the first match, with every match marked */
function mark(text,terms){
  const{n,at}=fold(text),hit=[];
  terms.forEach(t=>{for(let i=n.indexOf(t);t&&i>=0;i=n.indexOf(t,i+t.length)){let end=at[i+t.length-1]+1;while(end<text.length&&SKIP.test(text[end]))end++;hit.push([at[i],end])}});
  hit.sort((a,b)=>a[0]-b[0]);
  const from=hit.length&&hit[0][0]>70?text.lastIndexOf(' ',hit[0][0]-40)+1:0,to=Math.min(text.length,from+220);
  let out=from?'… ':'',p=from;
  hit.forEach(([a,b])=>{if(b<=p||a>=to)return;a=Math.max(a,p);out+=esc(text.slice(p,a))+'<mark>'+esc(text.slice(a,b))+'</mark>';p=b});
  return out+esc(text.slice(p,Math.max(p,to)))+(Math.max(p,to)<text.length?' …':'');
}
async function all(table,cols,live){const page=f=>{let q=sb.from(table).select(cols,f?{}:{count:'exact'}).order('id');if(live)q=q.is('deleted_at',null);return q.range(f,f+999)};
  const first=await page(0);if(first.error)throw first.error;
  const out=first.data||[],n=first.count||0;if(out.length<1000||n<=1000)return out;
  const rest=await Promise.all(Array.from({length:Math.ceil(n/1000)-1},(_,i)=>page((i+1)*1000)));
  rest.forEach(r=>{if(r.error)throw r.error;out.push(...r.data)});return out}
async function load(){
  const[co,ms,pg,bt,pf]=await Promise.all([all('callouts','id,page_id,author_id,number,status,body_text',1),all('messages','id,callout_id,author_id,body_text',1),
    all('pages','id,page_number,batch_id'),all('batches','id,name,revision,archived'),all('profiles','id,full_name,email,color')]);
  const P=new Map(pg.map(x=>[x.id,x])),B=new Map(bt.map(x=>[x.id,x])),U=new Map(pf.map(x=>[x.id,x])),R=new Map();
  ms.forEach(m=>{(R.get(m.callout_id)||R.set(m.callout_id,[]).get(m.callout_id)).push(m)});
  const nm=a=>U.get(a)?.full_name||U.get(a)?.email||'Someone',admin=App.me.role==='admin';
  S.data=co.map(c=>{const p=P.get(c.page_id),b=p&&B.get(p.batch_id);if(!b||(b.archived&&!admin))return null;
    const replies=(R.get(c.id)||[]).map(m=>({who:nm(m.author_id),text:m.body_text||''}));
    return{id:c.id,page:c.page_id,number:c.number,status:c.status,text:c.body_text||'',author:c.author_id,who:nm(c.author_id),color:U.get(c.author_id)?.color||'#888',
      pageNo:p.page_number,batch:b.id,book:b.name+(b.revision>1?` · v${b.revision}`:''),replies,
      hay:norm([c.body_text,nm(c.author_id),b.name,...replies.map(r=>r.who+' '+r.text)].join('\n'))}}).filter(Boolean)
    .sort((a,b)=>a.book.localeCompare(b.book)||a.pageNo-b.pageNo||a.number-b.number);
  S.at=Date.now();
}
function find(){
  const q=norm(S.q).trim(),pm=/^(?:page|pg|p|صفحه)?\s*#?\s*(\d+)$/.exec(q),terms=q.split(/\s+/).filter(Boolean);
  const list=S.data.filter(x=>(S.status==='all'||(S.status==='resolved')===(x.status==='resolved'))&&(!S.who||x.author===S.who)&&(!S.batch||x.batch===S.batch)
    &&(!q||(pm&&x.pageNo===+pm[1])||terms.every(t=>x.hay.includes(t))));
  if(pm)list.sort((a,b)=>(b.pageNo===+pm[1])-(a.pageNo===+pm[1]));
  return{list,terms};
}
const recent=()=>{try{return JSON.parse(localStorage.getItem('rs.search.'+App.me.id))||[]}catch{return[]}};
const keep=q=>{q=q.trim();if(q.length<2)return;try{localStorage.setItem('rs.search.'+App.me.id,JSON.stringify([q,...recent().filter(x=>x!==q)].slice(0,6)))}catch{}};

async function mount(el){
  el.innerHTML=`<div class="srch"><div class="sbox glass">${icon('search',22)}<input type="search" dir="auto" autocomplete="off" placeholder="Search notes, replies, names or a page number" aria-label="Search notes"><button type="button" class="sclr" aria-label="Clear search" hidden>${icon('x',16)}</button></div>
    <div class="sfil"><div class="seg" role="group" aria-label="Status">${[['all','All'],['open','Open'],['resolved','Resolved']].map(([k,l])=>`<button type="button" data-s="${k}">${l}</button>`).join('')}</div>
    <select data-f="batch" aria-label="Project"></select><select data-f="who" aria-label="Person"></select><span class="scount muted small" aria-live="polite"></span></div>
    <div class="sres"><div class="empty">Loading notes…</div></div></div>`;
  const q=s=>el.querySelector(s),inp=q('input'),res=q('.sres');let shown=STEP,on=-1,tm=0;
  inp.value=S.q;
  try{if(!S.data||Date.now()-S.at>300000)await load()}catch(e){res.innerHTML=`<div class="glass card empty">Search could not load: ${esc(e.message)}</div>`;return}
  const opts=(key,label,pairs)=>{const s=q(`[data-f=${key}]`),m=new Map(pairs);if(S[key]&&!m.has(S[key]))S[key]='';
    s.innerHTML=`<option value="">${label}</option>`+[...m].sort((a,b)=>a[1].localeCompare(b[1])).map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join('');s.value=S[key];s.onchange=()=>{S[key]=s.value;draw()}};
  opts('batch','All projects',S.data.map(x=>[x.batch,x.book]));opts('who','Everyone',S.data.map(x=>[x.author,x.who]));
  const open=x=>{keep(S.q);Review.open(x.page,{cid:x.id}).catch(e=>toast(e.message,1))};
  let cur=[];
  function draw(more){
    if(!more){shown=STEP;on=-1}
    q('.sclr').hidden=!S.q;el.querySelectorAll('[data-s]').forEach(b=>b.classList.toggle('on',b.dataset.s===S.status));
    const idle=!S.q.trim()&&S.status==='all'&&!S.who&&!S.batch;
    if(idle){const r=recent();cur=[];q('.scount').textContent=`${S.data.length} note${S.data.length===1?'':'s'}`;
      res.innerHTML=`<div class="sidle">${icon('search',40)}<b>Type to search</b><span class="small">Select a result to open the page at that note.</span>${r.length?`<div class="srec">${r.map(x=>`<button type="button" class="fb" dir="auto">${esc(x)}</button>`).join('')}</div>`:''}</div>`;
      res.querySelectorAll('.srec button').forEach(b=>b.onclick=()=>{inp.value=S.q=b.textContent;draw();inp.focus()});return}
    const{list,terms}=find();cur=list.slice(0,shown);
    q('.scount').textContent=`${list.length} result${list.length===1?'':'s'}`;
    res.innerHTML=cur.length?`<div class="sgrid ${more?'still':''}">${cur.map((x,i)=>{const r=terms.length&&!terms.every(t=>norm(x.text).includes(t))&&x.replies.find(r=>terms.some(t=>norm(r.text+' '+r.who).includes(t)));
      return`<button type="button" class="glass scard" data-i="${i}" style="--c:${esc(x.color)};--i:${Math.min(i,8)}"><span class="stop"><b>Page ${x.pageNo}</b><span class="muted small">note ${x.number??''}</span><span class="chip ${x.status==='resolved'?'st-resolved':''}">${esc(Thread.stText[x.status]||x.status)}</span></span>
        <span class="stxt" dir="auto">${x.text?mark(x.text,terms):'(empty note)'}</span>${r?`<span class="srep" dir="auto"><b>${esc(r.who)}:</b> ${mark(r.text,terms)}</span>`:''}
        <span class="sfoot"><i class="dot" style="background:${esc(x.color)}"></i><span>${esc(x.who)}</span><span class="muted">${esc(x.book)}</span>${x.replies.length?`<span class="muted">${x.replies.length} repl${x.replies.length===1?'y':'ies'}</span>`:''}<span class="sgo">Open page ${icon('next',14)}</span></span></button>`}).join('')}</div>${list.length>shown?'<button type="button" class="btn smore">Show more</button>':''}`
      :'<div class="sidle"><b>No matching notes</b><span class="small">Try fewer words, or set the filters back to All.</span></div>';
    res.querySelectorAll('.scard').forEach(b=>b.onclick=()=>open(cur[+b.dataset.i]));
    const m=q('.smore');m&&(m.onclick=()=>{shown+=STEP;draw(true)});
  }
  inp.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>{S.q=inp.value;draw()},140)};
  q('.sclr').onclick=()=>{inp.value=S.q='';draw();inp.focus()};
  el.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{S.status=b.dataset.s;draw()});
  inp.onkeydown=e=>{
    if(e.key==='Escape'){inp.value=S.q='';draw();return}
    if(e.key==='Enter'){e.preventDefault();clearTimeout(tm);if(S.q!==inp.value){S.q=inp.value;draw()}if(cur.length)open(cur[Math.max(0,on)]);return}
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;e.preventDefault();
    on=Math.max(0,Math.min(cur.length-1,on+(e.key==='ArrowDown'?1:-1)));
    res.querySelectorAll('.scard').forEach((b,i)=>b.classList.toggle('on',i===on));res.querySelector('.scard.on')?.scrollIntoView({block:'nearest'})};
  draw();
  if(matchMedia('(pointer:fine)').matches)setTimeout(()=>inp.focus(),250);
}
return{mount,set:q=>{S.q=q}};
})();

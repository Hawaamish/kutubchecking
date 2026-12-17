/* Thread: the conversation under one callout (replies, @tags, assign, resolve). Used on the page, in the enlarged pop-up and in the Threads inbox.
   The reply box is built once and never redrawn, so a draft survives live updates. */
const Thread=(()=>{
const{sb,esc,toast,ago}=App,uid=()=>crypto.randomUUID();
const stText={open:'open',in_discussion:'discussing',resolved:'resolved'};
const isImg=f=>String(f.m||'').startsWith('image/'),isAud=f=>String(f.m||'').startsWith('audio/');
const SC=new Map();
const signed=(p,t,fresh)=>{const k=p+'|'+t,h=SC.get(k);if(fresh)SC.delete(k);else if(h&&h.exp>Date.now())return h.pr;
  const pr=(async()=>{const{data,error}=await sb.storage.from('attachments').createSignedUrl(p,t);if(error)throw error;return data.signedUrl})();
  SC.set(k,{exp:Date.now()+t*800,pr});pr.catch(()=>SC.delete(k));return pr};
const tick=(s=20)=>`<span class="rtk-i" title="Resolved">${App.icon('tick',s)}</span>`;
async function upload(pageId,f){let blob=f,mime=f.type,ext='pdf';
  if(f.type.startsWith('image/')){const b=await createImageBitmap(f),k=Math.min(1,1400/Math.max(b.width,b.height)),cv=document.createElement('canvas');cv.width=Math.round(b.width*k);cv.height=Math.round(b.height*k);cv.getContext('2d').drawImage(b,0,0,cv.width,cv.height);b.close&&b.close();blob=await new Promise(r=>cv.toBlob(r,'image/webp',.78));mime='image/webp';ext='webp'}
  else if(f.type.startsWith('audio/')){mime=f.type.split(';')[0];ext=Voice.ext(mime);if(blob.size>Voice.MAX_BYTES)throw new Error('That voice note is too large')}
  else if(f.type!=='application/pdf')throw new Error('Only images, PDFs and voice notes can be attached');
  if(blob.size>5e6)throw new Error('That file is over 5 MB');
  const p=`${pageId}/${App.me.id}/${uid()}.${ext}`,{error}=await sb.storage.from('attachments').upload(p,blob,{contentType:mime,cacheControl:'31536000'});if(error)throw error;
  return{p,n:f.name||'Pasted image',m:mime,d:f.dur,size:blob.size,url:URL.createObjectURL(blob)}}
function chips(host,files,loc={},o={}){const sg=(files||[]).map(f=>f.p).join('|');if(host.dataset.sg===sg&&(sg===''||host.childElementCount))return;host.dataset.sg=sg;host.innerHTML='';
  (files||[]).forEach(f=>{
    if(isAud(f)){host.append(Voice.player(f,fresh=>(!fresh&&loc[f.p])?Promise.resolve(loc[f.p]):signed(f.p,3600,fresh)));return}
    if(isImg(f)){const i=new Image();i.className='th';i.alt=f.n||'';i.title=f.n||'';i.decoding='async';let tries=0;
      const set=async()=>{try{i.src=loc[f.p]||await R.imgUrl(f.p,'attachments')}catch{broken()}};
      const broken=()=>{if(!i.isConnected&&!host.contains(i))return;const b=document.createElement('button');b.type='button';b.className='chip att-bad';b.title='This picture could not be loaded. Tap to try again';b.textContent='⚠ '+(f.n||'Picture');
        b.onclick=ev=>{ev.stopPropagation();b.replaceWith(i);tries=0;delete loc[f.p];set()};i.replaceWith(b)};
      i.onerror=()=>{if(tries++<1){delete loc[f.p];signed(f.p,3600,true).then(u=>{i.src=u}).catch(broken)}else broken()};
      i.onload=()=>o.onload&&o.onload();i.onclick=ev=>{ev.stopPropagation();App.lightbox(i.currentSrc||i.src,f.n)};host.append(i);set()}
    else{const b=document.createElement('button');b.className='chip';b.type='button';b.textContent=f.n;b.onclick=async ev=>{ev.stopPropagation();const w=window.open('about:blank','_blank');
      try{const u=await signed(f.p,300);if(w)w.location.href=u;else window.location.href=u}catch(er){w&&w.close();toast('Could not open attachment: '+er.message,1)}};host.append(b)}})}
/* collapsed note: a few tiny pictures and the number of attachments, so nothing is hidden */
function strip(host,files,loc={},max=3){const L=files||[],sg=L.map(f=>f.p).join('|')+'#'+max;if(host.dataset.sg===sg&&(L.length===0||host.childElementCount))return;host.dataset.sg=sg;host.innerHTML='';host.hidden=!L.length;if(!L.length)return;
  L.filter(isImg).slice(0,max).forEach(f=>{const i=new Image();i.className='mt';i.alt='';i.title=f.n||'';let tries=0;
    const broken=()=>{if(!host.contains(i))return;const b=document.createElement('span');b.className='merr';b.textContent='!';b.title=`Could not load ${f.n||'image'}; enlarge the note to retry`;i.replaceWith(b)};
    const retry=()=>{if(tries++===0){delete loc[f.p];signed(f.p,3600,true).then(u=>{if(host.contains(i))i.src=u}).catch(broken)}else broken()};
    i.onerror=retry;host.append(i);
    (async()=>{try{i.src=loc[f.p]||await R.imgUrl(f.p,'attachments')}catch{broken()}})()});
  const c=document.createElement('span');c.className='mc';c.title=L.length+' attachment'+(L.length===1?'':'s');c.innerHTML=(L.some(isAud)?Voice.icon('mic',12):'')+App.icon('clip',12)+'<b>'+L.length+'</b>';host.append(c)}
async function load(c){const{data,error}=await sb.from('messages').select('id,author_id,body,body_text,mentions,created_at,edited_at,deleted_at').eq('callout_id',c.id).order('created_at');if(error)throw error;const got=data||[],have=new Set(got.map(m=>m.id));c.msgs=got.concat((c.msgs||[]).filter(m=>m.pending&&!have.has(m.id)))}
/* ctx = {pageId, team():[profiles], col(id), nm(id), who?(id), loc:{}, changed(c)} */
function mount(host,c,ctx){
  c.rf=c.rf||new Set();let pend=[],editing=null,ctl=null,seen=0;
  const me=App.me,col=ctx.col,nm=ctx.nm,person=id=>(ctx.who&&ctx.who(id))||ctx.team().find(p=>p.id===id);
  const changed=()=>{(c.rf||[]).forEach(f=>f());ctx.changed&&ctx.changed(c)};
  const refresh=async(note)=>{try{await load(c);changed()}catch(e){toast((note||'The thread')+' could not be refreshed: '+e.message,1)}};
  host.innerHTML=`<div class="tr-h"></div><div class="msgs"></div><div class="comp"><div class="ta-wrap"><div class="mir" dir="auto"></div><textarea dir="auto" rows="1" placeholder="Type a message"></textarea></div><div class="fl pf"></div>
    <div class="row"><button type="button" class="btn tgb" title="Tag a teammate" aria-label="Tag a teammate">@</button><button type="button" class="btn at3">Attach</button><input type="file" hidden accept="image/*,application/pdf"><span class="sp"></span><span class="muted small hint">Ctrl+Enter to send</span><button type="button" class="btn mic" title="Record a voice note" aria-label="Record a voice note">Voice</button><button class="btn primary send">Send</button></div></div>`;
  const q=s=>host.querySelector(s),ta=q('textarea');
  ctl=Mention.attach(ta,q('.mir'),{team:ctx.team});
  /* an unsent reply survives a refresh */
  const dk='rs.draft.'+me.id+'.'+c.id;try{ta.value=sessionStorage.getItem(dk)||''}catch{}
  if(ta.value)setTimeout(()=>ta.dispatchEvent(new Event('input')));
  /* like WhatsApp: empty box = mic, something typed or attached = send */
  function sync(){const has=!!(ta.value.trim()||pend.length);q('.send').hidden=!has&&Voice.ok;q('.mic').hidden=has||!Voice.ok}
  ta.addEventListener('input',sync);sync();
  ta.addEventListener('input',()=>{try{ta.value?sessionStorage.setItem(dk,ta.value):sessionStorage.removeItem(dk)}catch{}});
  /* header: status, assignee, resolve */
  let hsig='';
  const head=()=>{const team=ctx.team(),done=c.status==='resolved';host.classList.toggle('is-resolved',done);const sg=[c.status,c.assigned_to,team.map(p=>p.id+(p.full_name||p.email)).join('|')].join('~');if(sg===hsig)return;hsig=sg;q('.tr-h').innerHTML=`<span class="chip st-${esc(c.status)}">${done?tick(13)+' ':''}${esc(stText[c.status]||c.status)}</span><select class="asg" title="Assign"><option value="">Unassigned</option>${team.map(p=>`<option value="${p.id}" ${p.id===c.assigned_to?'selected':''}>${esc(p.full_name||p.email)}</option>`).join('')}</select><button class="btn rs">${done?'Reopen':'Resolve'}</button>`;
    q('.asg').onchange=async ev=>{const v=ev.target.value||null,{error}=await sb.from('callouts').update({assigned_to:v}).eq('id',c.id);if(error){ev.target.value=c.assigned_to||'';return toast(error.message,1)}c.assigned_to=v;toast(v?'Thread assigned':'Unassigned');changed()};
    q('.rs').onclick=async()=>{const to=c.status==='resolved'?((c.msgs||[]).length?'in_discussion':'open'):'resolved',{error}=await sb.from('callouts').update({status:to}).eq('id',c.id);if(error)return toast(error.message,1);c.status=to;changed()}};
  /* bring the newest message to just above the type box, in every scrolling layer around it (thread, pop-up, inbox pane) */
  let pinUntil=0;const calm=matchMedia('(prefers-reduced-motion:reduce)');
  const pin=smooth=>{for(let n=q('.msgs');n&&n!==document.body;n=n.parentElement){const o=getComputedStyle(n).overflowY;
    if((o==='auto'||o==='scroll')&&!(n.classList.contains('cbody')&&!smooth&&Date.now()>=pinUntil)){const glide=smooth&&!calm.matches;
      /* from far up, jump to within half a screen first so the glide is short */
      if(glide&&n.scrollHeight-n.scrollTop-n.clientHeight*1.5>0)n.scrollTo({top:n.scrollHeight-n.clientHeight*1.5,behavior:'instant'});
      n.scrollTo({top:n.scrollHeight,behavior:glide?'smooth':'instant'})}if(n.matches('.bub,.hdet,.hubd,.card2,.vw'))break}};
  q('.msgs').addEventListener('load',()=>{if(Date.now()<pinUntil)pin()},true);   /* pictures that finish loading must not push it away */
  /* small down arrow above the type box: shown while the latest message is out of sight, tap to go to it */
  const jd=document.createElement('button');jd.type='button';jd.className='jdn';jd.hidden=true;jd.title='Go to the latest message';jd.setAttribute('aria-label',jd.title);
  jd.innerHTML=App.icon('down',18);q('.comp').append(jd);
  jd.addEventListener('mousedown',e=>e.preventDefault());/* keeps the keyboard open */
  jd.onclick=e=>{e.stopPropagation();pinUntil=Date.now()+600;pin(true)};
  let jr=0;
  const jump=()=>{jr||(jr=requestAnimationFrame(()=>{jr=0;const L=q('.msgs'),all=L.querySelectorAll(':scope>.msg'),last=all[all.length-1];
    jd.hidden=!last||!last.offsetParent||last.getBoundingClientRect().bottom<=Math.min(L.getBoundingClientRect().bottom,q('.comp').getBoundingClientRect().top)+24}))};
  const onMove=()=>{if(!host.isConnected){document.removeEventListener('scroll',onMove,true);removeEventListener('resize',onMove);return}jump()};
  document.addEventListener('scroll',onMove,true);addEventListener('resize',onMove);
  const jro=new ResizeObserver(onMove);jro.observe(host);jro.observe(q('.msgs'));
  /* messages */
  const nodes=new Map(),rsvHtml=`<div class="rsv">${tick(16)}<span>Resolved. This thread is no longer in discussion.</span></div>`;
  const sigOf=m=>m.deleted_at?'x':[m.body_text,m.edited_at||'',ago(m.created_at),(m.mentions||[]).map(i=>person(i)?.color||'').join(','),(m.body?.files||[]).map(f=>f.p).join(','),editing===m.id?'E':'',col(m.author_id),nm(m.author_id)].join('\u0001');
  const build=m=>{const w=document.createElement('div');
    w.innerHTML=m.deleted_at?`<div class="msg gone">Message removed</div>`:`<div class="msg ${m.author_id===me.id?'mine':''}" style="--c:${esc(col(m.author_id))}"><div class="mh"><b>${esc(nm(m.author_id))}</b><span>${ago(m.created_at)}${m.edited_at?' · edited':''}</span>${m.author_id===me.id?`<button class="ib" data-e>Edit</button><button class="ib" data-d>Delete</button>`:''}</div>
      ${editing===m.id?`<textarea class="ed" dir="auto">${esc(m.body_text)}</textarea><div class="row"><button class="btn primary" data-s>Save</button><button class="btn" data-c>Cancel</button></div>`:`<div class="mt" dir="auto">${Mention.html(m.body_text,(m.mentions||[]).map(person).filter(Boolean))}</div><div class="fl"></div>`}</div>`;
    const el=w.firstElementChild;if(m.deleted_at)return el;
    const fl=el.querySelector('.fl');fl&&chips(fl,m.body?.files,ctx.loc);
    const ed=el.querySelector('.ed');if(ed){App.bidi(ed);requestAnimationFrame(()=>{try{ed.focus({preventScroll:true});ed.setSelectionRange(ed.value.length,ed.value.length)}catch{}})}
    const on=(s,fn)=>{const b=el.querySelector(s);if(b)b.onclick=fn};
    on('[data-e]',()=>{editing=m.id;msgs()});on('[data-c]',()=>{editing=null;msgs()});
    on('[data-s]',async()=>{const v=ed.value.trim(),old=(c.msgs||[]).find(x=>x.id===m.id)||m,
      {error}=await sb.from('messages').update({body:{text:v,files:old.body?.files||[]},body_text:v,mentions:Mention.find(v,ctx.team())}).eq('id',old.id);if(error)return toast(error.message,1);editing=null;await refresh('Message saved, but the thread')});
    on('[data-d]',async()=>{const{error}=await sb.from('messages').update({deleted_at:new Date().toISOString()}).eq('id',m.id);if(error)return toast(error.message,1);await refresh('Message deleted, but the thread')});
    return el};
  const msgs=()=>{const M=c.msgs||[],L=q('.msgs'),near=L.scrollHeight-L.scrollTop-L.clientHeight<90,done=c.status==='resolved';
    let rsv=L.querySelector(':scope>.rsv');
    if(done&&!rsv){const w=document.createElement('div');w.innerHTML=rsvHtml;rsv=w.firstElementChild;L.prepend(rsv)}else if(!done&&rsv){rsv.remove();rsv=null}
    const keep=new Set();let prev=rsv;
    M.forEach(m=>{keep.add(m.id);const sg=sigOf(m);let n=nodes.get(m.id);
      /* never rebuild a message while its owner is editing it */
      if(!n||(n.sg!==sg&&!(editing===m.id&&n.el.querySelector('.ed')))){const el=build(m);if(n){el.style.animation='none';n.el.replaceWith(el)}n={el,sg};nodes.set(m.id,n)}
      n.el.classList.toggle('pending',!!m.pending);
      const at=prev?prev.nextElementSibling:L.firstElementChild;if(n.el!==at)L.insertBefore(n.el,at);prev=n.el});
    nodes.forEach((n,id)=>{if(!keep.has(id)){n.el.remove();nodes.delete(id)}});
    if(M.length!==seen){const first=!seen,mine=M.length&&M[M.length-1].author_id===me.id;seen=M.length;
      requestAnimationFrame(()=>{if(Date.now()<pinUntil||!(first||near||mine))return;if(M.length)pin();else L.scrollTop=L.scrollHeight})}};
  const draw=()=>{if(!host.isConnected){c.rf.delete(draw);ctl&&ctl.destroy();return}head();msgs();jump();setTimeout(jump,400)};
  /* reply box */
  const fi=q('input[type=file]'),pf=()=>{chips(q('.pf'),pend,ctx.loc);sync()};
  const add=async f=>{try{const u=await upload(ctx.pageId,f);pend.push(u);ctx.loc[u.p]=u.url;pf()}catch(er){toast(er.message,1)}};
  /* when the keyboard opens, keep the latest message in view above the composer */
  ta.addEventListener('focus',()=>setTimeout(()=>{const L=q('.msgs');if(L)L.scrollTop=L.scrollHeight},350));
  q('.tgb').onclick=()=>ctl.openAt();q('.at3').onclick=()=>fi.click();fi.onchange=()=>{fi.files[0]&&add(fi.files[0]);fi.value=''};
  ta.onpaste=ev=>{const f=[...ev.clipboardData.files].find(x=>x.type.startsWith('image/'));if(f){ev.preventDefault();add(f)}};
  /* the bubble appears the moment Send is tapped; saving happens behind it, in order */
  const post=async()=>{const t=ta.value.trim();if(!t&&!pend.length)return;
    const keep=document.activeElement===ta,files=pend,id=uid(),
      row={id,callout_id:c.id,author_id:me.id,body:{text:t,files:files.map(({p,n,m,d})=>({p,n,m,...(d?{d}:{})}))},body_text:t,mentions:ctl.mentions()};
    (c.msgs=c.msgs||[]).push({...row,created_at:new Date().toISOString(),pending:true});
    pend=[];pf();ctl.clear();sync();
    pinUntil=Date.now()+1500;(c.rf||[]).forEach(f=>f());
    nodes.get(id)?.el.classList.add('sent');requestAnimationFrame(()=>pin(true));
    if(keep)ta.focus({preventScroll:true});
    const job=(c.queue||Promise.resolve()).then(()=>sb.from('messages').insert(row));c.queue=job.catch(()=>{});
    let error;try{({error}=await job)}catch(e){error=e}
    if(error){c.msgs=c.msgs.filter(m=>m.id!==id);(c.rf||[]).forEach(f=>f());
      ta.value=[t,ta.value].filter(Boolean).join('\n');ta.dispatchEvent(new Event('input'));ta.dispatchEvent(new Event('keyup'));pend=files.concat(pend);pf();return toast('Not sent: '+error.message,1)}
    const m=c.msgs.find(x=>x.id===id);if(m)m.pending=false;
    if(!ta.value)try{sessionStorage.removeItem(dk)}catch{}
    if(files.length){const{error:ae}=await sb.from('attachments').insert(files.map(f=>({message_id:id,owner_id:me.id,storage_path:f.p,name:f.n,mime:f.m,size_bytes:f.size})));if(ae)toast('Reply sent, but attachment records could not be saved: '+ae.message,1)}
    if(c.status==='open')c.status='in_discussion';
    changed();await refresh('Reply sent, but the thread')};
  q('.send').onclick=post;
  /* tap the mic to start, tap send to post it, tap the bin to throw it away */
  let rec=false;
  q('.mic').onclick=async()=>{if(rec||pend.length)return;rec=true;let r=null;try{r=await Voice.record(q('.comp'))}finally{rec=false}if(!r)return;
    try{const u=await upload(ctx.pageId,r);ctx.loc[u.p]=u.url;pend=[u];pf()}catch(er){return toast(er.message,1)}
    await post()};
  ['.send','.tgb','.at3','.mic'].forEach(s=>q(s).addEventListener('mousedown',e=>e.preventDefault()));ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();post()}});
  c.rf.add(draw);draw();if(!c.msgs)load(c).then(changed).catch(e=>toast('Could not load replies: '+e.message,1));
}
return{mount,load,chips,strip,tick,upload,ago,stText};
})();
/* Thread: the conversation under one callout (replies, @tags, assign, resolve). Used on the page, in the enlarged pop-up and in the Threads inbox.
   The reply box is built once and never redrawn, so a draft survives live updates. */
const Thread=(()=>{
const{sb,esc,toast,ago}=App,uid=()=>crypto.randomUUID();
const stText={open:'open',in_discussion:'discussing',resolved:'resolved'};
const isImg=f=>String(f.m||'').startsWith('image/');
const signed=async(p,t)=>{const{data,error}=await sb.storage.from('attachments').createSignedUrl(p,t);if(error)throw error;return data.signedUrl};
const tick=(s=20)=>`<span class="rtk-i" title="Resolved">${App.icon('tick',s)}</span>`;
async function upload(pageId,f){let blob=f,mime=f.type,ext='pdf';
  if(f.type.startsWith('image/')){const b=await createImageBitmap(f),k=Math.min(1,1600/Math.max(b.width,b.height)),cv=document.createElement('canvas');cv.width=b.width*k;cv.height=b.height*k;cv.getContext('2d').drawImage(b,0,0,cv.width,cv.height);b.close&&b.close();blob=await new Promise(r=>cv.toBlob(r,'image/webp',.82));mime='image/webp';ext='webp'}
  else if(f.type!=='application/pdf')throw new Error('Only images and PDFs can be attached');
  if(blob.size>10e6)throw new Error('That file is over 10 MB');
  const p=`${pageId}/${App.me.id}/${uid()}.${ext}`,{error}=await sb.storage.from('attachments').upload(p,blob,{contentType:mime});if(error)throw error;
  return{p,n:f.name||'Pasted image',m:mime,size:blob.size,url:URL.createObjectURL(blob)}}
function chips(host,files,loc={},o={}){host.innerHTML='';
  (files||[]).forEach(f=>{
    if(isImg(f)){const i=new Image();i.className='th';i.alt=f.n||'';i.title=f.n||'';i.decoding='async';let tries=0;
      const set=async()=>{try{i.src=loc[f.p]||await signed(f.p,3600)}catch{broken()}};
      const broken=()=>{if(!i.isConnected&&!host.contains(i))return;const b=document.createElement('button');b.type='button';b.className='chip att-bad';b.title='This picture could not be loaded. Tap to try again';b.textContent='⚠ '+(f.n||'Picture');
        b.onclick=ev=>{ev.stopPropagation();b.replaceWith(i);tries=0;delete loc[f.p];set()};i.replaceWith(b)};
      i.onerror=()=>{if(tries++<1){delete loc[f.p];signed(f.p,3600).then(u=>{i.src=u}).catch(broken)}else broken()};
      i.onload=()=>o.onload&&o.onload();i.onclick=ev=>{ev.stopPropagation();App.lightbox(i.currentSrc||i.src,f.n)};host.append(i);set()}
    else{const b=document.createElement('button');b.className='chip';b.type='button';b.textContent=f.n;b.onclick=async ev=>{ev.stopPropagation();const w=window.open('about:blank','_blank');
      try{const u=await signed(f.p,300);if(w)w.location.href=u;else window.location.href=u}catch(er){w&&w.close();toast('Could not open attachment: '+er.message,1)}};host.append(b)}})}
/* collapsed note: a few tiny pictures and the number of attachments, so nothing is hidden */
function strip(host,files,loc={},max=3){host.innerHTML='';const L=files||[];host.hidden=!L.length;if(!L.length)return;
  L.filter(isImg).slice(0,max).forEach(f=>{const i=new Image();i.className='mt';i.alt='';i.title=f.n||'';let tries=0;
    const broken=()=>{if(!host.contains(i))return;const b=document.createElement('span');b.className='merr';b.textContent='!';b.title=`Could not load ${f.n||'image'}; enlarge the note to retry`;i.replaceWith(b)};
    const retry=()=>{if(tries++===0){delete loc[f.p];signed(f.p,3600).then(u=>{if(host.contains(i))i.src=u}).catch(broken)}else broken()};
    i.onerror=retry;host.append(i);
    (async()=>{try{i.src=loc[f.p]||await signed(f.p,3600)}catch{broken()}})()});
  const c=document.createElement('span');c.className='mc';c.title=L.length+' attachment'+(L.length===1?'':'s');c.innerHTML=App.icon('clip',12)+'<b>'+L.length+'</b>';host.append(c)}
async function load(c){const{data,error}=await sb.from('messages').select('id,author_id,body,body_text,mentions,created_at,edited_at,deleted_at').eq('callout_id',c.id).order('created_at');if(error)throw error;c.msgs=data||[]}
/* ctx = {pageId, team():[profiles], col(id), nm(id), who?(id), loc:{}, changed(c)} */
function mount(host,c,ctx){
  c.rf=c.rf||new Set();let pend=[],editing=null,ctl=null,seen=0;
  const me=App.me,col=ctx.col,nm=ctx.nm,person=id=>(ctx.who&&ctx.who(id))||ctx.team().find(p=>p.id===id);
  const changed=()=>{(c.rf||[]).forEach(f=>f());ctx.changed&&ctx.changed(c)};
  const refresh=async(note)=>{try{await load(c);changed()}catch(e){toast((note||'The thread')+' could not be refreshed: '+e.message,1)}};
  host.innerHTML=`<div class="tr-h"></div><div class="msgs"></div><div class="comp"><div class="ta-wrap"><div class="mir" dir="auto"></div><textarea dir="auto" rows="1" placeholder="Type a message"></textarea></div><div class="fl pf"></div>
    <div class="row"><button type="button" class="btn tgb" title="Tag a teammate" aria-label="Tag a teammate">@</button><button type="button" class="btn at3">Attach</button><input type="file" hidden accept="image/*,application/pdf"><span class="sp"></span><span class="muted small hint">Ctrl+Enter to send</span><button class="btn primary send">Send</button></div></div>`;
  const q=s=>host.querySelector(s),ta=q('textarea');
  ctl=Mention.attach(ta,q('.mir'),{team:ctx.team});
  /* header: status, assignee, resolve */
  const head=()=>{const team=ctx.team(),done=c.status==='resolved';host.classList.toggle('is-resolved',done);q('.tr-h').innerHTML=`<span class="chip st-${esc(c.status)}">${done?tick(13)+' ':''}${esc(stText[c.status]||c.status)}</span><select class="asg" title="Assign"><option value="">Unassigned</option>${team.map(p=>`<option value="${p.id}" ${p.id===c.assigned_to?'selected':''}>${esc(p.full_name||p.email)}</option>`).join('')}</select><button class="btn rs">${done?'Reopen':'Resolve'}</button>`;
    q('.asg').onchange=async ev=>{const v=ev.target.value||null,{error}=await sb.from('callouts').update({assigned_to:v}).eq('id',c.id);if(error){ev.target.value=c.assigned_to||'';return toast(error.message,1)}c.assigned_to=v;toast(v?'Thread assigned':'Unassigned');changed()};
    q('.rs').onclick=async()=>{const to=c.status==='resolved'?((c.msgs||[]).length?'in_discussion':'open'):'resolved',{error}=await sb.from('callouts').update({status:to}).eq('id',c.id);if(error)return toast(error.message,1);c.status=to;changed()}};
  /* messages */
  const msgs=()=>{const M=c.msgs||[];q('.msgs').innerHTML=(c.status==='resolved'?`<div class="rsv">${tick(16)}<span>Resolved. This thread is no longer in discussion.</span></div>`:'')+M.map(m=>m.deleted_at?`<div class="msg gone">Message removed</div>`:`<div class="msg ${m.author_id===me.id?'mine':''}" style="--c:${esc(col(m.author_id))}"><div class="mh"><b>${esc(nm(m.author_id))}</b><span>${ago(m.created_at)}${m.edited_at?' · edited':''}</span>${m.author_id===me.id?`<button class="ib" data-e="${m.id}">Edit</button><button class="ib" data-d="${m.id}">Delete</button>`:''}</div>
      ${editing===m.id?`<textarea class="ed" dir="auto">${esc(m.body_text)}</textarea><div class="row"><button class="btn primary" data-s="${m.id}">Save</button><button class="btn" data-c>Cancel</button></div>`:`<div class="mt" dir="auto">${Mention.html(m.body_text,(m.mentions||[]).map(person).filter(Boolean))}</div><div class="fl" data-f="${m.id}"></div>`}</div>`).join('');
    M.forEach(m=>{const f=host.querySelector(`[data-f="${m.id}"]`);f&&chips(f,m.body?.files,ctx.loc)});
    const ed=host.querySelector('.ed');ed&&App.bidi(ed);
    if(M.length!==seen){seen=M.length;requestAnimationFrame(()=>{const L=q('.msgs'),b=host.closest('.bb');L.scrollTop=L.scrollHeight;if(b&&M.length)b.scrollTop=b.scrollHeight})}
    host.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{editing=b.dataset.e;msgs()});host.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{editing=null;msgs()});
    host.querySelectorAll('[data-s]').forEach(b=>b.onclick=async()=>{const t=host.querySelector('.ed').value.trim(),old=c.msgs.find(m=>m.id===b.dataset.s),
      {error}=await sb.from('messages').update({body:{text:t,files:old.body?.files||[]},body_text:t,mentions:Mention.find(t,ctx.team())}).eq('id',old.id);if(error)return toast(error.message,1);editing=null;await refresh('Message saved, but the thread')});
    host.querySelectorAll('[data-d]').forEach(b=>b.onclick=async()=>{const{error}=await sb.from('messages').update({deleted_at:new Date().toISOString()}).eq('id',b.dataset.d);if(error)return toast(error.message,1);await refresh('Message deleted, but the thread')})};
  const draw=()=>{if(!host.isConnected){c.rf.delete(draw);ctl&&ctl.destroy();return}head();msgs()};
  /* reply box */
  const fi=q('input[type=file]'),pf=()=>chips(q('.pf'),pend,ctx.loc);
  const add=async f=>{try{const u=await upload(ctx.pageId,f);pend.push(u);ctx.loc[u.p]=u.url;pf()}catch(er){toast(er.message,1)}};
  /* when the keyboard opens, keep the latest message in view above the composer */
  ta.addEventListener('focus',()=>setTimeout(()=>{const L=q('.msgs');if(L)L.scrollTop=L.scrollHeight},350));
  q('.tgb').onclick=()=>ctl.openAt();q('.at3').onclick=()=>fi.click();fi.onchange=()=>{fi.files[0]&&add(fi.files[0]);fi.value=''};
  ta.onpaste=ev=>{const f=[...ev.clipboardData.files].find(x=>x.type.startsWith('image/'));if(f){ev.preventDefault();add(f)}};
  const send=async()=>{const t=ta.value.trim();if(!t&&!pend.length)return;const sb2=q('.send');sb2.disabled=true;
    const row={callout_id:c.id,author_id:me.id,body:{text:t,files:pend.map(({p,n,m})=>({p,n,m}))},body_text:t,mentions:ctl.mentions()};
    const{data,error}=await sb.from('messages').insert(row).select('id').single();if(error){sb2.disabled=false;return toast(error.message,1)}
    if(pend.length){const{error:ae}=await sb.from('attachments').insert(pend.map(f=>({message_id:data.id,owner_id:me.id,storage_path:f.p,name:f.n,mime:f.m,size_bytes:f.size})));if(ae)toast('Reply sent, but attachment records could not be saved: '+ae.message,1)}
    pend=[];pf();ctl.clear();if(c.status==='open')c.status='in_discussion';sb2.disabled=false;await refresh('Reply sent, but the thread')};
  q('.send').onclick=send;ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();send()}});
  c.rf.add(draw);draw();if(!c.msgs)load(c).then(changed).catch(e=>toast('Could not load replies: '+e.message,1));
}
return{mount,load,chips,strip,tick,upload,ago,stText};
})();
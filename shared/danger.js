/* Dangerous admin actions: delete a page, delete an account, erase everything.
   Each one asks for the admin code, and the server checks it again before it deletes anything. */
const Danger=(()=>{
const{sb,esc,toast,rpc}=App;
const why=r=>r.reason==='locked'?'Too many wrong codes. Try again in 15 minutes.':r.reason==='no_code_set'?'You have not created an admin code yet. Create it in Settings → Your admin edit code.':`Wrong code.${r.attempts_left!=null?` ${r.attempts_left} tries left.`:''}`;
/* o = {title, body, action, phrase?}; call(code) returns {ok,...}. Resolves with the result, or null if cancelled. */
function guard(o,call){return new Promise(res=>{
  const m=App.modal(`<form class="list dng"><h2>${esc(o.title)}</h2>${o.body||''}
    ${o.phrase?`<label class="small muted">Type <b>${esc(o.phrase)}</b> to confirm<input id="dph" autocomplete="off" autocapitalize="characters"></label>`:''}
    <label class="small muted">Your admin code<input id="dco" type="password" required autocomplete="off" placeholder="Admin code"></label><div class="small warn derr" role="alert"></div>
    <div class="row"><button class="btn bad sp" id="dok">${esc(o.action||'Delete')}</button><button type="button" class="btn" data-x>Cancel</button></div></form>`);
  m.dataset.lock=1;const err=m.querySelector('.derr'),ok=m.querySelector('#dok');
  m.querySelector('[data-x]').onclick=()=>{m.close();res(null)};
  m.querySelector('form').onsubmit=async e=>{e.preventDefault();
    if(o.phrase&&m.querySelector('#dph').value.trim().toUpperCase()!==o.phrase.toUpperCase()){err.textContent=`Type ${o.phrase} exactly as shown.`;return}
    ok.disabled=true;err.textContent='';
    try{const r=await call(m.querySelector('#dco').value);if(r&&r.ok===false){err.textContent=why(r);ok.disabled=false;m.querySelector('#dco').select();return}m.close();res(r||{ok:true})}
    catch(er){err.textContent=er.message||String(er);ok.disabled=false}};
  setTimeout(()=>m.querySelector(o.phrase?'#dph':'#dco').focus(),60)})}
/* Picture files live in storage, outside the database; report listing or removal failures explicitly. */
async function listAll(bucket,prefix){const out=[];
  const walk=async p=>{for(let off=0;;off+=100){const{data,error}=await sb.storage.from(bucket).list(p,{limit:100,offset:off});if(error)throw error;if(!data)throw new Error(`Could not list files in ${bucket}/${p||''}`);
    if(!data.length)break;
    for(const o of data){const path=(p?p+'/':'')+o.name;if(o.id)out.push(path);else await walk(path)}if(data.length<100)break}};
  await walk(prefix);return out}
async function removeFiles(bucket,paths){let n=0;for(let i=0;i<paths.length;i+=100){const part=paths.slice(i,i+100),{data,error}=await sb.storage.from(bucket).remove(part);if(error)throw error;n+=(data||[]).length}return n}
/* empties a bucket and checks that nothing is left (a denied delete returns no error, only fewer removed files) */
async function emptyBucket(bucket){let n=0;
  for(let pass=0;pass<3;pass++){const L=await listAll(bucket,'');if(!L.length)return{n,left:0};const k=await removeFiles(bucket,L);n+=k;if(!k)break}
  return{n,left:(await listAll(bucket,'')).length}}
/* pictures cached on this device (not in Supabase) */
async function dropLocalCopies(){try{await Promise.all(['pages-v1','att-v1'].map(k=>caches.delete(k)))}catch{}try{sessionStorage.removeItem('rs.resume')}catch{}}
async function deletePage(id,number){
  const r=await guard({title:`Delete page ${number}?`,action:'Delete page',body:'<p>This removes the page, its image, every researcher\'s notes and marks on it, and all threads and replies. It cannot be undone.</p>'},code=>rpc('delete_page',{p_page:id,p_code:code}));
  if(!r)return false;
  const errors=[];for(const work of[
    async()=>removeFiles('pages',await listAll('pages',id)),
    async()=>removeFiles('attachments',await listAll('attachments',id))
  ])try{await work()}catch(e){errors.push(e.message||String(e))}
  toast(errors.length?`Page ${number} deleted, but stored files could not all be removed: ${errors.join('; ')}`:`Page ${number} deleted${errors.length?'':' and its files removed'}`,!!errors.length);return true}
async function deleteUser(u){
  let files=[];
  const r=await guard({title:`Delete ${u.full_name||u.email}?`,action:'Delete account',body:`<p>This removes the sign-in of <b>${esc(u.email)}</b> and everything they wrote: notes, marks, replies, attached files and assignments. It cannot be undone.</p><p class="muted small">To only stop them signing in, use Pause instead. That keeps their work.</p>`},async code=>{
    /* their attached files are found before the database rows that point at them disappear */
    const found=[];for(let f=0;;f+=1000){const{data,error}=await sb.from('attachments').select('storage_path').eq('owner_id',u.id).order('id').range(f,f+999);if(error)break;found.push(...(data||[]).map(x=>x.storage_path).filter(Boolean));if(!data||data.length<1000)break}
    files=found;return rpc('delete_user',{p_user:u.id,p_code:code})});
  if(!r)return false;
  let note='';if(files.length)try{await removeFiles('attachments',files)}catch(e){note=` Some of their attached files could not be removed: ${e.message||e}`}
  toast('Account deleted.'+note,!!note);return true}
async function wipeAll(){
  const r=await guard({title:'Erase all data and start new?',action:'Erase everything',phrase:'ERASE',body:'<p>This permanently deletes <b>every project, page image, attached file, note, thread, reply, assignment, due date, notification, feedback message and log</b>, in the database and in file storage. People (accounts), the admin code and settings are kept. There is no way back, so download a backup first.</p>'},code=>rpc('wipe_all_data',{p_code:code}));
  if(!r)return false;
  const m=App.modal('<div class="list"><h2>Removing files…</h2><p class="muted small" id="wp">Clearing stored page images and attachments.</p></div>');m.dataset.lock=1;
  let n=0,left=0;const errors=[];for(const b of['pages','attachments'])try{const k=await emptyBucket(b);n+=k.n;left+=k.left}catch(e){errors.push(`${b}: ${e.message||String(e)}`)}
  await dropLocalCopies();
  m.close();const warnings=[];
  if(r.skipped&&r.skipped.length)warnings.push(`database tables skipped: ${r.skipped.join('; ')}`);
  if(errors.length)warnings.push(`storage cleanup failed (${errors.join('; ')}); remove remaining files from Supabase Storage`);
  if(left)warnings.push(`${left} file${left===1?'':'s'} could not be deleted (storage delete permission is missing for admins); empty the "pages" and "attachments" buckets in Supabase Storage`);
  toast(warnings.length?`Reset finished with warnings: ${warnings.join(' | ')}. ${n} storage file${n===1?'':'s'} removed.`
    :`Everything erased. ${n} file${n===1?'':'s'} removed.`,!!warnings.length);return true}
App.danger={guard,deletePage,deleteUser,wipeAll,why};
return App.danger;
})();
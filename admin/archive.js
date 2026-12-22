/* Offline archive: everything online, saved as one ZIP that opens in a browser with no internet.
   index.html + assets/ (read-only viewer), projects/ (images, files, JSON), data/ (every table as JSON). */
const Archive=(()=>{
const{sb}=App;
const TABLES=['profiles','projects','batches','pages','researcher_assignments','researcher_assignment_history','reviewer_assignments','edit_requests','marks','callouts','messages','attachments','ink_layers','audit_log','feedback','admin_messages'];
const OPTIONAL=['researcher_assignment_history','feedback','admin_messages'];
const ORD={researcher_assignments:['page_id','researcher_id'],reviewer_assignments:['page_id','reviewer_id'],ink_layers:['page_id','author_id']};
async function tables(say){const out={};
  for(const t of TABLES){say('Reading '+t+'…');let rows=[],ord=ORD[t]||['id'];
    for(;;){let q=sb.from(t).select('*');ord.forEach(c=>q=q.order(c));const{data,error}=await q.range(rows.length,rows.length+999);
      if(error){if(ord.length&&error.code==='42703'){ord=[];rows=[];continue}
        if(OPTIONAL.includes(t)&&['42P01','PGRST205'].includes(error.code))break;throw new Error(t+': '+error.message)}
      if(!data.length)break;rows.push(...data)}
    out[t]=rows}
  return out}
/* ---- ZIP writer (no compression: pictures and audio are already compressed) ---- */
const CRC=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
const crc=b=>{let c=-1;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return(c^-1)>>>0};
const rec=(...f)=>{const b=new DataView(new ArrayBuffer(f.reduce((s,x)=>s+x[0],0)));let o=0;for(const[n,v]of f){n===2?b.setUint16(o,v,true):b.setUint32(o,v,true);o+=n}return b.buffer};
function zip(root){const parts=[],dir=[],d=new Date(),enc=new TextEncoder();let off=0;
  const tm=d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1,dt=(d.getFullYear()-1980)<<9|(d.getMonth()+1)<<5|d.getDate();
  return{async add(name,content){const blob=content instanceof Blob?content:new Blob([content]),n=enc.encode(root+'/'+name),c=crc(new Uint8Array(await blob.arrayBuffer())),s=blob.size;
      if(off+s>4e9||dir.length>65000)throw new Error('The archive is over the ZIP size limit (4 GB)');
      parts.push(rec([4,0x04034b50],[2,20],[2,0x800],[2,0],[2,tm],[2,dt],[4,c],[4,s],[4,s],[2,n.length],[2,0]),n,blob);
      dir.push([rec([4,0x02014b50],[2,20],[2,20],[2,0x800],[2,0],[2,tm],[2,dt],[4,c],[4,s],[4,s],[2,n.length],[2,0],[2,0],[2,0],[2,0],[4,0],[4,off]),n]);off+=30+n.length+s},
    done(){const cd=dir.flat(),size=cd.reduce((s,x)=>s+x.byteLength,0);
      return new Blob([...parts,...cd,rec([4,0x06054b50],[2,0],[2,0],[2,dir.length],[2,dir.length],[4,size],[4,off],[2,0])],{type:'application/zip'})}}}
/* ---- files ---- */
const safe=s=>String(s||'').replace(/[\\/:*?"<>|#%\u0000-\u001f]+/g,' ').trim().slice(0,50).replace(/[. ]+$/,'')||'untitled';
let spent=0;
async function fetchFile(bucket,path){
  /* a copy already on this device costs no data */
  try{const c=await caches.open(bucket==='pages'?'pages-v1':'att-v1'),r=await c.match('https://cache.local/'+bucket+'/'+path);if(r)return await r.blob()}catch{}
  let err;for(let i=0;i<3;i++){const{data,error}=await sb.storage.from(bucket).download(path);if(data){spent+=data.size;return data}err=error;await new Promise(r=>setTimeout(r,800*(i+1)))}
  throw err}
const get=async u=>{const r=await fetch(u,{cache:'no-cache'});if(!r.ok)throw new Error('Could not read '+u);return r};
const dataUrl=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)});
async function viewer(z){
  let css='';for(const f of['shared/app','researcher/researcher','shared/inbox','shared/features','shared/mobile','shared/ui','shared/phone','archive/view'])css+=await(await get(f+'.css')).text()+'\n';
  for(const m of new Set(css.match(/url\(['"]?fonts\/[^)'"]+['"]?\)/g)||[])){const f=m.match(/fonts\/[^)'"]+/)[0];css=css.split(m).join(`url(${await dataUrl(await(await get('shared/'+f)).blob())})`)}
  await z.add('assets/style.css',css);
  for(const f of['shared/geo.js','shared/stage.js','shared/bubble.js','shared/voice.js','shared/mention.js','archive/view.js'])await z.add('assets/'+f.split('/')[1],await(await get(f)).blob())}
const HTML=title=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="stylesheet" href="assets/style.css"></head><body><div id="app"></div>
<script>window.App={esc:s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),compact:()=>innerWidth<1000,icon:()=>'',toast:()=>{},overlay:(e,f)=>({close:f}),me:{id:null},bidi:()=>()=>{}};</script>
${['data','geo','stage','bubble','voice','mention','view'].map(f=>`<script src="assets/${f}.js"></script>`).join('')}</body></html>`;
async function build(say){
  spent=0;const T=await tables(say),date=new Date().toISOString().slice(0,10),name='tanqeeh-archive-'+date,z=zip(name),files={},dirs={},missing=[],jobs=new Map();
  const by=(rows,k)=>rows.reduce((m,r)=>((m[r[k]]||=[]).push(r),m),{});
  const want=(bucket,path,dest,must)=>{if(!path)return;const k=bucket+'/'+path,j=jobs.get(k);if(j){j.must||=must;return}jobs.set(k,{bucket,path,dest,must})};
  const att=(dir,f,must)=>{const ext=String(f.p).split('.').pop(),base=safe(String(f.n||'file').replace(/\.\w{2,5}$/,''));want('attachments',f.p,`${dir}/attachments/${String(f.p).split('/').pop().split('.')[0].slice(0,8)}-${base}.${ext}`,must)};
  const C=by(T.callouts,'page_id'),M=by(T.messages,'callout_id'),MK=by(T.marks,'page_id'),IK=by(T.ink_layers,'page_id'),RA=by(T.researcher_assignments,'page_id'),VA=by(T.reviewer_assignments,'page_id'),co=new Map(T.callouts.map(c=>[c.id,c]));
  const loose=T.batches.filter(b=>!T.projects.some(p=>p.id===b.project_id)),projects=T.projects.map(p=>({...p,revs:T.batches.filter(b=>b.project_id===p.id)})).concat(loose.map(b=>({id:b.id,name:b.name,revs:[b]})));
  for(const[i,p]of projects.entries()){const pd=`projects/${String(i+1).padStart(2,'0')} - ${safe(p.name)}`;
    await z.add(pd+'/project.json',JSON.stringify(p,null,1));
    for(const b of p.revs){const rd=`${pd}/revision-${b.revision||1}`,pages=T.pages.filter(x=>x.batch_id===b.id).sort((a,c)=>a.page_number-c.page_number);
      await z.add(rd+'/revision.json',JSON.stringify({...b,pages},null,1));
      for(const pg of pages){let d=`${rd}/page-${String(pg.page_number).padStart(3,'0')}`;if(Object.values(dirs).includes(d))d+='-'+pg.id.slice(0,4);dirs[pg.id]=d;
        for(const[k,n]of[['normal_path','page'],['zoom_path','zoom'],['thumb_path','thumb']])want('pages',pg[k],`${d}/${n}.${String(pg[k]).split('.').pop()}`,true);
        const notes=(C[pg.id]||[]).map(c=>({...c,replies:(M[c.id]||[]).sort((a,c)=>a.created_at<c.created_at?-1:1)}));
        for(const c of notes){const live=!c.deleted_at;(c.body?.files||[]).forEach(f=>att(d,f,live));c.replies.forEach(m=>(m.body?.files||[]).forEach(f=>att(d,f,live&&!m.deleted_at)))}
        await z.add(d+'/page.json',JSON.stringify({page:pg,notes,marks:MK[pg.id]||[],ink:IK[pg.id]||[],researchers:RA[pg.id]||[],reviewers:VA[pg.id]||[]},null,1))}}}
  /* files recorded but not used by any note (removed drafts etc.) */
  for(const a of T.attachments)att(dirs[co.get(a.callout_id)?.page_id]||'unlinked',{p:a.storage_path,n:a.name},false);
  const list=[...jobs.values()];let n=0,chain=Promise.resolve();
  const worker=async()=>{for(let j;(j=list.shift());){say(`Saving file ${++n} of ${jobs.size}…`);let b;
    try{b=await fetchFile(j.bucket,j.path)}catch(e){j.must&&missing.push(`${j.bucket}/${j.path}  ${e?.message||''}`);continue}
    await(chain=chain.then(()=>z.add(j.dest,b)));files[j.bucket+'/'+j.path]=j.dest}};
  await Promise.all([worker(),worker(),worker(),worker()]);
  say('Writing the viewer…');
  for(const t in T)await z.add(`data/${t}.json`,JSON.stringify(T[t],null,1));
  await z.add('assets/data.js','window.ARCHIVE='+JSON.stringify({made:new Date().toISOString(),me:App.me.id,title:App.cfg.title,tables:T,files}));
  await viewer(z);
  await z.add('index.html',HTML(App.cfg.title+' · '+date));
  await z.add('README.txt',`Archive made ${date}.\r\n\r\n1. Unzip the whole folder first (do not open from inside the ZIP).\r\n2. Open index.html in Chrome, Edge, Firefox or Safari.\r\n\r\nIt is read only and works without internet.\r\nprojects/  images, attachments and JSON for every project, revision and page\r\ndata/      every table as JSON\r\nThis contains names, emails and all comments. Keep it private.\r\n`);
  if(missing.length)await z.add('MISSING-FILES.txt',missing.join('\r\n'));
  for(let left=spent;left>0;left-=2e7)sb.rpc('log_egress',{p_bytes:Math.min(left,2e7)}).then(()=>{});
  return{blob:z.done(),name:name+'.zip',missing:missing.length,count:Object.keys(files).length}}
function save(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
return{tables,build,save};
})();

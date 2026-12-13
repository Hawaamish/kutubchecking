/* Admin: overview (progress, who has what, storage), note search and history log. */
const Insights=(()=>{
const {sb,$,esc,ago}=App;
async function all(t,cols,order){const out=[];for(let f=0;;f+=1000){let q=sb.from(t).select(cols);if(order)q=q.order(order);const{data,error}=await q.range(f,f+999);if(error)throw error;out.push(...data);if(data.length<1000)return out}}
const table=(head,rows)=>`<div style="overflow:auto;max-height:60vh"><table style="width:100%;border-collapse:collapse;text-align:start"><tr>${head.map(h=>`<th style="text-align:start;padding:.35rem">${h}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map(c=>`<td dir="auto" style="padding:.35rem;border-top:1px solid #8884">${c}</td>`).join('')}</tr>`).join('')||'<tr><td>Nothing to show.</td></tr>'}</table></div>`;
const card=(title,html)=>`<div class="glass card list"><h2>${title}</h2>${html}</div>`;
const meter=(label,used,max)=>{const p=Math.min(100,used/max*100);return`<div>${label}: ${(used/1048576).toFixed(1)} of ${max/1048576} MB (${p.toFixed(0)}%)<progress max="100" value="${p}" style="width:100%"></progress>${p>=80?`<b style="color:var(--bad)">${p>=95?'Almost full. Download a backup and delete old pages now.':'Filling up. Plan to clear finished pages.'}</b>`:''}</div>`};
async function pdf(id,title,name){
  const w=open('','_blank');if(!w)return App.toast('Allow pop-ups to export',1);w.document.write('Preparing…');
  try{const res=await Promise.all([sb.from('pages').select('normal_path,width,height').eq('id',id).single(),sb.from('marks').select('id,kind,geometry').eq('page_id',id).is('deleted_at',null),sb.from('callouts').select('author_id,mark_id,number,status,body_text').eq('page_id',id).order('number'),sb.from('ink_layers').select('data').eq('page_id',id)]);
    const bad=res.find(r=>r.error);if(bad)throw bad.error;const[pg,mk,co,ink]=res.map(r=>r.data),W=1000,H=W*(pg.height||1900)/(pg.width||1400),st='fill="none" stroke="#c0262d" stroke-width="2.5"';
    const marks=co.map(c=>{const m=mk.find(x=>x.id===c.mark_id);if(!m)return'';const[ox,oy]=Geo.bb({kind:'box',geometry:{x:0,y:0,w:0,h:0}},W),b=Geo.bb(m,W),x=b[0]-ox,y=b[1]-oy,bw=b[2],bh=b[3];return(m.kind==='underline'||m.kind==='line'?`<path ${st} d="M${x} ${y+bh}h${bw}"/>`:`<rect ${st} x="${x}" y="${y}" width="${bw}" height="${bh}"/>`)+`<text x="${x+bw+4}" y="${y+4}" fill="#c0262d" font-size="18">${esc(c.number)}</text>`}).join('');
    const pen=ink.flatMap(i=>i.data||[]).map(s=>`<path ${st} d="M${s.map(p=>p[0]*W+' '+p[1]*W).join('L')}"/>`).join('');
    const url=await R.imgUrl(pg.normal_path),d=w.document;d.open();d.write(`<title>${title}</title><style>body{font:14px sans-serif;margin:0}svg{width:100%;max-height:96vh}li{margin:.5rem 0;white-space:pre-wrap}ol{break-before:page}</style>`);d.close();
    d.body.innerHTML=`<svg viewBox="0 0 ${W} ${H}"><image href="${esc(url)}" width="${W}" height="${H}"/>${marks}${pen}</svg><ol>${co.map(c=>`<li value="${+c.number}" dir="auto">${esc(c.body_text)} <small>(${name.get(c.author_id)||''}, ${esc(c.status)})</small></li>`).join('')}</ol>`;
    const img=new w.Image();img.onload=()=>w.print();img.src=url}
  catch(e){w.close();App.toast(e.message,1)}
}
/* new file names, so devices do not keep showing the cached old image */
async function replaceImage(id,file){
  const{data:pg,error}=await sb.from('pages').select('thumb_path,normal_path,zoom_path,width,height').eq('id',id).single();if(error)throw error;
  const bmp=await createImageBitmap(file),v=Date.now().toString(36),row={},added=[];
  if(pg.width&&Math.abs(bmp.height/bmp.width-pg.height/pg.width)>.02&&!await sure('The new image has a different shape, so existing marks may sit in the wrong places.'))return false;
  try{for(const[n,w,q]of[['thumb',260,.7],['normal',1400,.82],['zoom',2600,.8]]){
    const k=Math.min(1,w/bmp.width),c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
    const path=`${id}/${n}-${v}.webp`,up=await sb.storage.from('pages').upload(path,await new Promise(r=>c.toBlob(r,'image/webp',q)),{contentType:'image/webp',cacheControl:'31536000'});if(up.error)throw up.error;
    added.push(path);row[n+'_path']=path;if(n==='normal'){row.width=c.width;row.height=c.height}}
    const u=await sb.from('pages').update(row).eq('id',id);if(u.error)throw u.error}
  catch(e){added.length&&await sb.storage.from('pages').remove(added);throw e}
  await sb.storage.from('pages').remove([pg.thumb_path,pg.normal_path,pg.zoom_path].filter(Boolean));return true}
const sure=text=>new Promise(ok=>{const m=App.modal(`<div class="list"><p>${esc(text)}</p><div class="row"><button class="btn primary sp" data-y>Replace anyway</button><button class="btn" data-n>Cancel</button></div></div>`);m.dataset.lock=1;
  m.onclick=e=>{const y=e.target.closest('[data-y]');if(y||e.target.closest('[data-n]')){m.close();ok(!!y)}}});
async function mount(el){
  el.innerHTML='<p class="muted">Loading…</p>';
  try{
    const[P,U,RA,VA,C]=await Promise.all([all('pages','id,page_number,batches(name)','id'),all('profiles','id,full_name,email','id'),all('researcher_assignments','researcher_id,page_id,status'),all('reviewer_assignments','reviewer_id,page_id'),all('callouts','id,page_id,number,status,body_text','id')]);
    const name=new Map(U.map(u=>[u.id,esc(u.full_name||u.email)])),pl=p=>p?esc(`${p.batches?.name||'Pages'}, page ${p.page_number}`):'',pm=new Map(P.map(p=>[p.id,p]));
    const rows=P.sort((a,b)=>pl(a).localeCompare(pl(b),undefined,{numeric:true})).map(p=>{
      const r=RA.filter(x=>x.page_id===p.id),v=VA.filter(x=>x.page_id===p.id),c=C.filter(x=>x.page_id===p.id),done=c.filter(x=>x.status==='resolved').length;
      const state=c.length&&done===c.length&&r.every(x=>x.status==='submitted')?'<b>Final</b>':!r.length?'Unassigned':r.every(x=>x.status==='submitted')?'In review':'With researcher';
      return[pl(p),r.map(x=>`${name.get(x.researcher_id)||'?'} (${esc(x.status)})`).join(', '),v.map(x=>name.get(x.reviewer_id)||'?').join(', '),`${done}/${c.length}`,state]});
    const people=(list,key)=>[...new Set(list.map(x=>x[key]))].map(id=>{const m=list.filter(x=>x[key]===id),ids=new Set(m.map(x=>x.page_id)),c=C.filter(x=>ids.has(x.page_id));
      return[name.get(id)||'?',m.length,key==='researcher_id'?`${m.filter(x=>x.status==='submitted').length} submitted`:`${c.filter(x=>x.status==='resolved').length}/${c.length} resolved`]});
    el.innerHTML=`<div class="list">${card('Storage','<div id="st">Checking…</div>')}
      ${card('Pages and assignments',table(['Page','Researchers','Reviewers','Resolved','Status'],rows))}
      ${card('Researchers',table(['Name','Pages','Progress'],people(RA,'researcher_id')))}
      ${card('Reviewers',table(['Name','Pages','Progress'],people(VA,'reviewer_id')))}
      ${card('Export a page to PDF','<select id="xp">'+P.map(p=>`<option value="${p.id}">${pl(p)}</option>`).join('')+'</select><button class="btn" id="xb">Print or save as PDF</button>')}
      ${card('Manage a page','<p class="muted small">Uses the page chosen under Export.</p><label class="small muted">Replace its image<input type="file" id="ri" accept="image/*"></label><button class="btn bad" id="dp">Delete this page</button>')}
      ${card('Archive finished batches','<p class="muted small">Archived batches are hidden from researchers and reviewers. Nothing is deleted and no storage is freed.</p><div id="ar">Checking…</div>')}
      ${card('Search notes','<input id="q" dir="auto" placeholder="Word or phrase in any note"><div id="qr"></div>')}
      ${card('History log','<button class="btn" id="hb">Show latest 200 entries</button><div id="hr"></div>')}</div>`;
    $('#xb',el).onclick=()=>pdf($('#xp',el).value,pl(pm.get($('#xp',el).value)),name);
    $('#ri',el).onchange=async e=>{const file=e.target.files[0],id=$('#xp',el).value;if(!file||!id)return;e.target.disabled=true;
      try{if(await replaceImage(id,file))App.toast('Image replaced for '+pm.get(id).page_number)}catch(er){App.toast(er.message,1)}e.target.disabled=false;e.target.value=''};
    $('#dp',el).onclick=async()=>{const p=pm.get($('#xp',el).value);if(p&&await Danger.deletePage(p.id,p.page_number))mount(el)};
    const archive=async()=>{const{data,error}=await sb.from('batches').select('id,name,revision,archived').order('created_at');
      if(error){$('#ar',el).textContent='Run supabase/update5.sql to turn on archiving.';return}
      $('#ar',el).innerHTML=table(['Batch',''],data.map(b=>[`${esc(b.name)} (revision ${b.revision||1})`,`<button class="btn" data-id="${b.id}" data-on="${b.archived?1:''}">${b.archived?'Restore':'Archive'}</button>`]));
      $('#ar',el).querySelectorAll('button').forEach(x=>x.onclick=async()=>{const r=await sb.from('batches').update({archived:!x.dataset.on}).eq('id',x.dataset.id);if(r.error)return App.toast(r.error.message,1);archive()})};
    archive();
    $('#q',el).oninput=e=>{const q=e.target.value.trim().toLowerCase();$('#qr',el).innerHTML=q.length<2?'':table(['Page','Note','Text'],C.filter(c=>(c.body_text||'').toLowerCase().includes(q)).slice(0,100).map(c=>[pl(pm.get(c.page_id)),c.number??'',esc(c.body_text)]))};
    $('#hb',el).onclick=async()=>{const{data,error}=await sb.from('audit_log').select('*').limit(200).order('id',{ascending:false});
      if(error)return App.toast(error.message,1);
      const show=(k,v)=>v&&name.has(v)?name.get(v):/_at$/.test(k)?esc(ago(v)):esc(typeof v==='object'?JSON.stringify(v):v).slice(0,200);
      const keys=Object.keys(data[0]||{}).filter(k=>k!=='id');$('#hr',el).innerHTML=table(keys.map(esc),data.map(d=>keys.map(k=>d[k]==null?'':show(k,d[k]))))};
    App.rpc('usage_report').then(u=>{const l=u.at(-1)||{};$('#st',el).innerHTML=meter('Page images and files',l.storage_bytes||0,1073741824)+meter('Database',l.db_bytes||0,524288000)}).catch(()=>{$('#st',el).textContent='Run supabase/update3.sql to see storage.'});
  }catch(e){el.innerHTML=`<p>Could not load the overview: ${esc(e.message)}</p>`}
}
return{mount}})();
/* Admin: overview (progress, who has what, storage), note search and history log. */
const Insights=(()=>{
const {sb,$,esc,ago}=App;
async function all(t,cols,order){const out=[];for(let f=0;;f+=1000){let q=sb.from(t).select(cols);if(order)q=q.order(order);const{data,error}=await q.range(f,f+999);if(error)throw error;out.push(...data);if(data.length<1000)return out}}
const table=(head,rows)=>`<div style="overflow:auto;max-height:60vh"><table style="width:100%;border-collapse:collapse;text-align:start"><tr>${head.map(h=>`<th style="text-align:start;padding:.35rem">${h}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map(c=>`<td dir="auto" style="padding:.35rem;border-top:1px solid #8884">${c}</td>`).join('')}</tr>`).join('')||'<tr><td>Nothing to show.</td></tr>'}</table></div>`;
const card=(title,html)=>`<div class="glass card list"><h2>${title}</h2>${html}</div>`;
const meter=(label,used,max)=>{const p=Math.min(100,used/max*100);return`<div>${label}: ${(used/1048576).toFixed(1)} of ${max/1048576} MB (${p.toFixed(0)}%)<progress max="100" value="${p}" style="width:100%"></progress>${p>=80?`<b style="color:var(--bad)">${p>=95?'Almost full. Download a backup and delete old pages now.':'Filling up. Plan to clear finished pages.'}</b>`:''}</div>`};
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
      ${card('Search notes','<input id="q" dir="auto" placeholder="Word or phrase in any note"><div id="qr"></div>')}
      ${card('History log','<button class="btn" id="hb">Show latest 200 entries</button><div id="hr"></div>')}</div>`;
    $('#q',el).oninput=e=>{const q=e.target.value.trim().toLowerCase();$('#qr',el).innerHTML=q.length<2?'':table(['Page','Note','Text'],C.filter(c=>(c.body_text||'').toLowerCase().includes(q)).slice(0,100).map(c=>[pl(pm.get(c.page_id)),c.number??'',esc(c.body_text)]))};
    $('#hb',el).onclick=async()=>{const{data,error}=await sb.from('audit_log').select('*').limit(200).order('id',{ascending:false});
      if(error)return App.toast(error.message,1);
      const show=(k,v)=>v&&name.has(v)?name.get(v):/_at$/.test(k)?esc(ago(v)):esc(typeof v==='object'?JSON.stringify(v):v).slice(0,200);
      const keys=Object.keys(data[0]||{}).filter(k=>k!=='id');$('#hr',el).innerHTML=table(keys.map(esc),data.map(d=>keys.map(k=>d[k]==null?'':show(k,d[k]))))};
    App.rpc('usage_report').then(u=>{const l=u.at(-1)||{};$('#st',el).innerHTML=meter('Page images and files',l.storage_bytes||0,1073741824)+meter('Database',l.db_bytes||0,524288000)}).catch(()=>{$('#st',el).textContent='Run supabase/update3.sql to see storage.'});
  }catch(e){el.innerHTML=`<p>Could not load the overview: ${esc(e.message)}</p>`}
}
return{mount}})();

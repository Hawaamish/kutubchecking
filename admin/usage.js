/* Storage and egress usage (admin > Settings) */
const Usage=(()=>{
const LIMIT={db:500e6,storage:1e9,egress:5e9};/* Supabase Free plan; edit if yours differs */
const mb=n=>n>=1e9?(n/1e9).toFixed(2)+' GB':(n/1e6).toFixed(1)+' MB';
async function mount(host){
  const box=document.createElement('div');box.className='glass card list';box.innerHTML='<h2>Usage</h2><p class="muted small">Loading…</p>';host.prepend(box);
  const{data,error}=await App.sb.rpc('usage_report');
  if(error){box.lastChild.textContent='Run supabase/schema.sql in Supabase first. ('+error.message+')';return}
  const days=data||[],last=days.at(-1)||{},month=days.filter(d=>d.day.slice(0,7)===last.day?.slice(0,7)).reduce((s,d)=>s+ +d.egress_bytes,0);
  const bar=(name,v,max)=>{const p=Math.min(100,v/max*100);return`<div><div class="row small"><b class="sp">${name}</b><span>${mb(v)} of ${mb(max)} · ${p.toFixed(1)}%</span></div><div class="ubar ${p>80?'hot':''}"><i style="width:${p}%"></i></div></div>`};
  const chart=(name,key)=>{const top=Math.max(1,...days.map(d=>+d[key]||0));return`<div><div class="small muted">${name} · peak ${mb(top)}</div><div class="uch">${days.map(d=>`<i style="height:${(+d[key]||0)/top*100}%" title="${d.day}: ${d[key]==null?'no record':mb(+d[key])}"></i>`).join('')}</div><div class="row small muted"><span class="sp">${days[0]?.day||''}</span><span>${last.day||''}</span></div></div>`};
  box.innerHTML=`<h2>Usage</h2>${bar('File storage',+last.storage_bytes||0,LIMIT.storage)}${bar('Database',+last.db_bytes||0,LIMIT.db)}${bar('Egress this month (estimate)',month,LIMIT.egress)}
  ${chart('Daily egress (estimate)','egress_bytes')}${chart('Storage by day','storage_bytes')}
  <p class="muted small">Egress counts page images downloaded by this app only. The exact figure is in Supabase > Organization > Usage.</p>`}
return{mount};
})();

/* Due dates: the "due in 2 days" wording and colours, and a small month calendar that marks the days pages are due. */
const Due=(()=>{
const pad=n=>String(n).padStart(2,'0'),ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=s=>{const[y,m,d]=String(s).slice(0,10).split('-').map(Number);return new Date(y,m-1,d)};
const midnight=()=>{const n=new Date();return new Date(n.getFullYear(),n.getMonth(),n.getDate())};
const short=s=>parse(s).toLocaleDateString(undefined,{day:'numeric',month:'short'});
const long=s=>parse(s).toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'});
const SOON=3;
/* pending = the pages are not submitted yet */
function info(date,pending=true){if(!date)return null;const days=Math.round((parse(date)-midnight())/864e5);
  if(!pending)return{days,cls:'done',label:'Due '+short(date)};
  if(days<0)return{days,cls:'over',label:`Overdue · ${short(date)}`};
  if(days===0)return{days,cls:'today',label:'Due today'};
  if(days<=SOON)return{days,cls:'soon',label:`Due in ${days} day${days===1?'':'s'}`};
  return{days,cls:'ok',label:'Due '+short(date)}}
const needsAttention=i=>!!i&&(i.cls==='over'||i.cls==='today'||i.cls==='soon');
/* month calendar. o.items = [{date:'YYYY-MM-DD', total, open}], o.onPick(date | null) */
function calendar(host,o={}){
  const by=new Map((o.items||[]).map(i=>[i.date,i]));
  const first=[...by.keys()].filter(d=>by.get(d).open).sort()[0]||ymd(new Date());
  let cur=parse(first);cur.setDate(1);let sel=null;
  const names=[...Array(7)].map((_,i)=>new Date(2024,0,7+i).toLocaleDateString(undefined,{weekday:'narrow'}));
  function draw(){
    const y=cur.getFullYear(),m=cur.getMonth(),lead=new Date(y,m,1).getDay(),n=new Date(y,m+1,0).getDate(),today=ymd(new Date());
    let cells='';for(let i=0;i<lead;i++)cells+='<i class="cd empty"></i>';
    for(let d=1;d<=n;d++){const k=`${y}-${pad(m+1)}-${pad(d)}`,it=by.get(k),inf=it?info(k,it.open>0):null;
      cells+=`<button type="button" class="cd ${it?'due '+(it.open?inf.cls:'done'):''} ${k===today?'today':''} ${k===sel?'sel':''}" data-d="${k}" aria-label="${long(k)}${it?`, ${it.open} of ${it.total} pages still to do`:''}">${d}${it?'<b></b>':''}</button>`}
    host.innerHTML=`<div class="cal"><div class="calh"><button type="button" class="ib" data-m="-1" aria-label="Previous month">‹</button><b>${cur.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</b><button type="button" class="ib" data-m="1" aria-label="Next month">›</button></div>
      <div class="calw">${names.map(x=>`<span>${x}</span>`).join('')}</div><div class="calg">${cells}</div>
      <div class="cals"><span><i class="lg ok"></i>upcoming</span><span><i class="lg soon"></i>soon</span><span><i class="lg over"></i>overdue</span><span><i class="lg done"></i>done</span></div></div>`;
    host.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{cur=new Date(y,m+ +b.dataset.m,1);draw()});
    host.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{sel=sel===b.dataset.d?null:b.dataset.d;draw();o.onPick&&o.onPick(sel)})}
  draw();return{select(d){sel=d;draw()},refresh(items){by.clear();(items||[]).forEach(i=>by.set(i.date,i));draw()}}}
return{info,needsAttention,short,long,ymd,parse,calendar,SOON};
})();

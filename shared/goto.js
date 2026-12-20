/* Go to page: type a page number and open that page. Used on the researcher and reviewer home pages (a small bar)
   and inside the page viewers (a pop-up, key G). Works with 1,2,3 or Arabic digits ١٢٣.
   items: [{id, n: page number, label: shown only when the same number exists in more than one project}] */
const Goto=(()=>{
const{esc,toast,icon}=App;
const num=v=>{const s=String(v||'').replace(/[٠-٩]/g,d=>d.charCodeAt(0)-1632).replace(/[۰-۹]/g,d=>d.charCodeAt(0)-1776).replace(/\D/g,'');return s?parseInt(s,10):0};
/* 1,2,3,5 -> "1–3, 5" */
const ranges=ns=>{const u=[...new Set(ns)].sort((a,b)=>a-b),o=[];for(let i=0;i<u.length;){let j=i;while(j+1<u.length&&u[j+1]===u[j]+1)j++;o.push(j>i?u[i]+'–'+u[j]:''+u[i]);i=j+1}return o.join(', ')};
/* opens the page; if the number exists in several projects, asks which one. Returns false when there is no such page. */
function pick(items,n,onGo,done){
  const hit=items.filter(x=>x.n===n);if(!hit.length)return false;
  done&&done();
  if(hit.length===1){onGo(hit[0]);return true}
  const m=App.modal(`<div class="list"><h2>Page ${n}</h2><p class="muted small">This page number is in more than one project. Which one?</p>${hit.map((x,i)=>`<button class="btn" data-i="${i}">${esc(x.label||'Page '+n)}</button>`).join('')}<button class="btn" data-x>Cancel</button></div>`);
  m.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{m.close();onGo(hit[+b.dataset.i])});m.querySelector('[data-x]').onclick=()=>m.close();return true}
const field=()=>'<input type="text" inputmode="numeric" autocomplete="off" enterkeyhint="go" dir="ltr" maxlength="6" placeholder="Page number" aria-label="Page number">';
/* pop-up used inside a page viewer */
function dialog(items,{current,onGo}={}){
  if(!items||!items.length)return toast('There are no other pages to go to',1);
  const m=App.modal(`<form class="list gtp"><h2>Go to page</h2><p class="muted small">Pages: ${esc(ranges(items.map(x=>x.n)))}</p>${field()}<p class="small gte" role="alert" hidden></p><div class="row"><button class="btn primary sp">Go</button><button type="button" class="btn" data-x>Cancel</button></div></form>`);
  const i=m.querySelector('input'),e=m.querySelector('.gte');
  m.querySelector('[data-x]').onclick=()=>m.close();setTimeout(()=>i.focus(),40);i.oninput=()=>{e.hidden=true};
  m.querySelector('form').onsubmit=ev=>{ev.preventDefault();const n=num(i.value);if(!n){e.textContent='Type a page number.';e.hidden=false;return}
    if(n===current)return m.close();
    if(!pick(items,n,onGo,()=>m.close())){e.textContent=`There is no page ${n} here.`;e.hidden=false;i.select()}}}
/* small bar for the home pages */
function bar(host,items,onGo){
  if(!host)return;
  if(!items.length){host.innerHTML='';return}
  host.innerHTML=`<form class="gtb glass"><span class="gti">${icon('goto',16)}</span>${field()}<button class="btn primary">Go to page</button></form>`;
  const i=host.querySelector('input');
  host.querySelector('form').onsubmit=ev=>{ev.preventDefault();const n=num(i.value);if(!n)return i.focus();
    if(pick(items,n,onGo))i.value='';else{toast(`There is no page ${n}. Pages: ${ranges(items.map(x=>x.n))}`,1);i.select()}}}
return{dialog,bar,pick,ranges};
})();

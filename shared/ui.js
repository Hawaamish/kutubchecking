/* Smooth tab switching: the old screen stays visible while the new one is built out of sight, then they cross-fade.
   No more blank "Loading…" flashes. A sliding pill follows the selected tab. */
(()=>{
App.swap=async(host,id,render)=>{
  const seq=host._seq=(host._seq||0)+1;
  host.classList.add('swap');
  host.querySelectorAll(':scope>.stage').forEach(x=>x.remove());
  const old=host.querySelector(':scope>.live');
  /* the old screen is only a picture from now on: give up its ids so the new one can use them */
  if(old){old.removeAttribute('id');old.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));old.classList.add('going')}
  const next=document.createElement('div');next.id=id;next.className='tp '+(old?'stage':'live');host.append(next);
  const done=Promise.resolve().then(()=>render(next)).catch(e=>App.toast(e.message||String(e),1));
  if(!old)return done;
  await Promise.race([done,new Promise(r=>setTimeout(r,900))]);
  if(host._seq!==seq)return;
  old.classList.remove('live');old.classList.add('leaving');
  next.classList.remove('stage');next.classList.add('live','enter');
  setTimeout(()=>old.remove(),200);setTimeout(()=>next.classList.remove('enter'),320);
  return done;
};
/* returns select(key): moves the pill under the chosen button. Buttons are never rebuilt, so badges do not blink. */
App.tabbar=nav=>{
  const pill=document.createElement('i');pill.className='tpill';nav.prepend(pill);nav.classList.add('slid');
  const place=()=>{const b=nav.querySelector('button.on');if(!b)return;pill.style.width=b.offsetWidth+'px';pill.style.height=b.offsetHeight+'px';pill.style.transform=`translate(${b.offsetLeft}px,${b.offsetTop}px)`};
  const ro=new ResizeObserver(place);ro.observe(nav);nav.querySelectorAll('button').forEach(b=>ro.observe(b));
  return key=>{nav.querySelectorAll('button').forEach(b=>{const on=b.dataset.t===key;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});place();
    nav.querySelector('button.on')?.scrollIntoView({block:'nearest',inline:'nearest'})};
};
})();

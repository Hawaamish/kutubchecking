/* Sign-in landing: "the scriptorium at dawn" - a vellum page in a sunlit hall, a quill that dips in its inkpot and writes,
   self-writing calligraphy, illuminated vines and gold leaf, with a wax seal for a button.
   Drawn with HTML/SVG and animated with CSS (shared/login.css). Nothing is loaded from the network. */
const Landing=(()=>{
const AR='ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
const f1=n=>n.toFixed(1);
/* an illuminated vine: a tendril grows from the page corner and curls inward, leaves unfurling along it */
function vine(){
  const cx=110,cy=110,N=90,a0=Math.PI*1.25,turns=5.6,at=t=>{const r=104*Math.pow(1-t,.85)+3,a=a0+t*turns;return[cx+r*Math.cos(a),cy+r*Math.sin(a),a]};
  let d='M0 0',leaves='';
  for(let i=0;i<=N;i++){const p=at(i/N);d+='L'+f1(p[0])+' '+f1(p[1])}
  [.14,.26,.38,.5,.62,.74,.86].forEach((t,k)=>{const p=at(t),rot=(p[2]*180/Math.PI)+(k%2?42:-42);
    leaves+=`<g transform="translate(${f1(p[0])} ${f1(p[1])}) rotate(${f1(rot)})"><path class="ld-lf${k%3==2?' red':k%3==1?' sage':''}" style="--d:${(.6+t*5.2).toFixed(2)}s" d="M0 0Q6 -8 15 0Q6 8 0 0Z"/></g>`});
  const e=at(1);
  return`<svg viewBox="0 0 220 220" aria-hidden="true"><path class="ld-vn" pathLength="100" d="${d}"/>${leaves}<circle class="ld-lf red" style="--d:5.6s;transform-box:fill-box;transform-origin:center" cx="${f1(e[0])}" cy="${f1(e[1])}" r="3.2"/></svg>`}
const html=title=>`<main class="ld" id="ld"><div class="ld-bg" aria-hidden="true"><i class="ld-sun"></i><i class="ld-beam" style="--x:8%"></i><i class="ld-beam b2" style="--x:58%"></i>
  <svg class="ld-write" viewBox="0 0 1000 600" preserveAspectRatio="none"><path class="w1" pathLength="100" d="M20 500C80 500 90 430 140 430C190 430 180 520 240 520C300 520 290 400 360 400S430 500 500 500S560 380 610 380C650 380 650 440 700 440S800 470 980 440"/><path class="w2" pathLength="100" d="M30 110C100 60 160 160 230 110S340 60 400 120C440 160 480 90 540 100S660 160 740 100S880 70 970 120"/><path class="w3" pathLength="100" d="M60 300C120 260 150 340 220 300S330 250 390 310S520 350 560 290"/></svg>
  <div class="ld-letters"></div><div class="ld-dust"></div>${['tl','tr','bl','br'].map(c=>`<div class="ld-vine ${c}">${vine()}</div>`).join('')}</div>
  <div class="ld-wrap">
  <form class="ld-card" id="af">
    <div class="ld-in">
    <header class="ld-hd"><p class="ld-ar" lang="ar">تسجيل الدخول</p><h1 class="ld-ttl">${title||'Sign in'}</h1></header>
    <svg class="ld-flr" viewBox="0 0 300 12" aria-hidden="true"><path class="base" d="M0 6H300" pathLength="100"/><path class="ink" id="ldfl" d="M0 6H300" pathLength="100"/><path class="gem" d="M150 1l5 5-5 5-5-5z"/></svg>
    <p class="ld-help" id="ah">Sign in with the email your admin registered.</p>
    <label class="ld-f"><span>Email<i lang="ar">البريد</i></span><input id="em" type="email" placeholder="name@example.com" required autocomplete="email"></label>
    <label class="ld-f" id="pwl"><span>Password<i lang="ar">كلمة المرور</i></span><input id="pw" type="password" placeholder="••••••••" required autocomplete="current-password"></label>
    <button class="seal" id="go"><span class="sl-in"><b class="sl-t">Sign in</b><i class="sl-a" lang="ar">ادخل</i></span></button>
    <button type="button" class="lnk" id="fp">Need a password? Request one</button>
    <button type="button" class="lnk" id="install-app" hidden>Install app</button></div>
    <svg class="ld-qs" viewBox="0 0 500 110" aria-hidden="true">
      <path class="ld-ink" id="ldink" d="M40 74C80 44 110 98 150 74S210 46 240 72S300 100 330 74C350 58 372 62 384 76C394 88 380 98 368 88"/>
      <g class="ld-quill" id="ldq"><path class="vn" d="M5 -9C8 -36 28 -68 56 -88C50 -58 32 -28 5 -9Z"/><path class="br" d="M14 -26L24 -24M20 -38L32 -38M28 -50L40 -52M36 -62L47 -66"/><path class="sh" d="M0 0L54 -86"/><path class="nb" d="M0 0L2 -8L6 -6Z"/></g>
      <g class="ld-pot"><path class="bd" d="M428 100h44c2 0 3-2 3-4l-3-22c-1-6-6-10-12-10h-20c-6 0-11 4-12 10l-3 22c0 2 1 4 3 4z"/><rect class="nk" x="440" y="54" width="20" height="10" rx="2"/><ellipse class="rm" cx="450" cy="54" rx="12" ry="3.2"/><path class="gl" d="M433 76c1-5 3-8 7-9"/></g>
    </svg></form></div></main>`;
function mount(root){
  const $=s=>root.querySelector(s),rnd=(a,b)=>a+Math.random()*(b-a);
  /* background: script lifting off the page and specks of gold leaf */
  const lets=$('.ld-letters'),dust=$('.ld-dust');
  for(let i=0;i<12;i++){const s=document.createElement('span');s.textContent=AR[Math.floor(Math.random()*AR.length)];s.style.cssText=`left:${rnd(0,96)}%;--z:${rnd(1.6,4.2).toFixed(1)}rem;--t:${rnd(20,40).toFixed(0)}s;--l:${rnd(-40,0).toFixed(0)}s;--x:${rnd(-50,50).toFixed(0)}px`;lets.append(s)}
  for(let i=0;i<40;i++){const s=document.createElement('i');s.style.cssText=`left:${rnd(0,100)}%;top:${rnd(0,100)}%;--s:${rnd(1,3).toFixed(1)}px;--d:${rnd(3,8).toFixed(1)}s;--l:${rnd(-8,0).toFixed(1)}s`;dust.append(s)}
  /* vines grow, hold, fade and grow again, each corner on its own beat */
  root.querySelectorAll('.ld-vine svg').forEach((v,i)=>{const run=()=>{v.classList.remove('go');void v.getBoundingClientRect();v.classList.add('go')};
    setTimeout(()=>{run();const iv=setInterval(()=>{if(!root.isConnected)return clearInterval(iv);run()},14000)},500+i*1900)});
  /* the hall shifts a little with the pointer */
  let pq=0,pe=null,pr=null;addEventListener('resize',()=>pr=null);
  root.addEventListener('pointermove',e=>{pe=e;pq||(pq=requestAnimationFrame(()=>{pq=0;const r=pr||(pr=root.getBoundingClientRect());root.style.setProperty('--mx',((pe.clientX-r.left)/r.width*2-1).toFixed(2));root.style.setProperty('--my',((pe.clientY-r.top)/r.height*2-1).toFixed(2))}))},{passive:true});
  /* the quill rests in its inkpot, dips, crosses to the margin and writes a flourish, then returns */
  const ink=$('#ldink'),q=$('#ldq'),L=ink.getTotalLength(),s0=ink.getPointAtLength(0),s1=ink.getPointAtLength(L),pot={x:452,y:60};
  ink.style.strokeDasharray=L;
  const put=(x,y,r)=>q.setAttribute('transform',`translate(${f1(x)} ${f1(y)}) rotate(${f1(r)})`);
  const ease=u=>u<.5?2*u*u:1-Math.pow(-2*u+2,2)/2,arc=(a,b,u,r0,r1)=>{const e=ease(u);put(a.x+(b.x-a.x)*e,a.y+(b.y-a.y)*e-46*Math.sin(Math.PI*e),r0+(r1-r0)*e)};
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){ink.style.strokeDashoffset=0;put(pot.x,pot.y,-22)}
  else{const T=11000,t0=performance.now(),tick=now=>{if(!root.isConnected)return;const t=(now-t0)%T;let o=1,d=L;
    if(t<1600){put(pot.x,pot.y+7*Math.pow(Math.sin(t/1600*Math.PI*2),2),-22);o=0}
    else if(t<2800){arc(pot,s0,(t-1600)/1200,-22,0);o=0}
    else if(t<7300){const e=ease((t-2800)/4500),p=ink.getPointAtLength(L*e);d=L*(1-e);put(p.x,p.y,3*Math.sin(e*14))}
    else{d=0;if(t<8600)arc(s1,pot,(t-7300)/1300,0,-22);else put(pot.x,pot.y,-22);if(t>9200)o=Math.max(0,1-(t-9200)/1400)}
    ink.style.strokeDashoffset=d;ink.style.opacity=o;requestAnimationFrame(tick)};requestAnimationFrame(tick)}
  /* the flourish draws itself as you type */
  const em=$('#em'),pw=$('#pw'),fl=$('#ldfl');
  const prog=()=>{const n=Math.min(1,(em.value.length+pw.value.length)/26);fl.style.strokeDashoffset=String(100-n*100)};
  em.addEventListener('input',prog);pw.addEventListener('input',prog);prog();
}
return{html,mount};
})();
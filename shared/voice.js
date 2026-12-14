/* Voice notes, WhatsApp style.
   RECORD: tap the mic, speak, tap send (or the bin to throw it away). Works in desktop and phone browsers (needs https + microphone permission).
   SMALL FILES: mono Opus at 24 kbps is still clear for speech and weighs about 180 KB a minute (iPhone Safari records AAC/mp4 instead).
   Anything shorter than 1 second is dropped as an accidental tap; a note stops by itself at 5 minutes.
   PLAY: round play button, waveform you can tap or drag to seek, 1x / 1.5x / 2x speed. The file is only downloaded when someone presses play. */
const Voice=(()=>{
const MAX=300,MIN=1,BITS=24000,MAX_BYTES=4e6,NB=30,NP=32;
const toast=(m,bad)=>App.toast(m,bad);
const TYPES=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4','audio/webm'];
const pick=()=>{try{return TYPES.find(t=>MediaRecorder.isTypeSupported(t))||''}catch{return''}};
const ok=!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&window.MediaRecorder&&window.isSecureContext);
const ext=t=>/mp4|aac|m4a/.test(t)?'m4a':/ogg/.test(t)?'ogg':'webm';
const fmt=s=>{s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const P={mic:'<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/>',
  play:'<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  pause:'<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>',
  bin:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  send:'<path d="M3 20l18-8L3 4v6l12 2-12 2z" fill="currentColor" stroke="none"/>'};
const icon=(k,s=18)=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k]}</svg>`;

/* ---------- record ----------
   host: the element that gets the recording bar (the reply box, or a note card). opts.onChange() runs when the bar appears and goes away.
   Resolves with a File (type audio/..., .dur = seconds), or null when cancelled / too short / no microphone. */
let busy=false;
async function record(host,opts={}){
  if(busy||!ok)return null;busy=true;
  let stream;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}
  catch(e){busy=false;toast(e&&e.name==='NotFoundError'?'No microphone was found on this device':'The microphone is blocked. Allow it in the browser settings to record voice notes.',1);return null}
  const type=pick();let mr;
  try{mr=new MediaRecorder(stream,{...(type?{mimeType:type}:{}),audioBitsPerSecond:BITS})}catch{try{mr=new MediaRecorder(stream)}catch{stream.getTracks().forEach(t=>t.stop());busy=false;toast('This browser cannot record audio',1);return null}}
  const bar=document.createElement('div');bar.className='vn-rec';
  bar.innerHTML=`<button type="button" class="vn-x" title="Delete" aria-label="Delete recording">${icon('bin',22)}</button><span class="vn-dot"></span><b class="vn-t">0:00</b><span class="vn-live">${'<i></i>'.repeat(NB)}</span><button type="button" class="vn-go" title="Send voice note" aria-label="Send voice note">${icon('send',24)}</button>`;
  host.classList.add('vn-on');host.append(bar);opts.onChange&&opts.onChange();
  const tEl=bar.querySelector('.vn-t'),bars=[...bar.querySelectorAll('.vn-live i')],lv=new Array(NB).fill(.08);
  /* live level meter (purely visual; if the browser refuses, the bars just breathe) */
  let ac=null,an=null,buf=null;
  try{ac=new(window.AudioContext||window.webkitAudioContext)();ac.state==='suspended'&&ac.resume();const s=ac.createMediaStreamSource(stream);an=ac.createAnalyser();an.fftSize=256;s.connect(an);buf=new Uint8Array(an.fftSize)}catch{an=null}
  const chunks=[];let t0=0,done=false,iv=0,tk=0;
  mr.ondataavailable=e=>{e.data&&e.data.size&&chunks.push(e.data)};
  return new Promise(res=>{
    const cleanup=()=>{clearInterval(iv);stream.getTracks().forEach(t=>t.stop());try{ac&&ac.close()}catch{}
      bar.remove();host.classList.remove('vn-on');document.removeEventListener('keydown',kd,true);removeEventListener('pagehide',cancel);busy=false;opts.onChange&&opts.onChange()};
    const stop=send=>{if(done)return;done=true;const secs=(Date.now()-t0)/1000;
      mr.onstop=()=>{const base=String(mr.mimeType||type||'audio/webm').split(';')[0];cleanup();
        if(!send)return res(null);
        if(secs<MIN||!chunks.length){toast('Too short. Tap the mic, speak, then tap send.',1);return res(null)}
        const blob=new Blob(chunks,{type:base});
        res(Object.assign(new File([blob],'Voice note.'+ext(base),{type:base}),{dur:Math.max(1,Math.round(secs))}))};
      try{mr.state!=='inactive'?mr.stop():mr.onstop()}catch{mr.onstop()}};
    const cancel=()=>stop(false),kd=e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();stop(false)}};
    bar.querySelector('.vn-x').onclick=cancel;bar.querySelector('.vn-go').onclick=()=>stop(true);
    document.addEventListener('keydown',kd,true);addEventListener('pagehide',cancel);
    t0=Date.now();mr.start();
    iv=setInterval(()=>{
      if(!host.isConnected)return cancel();           /* the screen changed under us: let go of the microphone */
      const secs=(Date.now()-t0)/1000;tEl.textContent=fmt(secs);
      let v;if(an){an.getByteTimeDomainData(buf);let m=0;for(let i=0;i<buf.length;i++)m=Math.max(m,Math.abs(buf[i]-128));v=Math.min(1,m/128*2.4)}else v=.25+.2*Math.sin(tk);
      tk+=.6;lv.push(Math.max(.08,v));lv.shift();bars.forEach((b,i)=>{b.style.height=Math.round(lv[i]*100)+'%'});
      if(secs>=MAX){toast('5 minute limit reached, sending your voice note');stop(true)}
    },90);
  });
}

/* ---------- play ----------
   f = {p,n,m,d}; src(fresh) -> Promise<url>. Only one voice note plays at a time. */
let cur=null;
function player(f,src){
  const el=document.createElement('div');el.className='vn-p';el.dir='ltr';
  let h=0;for(const ch of String(f.p||f.n||'v'))h=(h*31+ch.charCodeAt(0))>>>0;
  const hs=Array.from({length:NP},()=>{h=(h*1664525+1013904223)>>>0;return 22+(h>>>8)%78});
  el.innerHTML=`<button type="button" class="vn-play" aria-label="Play voice note">${icon('play',18)}</button><div class="vn-wave" role="slider" tabindex="0" aria-label="Voice note position">${hs.map(x=>`<i style="height:${x}%"></i>`).join('')}</div><span class="vn-time">${fmt(f.d)}</span><button type="button" class="vn-spd" hidden title="Playback speed">1×</button>`;
  const q=s=>el.querySelector(s),play=q('.vn-play'),wave=q('.vn-wave'),tm=q('.vn-time'),sp=q('.vn-spd'),bs=[...wave.children];
  let a=null,spd=1,warm=null,retried=false,seeking=false;
  const dur=()=>a&&isFinite(a.duration)&&a.duration>0?a.duration:(f.d||0);
  const paint=r=>{const n=Math.round(Math.max(0,Math.min(1,r||0))*bs.length);bs.forEach((b,i)=>b.classList.toggle('on',i<n))};
  const upd=()=>{if(!a||seeking)return;const d=dur();paint(d?a.currentTime/d:0);tm.textContent=fmt(a.paused&&!a.currentTime?d:a.currentTime)};
  const ui=on=>{play.innerHTML=icon(on?'pause':'play',18);play.setAttribute('aria-label',on?'Pause':'Play voice note');if(on)sp.hidden=false};
  const wire=()=>{a=new Audio();a.preload='none';
    a.addEventListener('timeupdate',upd);a.addEventListener('play',()=>{ui(true);if(cur&&cur!==a)cur.pause();cur=a;a.playbackRate=spd});
    a.addEventListener('pause',()=>{ui(false);upd()});a.addEventListener('ended',()=>{a.currentTime=0;paint(0);tm.textContent=fmt(dur());ui(false)});
    a.addEventListener('error',async()=>{if(retried||!a.src)return;retried=true;const was=!a.paused;try{a.src=await src(true);was&&a.play().catch(()=>{})}catch{toast('Could not load the voice note',1)}})};
  /* the link is prepared ahead of the tap (no audio is downloaded yet), so play() runs straight inside the tap, which phones require */
  const prep=()=>warm||(warm=(async()=>{if(!a)wire();a.src=await src(false)})().catch(e=>{warm=null;throw e}));
  if('IntersectionObserver'in window){const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();prep().catch(()=>{})}});io.observe(el)}else prep().catch(()=>{});
  play.onclick=async ev=>{ev.stopPropagation();
    try{if(!a||!a.src)await prep();a.paused?await a.play():a.pause()}catch(er){if(er&&er.name==='NotAllowedError')return;toast('Could not play the voice note',1)}};
  sp.onclick=ev=>{ev.stopPropagation();spd=spd===1?1.5:spd===1.5?2:1;sp.textContent=(spd===1.5?'1.5':spd)+'×';a&&(a.playbackRate=spd)};
  /* seeking: tap or drag the waveform. Recordings made by Chrome have no length header, so the length is found first */
  const seekTo=async r=>{try{if(!a||!a.src)await prep()}catch{return}
    r=Math.max(0,Math.min(1,r));const d=dur();if(!d)return;paint(r);tm.textContent=fmt(r*d);
    if(a.duration===Infinity){seeking=true;a.currentTime=1e101;await new Promise(ok2=>{a.addEventListener('timeupdate',ok2,{once:true});setTimeout(ok2,1500)});seeking=false}
    try{a.currentTime=r*d}catch{}};
  const at=e=>{const b=wave.getBoundingClientRect();return(e.clientX-b.left)/(b.width||1)};
  wave.onpointerdown=e=>{e.stopPropagation();wave.setPointerCapture&&wave.setPointerCapture(e.pointerId);wave._d=true;seekTo(at(e))};
  wave.onpointermove=e=>{if(wave._d)seekTo(at(e))};wave.onpointerup=wave.onpointercancel=()=>{wave._d=false};
  wave.onclick=e=>e.stopPropagation();
  wave.onkeydown=e=>{if(!a||(e.key!=='ArrowLeft'&&e.key!=='ArrowRight'))return;e.preventDefault();const d=dur();d&&seekTo((a.currentTime+(e.key==='ArrowRight'?5:-5))/d)};
  return el}

return{ok,record,player,icon,ext,fmt,MAX_BYTES,MAX,MIN};
})();

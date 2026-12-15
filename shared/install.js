(()=>{
let promptEvent=null,installed=false;
const standalone=()=>installed||matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const ios=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
/* Only show the button once the browser is actually ready to install: a real prompt is available,
   or on iOS, where there is no prompt API and the button instead explains Add to Home Screen. */
const update=()=>{const button=document.getElementById('install-app');if(button)button.hidden=standalone()||(!promptEvent&&!ios())};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;update()});
addEventListener('appinstalled',()=>{installed=true;promptEvent=null;update()});
async function install(){
  if(standalone())return;
  if(!promptEvent){
    if(ios())App.toast('In Safari, tap Share, then Add to Home Screen.',1);
    return;
  }
  const event=promptEvent;promptEvent=null;update();
  try{await event.prompt()}catch(e){App.toast('Could not open the install prompt: '+e.message,1)}
}
/* Shown once, right after the first sign-in on a device: offers to install the app so that
   alerts come from the app itself instead of the browser (no "unsubscribe"/site-settings link). */
function offer(){
  if(standalone()||document.querySelector('.mdl'))return;
  if(promptEvent){
    const m=App.modal(`<div class="list"><h2>Install the app</h2><p class="muted">Install this app on your device for a faster, full-screen experience. Alerts will then come from the app itself instead of the browser.</p><div class="row"><span class="sp"></span><button class="btn" data-later>Not now</button><button class="btn primary" data-go>Install app</button></div></div>`);
    m.querySelector('[data-later]').onclick=()=>m.close();
    m.querySelector('[data-go]').onclick=async()=>{await install();m.close()};
    return;
  }
  if(ios()){
    const m=App.modal(`<div class="list"><h2>Install the app</h2><p class="muted">In Safari, tap Share, then "Add to Home Screen". Open the new icon and sign in again to see alerts.</p><div class="row"><span class="sp"></span><button class="btn primary" data-ok>Got it</button></div></div>`);
    m.querySelector('[data-ok]').onclick=()=>m.close();
  }
}
window.Install={mount:()=>{const button=document.getElementById('install-app');if(button){button.onclick=install;update()}},offer,standalone};
})();

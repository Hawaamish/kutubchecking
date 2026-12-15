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
window.Install={mount:()=>{const button=document.getElementById('install-app');if(button){button.onclick=install;update()}}};
})();

(()=>{
let promptEvent=null,installed=false;
const standalone=()=>installed||matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const update=()=>{const button=document.getElementById('install-app');if(button)button.hidden=standalone()};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;update()});
addEventListener('appinstalled',()=>{installed=true;promptEvent=null;update()});
async function install(){
  if(standalone())return;
  if(!promptEvent){
    const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    App.toast(ios?'In Safari, tap Share, then Add to Home Screen.':'Use your browser menu to install or add this app to your home screen.',1);
    return;
  }
  const event=promptEvent;promptEvent=null;
  try{await event.prompt()}catch(e){App.toast('Could not open the install prompt: '+e.message,1)}
}
window.Install={mount:()=>{const button=document.getElementById('install-app');button.onclick=install;update()}};
})();

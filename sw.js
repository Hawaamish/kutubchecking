/* Phone alerts only. Caches nothing. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('push',e=>{const d=e.data?e.data.json():{};
  e.waitUntil(Promise.all([self.registration.showNotification(d.title||'New notification',{body:d.body||'',tag:d.tag,renotify:!!d.tag,icon:'/icons/192.png',vibrate:[120,60,120],data:{id:d.id}}),
    navigator.setAppBadge?navigator.setAppBadge(d.count||1).catch(()=>{}):null]))});
self.addEventListener('notificationclick',e=>{e.notification.close();const id=e.notification.data?.id;
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(async L=>{
    if(L[0]){await L[0].focus().catch(()=>{});L[0].postMessage({rsOpen:id})}else await clients.openWindow('/?n='+id)}))});

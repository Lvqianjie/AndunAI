const base=new URL(self.registration.scope).pathname
const prefix='andun-static-'+base+'-'
const cache=prefix+'v5'
self.addEventListener('install',event=>event.waitUntil(caches.open(cache).then(c=>c.addAll(['visual/pfd-isometric-base.webp','visual/minimap-topdown.webp','visual/login-hero.webp','visual/equip/equip-tank.webp','visual/equip/equip-pump.webp','visual/equip/equip-valve-gauge.webp','visual/equip/equip-safety-valve.webp','mark.svg','patrol.jpg','control.jpg','packed/steel.ktx2','packed/floor.ktx2'].map(path=>base+path))).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url)
 if(r.method!=='GET'||u.origin!==self.location.origin||!u.pathname.startsWith(base))return
 const path=u.pathname.slice(base.length)
 if(!/^(assets|packed|visual)\//.test(path)&&!['mark.svg','patrol.jpg','control.jpg'].includes(path))return
 event.respondWith(caches.open(cache).then(c=>c.match(r)).then(hit=>hit||fetch(r).then(async response=>{
 if(response.ok&&r.mode!=='navigate'){const c=await caches.open(cache);await c.put(r,response.clone())}
 return response
 })))
})

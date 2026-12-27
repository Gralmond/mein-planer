// Hält die App ohne Internet verfügbar. Zuerst Netz (für Updates), sonst der gespeicherte Stand.
const CACHE="planer-v3";
const DATEIEN=["./","index.html","sync.js","fotos.js","projekte.js","dienstplan.js","vendor/pdf.min.mjs","vendor/pdf.worker.min.mjs","manifest.webmanifest","icon-192.png","icon-512.png"];
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(DATEIEN)))});
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url),schrift=/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if(e.request.method!=="GET"||(u.origin!==location.origin&&!schrift))return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE);
    try{const r=await fetch(e.request,schrift?{}:{cache:"no-cache"});if(r.ok||r.type==="opaque")c.put(e.request,r.clone());return r}
    catch(err){const alt=await c.match(e.request,{ignoreSearch:true});if(alt)return alt;throw err}
  })());
});

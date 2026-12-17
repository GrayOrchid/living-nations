
const prefix='living-nations:'+self.registration.scope
const version=prefix+':8db48fa334b6f072'
const assets=["assets/CanvasPool-xUWFACt7.js","assets/CanvasRenderer-B-F2nZsx.js","assets/RenderTargetSystem-DUqXPsJl.js","assets/WebGLRenderer-Ce_THr0R.js","assets/WebGPURenderer-C2eqB3Cb.js","assets/browserAll-BA7wFXzA.js","assets/canvasUtils-DaClIIV2.js","assets/getTexelRangeRects-BEioW5Tf.js","assets/getTextureBatchBindGroup-B9fSfT7A.js","assets/index-BFXaN3iH.css","assets/index-D0SN5lAt.js","assets/jersey-10-latin-400-normal-B8YT2i2g.woff","assets/jersey-10-latin-400-normal-DrL73VYW.woff2","assets/nunito-cyrillic-ext-wght-normal-D4X5GqEv.woff2","assets/nunito-cyrillic-wght-normal-CY6AOgYE.woff2","assets/nunito-latin-ext-wght-normal-CXYtwYOx.woff2","assets/nunito-latin-wght-normal-BzFMHfZw.woff2","assets/nunito-vietnamese-wght-normal-U01xdrZh.woff2","assets/terrain.worker-BFqgcA6P.js","assets/webworkerAll-CPQhdJx4.js","icon-192.png","icon-512.png","icon-maskable.png","index.html","manifest.webmanifest"]
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(version).then(cache=>cache.addAll(assets)).then(()=>self.skipWaiting()))
})
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix+':')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
})
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return
 const target=req.mode==='navigate'?'index.html':req
 event.respondWith(caches.open(version).then(cache=>cache.match(target,{ignoreVary:true})).then(hit=>hit||fetch(req)))
})

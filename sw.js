/* deja la aplicación guardada en el iPhone para que abra sin internet */
const V='ventita-app-fab0418bbb',CASCO={"./": "7c11a5ca45564b64", "nativo.js": "d617bba585eff9d8", "lector.js": "c81c993431bdccdc", "lector-hilo.js": "6806a16d1df356ad", "lector.wasm": "b03d35cd265123b9", "lista-7e7609d063.json": "1bbd7ca8df22be97", "manifest.webmanifest": "540258b04d6f7ff4", "icono-180.png": "d08108ca81df7ce9", "icono-192.png": "c27656d3f220108d", "icono-512.png": "38dc4c4a3757f44f", "licencias.txt": "528394e1e08fb1f4"};   /* archivo: huella */
const huella=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].slice(0,8).map(x=>x.toString(16).padStart(2,'0')).join('');
/* cada archivo se revisa completo antes de guardarlo: nunca queda uno a medias ni de otra versión.
   Si el internet se corta, lo ya bajado se queda y la siguiente vez solo pide lo que falta; lo que no cambió se toma de la versión anterior */
async function trae(c,u,h){if(await c.match(u))return;
 const bien=async r=>{if(!r||!r.ok)return false;const b=await r.arrayBuffer();if(await huella(b)!==h)return false;await c.put(u,new Response(b,{headers:{'Content-Type':r.headers.get('Content-Type')||''}}));return true};
 for(const k of await caches.keys())if(k!==V&&k.startsWith('ventita-app-')&&await bien(await(await caches.open(k)).match(u)))return;
 if(!await bien(await fetch(new Request(u,{cache:'no-cache'}))))throw new Error('incompleto '+u)}
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(V),L=Object.entries(CASCO);let n=0;
 /* le va diciendo a la página cuánto lleva */
 const dice=async()=>{try{for(const p of await self.clients.matchAll({type:'window',includeUncontrolled:true}))p.postMessage({nueva:Math.floor(n/L.length*100)})}catch{}};
 await Promise.all(L.map(async([u,h])=>{await trae(c,u,h);n++;dice()}))})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('ventita-app-')&&k!==V)await caches.delete(k);await self.clients.claim()})()));
/* si el iPhone cerró la app justo al cambiar de versión, aquí se borra lo que quedó de la anterior; nunca toca una que se esté instalando */
const limpia=async()=>{const k=(await caches.keys()).filter(k=>k.startsWith('ventita-app-')&&k!==V),r=self.registration;if(r.installing||r.waiting)return;for(const x of k)await caches.delete(x)};
/* la página avisa cuando ya no se está usando: ahí entra la versión nueva */
self.addEventListener('message',e=>{if(e.data==='pasa')self.skipWaiting()});
const foto=x=>new Promise((ok,no)=>{const r=indexedDB.open('ventita',1);r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('fotos')};r.onerror=()=>no(r.error);
 r.onsuccess=()=>{const d=r.result,g=d.transaction('fotos').objectStore('fotos').get(x);g.onsuccess=()=>{d.close();ok(g.result)};g.onerror=()=>{d.close();no(g.error)}}});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),raiz=self.registration.scope;if(e.request.method!=='GET'||!u.href.startsWith(raiz))return;
 const p=u.href.slice(raiz.length).split(/[?#]/)[0],f=/^fotos\/([A-Za-z0-9-]{8,64})\.jpg$/.exec(p);
 if(f)return e.respondWith(foto(f[1]).then(b=>b?new Response(b,{headers:{'Content-Type':'image/jpeg'}}):new Response('',{status:404}),()=>new Response('',{status:500})));
 if(e.request.mode==='navigate')e.waitUntil(new Promise(r=>setTimeout(r,4000)).then(limpia));
 if(p.startsWith('catalogo/'))return;   /* de eso se encarga la página */
 e.respondWith((async()=>{const c=await caches.open(V);return await c.match(e.request.mode==='navigate'?raiz:e.request,{ignoreSearch:true})||fetch(e.request)})())});

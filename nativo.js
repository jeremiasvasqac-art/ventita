/* Ventita para iPhone: hace lo mismo que la parte de Android (guardar, leer códigos, fotos, respaldo), con lo que trae Safari.
   Todo vive en el iPhone: los datos y las fotos en IndexedDB, el catálogo en la caché. */
(()=>{
const D=document,id=x=>D.getElementById(x);
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const puesta=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
const LS={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}}};
const espera=ms=>new Promise(r=>setTimeout(r,ms));
const muestra=x=>{for(const e of D.querySelectorAll('#entra>[data-e]'))e.hidden=e.dataset.e!==x};
const el=h=>{const d=D.createElement('div');d.innerHTML=h;return d.firstElementChild};

/* Safari y el icono de inicio guardan por separado: si no está instalada, solo se enseña cómo instalarla */
if(!puesta){if(ios)navigator.serviceWorker?.register('sw.js').catch(()=>{});const u=navigator.userAgent;for(const e of D.querySelectorAll('.dentro'))e.hidden=!/FBAN|FBAV|Instagram|Messenger|musical_ly|TikTok|Bytedance|Snapchat|Twitter|Line\/|; wv\)/.test(u);
 /* Chrome en "sitio de computadora" dice que es Linux: si es de tocar, es un Android */
 const android=/Android/.test(u)||/Linux/.test(u)&&navigator.maxTouchPoints>0,aqui=location.href.split(/[?#]/)[0],q=x=>D.getElementById(x);
 q('enChrome').href='intent://'+aqui.replace(/^https?:\/\//,'')+'#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(aqui+'Ventita.apk')+';end';
 q('bajaApk').addEventListener('click',()=>{q('bajando').hidden=q('noBaja').hidden=false});
 q('copiaLink').onclick=async e=>{e.preventDefault();try{await navigator.clipboard.writeText(aqui);e.target.textContent='Link copiado'}catch{prompt('Copia este link:',aqui)}};
 return muestra(ios?'pasos':android?'android':'otro')}
if(!('showModal'in(self.HTMLDialogElement?.prototype||{}))||!Object.hasOwn||!self.indexedDB||!self.WebAssembly)return muestra('viejo');
const tarda=setTimeout(()=>muestra('abre'),700);

/* ---------- red: aguanta internet lento, que se corta, o que dice que hay y no jala ---------- */
/* los archivos de la app ya instalada salen de lo guardado: no prueban que haya internet */
const deRed=u=>/^(https:|catalogo\/)/.test(u)||!navigator.serviceWorker?.controller;
/* corta solo si pasa un rato sin que llegue nada; si llega poco a poco, la deja terminar */
async function baja(u,op={},quieto=20000){const c=new AbortController();let t=setTimeout(()=>c.abort(),quieto);
 try{const r=await fetch(u,{...op,signal:c.signal});if(!r.ok)throw Object.assign(new Error('HTTP '+r.status),{http:r.status});
  const p=[],l=r.body.getReader();for(;;){clearTimeout(t);t=setTimeout(()=>c.abort(),quieto);const{done,value}=await l.read();if(done)break;p.push(value)}
  if(dormidos&&deRed(u))dispatchEvent(new Event('hayred'));return new Blob(p,{type:r.headers.get('Content-Type')||''})}finally{clearTimeout(t)}}
/* espera para volver a intentar: sigue en cuanto regresa el internet, en cuanto otra descarga lo logra, en cuanto se vuelve a abrir la app, o al rato */
let dormidos=0;const vuelveRed=ms=>new Promise(ok=>{dormidos++;const v=()=>{if(!D.hidden)f()},f=()=>{dormidos--;clearTimeout(t);removeEventListener('online',f);removeEventListener('hayred',f);D.removeEventListener('visibilitychange',v);ok()},t=setTimeout(f,ms);addEventListener('online',f);addEventListener('hayred',f);D.addEventListener('visibilitychange',v)});
const sello=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()))].slice(0,8).map(x=>x.toString(16).padStart(2,'0')).join('');
async function insiste(u,como){for(let i=0;;i++)try{return await(await baja(u))[como]()}catch(e){console.warn(u,String(e));await vuelveRed(Math.min(20000,1000*2**i))}}

/* ---------- guardado ---------- */
let base;
const abreBase=()=>base||=new Promise((ok,no)=>{const r=indexedDB.open('ventita',1),t=setTimeout(()=>{base=null;no(new Error('la base no abre'))},8000);
 r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('fotos')};
 r.onsuccess=()=>{clearTimeout(t);const d=r.result;d.onclose=()=>{base=null};d.onversionchange=()=>{d.close();base=null};ok(d)};
 r.onerror=()=>{clearTimeout(t);base=null;no(r.error)}});
async function tx(cajones,modo,f){for(let i=0;;i++)try{const d=await abreBase();
  return await new Promise((ok,no)=>{const t=d.transaction(cajones,modo,modo==='readwrite'?{durability:'strict'}:{});let r;t.oncomplete=()=>ok(typeof r==='function'?r():r instanceof IDBRequest?r.result:undefined);t.onerror=t.onabort=()=>no(t.error||new Error('no se guardó'));r=f(t)})}
 catch(e){base=null;if(i>1||e?.name==='QuotaExceededError')throw e;await espera(200*(i+1))}}   /* iOS a veces corta la conexión al volver a la app: se abre otra vez */
let datos={};
const pon=c=>{const k=datos[c.k]||={};if(c.d==null)delete k[c.id];else k[c.id]=c.d};
/* diario: cada cambio queda anotado al instante y se borra de ahí cuando ya está en la base */
let diario=[],escribiendo=false,fallo=false;
const anota=()=>LS.set('ventita-diario',diario.length?JSON.stringify(diario):null);
async function vuelca(){if(escribiendo)return;escribiendo=true;
 try{while(diario.length){const n=diario.length,l=diario.slice(0,n).flat();
   await tx(['docs'],'readwrite',t=>{const s=t.objectStore('docs');for(const c of l){const k=c.k+'/'+c.id;if(c.d==null)s.delete(k);else s.put(c,k)}});
   diario.splice(0,n);anota()}
  if(fallo){fallo=false;self.__falla?.(false)}}
 catch(e){console.error('guarda',e);fallo=true;self.__falla?.(true);setTimeout(vuelca,5000)}
 finally{escribiendo=false}}
async function carga(){const l=await tx(['docs'],'readonly',t=>t.objectStore('docs').getAll());l.forEach(pon);
 try{diario=JSON.parse(LS.get('ventita-diario'))||[]}catch{diario=[]}
 diario.flat().forEach(pon);if(diario.length)vuelca()}

/* ---------- avisos ---------- */
let tA;const avisa=(m,ms=4000)=>{const t=id('toast');t.textContent=m;t.hidden=false;clearTimeout(tA);tA=setTimeout(()=>t.hidden=true,ms)};
/* Safari marca el primer botón al abrir una ventana, como si ya se hubiera tocado: se le quita */
const SM=HTMLDialogElement.prototype.showModal;HTMLDialogElement.prototype.showModal=function(){SM.call(this);const a=D.activeElement;if(a?.tagName==='BUTTON')a.blur()};
/* ventana con un botón: iOS solo deja compartir justo después de un toque */
const ventana=(titulo,texto,b)=>new Promise(ok=>{const d=el('<dialog><div class="stackv"><h2></h2><p class="soft"></p><button class="go"></button><button class="link">Cerrar</button></div></dialog>');let si=false;
 d.querySelector('h2').textContent=titulo;d.querySelector('p').textContent=texto;const[a,c]=d.querySelectorAll('button');a.textContent=b;
 a.onclick=()=>{si=true;ok(true);d.close()};c.onclick=()=>d.close();d.onclose=()=>{d.remove();if(!si)ok(false)};D.body.append(d);d.showModal()});

/* ---------- lector de códigos: en otro hilo, para no trabar la pantalla ---------- */
/* saca el número del producto de cualquier tipo de código */
const DV=d=>{let s=0;for(let i=d.length-2,p=3;i>=0;i--,p=4-p)s+=d[i]*p;return(10-s%10)%10===+d[d.length-1]};
const huella=t=>{let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
 a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);return(4294967296*(2097151&b)+(a>>>0)).toString(36).toUpperCase().padStart(11,'0')};
const DOS=/^(QR|Micro|RMQR|DataMatrix|Aztec|PDF|Compact)/,FIRMES=/^(EAN13|UPCA|Code128)$/;
/* regresa {rawValue, format, lento}; lento = pide más lecturas iguales antes de darlo por bueno. s: ya quedó confirmado con la segunda lectura */
function saca(t,f,s){t=t.trim();
 if(/^VENTITA1[0-9A-F]{32}$/.test(t))return{rawValue:t,format:'qr',lento:true};   /* el de unir otro teléfono va completo */
 const corto=n=>{n=n.replace(/^0+/,'');return n.length<9?n.padStart(8,'0'):n.length<14?n.padStart(13,'0'):n};
 if(/^(EAN13|UPCA)$/.test(f))return{rawValue:t,format:'ean_13'};if(f==='EAN8')return{rawValue:t,format:'ean_8',lento:!s};if(f==='UPCE')return{rawValue:t,format:'upc_e',lento:!s};
 /* GS1: el número viene adentro, a veces con lote o caducidad: (01)07501… o …/01/07501… */
 const g=/^(?:\]\w\d)?\(?01\)?(\d{14})(?=\D|$|\d\d)/.exec(t)||(DOS.test(f)&&/\/01\/(\d{8,14})(?:[/?#]|$)/.exec(t))||((/^ITF/.test(f)||DOS.test(f))&&/^(\d{14}|\d{12,13}|\d{8})$/.exec(t));
 if(g&&DV(g[1].padStart(14,'0')))return{rawValue:corto(g[1]),format:'ean_13',lento:!(FIRMES.test(f)||s&&(DOS.test(f)||g[1].length===14))};
 if(DOS.test(f)&&(t.length>24||!/^[\w .+$%-]+$/.test(t)))return{rawValue:'QR'+huella(t),format:'qr',lento:true};
 return{rawValue:t.slice(0,60),format:'code_128',lento:!FIRMES.test(f)}}
let piezas,hilo,nl=0,malas=0,directo;const pend=new Map();
/* el lector se deja completo en memoria desde que abre: ya no depende de la conexión */
const PIEZAS={'lector.js':'text/javascript','lector-hilo.js':'text/javascript','lector.wasm':'application/wasm'};
const traePiezas=()=>piezas||=Promise.all(Object.keys(PIEZAS).map(u=>insiste(u,u.endsWith('.wasm')?'arrayBuffer':'text')));
const guion=u=>new Promise((ok,no)=>{const s=D.createElement('script');s.src=u;s.onload=ok;s.onerror=()=>no(new Error(u));D.head.append(s)});
async function prendeLector(){const[a,b,wasm]=await traePiezas();if(hilo)return;
 const u=URL.createObjectURL(new Blob([a,'\n;',b],{type:'text/javascript'}));hilo=new Worker(u);
 hilo.onmessage=e=>{const f=pend.get(e.data.n);pend.delete(e.data.n);if(e.data.mal){malas++;f?.([]);apagaLector()}else{malas=0;f?.(e.data.r)}};
 hilo.onerror=e=>{e.preventDefault?.();console.error('lector',e.message);malas++;apagaLector()};
 hilo.postMessage({wasm})}
function apagaLector(){hilo?.terminate();hilo=null;for(const f of pend.values())f([]);pend.clear()}
async function detecta(c,todo){const i=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height);let r;
 if(malas&&!directo)await espera(Math.min(4000,250*2**malas));
 if(malas>1&&!directo){const w=(await traePiezas())[2];await guion('lector.js');await guion('lector-hilo.js');lectorVentita.prepara(w);directo=lectorVentita.lee}
 if(directo)r=await directo(i,todo);
 else{if(!hilo){const l=id('lee'),t=setTimeout(()=>{l.textContent='Preparando el lector de códigos…'},900);await prendeLector();clearTimeout(t);if(/^Preparando/.test(l.textContent))l.textContent='Pon el código dentro del cuadro'}
  const n=++nl;r=await new Promise(ok=>{const t=setTimeout(()=>{if(pend.has(n)){malas++;apagaLector()}},15000);pend.set(n,x=>{clearTimeout(t);ok(x)});hilo.postMessage({n,b:i.data.buffer,w:c.width,h:c.height,todo},[i.data.buffer])})}
 if(!r.length){if(!todo&&Date.now()-leyo>45000)await espera(90);return[]}   /* si lleva rato sin escanear, descansa para no gastar pila */
 if(todo){for(const l of r){const x=saca(l.t,l.f,l.s);if(l.s||await conoce(x.rawValue))return[x]}return[]}   /* una foto dudosa no se da por buena: prueba otro tamaño o pide otra foto */
 leyo=Date.now();return juzga(r[0],leyo)}
/* ¿se le cree a esta lectura? Solo si la segunda lectura la confirmó (l.s), si es el mismo código de hace un momento
   o si es una duda razonable (l.q) y el número ya existe en tus productos o en el catálogo. Que se repita no cuenta: con un código borroso el mismo error sale igualito en todos los cuadros */
const leidos=[],sabe=new Map();let leyo=Date.now(),dado;
async function conoce(c){if(!sabe.has(c)){if(sabe.size>500)sabe.clear();sabe.set(c,false);await Promise.race([espera(60),Promise.resolve(self.__conoce?.(c)).then(si=>si?sabe.set(c,true):sabe.delete(c),()=>sabe.delete(c))])}return sabe.get(c)}
async function juzga(l,t){const x=saca(l.t,l.f,l.s),c=x.rawValue;if(!l.s&&c!==dado&&!(l.q&&await conoce(c)))return[];dado=c;
 /* si hace un momento leyó otro código distinto, pide más lecturas para no equivocarse de producto */
 while(leidos.length&&t-leidos[0][1]>700)leidos.shift();if(leidos.some(y=>y[0]!==x.rawValue))x.lento=true;leidos.push([x.rawValue,t]);return[x]}

/* ---------- cámara ---------- */
/* los iPhone nuevos no enfocan de muy cerca: con acercamiento se lee bien a una cuarta de distancia */
const aj=new WeakMap();
const ajusta=(t,x)=>{const a={...aj.get(t),...x};aj.set(t,a);return t.applyConstraints({width:{ideal:1920},height:{ideal:1080},advanced:Object.entries(a).map(([k,v])=>({[k]:v}))}).catch(()=>{})};
const acerca=(f,z)=>{const t=f?.getVideoTracks()[0],c=t?.getCapabilities?.()?.zoom;if(c&&c.max>=2)ajusta(t,{zoom:Math.max(c.min||1,z)})};
/* si al volver a la app la imagen se quedó congelada, la prende otra vez */
let tv=-1,quieta=0,intentos=0;
setInterval(()=>{const v=id('vid'),on=v?.srcObject&&!id('visor').hidden&&!D.hidden;if(!on){tv=-1;quieta=0;return}
 if(v.paused)v.play().catch(()=>{});
 if(v.currentTime!==tv){tv=v.currentTime;quieta=0;intentos=0;return}
 if(++quieta>=3&&intentos<3){quieta=0;intentos++;id('camOff').click();setTimeout(()=>id('camOn').click(),300)}},1500);
/* el sonido solo se activa con un toque en iOS */
const AC=self.AudioContext;if(AC){let a;self.AudioContext=function(...x){return a=new AC(...x)};addEventListener('pointerup',()=>{if(a&&a.state!=='running')a.resume().catch(()=>{})},true)}
/* el teclado tapa la parte de abajo: se deja espacio para poder llegar al último campo */
const vv=self.visualViewport;vv?.addEventListener('resize',()=>{const k=innerHeight-vv.height*vv.scale;D.documentElement.style.setProperty('--teclado',(k>120?Math.round(k):0)+'px')});

/* ---------- fotos ---------- */
const deB64=b=>{const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<u.length;i++)u[i]=s.charCodeAt(i);return u};
const aB64=b=>{const u=new Uint8Array(b);let s='';for(let i=0;i<u.length;i+=8190)s+=btoa(String.fromCharCode.apply(null,u.subarray(i,i+8190)));return s};
const nuevoId=()=>crypto.randomUUID?.()||[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('');
const leeFoto=x=>tx(['fotos'],'readonly',t=>t.objectStore('fotos').get(x));

/* las fotos salen de lo guardado en el iPhone. Mientras la aplicación termina de instalarse se sacan directo, sin pedir nada a internet */
const urls=new Map(),urlFoto=x=>urls.get(x)||(navigator.serviceWorker?.controller?'fotos/'+x+'.jpg':'data:,'+x);
D.addEventListener('error',e=>{const i=e.target,m=/(?:\/fotos\/|^data:,)([A-Za-z0-9-]{8,64})(?:\.jpg)?$/.exec(i.src||'');if(m)leeFoto(m[1]).then(b=>{if(!b)return;if(!urls.has(m[1]))urls.set(m[1],URL.createObjectURL(new Blob([b],{type:'image/jpeg'})));i.src=urls.get(m[1]);i.style.visibility=''},()=>{})},true);

/* ---------- buscar en internet: solo se manda el número del código ---------- */
async function cuadra(b){const u=URL.createObjectURL(b),im=new Image();try{im.src=u;await im.decode();const m=Math.max(im.naturalWidth,im.naturalHeight);if(m<40)return null;
  const c=D.createElement('canvas'),e=480/m,w=im.naturalWidth*e,h=im.naturalHeight*e;c.width=c.height=480;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,480,480);x.drawImage(im,(480-w)/2,(480-h)/2,w,h);
  return c.toDataURL('image/jpeg',.82).split(',')[1]}finally{URL.revokeObjectURL(u)}}
/* código de la caja de mayoreo (14 números): se busca el producto que trae adentro */
const adentro=c=>{if(!/^[1-9]\d{13}$/.test(c))return'';const d=c.slice(1,13);let s=0;for(let i=0;i<12;i++)s+=d[i]*(i%2?3:1);return d+(10-s%10)%10};
async function busca(cod){const r={},caja=adentro(cod),code=caja||cod,op={credentials:'omit',referrerPolicy:'no-referrer'};if(!/^(\d{8}|\d{13})$/.test(code))return r;
 try{const p=JSON.parse(await(await baja(`https://world.openfoodfacts.org/api/v2/product/${code}?product_type=all&fields=product_name,brands,quantity,image_front_url`,op,12000)).text()).product;let n=(p?.product_name||'').trim();if(!n)return r;
  const m=(p.brands||'').split(',')[0].trim(),q=(p.quantity||'').trim().replace(/\s*[e℮]$/,'');
  if(m&&!n.toLowerCase().includes(m.toLowerCase()))n=m+' '+n;if(q&&q.length<16&&!n.includes(q))n+=' '+q;
  Object.assign(r,{nombre:(caja?'Caja de ':'')+n,de:'Open Food Facts',fuente:'https://world.openfoodfacts.org/product/'+code});
  if(/^https?:/.test(p.image_front_url||''))try{const b=await cuadra(await baja(p.image_front_url.replace(/^http:/,'https:'),op,12000));if(b)r.foto=b}catch(e){if(!e.http)r.sinRed=true}
 }catch(e){if(e.http!==404&&e.http!==400)r.sinRed=true}
 return r}

/* ---------- compartir y respaldo ---------- */
async function comparte(d,seguro){if(!navigator.share){try{await navigator.clipboard.writeText(d.text||'');avisa('Copiado. Pégalo en WhatsApp.')}catch{avisa('No se pudo compartir')}return false}
 try{await navigator.share(d);return true}catch(e){if(e.name==='AbortError')return false;
  if(e.name==='NotAllowedError'&&!seguro)return await ventana('Ya está listo','Toca para escoger a dónde mandarlo.','Mandar')?comparte(d,true):false;
  avisa('No se pudo compartir');return false}}
const hoy=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
/* el mismo archivo que hace la versión de Android: sirve para pasarse de uno a otro */
async function hazRespaldo(){const usa=new Set(Object.values(datos.productos||{}).map(p=>p.img)),ids=(await tx(['fotos'],'readonly',t=>t.objectStore('fotos').getAllKeys())).filter(x=>usa.has(x)),p=['{"caja":1,"fecha":'+Date.now()+',"datos":'+JSON.stringify(JSON.stringify({...datos,par:undefined}))+',"fotos":{'];
 for(let i=0,n=0;i<ids.length;i+=50){const g=IDBKeyRange.bound(ids[i],ids[Math.min(i+49,ids.length-1)]),[k,v]=await tx(['fotos'],'readonly',t=>{const s=t.objectStore('fotos'),a=s.getAllKeys(g),b=s.getAll(g);return()=>[a.result,b.result]}),l=[];
  k.forEach((x,j)=>{if(usa.has(x))l.push((n++?',':'')+JSON.stringify(x+'.jpg')+':"',aB64(v[j]),'"')});p.push(new Blob(l));if(i%500===450)avisa(`Preparando el respaldo… ${Math.round(i/ids.length*100)}%`,60000)}
 p.push('}}');const n='ventita-respaldo-'+hoy()+'.json',f=new File(p,n,{type:'application/json'});
 /* comprimido, si este iPhone sabe hacerlo y dejar mandarlo; si no, como antes */
 if(self.CompressionStream&&self.DecompressionStream)try{const z=new File([await new Response(f.stream().pipeThrough(new CompressionStream('gzip'))).blob()],n+'.gz',{type:'application/gzip'});if(z.size>20&&(!navigator.canShare?.({files:[f]})||navigator.canShare({files:[z]})))return z}catch(e){console.warn('comprime',String(e))}
 return f}
async function respalda(){avisa('Preparando el respaldo…',60000);let f,ok=false;try{f=await hazRespaldo()}catch(e){console.error(e);return avisa('No se pudo hacer el respaldo')}
 if(navigator.canShare?.({files:[f]}))ok=await comparte({files:[f]});
 else{const a=D.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);ok=true}
 if(ok){LS.set('ventita-respaldo',String(Date.now()));avisa('Respaldo hecho. Guárdalo donde no se pierda.')}}
/* lee el archivo por partes: uno con miles de fotos no cabe de golpe en la memoria del iPhone */
async function leeRespaldo(f,guarda){const m=new Uint8Array(await f.slice(0,2).arrayBuffer());if(m[0]===0x1f&&m[1]===0x8b){if(!self.DecompressionStream)throw new Error('sin descomprimir');f=await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).blob()}
 const T=4e6,dec=new TextDecoder();let pos=0,b='',i,g=[];
 const mas=async()=>{if(pos>=f.size)return false;const x=await f.slice(pos,pos+T).arrayBuffer();pos+=T;b+=dec.decode(x,{stream:pos<f.size});if(f.size>T)avisa(`Recuperando… ${Math.min(99,Math.round(pos/f.size*100))}%`,60000);return true};
 const M=/,\s*"fotos"\s*:\s*\{/;while((i=b.search(M))<0&&await mas());
 const j=JSON.parse(i<0?b:b.slice(0,i)+'}');if(j.caja!==1||typeof j.datos!=='string')throw new Error('no es respaldo');
 const d=JSON.parse(j.datos),l=[];if(!d||typeof d!=='object'||Array.isArray(d))throw new Error('no es respaldo');
 for(const k in d)if(k!=='par')for(const n in d[k]){if(!d[k][n]||typeof d[k][n]!=='object')throw new Error('no es respaldo');l.push({k,id:n,d:d[k][n]})}
 if(i<0)return l;
 const R=/\s*,?\s*"([^"\\]{1,90})"\s*:\s*"([A-Za-z0-9+/=]*)"/y;let u=i+M.exec(b.slice(i,i+60))[0].length;
 for(;;){R.lastIndex=u;const m=R.exec(b);if(m){u=R.lastIndex;const k=/^([A-Za-z0-9-]{8,64})\.jpg$/.exec(m[1]);if(k&&m[2])g.push([k[1],deB64(m[2]).buffer]);if(g.length>=50){await guarda(g);g=[]}continue}
  b=b.slice(u);u=0;if(pos>=f.size&&/^\s*\}\s*\}\s*$/.test(b))break;if(!await mas())throw new Error('incompleto')}
 if(g.length)await guarda(g);return l}
/* las fotos se agregan primero; lo demás se cambia al final y de un solo golpe, solo si el archivo está completo y sano */
async function restaura(f){avisa('Recuperando…',60000);let antes,nuevas=[],l;const cupo=e=>e?.name==='QuotaExceededError';
 try{antes=new Set(await tx(['fotos'],'readonly',t=>t.objectStore('fotos').getAllKeys()));
  l=await leeRespaldo(f,g=>{for(const[k]of g)if(!antes.has(k))nuevas.push(k);return tx(['fotos'],'readwrite',t=>{const s=t.objectStore('fotos');for(const[k,b]of g)s.put(b,k)})});
  while(escribiendo)await espera(50);escribiendo=true;
  await tx(['docs'],'readwrite',t=>{const s=t.objectStore('docs');s.clear();for(const c of l)s.put(c,c.k+'/'+c.id)});
  diario=[];anota();LS.set('ventita-aviso','Respaldo recuperado');location.reload()}
 catch(e){console.warn('recupera',e);if(l){escribiendo=false;vuelca()}
  if(nuevas.length)tx(['fotos'],'readwrite',t=>{for(const k of nuevas)t.objectStore('fotos').delete(k)}).catch(()=>{});
  avisa(e?.message==='sin descomprimir'?'Para abrir este respaldo actualiza tu iPhone: Ajustes, General, Actualización de software.':cupo(e)?'No cupo el respaldo en el iPhone. No se cambió nada.':l?'No se pudo recuperar el respaldo. No se cambió nada.':'Ese archivo no es un respaldo de Ventita, o está incompleto. No se cambió nada.',6000)}}

self.Nativo={
 todo:()=>JSON.stringify(datos),
 guarda(t){const l=JSON.parse(t);l.forEach(pon);diario.push(l);anota();vuelca();return true},
 detecta,ajusta,acerca,catalogo,urlFoto,
 sinRed:()=>etapa==='lleno'?'Ventita funciona sin internet, pero no cupieron todas las fotos del catálogo.':etapa==='nombres'||etapa==='instala'?(usa!==CAT?'Ventita funciona sin internet. Está bajando productos nuevos.':`Todavía se está preparando${avance?`: ${avance}%`:''}. Déjala abierta con internet.`):etapa==='fotos'?`Ventita ya funciona sin internet. Faltan fotos del catálogo: va en ${avance}%.`:'Ventita está completa y funciona sin internet.',
 fotosIds:async()=>JSON.stringify(await tx(['fotos'],'readonly',t=>t.objectStore('fotos').getAllKeys())),
 async sacaFoto(i){const b=await leeFoto(i);return b?aB64(b):''},
 async ponFoto(i,b){try{await tx(['fotos'],'readwrite',t=>{t.objectStore('fotos').put(deB64(b).buffer,i)});return true}catch(e){console.error('foto',e);return false}},
 async guardaFoto(b){const i=nuevoId();try{await tx(['fotos'],'readwrite',t=>{t.objectStore('fotos').put(deB64(b).buffer,i)});return i}catch(e){console.error('foto',e);return''}},
 busca(code,i){busca(code).catch(()=>({})).then(r=>self.__busca?.(i,r))},
 comparte(t){comparte({text:t})},
 async comparteImagen(b){const d={files:[new File([deB64(b)],'ticket.png',{type:'image/png'})]};if(navigator.canShare?.(d))return comparte(d);const a=D.createElement('a');a.href='data:image/png;base64,'+b;a.download='ticket.png';a.click()},
 async comparteFoto(i,t){let b;try{b=await leeFoto(i)}catch{}if(!b)return comparte({text:t});
  const d={files:[new File([b],'producto.jpg',{type:'image/jpeg'})],text:t};comparte(navigator.canShare?.(d)?d:{text:t})},
 respalda,
 /* el selector va dentro de la página: Safari a veces no avisa si está suelto */
 recupera(){id('elige')?.remove();const i=D.createElement('input');i.id='elige';i.type='file';i.hidden=true;i.onchange=()=>{const f=i.files[0];i.remove();if(f)restaura(f)};D.body.append(i);i.click()},
 ultimoRespaldo:()=>LS.get('ventita-respaldo')||'',
 async ajustes(){if(await ventana('Falta el permiso de la cámara','Cierra Ventita por completo, ábrela otra vez y toca Permitir. Si no te pregunta: en Ajustes del iPhone busca Safari, entra a Cámara y escoge Permitir.','Probar otra vez'))location.reload()}
};

/* ---------- catálogo: se guarda completo en el iPhone para usarla sin internet ----------
   Se baja archivo por archivo, primero los nombres y luego las fotos. Si se corta, sigue donde se quedó.
   Cuando hay catálogo nuevo, se sigue usando el anterior hasta que el nuevo esté completo. */
const CAT='ventita-catalogo-7e7609d063';let usa=CAT,lista,prisa=0,avance=0,listaRed=false,etapa='nombres';
const cajaCat=n=>caches.open(n).catch(()=>null);
async function escogeCatalogo(){try{const v=LS.get('ventita-catalogo'),k=await caches.keys();if(v&&v!==CAT&&k.includes(v))usa=v;for(const x of k)if(x.startsWith('ventita-catalogo-')&&x!==CAT&&x!==usa)caches.delete(x)}catch{}}
const traeLista=()=>lista||=insiste('lista-7e7609d063.json','text').then(JSON.parse).then(l=>new Map(l.map(x=>[x[0],x])));
async function delServidor(f,quieto){const x=(await Promise.race([traeLista(),espera(quieto).then(()=>{throw new Error('sin lista')})])).get(f),b=await baja('catalogo/'+f,{cache:'no-cache'},quieto);if(!x||await sello(b)!==x[2])throw new Error('incompleto '+f);
 const c=await cajaCat(CAT);try{await c?.put('catalogo/'+f,new Response(b,{headers:{'Content-Type':b.type}}))}catch(e){if(e?.name==='QuotaExceededError')e.lleno=true;if(quieto>15000)throw e}return b}
/* lo que se ocupa en este momento va antes que lo que se baja de fondo */
async function catalogo(f){const r=await(await cajaCat(usa))?.match('catalogo/'+f);if(r)return r.blob();if(usa!==CAT)throw new Error('no está '+f);prisa++;try{return await delServidor(f,10000)}finally{prisa--}}
/* mientras baja la primera vez, la pantalla no se apaga: si se bloquea el iPhone, la descarga se detiene */
let vela;const despierta=async si=>{try{if(!si){vela?.release();vela=null}else if(!D.hidden)vela=await navigator.wakeLock?.request('screen')}catch{}};
/* la barra sale desde que abre, mide siempre lo mismo y no se quita sola: si no, movería los botones justo cuando los vas a tocar */
let barra;function ponBarra(){if(barra)return;barra=el('<div id="baja" role="status"><div class="wrap"><span>Ya puedes usarla. Lista para usar sin internet: 0%</span><button class="link">Ocultar</button><progress max="100"></progress></div></div>');barra.querySelector('button').onclick=()=>barra.remove();D.querySelector('header').after(barra)}
async function bajaCatalogo(){const c=await cajaCat(CAT);if(!c){etapa='lleno';barra?.remove();return}
 const L=[...(await traeLista()).values()],foto=x=>x[0][0]==='f',nombre=x=>!foto(x),peso=l=>l.reduce((s,x)=>s+x[1],0);
 const hay=new Set((await c.keys()).map(r=>new URL(r.url).pathname.split('/').pop()));let falta=L.filter(x=>!hay.has(x[0])),corte=false,b,t,p;
 const va=f=>{const T=peso(L.filter(f));return T?Math.floor((T-peso(falta.filter(f)))/T*100):100};
 const pinta=()=>{etapa=falta.some(nombre)?'nombres':!listaRed?'instala':falta.length?'fotos':'';if(etapa!=='nombres')LS.set('ventita-nombres',CAT);avance=etapa==='instala'?99:va(etapa==='nombres'?nombre:foto);
  if(b){p.value=avance;t.textContent=corte?`Internet débil. Sigue sola en cuanto se pueda: ${avance}%`:usa!==CAT?`Bajando productos nuevos: ${avance}%`:etapa==='fotos'?`Ya funciona sin internet. Bajando las fotos: ${avance}%`:`Ya puedes usarla. Lista para usar sin internet: ${avance}%`}};
 /* la barra sale mientras faltan los nombres; si solo faltan fotos de otro día, se bajan sin molestar */
 if(falta.some(nombre)||falta.length&&!hay.size){ponBarra();b=barra;t=b.querySelector('span');p=b.querySelector('progress');despierta(true);D.addEventListener('visibilitychange',()=>{if(falta.length&&etapa!=='lleno')despierta(true)})}else barra?.remove();
 /* al terminar se quita cuando no estorba: al abrirse una ventana encima (cobrar, producto nuevo), al cambiar de pantalla o al salir de la app */
 const acaba=x=>{p.style.visibility='hidden';t.textContent=x;D.addEventListener('visibilitychange',()=>b.remove(),{once:true});const d=id('dlg'),tapa=()=>{if(d.open)b.remove()};tapa();new MutationObserver(tapa).observe(d,{attributes:true,attributeFilter:['open']});D.querySelector('.foot').addEventListener('click',e=>{if(e.target.closest('nav'))b.remove()},true)};
 pinta();let seguidas=0,lleno=false,ultimo=Date.now();const cola=[...falta],reloj=setInterval(()=>{if(!corte&&Date.now()-ultimo>12000){corte=true;pinta()}},3000);
 const uno=async()=>{while(cola.length&&!lleno){if(prisa){await espera(150);continue}const x=cola.shift();
   try{await delServidor(x[0],25000);falta=falta.filter(y=>y!==x);seguidas=0;ultimo=Date.now();corte=false;pinta()}
   catch(e){if(e.lleno||e?.name==='QuotaExceededError'){lleno=true;return}foto(x)?cola.push(x):cola.unshift(x);
    /* una falla suelta se repite al instante; si fallan varias seguidas, espera a que mejore el internet */
    if(++seguidas<6)await espera(150*seguidas);else{corte=true;pinta();await vuelveRed(Math.min(12000,1000*2**((seguidas-6)>>2)))}}}};
 while(falta.length&&!lleno)await Promise.all([uno(),uno(),uno(),uno()]);
 clearInterval(reloj);corte=false;
 if(lleno){etapa='lleno';despierta(false);if(b)acaba('Hay poco espacio: sin internet no saldrán todas las fotos.');return}
 LS.set('ventita-catalogo',CAT);while(!listaRed)await espera(500);pinta();despierta(false);
 if(b)acaba(usa!==CAT?'Listo. Lo nuevo sale la próxima vez que la abras.':'Listo. Ventita ya funciona sin internet.')}
/* deja guardada la aplicación misma; si el internet falla a medias, insiste */
async function instala(){const W=navigator.serviceWorker;if(!W)return;
 if(!W.controller)try{const c=await caches.open('ventita-app-previa'),p=await traePiezas();await Promise.all(Object.entries(PIEZAS).map(([u,t],i)=>c.put(u,new Response(p[i],{headers:{'Content-Type':t}}))))}catch{}   /* lo que ya bajó no se baja dos veces */
 for(let i=0;;i++){try{const r=await W.register('sw.js'),w=r.active||r.waiting||r.installing;
   if(r.active||await new Promise(f=>{const v=()=>{if(w.state==='activated')f(true);else if(w.state==='redundant')f(false)};w.addEventListener('statechange',v);v()})){listaRed=true;alDia(r);return}}catch(e){console.warn('instala',String(e))}
  await vuelveRed(Math.min(20000,3000*2**i))}}
/* una versión nueva se baja sola y entra cuando no se está usando */
function alDia(r){let visto=Date.now();D.addEventListener('visibilitychange',()=>{if(D.hidden)r.waiting?.postMessage('pasa');else if(Date.now()-visto>216e5){visto=Date.now();r.update().catch(()=>{})}});avisaNueva(r)}
/* mientras baja una versión nueva se dice arriba, en el lugar del nombre: así ningún botón se mueve. Al terminar es un botón para ponerla ya */
function avisaNueva(r){const W=navigator.serviceWorker;let a,pide=false,vista;
 const pon=()=>{if(!a){a=el('<div id="nueva" role="status"><span></span><progress max="100" value="0"></progress><button type="button" class="go" hidden>Actualizar ahora</button></div>');a.querySelector('button').onclick=pasa;D.querySelector('header .wrap').append(a)}return a};
 const quita=()=>{a?.remove();a=null},va=n=>{pon().querySelector('span').textContent=`Cargando nueva actualización: ${n}%`;a.querySelector('progress').value=n};
 const lista=()=>{pon().querySelector('span').hidden=a.querySelector('progress').hidden=true;a.querySelector('button').hidden=false};
 const recarga=()=>{LS.set('ventita-aviso','Ventita ya está actualizada.');location.reload()};
 const pasa=()=>{if(pide)return;pide=true;a.querySelector('button').textContent='Actualizando…';if(!r.waiting)return recarga();W.addEventListener('controllerchange',recarga,{once:true});r.waiting.postMessage('pasa')};
 const sigue=w=>{if(!w||w===vista)return;vista=w;const ve=()=>{if(w!==vista)return;if(w.state==='installing')va(0);else if(w.state==='redundant')quita();else lista()};w.addEventListener('statechange',ve);ve()};
 W.addEventListener('message',e=>{if(e.data?.nueva>=0&&vista?.state==='installing')va(e.data.nueva)});W.startMessages?.();
 r.addEventListener('updatefound',()=>sigue(r.installing));sigue(r.installing||r.waiting)}

(async()=>{
 try{await carga()}catch(e){clearTimeout(tarda);console.error('carga',e);return muestra('nodatos')}   /* nunca se abre vacía si los datos no se pudieron leer */
 navigator.storage?.persist?.().catch(()=>{});
 await escogeCatalogo();clearTimeout(tarda);
 const s=D.createElement('script');s.textContent=id('app').textContent;if(LS.get('ventita-nombres')!==CAT)ponBarra();D.body.classList.add('ya');D.body.append(s);
 if(fallo)self.__falla?.(true);
 const a=LS.get('ventita-aviso');if(a){LS.set('ventita-aviso',null);avisa(a)}
 /* en orden: primero lo que hace falta para escanear, luego la aplicación y al final el catálogo */
 await traePiezas();prendeLector();instala();bajaCatalogo().catch(e=>console.warn('catálogo',e))
})();
})();

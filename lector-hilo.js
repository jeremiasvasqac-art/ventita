/* Lector de códigos. Corre en otro hilo; si el iPhone no lo permite, corre en la misma página.
   Primero intenta normal, que tarda casi nada. Si no lee, va probando arreglos: girar (códigos en diagonal), afilar (borrosos),
   ampliar (muy chicos) y los demás tipos de código (cajas, etiquetas, QR...).
   Todo código de rayas que se lee se vuelve a leer limpio antes de creerle: así no entra un número equivocado. */
self.lectorVentita=(()=>{
let listo,turno=0,vez=0,sirvio=-1,fallidos=0;   /* sirvio: el arreglo con el que se leyó hace un momento; se prueba primero aunque uno que otro cuadro salga movido */
const LARGOS={formats:['EAN13','UPCA','Code128'],minLineCount:3,maxNumberOfSymbols:6},CORTOS={formats:['EAN8','UPCE'],minLineCount:4,maxNumberOfSymbols:6},
 RAROS={formats:['ITF','Code39','Code93','Codabar','DataBar','DataBarLtd','DataBarExp'],minLineCount:6,maxNumberOfSymbols:6},PISOS=['DataBar','DataBarLtd','DataBarExp'],CUADROS={formats:['QRCode','MicroQRCode','RMQRCode','DataMatrix','Aztec','PDF417'],tryInvert:true,maxNumberOfSymbols:8};
/* si se ven varios, gana el código de barras del producto (los QR van al final) y, entre iguales, el que esté más al centro */
const ORDEN={EAN13:0,UPCA:0,Code128:1,EAN8:2,UPCE:2,DataBar:2,DataBarOmni:2,DataBarStk:2,DataBarStkOmni:2,DataBarLtd:2,DataBarExp:3,DataBarExpStk:3,ITF:3,ITF14:3,Code39:4,Code39Std:4,Code39Ext:4,Code93:4,Codabar:4,DataMatrix:5,QRCode:6,QRCodeModel1:6,QRCodeModel2:6,MicroQRCode:6,RMQRCode:6,Aztec:6,AztecCode:6,PDF417:6,CompactPDF417:6};
const CORTAS={ITF:8,ITF14:14,Codabar:6,Code39:4,Code39Std:4,Code39Ext:4,Code93:4,Code128:3};   /* más cortos que esto suelen ser basura */
const gris=im=>{const p=im.data,g=new Uint8ClampedArray(im.width*im.height);for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=(p[j]*77+p[j+1]*150+p[j+2]*29)>>8;return{g,w:im.width,h:im.height}};
const imagen=o=>{const g=o.g,u=new Uint32Array(g.length);for(let i=0;i<u.length;i++)u[i]=0xff000000|g[i]*0x10101;return new ImageData(new Uint8ClampedArray(u.buffer),o.w,o.h)};
/* gira y amplía; "parte" es qué tanto del centro se toma; ir: en qué parte de la imagen original queda un punto */
function gira(o,grados,k=1,parte=1){const a=grados*Math.PI/180,c=Math.cos(a)/k,s=Math.sin(a)/k,W=Math.round(o.w*k*parte),H=Math.round(o.h*k*parte),g=new Uint8ClampedArray(W*H),G=o.g,w=o.w;
 for(let y=0;y<H;y++){let X=w/2-W/2*c-(y-H/2)*s,Y=o.h/2-W/2*s+(y-H/2)*c;
  for(let q=y*W,z=q+W;q<z;q++,X+=c,Y+=s){const i=X|0,j=Y|0;if(X<0||Y<0||i>=w-1||j>=o.h-1){g[q]=200;continue}
   const u=X-i,v=Y-j,n=j*w+i;g[q]=(G[n]*(1-u)+G[n+1]*u)*(1-v)+(G[n+w]*(1-u)+G[n+w+1]*u)*v}}
 return{g,w:W,h:H,ir:(x,y)=>[w/2+(x-W/2)*c-(y-H/2)*s,o.h/2+(x-W/2)*s+(y-H/2)*c]}}
function afila(o,f){const{g,w,h}=o,q=new Uint8ClampedArray(g),r=2,b=r*w;for(let y=r;y<h-r;y++)for(let i=y*w+r,z=y*w+w-r;i<z;i++)q[i]=g[i]+f*(g[i]-(g[i-r]+g[i+r]+g[i-b]+g[i+b])/4);return{g:q,w,h}}

/* ---------- enderezar ----------
   En un código casi todos los cambios de claro a oscuro van en la misma dirección. La imagen se parte en cuadritos, se juntan los que están pegados y apuntan igual,
   y el grupo más grande dice en dónde está el código y hacia dónde está girado */
const CU=16;
function grupos(o){const{g,w,h}=o,nx=((w-2)/CU)|0,ny=((h-2)/CU)|0,A=new Float32Array(nx*ny),P=new Float32Array(nx*ny);
 for(let r=0;r<ny;r++)for(let c=0;c<nx;c++){let a=0,b=0,m=0;for(let j=1+r*CU;j<1+r*CU+CU;j+=2)for(let i=j*w+1+c*CU,z=i+CU;i<z;i++){const u=g[i+1]-g[i-1],v=g[i+w]-g[i-w];a+=u*u;b+=v*v;m+=u*v}
  const e=a+b,q=Math.hypot(a-b,2*m);if(e>CU*CU/2*90&&q>e*.45){A[r*nx+c]=Math.atan2(2*m,a-b)/2;P[r*nx+c]=Math.sqrt(e)*q/e}}
 const G=[];for(let k=0;k<P.length;k++)if(P[k]>0){const l=[k],p=[];let S=0,C=0,T=0;const f=P[k];P[k]=-f;
  while(l.length){const i=l.pop(),v=-P[i];p.push(i);S+=v*Math.sin(2*A[i]);C+=v*Math.cos(2*A[i]);T+=v;const x=i%nx;
   for(const j of[x?i-1:-1,x<nx-1?i+1:-1,i-nx,i+nx])if(j>=0&&j<P.length&&P[j]>0){let d=Math.abs(A[j]-A[i]);if(d>Math.PI/2)d=Math.PI-d;if(d<.3){P[j]=-P[j];l.push(j)}}}
  if(p.length<4)continue;const t=Math.atan2(S,C)/2,co=Math.cos(t),se=Math.sin(t);let a=1e9,b=-1e9,c=1e9,d=-1e9;
  for(const i of p){const x=(i%nx+.5)*CU+1,y=((i/nx|0)+.5)*CU+1,u=x*co+y*se,v=y*co-x*se;if(u<a)a=u;if(u>b)b=u;if(v<c)c=v;if(v>d)d=v}
  const u=(a+b)/2,v=(c+d)/2,x=u*co-v*se,y=u*se+v*co;G.push({t,x,y,largo:b-a+CU,alto:d-c+CU,peso:T*Math.hypot(S,C)/T*Math.exp(-Math.hypot(x-w/2,y-h/2)/w)})}
 return G.sort((a,b)=>b.peso-a.peso)}
/* recorta el código ya derecho, lo amplía y promedia a lo largo de las rayas, para quitarle lo granoso; las=cuántas rayitas mide de ancho, más o menos */
function endereza(o,q,las,mas=1){const m=q.largo/las,k=Math.max(1,Math.min(3,4*mas/m)),W=Math.min(1600,Math.round(q.largo*1.3*k)),H=Math.max(12,Math.min(72,Math.round(q.alto*.9))),paso=q.alto*.9/H,co=Math.cos(q.t),se=Math.sin(q.t),{g,w,h}=o,r=new Float32Array(W*H);
 for(let y=0;y<H;y++){const v=(y-H/2+.5)*paso;let X=q.x-W/2/k*co-v*se,Y=q.y-W/2/k*se+v*co;const dx=co/k,dy=se/k;
  for(let i=y*W,z=i+W;i<z;i++,X+=dx,Y+=dy){const a=X|0,b=Y|0;if(X<0||Y<0||a>=w-1||b>=h-1){r[i]=200;continue}const u=X-a,v=Y-b,n=b*w+a;r[i]=(g[n]*(1-u)+g[n+1]*u)*(1-v)+(g[n+w]*(1-u)+g[n+w+1]*u)*v}}
 const R=Math.max(1,Math.round(2/paso)),s=new Uint8ClampedArray(W*H);for(let x=0;x<W;x++){let t=0,n=0;for(let y=0;y<Math.min(H,R);y++){t+=r[y*W+x];n++}
  for(let y=0;y<H;y++){if(y+R<H){t+=r[(y+R)*W+x];n++}if(y-R-1>=0){t-=r[(y-R-1)*W+x];n--}s[y*W+x]=t/n}}
 return{g:s,w:W,h:H,m:m*k,ir:(x,y)=>{const u=(x-W/2)/k,v=(y-H/2+.5)*paso;return[q.x+u*co-v*se,q.y+u*se+v*co]}}}
const filoh=(o,f)=>{const{g,w,h}=o,q=new Uint8ClampedArray(g),r=Math.max(1,Math.round(o.m*.8));for(let y=0;y<h;y++)for(let i=y*w+r,z=y*w+w-r;i<z;i++)q[i]=g[i]+f*(g[i]-(g[i-r]+g[i+r])/2);return{g:q,w,h}};

/* ---------- segunda lectura ----------
   Se hace una tira promediando las rayas a todo lo alto del código (así se va el ruido).
   Los de producto (EAN y UPC) y Code128 se comparan con su dibujo: si la foto se parece claramente más a ese número que a cualquier otro válido, es ese.
   Si no, la tira se lee otra vez con distinto filo, por si ahí sale el bueno, y se compara igual.
   Los demás tipos no se dibujan: por lo menos cuatro de cinco lecturas de la tira tienen que dar el mismo número y ninguna otro; con tres, solo si es el de la primera lectura */
const ANCHO=(f,t)=>({EAN13:95,UPCA:95,EAN8:67,UPCE:51,DataBarOmni:96,DataBarLtd:76})[f]||(/^ITF/.test(f)?9*t.length+9:/^Code39/.test(f)?15*t.length+30:f==='Code93'?9*t.length+37:f==='Codabar'?11.5*t.length:f==='Code128'?11*t.replace(/\d{4,}/g,n=>n.slice(0,n.length/2+1)).length+35:0),CUADRO=/^(QR|Micro|RMQR|DataMatrix|Aztec|PDF|Compact)/,PX=5;
/* con qué filos se lee la tira en cada tipo: los que mejor le salen */
const FILOS=f=>/^(EAN|UPC)/.test(f)?[[1.5,3],[1.5,5],[3,3],[0,1],[3,5]]:/^ITF/.test(f)?[[1.5,3],[1.5,5],[3,2],[.7,5],[1.5,2]]:[[1.5,3],[1.5,5],[3,3],[.7,5],[3,5]];
/* un código nítido se echa a perder si se afila de más */
const SUAVES=[[0,1],[.4,3],[.4,5],[.8,3],[.8,5]];
const punto=(o,x,y)=>{const{g,w,h}=o;x=x<0?0:x>w-1.01?w-1.01:x;y=y<0?0:y>h-1.01?h-1.01:y;const i=x|0,j=y|0,u=x-i,v=y-j,n=j*w+i;return(g[n]*(1-u)+g[n+1]*u)*(1-v)+(g[n+w]*(1-u)+g[n+w+1]*u)*v};
/* si el código está inclinado, un renglón puede entrar por un lado y salir por abajo a la mitad: lo que alcanza a cruzar parece un código más corto.
   Se nota porque, a los lados y en línea recta con las rayas, siguen más rayas.
   Solo se revisa donde sí puede pasar, porque las letras del empaque también parecen rayas: la mitad de un EAN13 siempre da un UPC-E que empieza con 1
   (los de verdad casi todos empiezan con 0) y los de caja (ITF) completos traen 14 números y su dígito cuadra */
const MITAD=(f,t)=>f==='UPCE'?/^01/.test(t):/^ITF/.test(f)&&!(t.length===14&&[...t].reduce((s,d,i)=>s+d*(i%2?1:3),0)%10===0);
function pedazo(o,a,b,d,A,alto,p){let lo=255,hi=0;for(const v of p){if(v<lo)lo=v;if(v>hi)hi=v}const osc=lo+(hi-lo)*.42,cla=lo+(hi-lo)*.58;
 let ex=(d.x-a.x)/alto,ey=(d.y-a.y)/alto,nx=ey,ny=-ex;if(!(alto>1)){const l=Math.hypot(b.x-a.x,b.y-a.y);nx=(b.x-a.x)/l;ny=(b.y-a.y)/l;ex=-ny;ey=nx}   /* e: a lo largo de las rayas; n: de una raya a la siguiente */
 let m=((b.x-a.x)*nx+(b.y-a.y)*ny)/A;if(m<0){nx=-nx;ny=-ny;m=-m}
 for(const[z,k]of[[a,-1],[b,1]])for(let j=-12;j<13;j+=4){let n=0,e=0;for(let i=1.5;i<24;i+=.25){let v=0;for(const q of[-.8,0,.8])v+=punto(o,z.x+(nx*k*i+ex*(j+q))*m,z.y+(ny*k*i+ey*(j+q))*m)/3;const w=v<osc?1:v>cla?0:e;if(w!==e){n++;e=w}}if(n>6)return true}
 return false}
/* ---------- ¿la foto se parece a ese número? ----------
   Borrosos, muchos dígitos se ven casi iguales (1 y 7, 2 y 8, y otros): solo cambia lo gordo de una raya. Se dibuja cómo se vería el número leído así de borroso
   y se busca, entre todos los demás números válidos, si hay alguno que se parezca casi igual a la foto. Si lo hay, no se le cree */
const DL=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'],DR=DL.map(s=>s.replace(/./g,c=>1-c)),DG=DR.map(s=>[...s].reverse().join('')),
 PAR13=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'],PARE=['GGGLLL','GGLGLL','GGLLGL','GGLLLG','GLGGLL','GLLGGL','GLLLGG','GLGLGL','GLGLLG','GLLGLG'],
 D128='212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232'
 .match(/.{6}/g).map(s=>[...s].map((n,i)=>(i%2?'0':'1').repeat(n)).join('')),PARO='1100011101011';
/* lo que va en cada lugar. mod: todas las rayas; en: dónde empieza cada parte; op: los dibujos que podrían ir en cada una; va: cuál se leyó.
   formas: las combinaciones válidas; en cada una, qué dibujos valen en cada lugar (de a), cuánto pesan en la comprobación (w) y con cuánto empieza la cuenta (r) */
const LG=[...DL,...DG],AMBOS=[...DL.keys()];
function partes(f,t){const D=[...t].map(Number),par=(w,i)=>w[i]==='G'?10:0;
 if(/^(EAN13|UPCA)$/.test(f)&&t.length===13){const c=D.slice(1),W=PAR13[D[0]],va=c.map((d,i)=>i<6?d+par(W,i):d);
  return{mod:'101'+va.slice(0,6).map(d=>LG[d]).join('')+'01010'+va.slice(6).map(d=>DR[d]).join('')+'101',an:7,en:c.map((_,i)=>i<6?3+7*i:8+7*i),op:c.map((_,i)=>i<6?LG:DR),va,M:10,
   formas:PAR13.map((w,d)=>({r:d,de:c.map((_,i)=>i<6?par(w,i):0),w:c.map((_,i)=>i%2?1:3)}))}}
 if(f==='EAN8'&&t.length===8)return{mod:'101'+D.slice(0,4).map(d=>DL[d]).join('')+'01010'+D.slice(4).map(d=>DR[d]).join('')+'101',an:7,en:D.map((_,i)=>i<4?3+7*i:8+7*i),op:D.map((_,i)=>i<4?DL:DR),va:D,M:10,formas:[{r:0,de:D.map(()=>0),w:D.map((_,i)=>i%2?1:3)}]};
 if(f==='UPCE'&&t.length===13&&/^0[01]/.test(t)){const ns=D[1],ver=D[12],m=t.slice(2,7),p=t.slice(7,12);
  const c=(/[012]00$/.test(m)&&p.startsWith('00')?m.slice(0,2)+p.slice(2)+m[2]:/00$/.test(m)&&p.startsWith('000')?m.slice(0,3)+p.slice(3)+'3':/0$/.test(m)&&p.startsWith('0000')?m.slice(0,4)+p[4]+'4':m+p[4]).split('').map(Number),dar=(n,w,i)=>(w[i]==='G')!==(n===1)?10:0;
  const va=c.map((d,i)=>d+dar(ns,PARE[ver],i)),formas=[];
  for(const n of[0,1])PARE.forEach((w,d)=>{for(let u=0;u<10;u++)formas.push({r:n*3+d,de:c.map((_,i)=>dar(n,w,i)),w:u<3?[1,3,3,1,3,1]:u===3?[1,3,1,1,3,0]:u===4?[1,3,1,3,3,0]:[1,3,1,3,1,3],fijo:u})});
  return{mod:'101'+va.map(d=>LG[d]).join('')+'010101',an:7,en:c.map((_,i)=>3+7*i),op:c.map(()=>LG),va,M:10,formas}}
 return null}
/* Code128: el mismo texto se puede escribir de varias maneras (los números de uno en uno o de dos en dos). Se recorre la tira símbolo por símbolo, como quien va leyendo,
   y se busca el camino que da ese texto y mejor le queda a la foto. En cada paso el símbolo puede salir un poco más ancho o más angosto que el anterior (latas, foto chueca).
   s: los símbolos; x: en qué punto de la tira empieza cada uno */
let D28;
function simbolos(t,p,M,W){if(/^\(\d{2,4}\)/.test(t)){const l=[...t.matchAll(/\((\d{2,4})\)([^(]*)/g)];t='\x1d'+l.map(([,a,v],i)=>a+v+(i<l.length-1&&!/^(0[0-4]|1[1-9]|20|3[1-6]|41)/.test(a)?'\x1d':'')).join('')}
 if(!/^[\0-\x7f]+$/.test(t))return null;const Q=PX,L=t.length,num=j=>/^\d\d/.test(t.substr(j,2)),K=new Map();
 D28||=[...D128.map(m=>'0'+m+'1'),'0'+PARO+'0'].map(m=>{const u=dibuja(m,1.4,0),n=m.length*3,q=new Float32Array(n);let a=0,b=0;for(let k=0;k<n;k++){q[k]=u[Math.round((k+.5)*Q/3-.5)];a+=q[k]}for(let k=0;k<n;k++){q[k]-=a/n;b+=q[k]*q[k]}for(let k=0;k<n;k++)q[k]/=Math.sqrt(b);return q});
 /* 0: idéntico al símbolo v; x: dónde empieza; w: ancho de 11 rayitas */
 const costo=(v,x,w)=>{const c=(Math.round(x*2)*512+Math.round(w))*128+v;let r=K.get(c);if(r===undefined){const u=D28[v],n=u.length;let b=0,bb=0,ab=0;for(let k=0;k<n;k++){const q=x+((k+.5)/3-1)*w/11,i=q|0,f=q-i,y=i<0||i>p.length-2?200:p[i]*(1-f)+p[i+1]*f;b+=y;bb+=y*y;ab+=y*u[k]}K.set(c,r=1+ab/Math.sqrt(bb-b*b/n+1))}return r};
 let E=[],mejor=null;const cabe=(l,n)=>l.sort((a,b)=>a.c-b.c).slice(0,n);
 for(let w=W/(L+4)*.45;w<W/(L/2+3)*1.15;w*=1.06)for(const x of[M-3,M,M+3])for(const C of[0,1,2])E.push({c:costo(103+C,x,w),j:0,C,x,w,s:[103+C],l:[x]});E=cabe(E,50);
 for(let i=1;i<L+5&&E.length;i++){const S=new Map();
  for(const e of E){const{j,C}=e,ult=e.s.at(-1),x=e.x+e.w,o=j<L?t.charCodeAt(j):-1,va=[];if(x>M+W)continue;
   if(o===29)va.push([102,j+1,C]);else if(C===2){if(num(j))va.push([+t.substr(j,2),j+2,2])}else if(o>=0&&(C?o>31:o<96))va.push([o<32?o+64:o-32,j+1,C]);
   if(j<L&&!(ult>98&&ult<102)){if(C!==0)va.push([101,j,0]);if(C!==1)va.push([100,j,1]);if(C!==2&&num(j))va.push([99,j,2])}
   if(j===L)va.push([e.s.reduce((a,v,i)=>a+v*(i||1),0)%103,L+1,C]);
   for(const[v,j2,C2]of va)for(const d of[-.2,-.1,0,.1,.2]){const w=e.w*(1+d),c=e.c+costo(v,x,w)+Math.abs(d)*.05,k=j2*3+C2+(Math.round(x/3)*64+Math.round(w/3))*512,y=S.get(k);if(!y||c<y.c)S.set(k,{c,j:j2,C:C2,x,w,s:[...e.s,v],l:[...e.l,x]})}}
  E=[];for(const e of S.values())if(e.j===L+1){const x=e.x+e.w,fin=x+e.w*13/11,q=(e.c+costo(106,x,e.w))/(i+2)+Math.abs(fin-M-W)/W;if(!mejor||q<mejor.q)mejor={q,s:e.s,x:[...e.l,x,fin]}}else E.push(e);E=cabe(E,50)}
 return mejor}
/* de cuánto en adelante se le cree y desde cuánto es una duda razonable (z, abajo). En decenas de miles de fotos muy borrosas los equivocados no pasaron de .6 en los de producto ni de .3 en Code128 */
const SEGURO={EAN13:.7,UPCA:.7,EAN8:.7,UPCE:.7,Code128:.5},DUDA={EAN13:.65,UPCA:.65,EAN8:.65,UPCE:.65,Code128:.4};
const partes128=(s,x)=>({x,mod:s.map(v=>D128[v]).join('')+PARO,an:11,en:s.map((_,i)=>11*i),op:s.map(()=>D128),va:s,M:103,
 formas:[{r:0,de:s.map(()=>0),w:s.map((_,i)=>i===s.length-1?102:i||1),hay:s.map((_,i)=>i?[0,103]:[103,106])}]});
/* tira de rayas borrosa: b es qué tan borrosa (en una cámara la orilla de la raya se desvanece en curva, no parejo) y k cuánto engorda la tinta, en rayitas. 1=negro */
function dibuja(mod,b,k){b*=1.414;const Q=PX,N=mod.length*Q,o=new Float32Array(N+1),salto=new Float32Array(N+1);
 for(let i=1;i<mod.length;i++)if(mod[i]!==mod[i-1]){const s=mod[i]==='1'?1:-1,e=i-s*k/2,a=Math.max(0,Math.ceil((e-b/2)*Q-.5)),z=Math.min(N,Math.max(a,Math.ceil((e+b/2)*Q-.5)));for(let j=a;j<z;j++){const t=((j+.5)/Q-e)/b+.5;o[j]+=s*(t<.5?2*t*t:1-2*(1-t)*(1-t))}salto[z]+=s}
 let v=+mod[0];for(let j=0;j<N;j++){v+=salto[j];o[j]+=v}return o}
/* en una foto chueca las rayas salen más juntas de un lado, y en una lata, de las dos orillas. Cada curva dice, de 0 a 1, en dónde cae cada parte del código */
const CURVAS=(()=>{const l=[s=>s],n=32;for(const c of[-.3,-.24,-.18,-.12,-.06,.06,.13,.2,.28,.35,.43])l.push(s=>s*(1+c)/(1+c*s));for(const k of[.35,.5,.65,.8,.95,1.1,1.25])for(const o of[-.4,-.2,0,.2,.4]){const f=s=>Math.sin(k*(2*s-1)-o*k),a=f(0),b=f(1);if(k*(1+Math.abs(o))<1.5)l.push(s=>(f(s)-a)/(b-a))}
 return l.map(f=>Float32Array.from({length:n+1},(_,i)=>f(i/n)))})(),curva=(c,s)=>{const q=s*32,i=q<0?0:q>=32?31:q|0;return c[i]+(c[i+1]-c[i])*(q-i)};
/* z: qué tanto más se parece la foto al número leído que al otro número válido más parecido (1: clarísimo; 0: igual a los dos; menos: se parece más al otro).
   p es la tira. ren(i) da un solo renglón, i pasos arriba o abajo del centro: con eso se acomoda cada renglón por separado, porque en una bolsa arrugada cada uno sale corrido distinto */
function parecido(p,M,P,Z,ren){const Q=PX,cola='0'.repeat(9),base=cola+P.mod+cola,N=base.length*Q,n=P.en.length,an=P.an,centro=i=>Math.round((9+P.en[i]+an/2)*Q),guia=dibuja(base,1.4,0),ancho=p.length-2*M,rayas=P.mod.length,R=Math.round((an+13)/2)*Q,
  orden=[...P.en.keys()].sort((a,b)=>Math.abs(centro(a)-N/2)-Math.abs(centro(b)-N/2)),toma=(p,q)=>{const i=q|0,f=q-i;return q<0||i>p.length-2?p[q<0?0:p.length-1]:p[i]*(1-f)+p[i+1]*f};
 /* x: en qué punto de la tira cae cada punto del dibujo */
 const x=new Float32Array(N),saca=(p,y)=>{for(let j=0;j<N;j++)y[j]=toma(p,x[j]);return y};
 if(P.x)for(let j=0;j<N;j++){const m=(j+.5)/Q-9,i=m<0?0:Math.min(P.x.length-2,m/an|0),a=an*i,b=i===P.x.length-2?rayas:a+an;x[j]=P.x[i]+(P.x[i+1]-P.x[i])*(m-a)/(b-a)-.5}
 else if(ren){
  /* parte por parte, de izquierda a derecha: en dónde cae y qué tan ancha sale, sin que cambie de golpe entre una y la siguiente. Gana el camino que más se parece */
  const E=[.55,.66,.79,.92,1.08,1.27,1.5],u0=ancho/rayas,V=Math.round((an/2+4)*Q),tr=[],c=P.en.map(e=>e+an/2),D=14*Q,l=2*D+1;let antes=null;
  for(let i=0;i<n;i++){const G=centro(i),nom=M+c[i]*u0,S=[],de=[];for(let e=0;e<E.length;e++){const paso=u0*E[e]/Q;for(let d=-D;d<=D;d++){let a=0,b=0,aa=0,bb=0,ab=0,n=0;for(let k=-V;k<V;k+=2){const u=guia[G+k],w=toma(p,nom+d+(k+.5)*paso-.5);a+=u;b+=w;aa+=u*u;bb+=w*w;ab+=u*w;n++}
     let s=-(ab-a*b/n)/Math.sqrt((aa-a*a/n)*(bb-b*b/n)+n*9),q=-1;if(antes){let m=-1e9;const h=(c[i]-c[i-1])*u0;for(let f=Math.max(0,e-1);f<=Math.min(E.length-1,e+1);f++){const d0=Math.round(d+h-h*(E[e]+E[f])/2)+D;for(let j=Math.max(0,d0-1);j<=Math.min(2*D,d0+1);j++){const v=antes[f*l+j]-(f===e?0:.03)-(j===d0?0:.01);if(v>m){m=v;q=f*l+j}}}s+=m}S.push(s);de.push(q)}}
   tr.push(de);antes=S}
  let q=0;for(let k=0;k<antes.length;k++)if(antes[k]>antes[q])q=k;if(!(antes[q]>n*.35))return-1;
  const X=Array(n),A=Array(n);for(let i=n-1;i>=0;i--){const e=q/l|0;X[i]=M+c[i]*u0+q%l-D;A[i]=u0*E[e];q=tr[i][q]}
  for(let j=0,i=0;j<N;j++){const m=(j+.5)/Q-9;while(i<n-2&&m>c[i+1])i++;x[j]=(m<c[0]?X[0]+(m-c[0])*A[0]:m>c[n-1]?X[n-1]+(m-c[n-1])*A[n-1]:X[i]+(X[i+1]-X[i])*(m-c[i])/(c[i+1]-c[i]))-.5}}
 else{let m=-9,c0;for(const c of CURVAS){let a=0,b=0,aa=0,bb=0,ab=0,n=0;for(let j=6*Q;j<N-6*Q;j+=3){const u=guia[j],w=toma(p,M+ancho*curva(c,((j+.5)/Q-9)/rayas)-.5);a+=u;b+=w;aa+=u*u;bb+=w*w;ab+=u*w;n++}const q=-(ab-a*b/n)/Math.sqrt((aa-a*a/n)*(bb-b*b/n)+1e-6);if(q>m+(c0?.004:0)){m=q;c0=c}}
  for(let j=0;j<N;j++)x[j]=M+ancho*curva(c0,((j+.5)/Q-9)/rayas)-.5}
 /* luego, qué tan corrida quedó cada parte: del centro hacia afuera, siguiendo a la de junto. Unas partes salen más anchas que otras: con eso se corrige x */
 const acomoda=(y,r0,r1)=>{const corr=Array(n);for(const i of orden){const c=centro(i),v=corr[i-1]??corr[i+1],o=v||0,r=v===undefined?r0:r1;let m=-9,s0=0;for(let s=o-r;s<=o+r;s++){let a=0,b=0,aa=0,bb=0,ab=0,n=0;for(let k=Math.max(0,c-R,-s),z=Math.min(N,c+R,N-s);k<z;k++){const u=guia[k],w=y[k+s];a+=u;b+=w;aa+=u*u;bb+=w*w;ab+=u*w;n++}
   const q=-(ab-a*b/n)/Math.sqrt((aa-a*a/n)*(bb-b*b/n)+1e-6)-Math.abs(s-o)*.002;if(q>m){m=q;s0=s}}corr[i]=s0}
  if(!corr.some(s=>s))return;const v=x.slice();for(let j=0,i=0;j<N;j++){while(i<n-2&&j>centro(i+1))i++;const u=(j-centro(i))/(centro(i+1)-centro(i)),q=j+corr[i]+(corr[i+1]-corr[i])*(u<-1?-1:u>2?2:u),a=q<0?0:q>N-1.01?N-1.01:q,b=a|0;x[j]=v[b]+(v[b+1]-v[b])*(a-b)+(q-a)*(v[1]-v[0])}};
 const y=new Float32Array(N);for(let i=0;i<3;i++)acomoda(saca(p,y),7,4);saca(p,y);
 /* qué tan claro es que la tira planchada (y) sí dice ese número */
 const juicio=y=>{let z=1;for(const[ve,menos]of[[11,0],[20,.2]]){
 /* lo claro y lo oscuro se miden cerca de cada parte, porque el brillo del empaque cambia de un lado a otro; y también más ancho, porque muy de cerca un 77 y un 11 borrosos se confunden */
 const Bs=[.6,1,1.4,1.8,2.2,2.7,3.3],Ks=[-.3,0,.3],ops=Bs.map(b=>Ks.map(k=>{const T=dibuja(base,b,k),aj=[],er=[];for(let i=0;i<n;i++){const c=centro(i);let a=0,d=0,aa=0,dd=0,ad=0,m=0;for(let k=Math.max(0,c-ve*Q),z=Math.min(N,c+ve*Q);k<z;k++){const u=T[k],w=y[k];a+=u;d+=w;aa+=u*u;dd+=w*w;ad+=u*w;m++}
   const B=(ad-a*d/m)/(aa-a*a/m+1e-6);aj.push([(d-B*a)/m,B]);er.push(B<-1?(dd-d*d/m-B*(ad-a*d/m))/(B*B)/m:1)}return{b,k,T,aj,er}}));
 /* en una superficie curva un lado puede salir más borroso que el otro: lo borroso puede ir cambiando de una orilla a la otra, parejito */
 let de,me=1e9;for(let k=0;k<Ks.length;k++)for(let u=0;u<Bs.length;u++)for(let v=0;v<Bs.length;v++){let e=0;const l=P.en.map((q,i)=>{const o=ops[Math.round(u+(v-u)*(q+an/2)/rayas)][k];e+=o.er[i];return o});if(u!==v)e*=1.05;if(e<me){me=e;de=l}}
 const aj=de.map((o,i)=>o.aj[i]);if(aj.some(a=>!(a[1]<-1)))return-1;
 /* por cada lugar y cada dibujo que podría ir ahí: g, cuánto más se parece la foto al leído; d, qué tan distintos son los dos dibujos */
 const suelto=new Map(),dib=(m,{b,k})=>{const w=m+b;let x=suelto.get(w);if(!x){const a=m[0]==='1'?'000':'111',z=m.at(-1)==='1'?'000':'111';suelto.set(w,x=dibuja(a+m+z,b,k))}return x},L=(an+4)*Q;
 const G=P.op.map((op,i)=>{const u=dib(op[P.va[i]],de[i]),[A,B]=aj[i],T=de[i].T,j0=(9+P.en[i]-2)*Q;return op.map((m,a)=>{if(a===P.va[i])return[0,0];const w=dib(m,de[i]);let g=0,d=0;for(let j=0;j<L;j++){const x=w[j+Q]-u[j+Q];if(x){const v=(y[j0+j]-A)/B-T[j0+j];g+=x*x-2*v*x;d+=x*x}}return[g,d]})});
 /* el número válido que menos pierde contra el leído, cambiando los dígitos que sea */
 const gana=l=>{let peor=1e9;for(const F of P.formas){const m=P.M;let otro=new Float64Array(m).fill(1e9),r0=F.r%m,igual=true;
   for(let i=0;i<n;i++){const sig=new Float64Array(m).fill(1e9),w=F.w[i],[a0,a1]=F.hay?F.hay[i]:F.fijo!==undefined&&i===n-1?[F.fijo,F.fijo+1]:[0,10];let sigue=false,r1=0;
    for(let a=a0;a<a1;a++){const q=F.de[i]+a,[g,d]=G[i][q],c=g-l*d,x=a*w%m,es=q===P.va[i];for(let r=0;r<m;r++)if(otro[r]<1e8){const z=r+x<m?r+x:r+x-m,v=otro[r]+c;if(v<sig[z])sig[z]=v}
     if(igual){const z=(r0+x)%m;if(es){sigue=true;r1=z}else if(c<sig[z])sig[z]=c}}
    otro=sig;igual=sigue;r0=r1}
   if(otro[0]<peor)peor=otro[0]}return peor};
 let q=-1;for(const l of Z)if(l<=z&&gana(l-menos)>=0)q=l;else break;z=q;if(z<0)break}
 return z};
 if(!ren)return juicio(y);
 /* renglón por renglón, desde el de en medio hacia arriba y hacia abajo, hasta que ya no se parezca (se acabó el código) */
 const x0=x.slice(),pega=y=>{let a=0,b=0,aa=0,bb=0,ab=0;for(let k=6*Q;k<N-6*Q;k++){const u=guia[k],w=y[k];a+=u;b+=w;aa+=u*u;bb+=w*w;ab+=u*w}const n=N-12*Q;return-(ab-a*b/n)/Math.sqrt((aa-a*a/n)*(bb-b*b/n)+1e-6)},bueno=pega(y),l=[];
 for(const paso of[1,-1]){x.set(x0);let malos=0;for(let r=paso>0?0:-1;Math.abs(r)<9&&malos<3;r+=paso){const u=ren(r),t=new Float32Array(N);if(!u)break;acomoda(saca(u,t),2,2);acomoda(saca(u,t),1,1);saca(u,t);if(pega(t)<bueno*.8)malos++;else{malos=0;l.push([r,t])}}}
 /* juntos y por tramos: si hay un brillo o un doblez en una parte, otra puede salir limpia */
 let z=-1;for(const[de,a]of[[-9,9],[-3,3],[-9,-3],[3,9]]){const s=l.filter(([r])=>r>=de&&r<=a);if(s.length<3)continue;for(let j=0;j<N;j++){let v=0;for(const[,t]of s)v+=t[j];y[j]=v/s.length;x[j]=j}const u=y.slice();acomoda(y,2,2);acomoda(saca(u,y),1,1);z=Math.max(z,juicio(saca(u,y)));if(z>=Z.at(-1))break}
 return z}

/* ---------- lo que se oye en una foto ----------
   Con una foto muy borrosa puede salir un número equivocado; casi siempre otra lectura del mismo lugar dice otra cosa.
   Se apunta lo que se oye, con más puntos mientras más seguro, y solo se le cree al que tenga ocho veces más que todos los demás juntos.
   x, y, d: el centro y el ancho del código, tomando como 1 el ancho de la foto; así se pueden juntar los distintos tamaños de una misma foto */
function oye(v,o,p,f,t,n){if(!v?.oido||!n)return;const e=o.ir||((x,y)=>[x,y]),a=e(p.topLeft.x,p.topLeft.y),b=e(p.topRight.x,p.topRight.y),c=e(p.bottomRight.x,p.bottomRight.y),w=v.w;v.oido.push({t,n,mitad:MITAD(f,t),x:(a[0]+c[0])/2/w,y:(a[1]+c[1])/2/w,d:Math.hypot(a[0]-b[0],a[1]-b[1])/w})}
/* un pedazo de código (mitad) no cuenta en contra del completo, y otro producto que salga en otra parte de la foto tampoco */
function creible(v,t){const yo=v.oido.filter(y=>y.t===t);let a=0,b=0;for(const y of yo)a+=y.n;for(const y of v.oido)if(y.t!==t&&(!y.mitad||yo[0]?.mitad)&&yo.some(z=>Math.hypot(z.x-y.x,z.y-y.y)<Math.max(z.d,y.d)/2))b+=y.n;return a>1&&a>=8*b}

/* los de dos pisos y los de cuadritos con poca comprobación no se pueden promediar: se vuelve a leer toda la imagen más grande: tantito girada y, si no sale, derecha */
const OTRAVEZ=/Stk|^(Aztec|DataMatrix|Micro|RMQR|PDF|Compact)/;
async function otravez(o,x){for(const[g,k]of[[2,1.25],[0,1.4]])if((await ZXingWASM.readBarcodes(imagen(gira(o,g,k)),{tryHarder:true,tryRotate:true,tryInvert:true,tryDownscale:true,minLineCount:3,maxNumberOfSymbols:4,formats:/Stk/.test(x.format)?PISOS:[x.format]})).some(y=>y.isValid&&y.text===x.text))return x.text;return''}
/* regresa el número (t) y qué tan seguro es. s: confirmado; k: con cuántas lecturas (5: segurísimo); q: dudoso pero parecido, sirve si ese producto ya se conoce. Nada: es un pedazo de otro código */
async function confirma(o,x,w){const{topLeft:a,topRight:b,bottomRight:c,bottomLeft:d}=x.position,f=x.format,largo=Math.hypot(b.x-a.x,b.y-a.y),A=ANCHO(f,x.text),
  W=Math.min(3000,Math.round((A||largo/(o.m*.65||1.5))*PX)),M=11*PX,alto=Math.hypot(d.x-a.x,d.y-a.y),n=Math.max(3,Math.min(24,Math.round(alto)+1)),N=W+2*M,p=new Float32Array(N);
 for(let j=0;j<n;j++){const v=j/(n-1),x0=a.x+(d.x-a.x)*v,y0=a.y+(d.y-a.y)*v,dx=b.x+(c.x-b.x)*v-x0,dy=b.y+(c.y-b.y)*v-y0;for(let i=0;i<N;i++){const u=(i-M+.5)/W;p[i]+=punto(o,x0+dx*u,y0+dy*u)/n}}
 const relee=async(F=FILOS(f))=>{const votos={};for(const[fuerza,r]of F){const q=new Float32Array(N);let lo=1e9,hi=-1e9;for(let i=0;i<N;i++){const v=q[i]=p[i]+fuerza*(p[i]-(p[Math.max(0,i-r)]+p[Math.min(N-1,i+r)])/2);if(v<lo)lo=v;if(v>hi)hi=v}
   const g=new Uint8ClampedArray(N*6);for(let i=0;i<N;i++){const v=(q[i]-lo)/(hi-lo||1)*255;for(let j=0;j<6;j++)g[j*N+i]=v}
   const y=(await ZXingWASM.readBarcodes(imagen({g,w:N,h:6}),{tryHarder:true,tryRotate:false,tryInvert:false,tryDownscale:false,minLineCount:1,maxNumberOfSymbols:1,formats:[f==='UPCA'?'EAN13':f]})).find(y=>y.isValid&&y.text);
   if(y)votos[y.text]=(votos[y.text]||0)+1}return Object.entries(votos).sort((a,b)=>b[1]-a[1])};
 let r;const MIN=SEGURO[f];
 if(MIN){const Z=[DUDA[f],MIN],mira=(t,p,ren)=>{let P;if(f==='Code128'){const c=simbolos(t,p,M,W);P=c&&partes128(c.s,c.x)}else P=partes(f,t);return P?parecido(p,M,P,Z,ren):-1};
  /* un renglón suelto, k pasos arriba o abajo del centro, hacia donde van las rayas */
  let va=[(c.x+d.x-a.x-b.x)/2,(c.y+d.y-a.y-b.y)/2];if(alto<largo*.1)va=[a.y-b.y,b.x-a.x];
  const l=Math.max(1,largo*.012)/(Math.hypot(...va)||1),iz=[(a.x+d.x)/2,(a.y+d.y)/2],de=[(b.x+c.x)/2-iz[0],(b.y+c.y)/2-iz[1]],
   ren=k=>{const r=new Float32Array(N);let fuera=0;for(const h of[-.33,0,.33]){const x0=iz[0]+va[0]*l*(k+h),y0=iz[1]+va[1]*l*(k+h);for(let i=0;i<N;i++){const u=(i-M+.5)/W,x=x0+de[0]*u,y=y0+de[1]*u;if(x<0||y<0||x>o.w-1||y>o.h-1)fuera++;r[i]+=punto(o,x,y)/3}}return fuera>N?null:r};
  let medio;const centro=()=>{if(!medio){medio=new Float32Array(N);for(const k of[-1,0,1]){const r=ren(k)||p;for(let i=0;i<N;i++)medio[i]+=r[i]/3}}return medio},nota=t=>{const z=mira(t,p);return z>=MIN?z:Math.max(z,mira(t,centro(),ren))};
  let t=x.text,z=nota(t),k=5;
  if(z<MIN){const v=await relee();for(const[n]of v.slice(0,3)){if(n===x.text)continue;const y=nota(n);if(y>z){t=n;z=y}if(z>=MIN)break}
   /* si casi todas las lecturas dicen ese número pero el dibujo no convence (una mancha, un brillo), hace falta que lo confirme otro arreglo */
   if(z<MIN)k=v.length===1&&v[0][0]===t&&v[0][1]>3?4:0}
  r={t,k,s:z>=MIN||k&&z>=DUDA[f]?1:0,q:z>=DUDA[f]||k?1:0};oye(w,o,x.position,f,t,r.s?k+1:r.q?2:0)}
 else{let v=await relee();
  /* si no salió segurísimo se vuelve a leer con poco filo y cuenta la tanda que mejor salió; pero entre las dos no puede haber dos números distintos */
  if(v.length<2&&!(v[0]?.[1]>4)){const u=await relee(SUAVES);if(u.length>1||u[0]&&v[0]&&u[0][0]!==v[0][0])v=[...v,...u];else if(u[0]?.[1]>(v[0]?.[1]||0))v=u}
  const k=v.length===1?v[0][1]:0,t=k>3||k===3&&v[0][0]===x.text&&!MITAD(f,x.text)?v[0][0]:'';oye(w,o,x.position,f,x.text,1);for(const[n,c]of v)oye(w,o,x.position,f,n,c);
  /* si las lecturas no se ponen de acuerdo no se regresa ni como duda: podría caer en el código de otro producto que sí existe */
  if(!t&&v.length&&(v.length>1||v[0][0]!==x.text))return null;r={t:t||x.text,s:t?1:0,q:1,k}}
 if([x.text,r.t].some(t=>MITAD(f,t))&&(o.m||pedazo(o,a,b,d,A,alto,p.subarray(M,M+W))))return null;
 /* los que empiezan con 1 casi siempre son la mitad de otro más largo: solo si ya se conocen */
 if(f==='UPCE'&&/^01/.test(r.t))r.s=0;
 return r}

/* lee una imagen; o es la misma en gris y sin afilar.
   n: en cuántos renglones salió el número. En un mismo lugar no puede haber dos códigos: se queda el confirmado y, si no, el que salió en más renglones */
async function lee1(im,o,q,w){const r=[];
 for(const x of await ZXingWASM.readBarcodes(im,{tryHarder:true,tryRotate:true,tryInvert:false,tryDownscale:true,...q})){if(!x.isValid||!x.text||ORDEN[x.format]===undefined||CORTAS[x.format]>x.text.length)continue;
  const{topLeft:a,topRight:b,bottomRight:c}=x.position,cuadro=CUADRO.test(x.format),z=OTRAVEZ.test(x.format)?{t:x.text,s:await otravez(o,x)?1:0,q:1,k:5}:cuadro?{t:x.text,s:1,q:1,k:5}:await confirma(o,x,w);if(!z)continue;if(cuadro||OTRAVEZ.test(x.format))oye(w,o,x.position,x.format,z.t,z.s?6:2);
  r.push({...z,f:x.format,n:cuadro?99:o.m?Math.min(9,x.lineCount):x.lineCount,x:(a.x+c.x)/2,y:(a.y+c.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y),l:Math.hypot((a.x+c.x-im.width)/2,(a.y+c.y-im.height)/2)})}
 const y=[];for(const x of r.sort((a,b)=>b.s-a.s||b.q-a.q||b.n-a.n))if(!y.some(z=>Math.hypot(z.x-x.x,z.y-x.y)<Math.max(z.d,x.d)/2))y.push(x);
 return y.sort((a,b)=>ORDEN[a.f]-ORDEN[b.f]||a.l-b.l)}
/* cada arreglo: cómo se mueve la imagen, cuánto se afila y qué tipos se buscan.
   DER: el código ya derecho y recortado; las: cuántas rayitas mide de ancho más o menos; mas: qué tanto más grande; n: cuál grupo de rayas */
const DER=(q,las,mas,filo=1,n=0)=>(o,v)=>{const c=(v.g||=grupos(o))[n];if(!c)return[];const d=endereza(o,c,las,mas);return lee1(imagen(filoh(d,filo)),d,{...q,tryRotate:false,tryDownscale:false},v)};
const G45=o=>gira(o,45),CERCA=o=>gira(o,0,1.6,.7),LINEAS={...RAROS,minLineCount:4},FIJOS=[DER(LARGOS,95,1),DER(LARGOS,95,1.5),DER(LARGOS,95,1,2.5)],
 ARREGLOS=[...FIJOS,DER(CORTOS,60,1),[null,0,CUADROS],DER(LINEAS,110,1),[null,0,CORTOS],DER(LARGOS,95,1,1,1),[null,0,{...RAROS,tryInvert:true}],DER(CORTOS,60,1.5),[G45,0,LARGOS],[null,5,LARGOS],DER(LINEAS,110,1.6),[G45,3,LARGOS],[CERCA,3,LARGOS],[G45,0,CORTOS],[G45,0,RAROS],[CERCA,3,CORTOS],[CERCA,0,CUADROS],[CERCA,3,CUADROS],[(o,v)=>gira(o,((v.g||=grupos(o))[0]?.t||0)*180/Math.PI),0,{formats:['PDF417',...PISOS],minLineCount:4,maxNumberOfSymbols:4}],[o=>gira(o,21),0,RAROS],[o=>gira(o,-21),0,RAROS]];
const arregla=async(o,a,v={})=>{if(typeof a==='function')return a(o,v);const[f,filo,q]=a,p=f?f(o,v):o;return lee1(imagen(filo?afila(p,filo):p),p,q,v)};
/* en vivo se le cree si la segunda lectura quedó segurísima o si la confirman dos arreglos distintos en menos de dos segundos (i: cuál arreglo), y nada en el mismo cuadro la contradice */
const vistos=new Map();
function firme(x,i,v){if(!x?.s)return false;const h=performance.now(),y=vistos.get(x.t),z=y&&h-y.h<2000?y:{i,dos:false};if(z.i!==i)z.dos=true;z.h=h;if(vistos.size>40)vistos.clear();vistos.set(x.t,z);
 if((z.dos||x.k>4)&&creible(v,x.t))return true;x.s=0;return false}
/* una foto no trae más cuadros para comprobar: se prueban varios arreglos (si en segundo y medio no aparece nada, la app sigue con otro tamaño) y se cuenta lo que se oye.
   El número es firme (s) si quedó segurísimo o lo confirman dos arreglos, y nada lo contradice.
   Lo dudoso también se regresa, con s:0, por si es un producto que ya se conoce. sigue: es la misma foto en otro tamaño; se acuerda de lo que oyó en los anteriores */
let deFoto;
async function foto(im,sigue){if(!sigue||!deFoto)deFoto={oido:[],s:new Map()};const{oido,s}=deFoto,o=gris(im),v={w:im.width,oido},t=performance.now(),antes=oido.length;let n=0;
 const da=x=>(x.c>1||x.c&&x.k>4)&&creible(v,x.t);
 for(const a of[[null,0,LARGOS],...ARREGLOS]){if(oido.length===antes&&performance.now()-t>1500)break;for(const x of await arregla(o,a,v)){const z=s.get(x.t)||{...x,n:0,c:0,k:0,q:0};s.set(x.t,z);z.n+=x.n;z.q|=x.q;if(x.s){z.c++;z.k=Math.max(z.k,x.k)}}
  if(++n>3)for(const x of s.values())if(da(x))return[{...x,s:1}]}
 return[...s.values()].filter(x=>x.q&&creible(v,x.t)).sort((a,b)=>b.c-a.c||b.n-a.n).map(x=>({...x,s:0}))}
return{prepara:w=>listo=ZXingWASM.prepareZXingModule({overrides:{wasmBinary:w},fireImmediately:true}),
 /* todo: 1 una foto, 2 la misma foto en otro tamaño. En vivo se prueban los arreglos que alcancen en unas centésimas y en el siguiente cuadro sigue con los demás */
 async lee(im,todo){await listo;if(todo)return foto(im,todo===2);const o=gris(im),v={w:im.width,oido:[]};let d=await lee1(im,o,LARGOS,v);if(firme(d[0],-1,v)){sirvio=-1;return d}
  const t=performance.now(),ya=new Set(),F=FIJOS.length,resto=ARREGLOS.length-F;turno++;
  /* siempre: lo que sirvió hace un momento o el código enderezado. Luego, lo que alcance de lo demás. Si algo salió dudoso (d), sigue buscando quien lo confirme */
  for(let n=0;n<ARREGLOS.length&&(n<2||performance.now()-t<30);n++){let i=!n?(sirvio>=0?sirvio:turno%F):F+vez++%resto;if(ya.has(i))continue;ya.add(i);
   const r=await arregla(o,ARREGLOS[i],v);if(firme(r[0],i,v)){sirvio=i;fallidos=0;return r}if(!d.length)d=r}
  if(++fallidos>2)sirvio=-1;return d.map(x=>({...x,q:x.q&&creible(v,x.t)?1:0}))}}})();
if(self.importScripts)self.onmessage=async e=>{const d=e.data;if(d.wasm){lectorVentita.prepara(d.wasm).catch(()=>{});return}
 try{postMessage({n:d.n,r:await lectorVentita.lee(new ImageData(new Uint8ClampedArray(d.b),d.w,d.h),d.todo)})}catch(x){postMessage({n:d.n,mal:String(x)})}};

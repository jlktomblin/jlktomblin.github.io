/* angel.js: the hero. A 1-bit, Bayer-dithered angel of wheels, wings and eyes.
   Ported from "Do not be afraid": low-res greyscale buffer, 8x8 Bayer dither into
   paper / ink, plus one gold ink for the halo rays and astrolabe ring (pure yellow
   in the buffer). 12 fps, like hand-made animation. */
(function(){
'use strict';
const TAU=Math.PI*2;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
/* ====================== the press: pure drawing, no DOM. Runs in a worker, or here if it cannot ====================== */
const mk=()=>typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas');
function engine(cv){
const out=cv.getContext('2d'),G=mk(),c=G.getContext('2d',{willReadFrequently:true});
let W=0,H=0,cx=0,cy=0,col=null,wear=null,img=null,img32=null,wings=[],scene=null,lastFa=1,seen='',PAP=0,INK=0,GOLD=0;
let T,PH,fear,blink,asm,mx,my,over,havePtr,done,rimOn,rimP,motion,FX;
let sd=11;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
const THR=new Float32Array(64);
for(let y=0;y<8;y++)for(let x=0;x<8;x++){let v=0;for(let b=0;b<3;b++){const X=x>>b&1,Y=y>>b&1;v+=((X^Y)*2+Y)<<(2*(2-b))}THR[y*8+x]=.3+((v+.5)/64)*.46}
function parseCol(s){
  s=(s||'').trim();
  if(s[0]==='#'){let h=s.slice(1);if(h.length===3)h=h.split('').map(k=>k+k).join('');const n=parseInt(h,16);return[n>>16&255,n>>8&255,n&255]}
  const m=s.match(/[\d.]+/g);return m?[+m[0]|0,+m[1]|0,+m[2]|0]:[0,0,0];
}
const pack=a=>((255<<24)|(a[2]<<16)|(a[1]<<8)|a[0])>>>0;

/* ---------- drawing primitives (from the original engine) ---------- */
function feather(g,x,y,a,L,w,lit){g.save();g.translate(x,y);g.rotate(a);const bend=L*.1,tip=.93+rnd()*.07;L*=tip;
 g.beginPath();g.moveTo(0,0);g.bezierCurveTo(L*.2,-w,L*.75,-w+bend,L,bend);g.bezierCurveTo(L*.8,w*.9+bend,L*.25,w,0,0);g.fillStyle='#000';g.strokeStyle='#000';g.lineWidth=5;g.stroke();g.fill();
 g.strokeStyle='#fff';g.lineWidth=1.3;g.stroke();g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(L*.5,0,L*.97,bend);g.lineWidth=1.1;g.stroke();
 const n=Math.floor(L/3.4);for(let j=2;j<n;j++){const t=j/n;if(rnd()<.035)continue;const px=L*t,py=bend*t*t,h=w*Math.sin(Math.PI*Math.min(1,t*.86+.12))*.94;
  for(const s of[-1,1]){const l=s<0?lit:lit*.4,r=s<0?.72+.26*rnd():.25+.6*rnd();if(l*r<.12)continue;g.beginPath();g.moveTo(px,py);g.lineTo(px+h*.62*r,py+s*h*r);g.lineWidth=.6+l*(s<0?2.5:1)*(.45+.75*Math.sin(Math.PI*t));g.stroke()}}g.restore()}
function wing(L,n,a0,a1){const s=mk();s.width=s.height=Math.ceil(L*2.2);const g=s.getContext('2d'),o=s.width/2;g.translate(o,o);
 for(let k=0;k<4;k++){const m=Math.round(n*(1-k*.1)),ls=[1,.66,.42,.25][k];for(let i=0;i<m;i++){const t=i/(m-1),r=L*.46*Math.pow(t,.8),b=a0-.34*Math.sin(t*Math.PI*.9);
  feather(g,Math.cos(b)*r,Math.sin(b)*r,a1+(a0-a1)*Math.pow(t,.72)+(rnd()-.5)*.05,L*ls*(.42+.2*t),L*.05*(1+k*.1),.35+.65*t*(k%2?.7:1))}}/* tight bbox of the inked pixels: draw() blits only this rect, not the whole mostly-empty sprite */
 let bb=[0,0,s.width,s.height];try{const W2=s.width,d=g.getImageData(0,0,W2,W2).data;let x0=W2,y0=W2,x1=-1,y1=-1;
  for(let y=0;y<W2;y++)for(let x=0;x<W2;x++)if(d[(y*W2+x)*4+3]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  if(x1>=0){x0=Math.max(0,x0-2);y0=Math.max(0,y0-2);x1=Math.min(W2-1,x1+2);y1=Math.min(W2-1,y1+2);bb=[x0,y0,x1-x0+1,y1-y0+1]}}catch(e){}
 return{s,o,bb}}
function eye(g,open,lx,ly,core,dil){dil=dil||0;const o=open*.62,f=1+dil*.55;g.beginPath();g.moveTo(-1,0);g.quadraticCurveTo(0,-o*2,1,0);g.quadraticCurveTo(0,o*1.7,-1,0);g.fillStyle='#fff';g.fill();
 if(open>.12){g.save();g.clip();g.beginPath();g.arc(lx*.34,ly*.2,(core?.5:.44)*(1+dil*.5),0,TAU);g.fillStyle='#000';g.fill();
  if(core){g.strokeStyle='#fff';for(let i=0;i<64;i++){const a=i/64*TAU,r=(.27+.05*(i%3))*f,R=(.47-.03*(i%2))*f;g.lineWidth=.011+.008*(i%4===0);g.beginPath();g.moveTo(lx*.34+Math.cos(a)*r,ly*.2+Math.sin(a)*r);g.lineTo(lx*.34+Math.cos(a)*R,ly*.2+Math.sin(a)*R);g.stroke()}}
  if(dil<.97){g.beginPath();g.arc(lx*.34-.13,ly*.2-.15,(core?.06:.12)*(1-dil),0,TAU);g.fillStyle='#fff';g.fill()}g.restore()}}
const V=(a,b,r,t)=>{let x=Math.cos(t)*r,y=Math.sin(t)*r,z=0,y2=y*Math.cos(a)-z*Math.sin(a),z2=y*Math.sin(a);return[x*Math.cos(b)+z2*Math.sin(b),y2,-x*Math.sin(b)+z2*Math.cos(b)]};
/* `asm` (0..1) draws only that fraction of the ring's segments: the opening sweep */
function ring(r,w,a,b,ph,front){const n=84,q=(R,t)=>{const p=V(a,b,R,t),k=1/(1-p[2]/(H*3.2));return[cx+p[0]*k,cy+p[1]*k,p[2]]};
 const nN=Math.ceil(n*asm);
 for(let i=0;i<nN;i++){const t=i/n*TAU+ph,t2=t+TAU/n*1.04,m=q(r,t+TAU/n/2);if((m[2]>0)!==front)continue;const A=q(r-w,t),B=q(r+w,t),C=q(r+w,t2),D=q(r-w,t2);
  c.beginPath();c.moveTo(A[0],A[1]);c.lineTo(B[0],B[1]);c.lineTo(C[0],C[1]);c.lineTo(D[0],D[1]);c.fillStyle='#000';c.fill();
  c.strokeStyle='#fff';c.lineWidth=front?3:1.3;c.beginPath();c.moveTo(B[0],B[1]);c.lineTo(C[0],C[1]);c.moveTo(A[0],A[1]);c.lineTo(D[0],D[1]);c.stroke();
  if(i%4===0){c.lineWidth=1;c.beginPath();for(let h=0;h<4;h++){const u=t+h*.016,e=q(r+w*.95,u),f=q(r+w*.45,u),e2=q(r-w*.95,u),f2=q(r-w*.45,u);c.moveTo(e[0],e[1]);c.lineTo(f[0],f[1]);c.moveTo(e2[0],e2[1]);c.lineTo(f2[0],f2[1])}c.stroke()}}
 const E=Math.round(r/w*1.55),eN=Math.ceil(E*asm);for(let i=0;i<eN;i++){const t=i/E*TAU+ph,m=q(r,t);if((m[2]>0)!==front)continue;const u=q(r,t+.02),v=q(r+w,t),s=r*TAU/E*.43,tx=(u[0]-m[0])/(r*.02)*s,ty=(u[1]-m[1])/(r*.02)*s,nx=(v[0]-m[0])*.95,ny=(v[1]-m[1])*.95,det=tx*ny-ty*nx;if(Math.abs(det)<12)continue;
  let dx=mx*W-m[0],dy=my*H-m[1],lx=(dx*ny-dy*nx)/det,ly=(tx*dy-ty*dx)/det;const l=Math.hypot(lx,ly)||1;
  const own=Math.sin(T*.9+i*12.9+r)>.985?0:1,rf=rimOn?.1+.9*clamp((rimP*1.7-i/E)*5,0,1):1,op0=Math.min(1.25,(.62+.2*Math.sin(i*7.3+r)+fear*.55))*own*rf,op=op0+(1.15-op0)*FX.eo;
  c.save();c.transform(tx,ty,nx,ny,m[0],m[1]);c.strokeStyle='#fff';c.lineWidth=.09;if(op>.2){c.beginPath();c.moveTo(-1.02,-.22);c.quadraticCurveTo(0,-op*1.5-.28,1.02,-.22);c.stroke()}eye(c,op,lx/l,ly/l,0,FX.dil*.6);c.restore()}}

function build(b){
  ({W,H,cx,cy,col}=b);PAP=pack(parseCol(col.bg));INK=pack(parseCol(col.fg));GOLD=pack(parseCol(col.gold));
  G.width=cv.width=W;G.height=cv.height=H;img=out.createImageData(W,H);img32=new Uint32Array(img.data.buffer);
  sd=11;
  wear=new Float32Array(W*H);const gw=Math.ceil(W/14)+2,nz=Array.from({length:gw*(Math.ceil(H/14)+2)},rnd);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const X=x/14|0,Y=y/14|0,u=x/14-X,v=y/14-Y,i=Y*gw+X,n=(nz[i]*(1-u)+nz[i+1]*u)*(1-v)+(nz[i+gw]*(1-u)+nz[i+gw+1]*u)*v;wear[y*W+x]=(n>.8?(n-.8)*2.6:0)+(rnd()<.004?.7:0)}
  for(let y=0,n=0;y<H;y++)for(let x=0;x<W;x++,n++)wear[n]=(THR[(y&7)<<3|(x&7)]+wear[n])*255; // fold the Bayer threshold into one 0..255 table
  wear=Uint8Array.from(wear,v=>v>255?255:v);seen=''; // whole bytes: for a whole-number r, r>v is r>floor(v)
  const L=H*1.02;wings=[[wing(L,12,-1.24,-.3),0],[wing(L*1.05,12,-.3,.6),1],[wing(L*.9,10,.78,1.6),2]];
  // static plate: far rays
  scene=mk();scene.width=W;scene.height=H;const g=scene.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,W,H);g.strokeStyle='#fff';
  const far=Math.hypot(W,H);for(let i=0;i<230;i++){const t=i/230*TAU+(rnd()-.5)*.012,maj=i%5===0;let r=H*(.2+rnd()*.1);while(r<far){const l=H*(maj?.5:.1+rnd()*.3);g.lineWidth=maj?1.7:.55+rnd()*.5;g.beginPath();g.moveTo(cx+Math.cos(t)*r,cy+Math.sin(t)*r);g.lineTo(cx+Math.cos(t)*(r+l),cy+Math.sin(t)*(r+l));g.stroke();r+=l+H*(maj?.012:.03+rnd()*.16)}}
}
function cliff(){const g=c,x0=-4,y=H*.845,w=Math.min(W*.4,H*.62),pts=[[x0,y-H*.03],[w*.28,y-H*.012],[w*.5,y],[w*.72,y-2],[w*.8,y+H*.03],[w*.7,y+H*.07],[w*.86,H+4],[x0,H+4]];
 g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.fillStyle='#000';g.fill();g.strokeStyle='#fff';g.lineWidth=1.6;g.stroke();g.save();g.clip();sd=77;for(let i=0;i<150;i++){const x=rnd()*w,yy=y+rnd()*H*.18,l=5+rnd()*20;g.lineWidth=.5+1.4*(x/w)*rnd();g.beginPath();g.moveTo(x,yy);g.lineTo(x-l*.28,yy+l);g.stroke()}g.restore();
 const fx=w*.6,fy=y+1,s=H*.062;g.fillStyle='#000';g.beginPath();g.ellipse(fx,fy-s*.5,s*.5,s*.72,0,0,TAU);g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(fx-s*.2,fy);g.lineTo(fx-s*.13,fy-s*.7);g.lineTo(fx+s*.1,fy-s*.72);g.lineTo(fx+s*.24,fy);g.fill();g.beginPath();g.arc(fx,fy-s*.86,s*.115,0,TAU);g.fill();g.strokeStyle='#fff';g.lineWidth=s*.1;g.beginPath();g.moveTo(fx+s*.06,fy-s*.62);g.lineTo(fx+s*.27,fy-s*.8);g.lineTo(fx+s*.17,fy-s*1.02);g.stroke();g.strokeStyle='#000';g.lineWidth=.9;g.beginPath();g.moveTo(fx,fy);g.lineTo(fx-s*.02,fy-s*.55);g.stroke()}

/* thin flat astrolabe ring in gold: 120 ticks, those nearest the pointer lengthen */
function astrolabe(){
  const R=H*.235,n=120,N=Math.ceil(n*asm),pa=Math.atan2(my*H-cy,mx*W-cx);
  c.strokeStyle='#ffff00';c.lineWidth=.9;c.beginPath();c.arc(cx,cy,R,-Math.PI/2,-Math.PI/2+TAU*asm);c.stroke();
  for(let i=0;i<N;i++){
    const a=i/n*TAU-Math.PI/2,tenth=i%10===0;let len=tenth?H*.022:H*.01;
    if(havePtr){let d=Math.abs(a-pa)%TAU;if(d>Math.PI)d=TAU-d;const k=Math.max(0,1-d/.26);len+=k*k*H*.045}
    c.lineWidth=tenth?1.5:.8;c.beginPath();c.moveTo(cx+Math.cos(a)*R,cy+Math.sin(a)*R);c.lineTo(cx+Math.cos(a)*(R+len),cy+Math.sin(a)*(R+len));c.stroke();
  }
}
/* dashed sightline eye -> pointer, and a small rotating reticle */
function sightline(){
  const px=mx*W,py=my*H,dx=px-cx,dy=py-cy,d=Math.hypot(dx,dy),r0=H*.27,rr=H*.02;
  if(d>r0+rr*2){
    const ux=dx/d,uy=dy/d;
    c.setLineDash([7,9]);c.lineCap='butt';
    c.strokeStyle='#000';c.lineWidth=3.2;c.beginPath();c.moveTo(cx+ux*r0,cy+uy*r0);c.lineTo(px-ux*rr*2,py-uy*rr*2);c.stroke();
    c.strokeStyle='#fff';c.lineWidth=1.1;c.stroke();
    c.setLineDash([]);
  }
  const rot=T*.9;
  c.fillStyle='#000';c.beginPath();c.arc(px,py,rr+1.5,0,TAU);c.fill();
  c.strokeStyle='#fff';c.lineWidth=1.3;c.beginPath();c.arc(px,py,rr,0,TAU);
  for(let k=0;k<4;k++){const a=rot+k*Math.PI/2;c.moveTo(px+Math.cos(a)*rr*.55,py+Math.sin(a)*rr*.55);c.lineTo(px+Math.cos(a)*rr*1.7,py+Math.sin(a)*rr*1.7)}
  c.stroke();
}

let base=null,bx=null,wTick=0;
function draw(v){
  if(!wear)return;
  ({T,PH,fear,blink,asm,mx,my,over,havePtr,done,rimOn,rimP,motion,FX}=v);
  if(!base||base.width!==W||base.height!==H){base=mk();base.width=W;base.height=H;bx=base.getContext('2d',{willReadFrequently:true});wTick=0}
  // scene + wings swell on slow sines: re-inked into a cached layer every other frame (6 Hz), blitted every frame
  const wa=Math.min(1,asm*1.8),s=FX,redo=s.fa!==lastFa;lastFa=s.fa;
  // still: the wing layer is reused until one of its inputs changes (pointer moves alone never do)
  const key=motion?'':[T,fear,s.fa,wa].join();
  if(motion?asm<1||redo||(wTick++&1)===0:key!==seen){seen=key;
  bx.setTransform(1,0,0,1,0,0);bx.globalCompositeOperation='source-over';bx.globalAlpha=1;bx.drawImage(scene,0,0);
  bx.globalAlpha=wa;
  if(wa>.02)for(const[w,k]of[wings[2],wings[1],wings[0]])for(const s of[1,-1]){
    const ph=k*1.3+(s<0?.7:0),sw=1+.014*(Math.sin(T*.5+ph)+.6*Math.sin(T*.83+ph*2.1)+.35*Math.sin(T*1.37+ph*.6));
    bx.save();bx.translate(cx,cy+H*[-.04,0,.05][k]);bx.scale(s*sw,sw);bx.rotate(Math.sin(T*.55+k*1.3)*.035+.012*Math.sin(T*.91+ph*1.7)-fear*[.12,.05,-.1][k]);bx.drawImage(w.s,w.bb[0],w.bb[1],w.bb[2],w.bb[3],w.bb[0]-w.o,w.bb[1]-w.o,w.bb[2],w.bb[3]);bx.restore()}
  if(s.fa<1){bx.globalAlpha=1-s.fa;bx.fillStyle='#000';bx.fillRect(0,0,W,H)} // wings, far rays fade into the dark: one smooth, dithered ramp
  bx.globalAlpha=1}
  c.setTransform(s.z,0,0,s.z,cx*(1-s.z),cy*(1-s.z)); // the zoom lives inside the canvas
  c.globalCompositeOperation='source-over';c.globalAlpha=1;c.drawImage(base,0,0);
  c.globalAlpha=1;
  const p=PH,R=[[.62,.066,1.22,.3+p*.5,p*1.6],[.455,.056,-.95,.95-p*.4,-p*2],[.32,.05,.5,-.75+p*.6,p*2.4]].map(r=>[r[0]*H,r[1]*H,...r.slice(2)]);
  R.forEach(r=>ring(...r,false));
  c.fillStyle='#000';c.beginPath();c.arc(cx,cy,H*.2,0,TAU);c.fill();
  // 150 halo rays, pure yellow -> gold ink
  c.globalAlpha=s.fa;c.strokeStyle='#ffff00';const hN=Math.ceil(150*asm);
  for(let i=0;i<hN;i++){const a=i/150*TAU,r=H*(.155+.007*(i%2)),q=H*(.178+.022*Math.sin(i*5.1+T*3)*(i%3?1:.3));c.lineWidth=i%3?.8:2;c.beginPath();c.moveTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r*.82);c.lineTo(cx+Math.cos(a)*q,cy+Math.sin(a)*q);c.stroke()}
  astrolabe();c.globalAlpha=1;
  const dx=mx*W-cx,dy=my*H-cy,l=Math.max(H*.25,Math.hypot(dx,dy)),aw=smooth(.25,.9,asm);
  c.save();c.translate(cx,cy);c.scale(H*.165,H*.165);eye(c,Math.max(.03,(.8+fear*.4+s.dil*.25)*(1-blink)*aw),dx/l,dy/l,1,s.dil);c.restore();
  R.forEach(r=>ring(...r,true));c.globalAlpha=s.fa;cliff();c.globalAlpha=1;
  if(over&&havePtr&&done&&!v.trail)sightline();
  // dither: bright -> ink, dark -> paper, yellow-ish -> gold
  // one 32-bit word per pixel: red is the low byte, blue the third
  const d=new Uint32Array(c.getImageData(0,0,W,H).data.buffer),o=img32,k=s.blk;
  if(k<2)for(let n=0,y=0,row=0;y<H;y++,row=(y&7)<<3)for(let x=0;x<W;x++,n++){
    const p=d[n],rr=p&255;
    o[n]=rr>wear[n]?((p>>>16&255)<rr*.6?GOLD:INK):PAP}
  else{const m=~(k-1); // the same Bayer pass, sampled in k x k blocks: it coarsens
    for(let y=0,n=0;y<H;y++){const r0=(y&m)*W;for(let x=0;x<W;x++,n++){const n0=r0+(x&m),p=d[n0],rr=p&255;o[n]=rr>wear[n0]?((p>>>16&255)<rr*.6?GOLD:INK):PAP}}}
  out.putImageData(img,0,0);
  if(v.trail&&s.path>0)trailDraw(v.trail,s);
}
/* the visitor's own pointer path, replayed as a thin gold line on top of the dither (so 4 px blocks cannot eat it) */
function trailDraw(p,s){
  const n=Math.min(p.length,Math.ceil(p.length*s.path));if(n<2)return;
  out.save();out.globalAlpha=s.k;out.lineJoin=out.lineCap='round';out.beginPath();
  for(let i=0;i<n;i++){const x=p[i][0]*W,y=p[i][1]*H;i?out.lineTo(x,y):out.moveTo(x,y)}
  out.strokeStyle=col.bg;out.lineWidth=4;out.stroke();out.strokeStyle=col.gold;out.lineWidth=1.6;out.stroke();
  const q=p[n-1];out.beginPath();out.arc(q[0]*W,q[1]*H,4,0,TAU);out.fillStyle=col.gold;out.fill();out.restore();
}
return{build,draw};
}

if(typeof document==='undefined'){
  let press;
  onmessage=({data:m})=>{
    if(m.cv)press=engine(m.cv);else if(m.b)press.build(m.b);else try{press.draw(m.s)}finally{postMessage(1)}};
  const ctx=new OffscreenCanvas(1,1).getContext('2d');
  postMessage(ctx?2:0);return;
}
const SRC=document.currentScript.src;
const hero=document.getElementById('signal'),cv=document.getElementById('angel');
if(!hero||!cv||!window.Site)return;
const Site=window.Site;
const $=i=>document.getElementById(i);
const afraidBtn=$('afraid'),fxStat=$('fx-status'),fxBox=$('fx-lines');
let kick=0,rimOn=false,rimP=0,lockUntil=0,fx=null;
const NOFX={e:0,k:1,eo:0,fa:1,z:1,dil:0,blk:1,path:0,spin:1};

let W=0,H=0,cx=0,cy=0,built=false;
let T=1.7,PH=.3,fear=0,fearTo=0,spin=1,blink=0,nextB=3,scrollP=0;
let mx=.3,my=.8,over=false,havePtr=false,lastCX=null,lastCY=null;
let asm=0,asmT=0,done=false,pend=false;

/* ---------- the press: off the main thread when the browser can, one frame in flight at a time ---------- */
let press=null,wk=null,busy=false,queued=false;
function draw(){
  if(!built)return;
  if(wk){if(busy){queued=true;return}busy=true}
  const s={T,PH,fear,blink,asm,mx,my,over,havePtr,done,rimOn,rimP,motion:Site.motion,FX:fxS(),trail:fx&&fx.trail};
  wk?wk.postMessage({s}):press.draw(s);
}

/* ---------- build ---------- */
/* phones: the hero grows tall (the dossier stacks below), but the angel stays one screen tall, pinned to the top */
function heroBox(){const w=hero.clientWidth,h=hero.clientHeight;return{w,h:w<760?Math.min(h,Math.max(560,innerHeight)):h}}
function gbox(){const r=hero.getBoundingClientRect();return{left:r.left,top:r.top,width:r.width,height:cv.offsetHeight||r.height}}
function build(){
  const b=heroBox();if(b.w<2||b.h<2){built=false;return}
  const a=b.w/b.h,narrow=b.w<760,k=Site.colors();
  H=a<.8?760:610;W=Math.max(2,Math.round(H*a));
  cx=W*(a<.8?.5:.585);cy=H*(narrow?.5:(a<.8?.42:.43));
  cv.style.setProperty('--eye-x',(cx/W*100).toFixed(2)+'%');cv.style.setProperty('--eye-y',(cy/H*100).toFixed(2)+'%');
  const p={W,H,cx,cy,col:{bg:k.bg,fg:k.fg,gold:k.gold}};
  wk?wk.postMessage({b:p}):press.build(p);
  built=true;builtW=b.w;builtH=b.h;
}
let builtW=0,builtH=0;

let ptrDraw=()=>{if(Site.motion||pend)return;pend=true;requestAnimationFrame(()=>{pend=false;draw()})};

/* ---------- animation ---------- */
const ease=t=>{t=Site.clamp(t,0,1);return 1-Math.pow(1-t,3)};
function completeIntro(){if(done)return;done=true;asm=1;ptrDraw()}
function frame(t,dt){
  if(!built)return; // the intro waits for the press
  T+=dt;
  if(fx){fear=1;blink=0;kick=0;spin=fxS().spin;PH+=dt*.06*spin;draw();return}
  if(!done){asmT+=dt;asm=ease(asmT/1.5);if(asmT>=1.5){done=true;asm=1}}
  fear+=(fearTo-fear)*.12;
  spin+=((1+fearTo*1.5)-spin)*.06;PH+=dt*.045*spin+kick*.12;kick*=.65;if(kick<.002)kick=0;
  if(rimOn){rimP+=dt/.7;if(rimP>=1.6)rimOn=false}
  nextB-=dt;blink=nextB<0?1:Math.max(0,blink-.5);if(nextB<0)nextB=3+Math.random()*5;
  draw();
}
Site.loop(hero,frame,12);

/* ---------- pointer ---------- */
function setPointer(x,y){
  lastCX=x;lastCY=y;
  const r=gbox();if(r.width<1||r.height<1)return;
  const u=(x-r.left)/r.width,v=(y-r.top)/r.height;
  over=u>=0&&u<=1&&v>=0&&v<=1;mx=u;my=v;havePtr=true;
}
const buf=[];let lp=null; // last ~30 pointer positions (hero-relative fractions, q[2]/q[3] = client px for spacing), in memory only: never stored, never sent
addEventListener('pointermove',e=>{completeIntro();lp={x:e.clientX,y:e.clientY,t:e.pointerType};const q=buf[buf.length-1];if(!q||Math.hypot(e.clientX-q[2],e.clientY-q[3])>=28){const r=gbox();if(r.width>=1&&r.height>=1){buf.push([(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height,e.clientX,e.clientY]);if(buf.length>30)buf.shift()}}
  if(performance.now()<lockUntil)return;setPointer(e.clientX,e.clientY);ptrDraw()},{passive:true});
/* a finger: the eye follows it through a swipe too (the browser stops sending pointer events once the page scrolls),
   and looks at the place it left for a moment before it looks away */
let away=0;
const touched=e=>{const t=e.touches[0];if(!t)return;clearTimeout(away);completeIntro();lp={x:t.clientX,y:t.clientY,t:'touch'};
  if(performance.now()<lockUntil)return;setPointer(t.clientX,t.clientY);ptrDraw()};
addEventListener('touchstart',touched,{passive:true});addEventListener('touchmove',touched,{passive:true});
for(const n of['touchend','touchcancel'])addEventListener(n,()=>{clearTimeout(away);away=setTimeout(()=>{over=false;lastCX=null;ptrDraw()},1600)},{passive:true});
document.documentElement.addEventListener('mouseleave',()=>{over=false;ptrDraw()});

/* ---------- scroll: the eye becomes the camera ---------- */
let sTick=false,maxS=0;
function onScroll(){
  sTick=false;
  const hh=hero.offsetHeight||1,dh=document.documentElement.scrollHeight-innerHeight;scrollP=Site.clamp(scrollY/hh,0,1);if(dh>0)maxS=Math.max(maxS,scrollY/dh);
  if(fx)return;
  if(!Site.reduce)cv.style.transform=scrollP>0?`scale(${(1+scrollP*1.6).toFixed(3)})`:'';
  if(lastCX!==null)setPointer(lastCX,lastCY);
  ptrDraw();
}
addEventListener('scroll',()=>{completeIntro();if(!sTick){sTick=true;requestAnimationFrame(onScroll)}},{passive:true});

/* ---------- "I am afraid": about six seconds of being looked at, then the joke ---------- */
let ft=0;
function chipAt(el){ // the eye fixes on the chosen element; the pointer is ignored for a moment
  if(!el)return;const r=el.getBoundingClientRect(),h=gbox();if(h.width<1)return;
  mx=(r.left+r.width/2-h.left)/h.width;my=(r.top+r.height/2-h.top)/h.height;over=false;havePtr=true;lockUntil=performance.now()+2600;
}
/* all state is a pure function of elapsed ms: brake, eyes open, zoom + dilate + coarsen, freeze + replay, one calm decay (k) */
/* the scare is staged in 6.2 s of stage time but plays over about 18 s, so every line can be read */
const REAL=[0,900,3600,6000,13800,16400,18200],STAGE=[0,500,1700,3000,4500,5600,6200];
function stretch(t){for(let i=1;i<REAL.length;i++)if(t<REAL[i])return STAGE[i-1]+(STAGE[i]-STAGE[i-1])*(t-REAL[i-1])/(REAL[i]-REAL[i-1]);return 6200}
function fxS(){
  if(!fx)return NOFX;
  const e=fx.still?3800:stretch(performance.now()-fx.t0),sm=Site.smooth,k=1-sm(4600,5600,e),z=sm(1700,3000,e);
  return{e,k,eo:sm(500,800,e)*k,fa:1-sm(500,1700,e)*k,z:1+.7*z*k,dil:z*k,blk:1,path:fx.still?1:sm(3000,4300,e),
    spin:e<500?1-sm(0,500,e):e<1700?0:e<4600?-1.6*sm(1700,2300,e)*(1-sm(2800,3050,e)):sm(4600,5600,e)};
}
function fxStart(){
  if(fx)return;completeIntro();
  const dn=hero.querySelector('.dnba'),wh=hero.querySelector('.whisper');if(!dn||!wh||!fxBox||!built)return;
  const still=!Site.motion,sec=Math.round(performance.now()/1000),dh=document.documentElement.scrollHeight-innerHeight,trail=buf.slice(),hasT=trail.length>=4;
  const tm=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}).replace(/\s/g,' ').replace(/\./g,'').toLowerCase();
  const lines=[`It is ${tm} where you are.`,`You have been here ${sec} second${sec===1?'':'s'}.`,
    hasT?'That is the path your hand took.':maxS>=.02?`You scrolled ${Math.round(maxS*100)}% of this page${dh>0&&scrollY/dh<maxS*.5?' and came back up':''}.`:'You did not scroll at all.'];
  fx={t0:performance.now(),still,trail:hasT?trail:[],tm:[],dn,wh,o:{dn:dn.innerHTML,wh:wh.innerHTML}};
  const at=(ms,f)=>fx.tm.push(setTimeout(f,ms)),stat=t=>{if(fxStat)fxStat.textContent=t},
    hd=t=>{dn.textContent=t},wt=t=>{wh.textContent=t;stat(t)},ln=t=>{const sp=document.createElement('span');sp.textContent=t;fxBox.appendChild(sp);stat(t)};
  const unlock=()=>{lockUntil=0;if(lp)setPointer(lp.x,lp.y);else{mx=cx/W;my=cy/H;over=false;havePtr=true}}; // pointer, or the last touch, else the centre
  clearTimeout(ft);rimOn=false;kick=0;fearTo=1;chipAt(afraidBtn);
  if(still){fear=1;hd('I saw you.');wt('Every eye is open now.');lines.forEach(ln);stat('Every eye is open now. '+lines.join(' '));unlock();at(14000,end);ptrDraw();return}
  lockUntil=performance.now()+500;
  hd('Hold still.');wt('Good. Don\u2019t scroll.');
  at(900,()=>{wt('Every eye is open now.');unlock()});
  at(3600,()=>hd('You looked.'));
  at(6000,()=>{hd('I saw you.');ln(lines[0])});at(8000,()=>ln(lines[1]));at(10000,()=>ln(lines[2]));
  at(12200,()=>wt('Nothing left this tab. Nothing was saved.'));
  at(15400,()=>{dn.innerHTML=fx.o.dn;fxBox.textContent='';wt('Anyway. It\u2019s just a resume.')});
  at(18200,end);
}
function end(early){
  if(!fx)return;const f=fx;fx=null;f.tm.forEach(clearTimeout);
  f.dn.innerHTML=f.o.dn;f.wh.innerHTML=f.o.wh;fxBox.textContent='';if(fxStat)fxStat.textContent='';
  lockUntil=0;fearTo=0;nextB=3+Math.random()*5;blink=0;if(!Site.motion)fear=0;
  onScroll();ptrDraw();if(early==='esc'&&afraidBtn)afraidBtn.focus({preventScroll:true});
}
/* wake: wheels turn a notch, eyes open one by one along the rims. Fires on a click/tap on the angel and on the first pointer entry, at most once per 2.5 s */
let lastWake=-1e9,entered=false;
function wake(full){
  if(fx)return;lastWake=performance.now();
  if(!Site.motion){PH+=full?.9:.3;fear=fearTo=full?1:fear;ptrDraw();return}
  kick+=full?.9:.3;rimP=0;rimOn=true;fearTo=1;clearTimeout(ft);ft=setTimeout(()=>{fearTo=0;if(!Site.motion){fear=0;ptrDraw()}},full?2600:2200);
}
const wakeOk=()=>!fx&&performance.now()-lastWake>2500;
addEventListener('pointermove',e=>{if(entered||!over)return;entered=true;if(wakeOk())wake(false)},{passive:true});
document.addEventListener('click',e=>{
  if(fx||!wakeOk()||e.target.closest('a,button,input,textarea,select,label,.dossier,.fx-lines'))return;
  const r=hero.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;wake(false)});
afraidBtn&&afraidBtn.addEventListener('click',fxStart);
document.addEventListener('click',e=>{if(fx&&performance.now()-fx.t0>250&&!e.target.closest('#afraid'))end(true)});
document.addEventListener('keydown',e=>{if(fx&&e.key==='Escape')end('esc')});

/* ---------- codex frame ticks ---------- */
function frameTicks(){
  const svg=hero.querySelector('svg.hero-frame'),g=svg&&svg.querySelector('#frame-ticks');if(!svg||!g)return;
  const r=svg.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);if(w<20||h<20)return;
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
  let s='';
  for(let i=0;i<=50;i++){
    const big=i%5===0,len=big?10:5,x=(i/50*w).toFixed(1),y=(h-i/50*h).toFixed(1),lab=i*2;
    s+=`<path d="M${x} ${h}v${-len}" stroke="currentColor" stroke-width="1" fill="none"/>`;
    s+=`<path d="M0 ${y}h${len}" stroke="currentColor" stroke-width="1" fill="none"/>`;
    if(big){
      const ax=i===0?'start':(i===50?'end':'middle');
      s+=`<text x="${x}" y="${h-len-4}" text-anchor="${ax}" fill="currentColor" font-family="IBM Plex Mono,monospace" font-size="10" letter-spacing=".08em">${lab}</text>`;
      if(i>0)s+=`<text x="${len+4}" y="${(+y+3.5).toFixed(1)}" fill="currentColor" font-family="IBM Plex Mono,monospace" font-size="10" letter-spacing=".08em">${lab}</text>`;
    }
  }
  g.innerHTML=s;
}

/* ---------- lifecycle ---------- */
function rebuild(force){
  if(!wk&&!press)return;
  const b=heroBox();
  // ignore small mobile URL-bar height jitter
  if(!force&&built&&b.w===builtW&&Math.abs(b.h-builtH)<120){frameTicks();return}
  build();frameTicks();if(!Site.motion)draw();else if(built)draw();
}
Site.onResize(()=>rebuild(false));
Site.on('motion',on=>{end();if(!on){done=true;asm=1}draw()});
Site.on('view',v=>{if(v==='codex'){rebuild(true);draw()}}); // forced: the resume view has its own colours

if(!Site.motion){done=true;asm=1}
function start(){
  rebuild(true);
  if(Site.reduce)hero.classList.add('awake');else setTimeout(()=>hero.classList.add('awake'),1200);
}
const inline=()=>{if(wk)wk.terminate();wk=null;press=engine(cv);start()};
/* the worker says hello before the canvas is handed over, so a failure (file://, old Safari) still leaves it usable here */
try{
  if(!cv.transferControlToOffscreen)throw 0;
  const w=new Worker(SRC);
  let up=false;
  w.onerror=()=>{if(!up){up=true;inline()}};
  w.onmessage=e=>{
    if(e.data===1){busy=false;if(queued){queued=false;draw()}return}
    up=true;if(e.data!==2){w.terminate();inline();return}
    const off=cv.transferControlToOffscreen();wk=w;w.postMessage({cv:off},[off]);start();
  };
}catch(e){inline()}
if(window.ResizeObserver)try{new ResizeObserver(()=>{if(!built||Math.abs(hero.clientWidth-builtW)>0)rebuild(false)}).observe(hero)}catch(_){}
onScroll();
})();

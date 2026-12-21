/* Grading, palette and dither core copied from the original js/plates.js pipeline.
   Used only by tools/make_plates.mjs (inside headless Edge). Defines window.renderPlate(url,file,gw,gh). */
(function(){'use strict';
const PAL=18;
/* 8x8 Bayer matrix, thresholds in (0,1) */
const B8=new Float32Array(64);
(function(){const b2=[0,2,3,1];
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    let v=0,xx=x,yy=y;for(let i=0;i<3;i++){v=v*4+b2[((yy&1)<<1)|(xx&1)];xx>>=1;yy>>=1}
    B8[y*8+x]=(v+.5)/64}})();

const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const sstep=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
/* ---------- image -> graded pixel grid ---------- */
function grab(img,aw,ah,gw,gh){            /* crop-to-fill, two-step downscale at a capped working size */
  const ir=img.naturalWidth/img.naturalHeight,tr=aw/ah;let sw=img.naturalWidth,sh=img.naturalHeight;
  if(ir>tr)sw=sh*tr;else sh=sw/tr;
  const sx=(img.naturalWidth-sw)/2,sy=(img.naturalHeight-sh)/2;
  const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';return[c,x]};
  const[c1,x1]=mk(gw*2,gh*2);x1.drawImage(img,sx,sy,sw,sh,0,0,gw*2,gh*2);
  const[c2,x2]=mk(gw,gh);x2.drawImage(c1,0,0,gw*2,gh*2,0,0,gw,gh);
  try{return x2.getImageData(0,0,gw,gh).data}catch(e){return null}}

function grade(d,gw,gh,cf){                   /* returns Float32Array rgb 0..1, boosted */
  const n=gw*gh,P=new Float32Array(n*3),Lm=new Float32Array(n);
  for(let i=0;i<n;i++){const r=d[i*4]/255,g=d[i*4+1]/255,b=d[i*4+2]/255;P[i*3]=r;P[i*3+1]=g;P[i*3+2]=b;Lm[i]=.2126*r+.7152*g+.0722*b}
  /* light unsharp on each channel (3x3 box) so edges and small detail read at this size */
  const S=new Float32Array(P.length);
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){
    const x0=Math.max(0,x-1),x1=Math.min(gw-1,x+1),y0=Math.max(0,y-1),y1=Math.min(gh-1,y+1),cnt=(x1-x0+1)*(y1-y0+1);
    for(let c=0;c<3;c++){let s=0;for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++)s+=P[(yy*gw+xx)*3+c];
      const i=(y*gw+x)*3+c;S[i]=P[i]+.7*(P[i]-s/cnt)}}
  /* auto-levels from luminance percentiles */
  const h=new Uint32Array(128);for(let i=0;i<n;i++)h[Math.min(127,Lm[i]*128|0)]++;
  let a=0,lo=0,hi=127;
  for(let i=0;i<128;i++){a+=h[i];if(a>n*.015){lo=i;break}}
  a=0;for(let i=127;i>=0;i--){a+=h[i];if(a>n*.01){hi=i;break}}
  const l0=lo/128,l1=Math.max(l0+.15,(hi+1)/128);
  for(let i=0;i<n;i++){
    let r=S[i*3],g=S[i*3+1],b=S[i*3+2];
    r=clamp((r-l0)/(l1-l0),0,1);g=clamp((g-l0)/(l1-l0),0,1);b=clamp((b-l0)/(l1-l0),0,1);
    /* S-curve contrast */
    const sc=v=>{v=v<.5?.5*Math.pow(2*v,1.3):1-.5*Math.pow(2*(1-v),1.3);return v+cf.lift*(1-v)*(1-sstep(0,.4,v))};
    r=sc(r);g=sc(g);b=sc(b);
    let L=.2126*r+.7152*g+.0722*b;
    /* vibrance: weak colours are boosted most */
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b),chroma=mx-mn,sat=(1.45+1.1*(1-clamp(chroma*2.2,0,1)))*cf.s;
    r=L+(r-L)*sat;g=L+(g-L)*sat;b=L+(b-L)*sat;
    /* greens lean emerald, blues lean cobalt */
    if(g>r*1.05&&g>b*1.05){b+=(g-b)*.22;r*=.88}
    else if(b>r&&b>g*1.02){b+=.08;r*=.9}
    r=clamp(r,0,1);g=clamp(g,0,1);b=clamp(b,0,1);
    L=.2126*r+.7152*g+.0722*b;
    /* sky: pull light blues down into the cobalt gamut and push their chroma */
    const sk=sstep(.01,.07,b-r)*sstep(.4,.6,L);
    if(sk>0){const pull=1-cf.pull*sk*sstep(.55,.92,L),k=1+(cf.sky-1)*.6*sk;
      r*=pull;g*=pull;b*=pull;L=.2126*r+.7152*g+.0722*b;
      r=L+(r-L)*k;g=L+(g-L)*k;b=L+(b-L)*k+.06*sk;r*=1-.12*sk;
      r=clamp(r,0,1);g=clamp(g,0,1);b=clamp(b,0,1);L=.2126*r+.7152*g+.0722*b}
    const wg=1-.85*sk;
    /* split tone: shadows to deep blue/violet, highlights to warm */
    const ws=(1-sstep(0,.5,L))*.42,wh=sstep(.55,1,L)*.28*(1-(1-cf.warm)*sk)*wg;
    r+=(.16-r)*ws;g+=(.10-g)*ws;b+=(.52-b)*ws;
    r+=(1-r)*wh*.55;g+=(.80-g)*wh;b+=(.42-b)*wh;
    /* rich blacks */
    const wb=1-sstep(0,.13,L);
    r+=(.03-r)*wb;g+=(.02-g)*wb;b+=(.07-b)*wb;
    P[i*3]=clamp(r,0,1);P[i*3+1]=clamp(g,0,1);P[i*3+2]=clamp(b,0,1)}
  return P}

/* median cut -> k colours (0..255 triples) */
function palette(P,n,k){
  const idx=new Uint32Array(Math.ceil(n/2));let m=0;for(let i=0;i<n;i+=2)idx[m++]=i;   /* every other pixel is plenty */
  let boxes=[{a:0,b:m}];
  const range=bx=>{let mn=[1,1,1],mx=[0,0,0];for(let j=bx.a;j<bx.b;j++){const p=idx[j]*3;for(let c=0;c<3;c++){const v=P[p+c];if(v<mn[c])mn[c]=v;if(v>mx[c])mx[c]=v}}
    const r=[mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2]];const ch=r[1]>=r[0]&&r[1]>=r[2]?1:r[0]>=r[2]?0:2;return{ch,r:r[ch]*(bx.b-bx.a)**.35}};
  while(boxes.length<k){
    let bi=-1,best=0;boxes.forEach((bx,i)=>{if(bx.b-bx.a<2)return;const q=range(bx);bx.ch=q.ch;if(q.r>best){best=q.r;bi=i}});
    if(bi<0)break;
    const bx=boxes[bi],c=bx.ch,sub=Array.from(idx.subarray(bx.a,bx.b)).sort((p,q)=>P[p*3+c]-P[q*3+c]);
    idx.set(sub,bx.a);const mid=bx.a+(bx.b-bx.a>>1);
    boxes.splice(bi,1,{a:bx.a,b:mid},{a:mid,b:bx.b})}
  const pal=boxes.map(bx=>{let r=0,g=0,b=0,c=bx.b-bx.a||1;for(let j=bx.a;j<bx.b;j++){const p=idx[j]*3;r+=P[p];g+=P[p+1];b+=P[p+2]}
    r/=c;g/=c;b/=c;
    /* re-pump palette saturation so averaged boxes stay vivid */
    const L=.2126*r+.7152*g+.0722*b,s=1.22;r=clamp(L+(r-L)*s,0,1);g=clamp(L+(g-L)*s,0,1);b=clamp(L+(b-L)*s,0,1);
    return[Math.round(r*255),Math.round(g*255),Math.round(b*255)]});
  pal.push([7,4,16]);                       /* obsidian-compatible rich black */
  return pal}

/* ---------- hand-picked per-photo palettes (keyed by file name); other images auto-quantize ---------- */
const HAND={
'night-ski.jpg':'0c0a20 0d1029 1b2358 2b3b8e 465cc4 444b8a 5d69a8 3e72c8 74a8e8 7d8cc4 a3b0de cad2ed 8c1630 d92638 e63946 ff5247 a8652e eb9e38 ff8c1a ffc44d ffd269 fff1b8 ede8e4 fff7d6',
'cape-town-lions-head.jpg':'101529 1b2642 181c3e 473038 7a4c36 c28052 c9624b 1f5e3c 2d6147 449452 88be5a 415075 4e5aa8 62769c 2896b8 1a64d8 3e92f4 7cc4ff c2e4ff a8bbd6 ebeef0 ffd4a8 ffe394 fff7e6',
'ireland-trinity.jpg':'14152b 272c4d 2e355e 424f73 4b5580 6474a8 786963 a69a86 e0c89e fff0cc 22523a 1e783a 4ec058 85b84d 9e3730 b83828 e86a42 356ec4 1c6ae0 4da2f8 96d0ff 9ab4db dbe3f2 fffbf0',
'lake-sunset.jpg':'0d081c 1d1238 321d54 4b296e 75336e 383c94 43498a 6460cc 9884e8 8887c7 8c4ea8 4c72d8 a83862 dc4882 d94c5c ff7a8a f26b4e ff9947 ffb088 ffb09c ffc959 ffe270 fff3a8 fff8c4',
'ireland-martello-tower.jpg':'101626 1a2242 222d45 38486e 3e4a6e 66584d 9c8468 d8b07c f5dec0 c4b293 ebe0be 234d36 1c6e34 40a448 8ed052 3c6b8c 1c62c8 4a98e8 8ec8fa f8faff 1c6e94 42a2c2 94d8e8 fff8e0',
'ireland-howth-abbey.jpg':'101324 15243a 232a42 1e4e42 3e4761 565e76 646d82 999ba6 6e584a 9a907a d0c2a4 24783e 3f7d3e 5ec056 80b548 1a5ed4 4694f2 8cc4fc f6faff 1e7ea8 58bce0 d9a64c c4d3e8 fff7de'};
const CFG={
'night-ski.jpg':{s:1,sky:1.5,pull:.04,warm:.85,lift:.04},
'cape-town-lions-head.jpg':{s:1.1,sky:2.4,pull:.22,warm:.4,lift:.12},
'ireland-trinity.jpg':{s:1.05,sky:2,pull:.09,warm:.65,lift:.06},
'lake-sunset.jpg':{s:1,sky:1.45,pull:.06,warm:1,lift:0},
'ireland-martello-tower.jpg':{s:1.1,sky:2.3,pull:.18,warm:.45,lift:.08},
'ireland-howth-abbey.jpg':{s:1.05,sky:1.65,pull:.07,warm:.65,lift:.08}};
const CFG0={s:1,sky:1.6,pull:.06,warm:.7,lift:.04};
const hexRGB=h=>{const n=parseInt(h,16);return[n>>16&255,n>>8&255,n&255]};

/* OKLab */
const LIN=new Float32Array(256);for(let i=0;i<256;i++){const v=i/255;LIN[i]=v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)}
const lin=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);
function lab(r,g,b){   /* r,g,b 0..1 sRGB */
  r=lin(r);g=lin(g);b=lin(b);
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return[.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]}

const B4=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const PAIR=.3,DEAD=.18,AMP=.6;

function buildArt(img,aw,ah,file,gw,gh){
  const d=grab(img,aw,ah,gw,gh);if(!d)return null;
  const n=gw*gh,P=grade(d,gw,gh,CFG[file]||CFG0);
  const pal=HAND[file]?HAND[file].split(' ').map(hexRGB):palette(P,n,PAL);
  const K=pal.length,PL=pal.map(c=>lab(c[0]/255,c[1]/255,c[2]/255));
  const art=document.createElement('canvas');art.width=gw;art.height=gh;
  const ax=art.getContext('2d'),id=ax.createImageData(gw,gh),o=id.data;
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){
    const i=y*gw+x,q=lab(P[i*3],P[i*3+1],P[i*3+2]);
    let b1=0,d1=1e9,b2=0,d2=1e9;
    for(let k=0;k<K;k++){const p=PL[k],dl=q[0]-p[0],da=q[1]-p[1],db=q[2]-p[2],dd=.52*dl*dl+3.4*(da*da+db*db);
      if(dd<d1){d2=d1;b2=b1;d1=dd;b1=k}else if(dd<d2){d2=dd;b2=k}}
    let pick=b1;
    const c1=PL[b1],c2=PL[b2],ex=c2[0]-c1[0],ey=c2[1]-c1[1],ez=c2[2]-c1[2],len=ex*ex+ey*ey+ez*ez;
    if(len>1e-9&&Math.sqrt(len)<PAIR){
      let t=((q[0]-c1[0])*ex+(q[1]-c1[1])*ey+(q[2]-c1[2])*ez)/len;t=clamp(t,0,1);
      if(t<DEAD)t=0;else if(t>1-DEAD)t=1;
      if(t>((B4[(y&3)*4+(x&3)]+.5)/16-.5)*AMP+.5)pick=b2}
    const c=pal[pick],p=i*4;o[p]=c[0];o[p+1]=c[1];o[p+2]=c[2];o[p+3]=255}
  ax.putImageData(id,0,0);
  return art}
window.renderPlate=function(url,gw,gh){
  const file=url.split('/').pop().split('?')[0];
  return new Promise((res,rej)=>{
    const img=new Image();
    img.onload=()=>{const art=buildArt(img,gw,gh,file,gw,gh);if(!art){rej(new Error('tainted'));return}
      res({w:gw,h:gh,data:art.getContext('2d').getImageData(0,0,gw,gh).data.join(',')})};
    img.onerror=()=>rej(new Error('load '+url));img.src=url})};
})();

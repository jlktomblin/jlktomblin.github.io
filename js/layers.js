/* layers.js: "Three layers, one decision". A synthetic ~40 ha field as a 3D engraved mesh.
   Soil, TWI and NDVI are draped as hatch / dither / stipple; a slider fades between them by
   Bayer threshold (never alpha), and the last stop combines them into three management zones.
   Canvas 2D only, grids precomputed once, redraw only on change. */
(function(){
'use strict';
const sec=document.getElementById('layers');
const cv=document.getElementById('lyr-cv');
const SECT=document.getElementById('layers'); // this demo's colours come from its own section
if(!sec||!cv||typeof Site==='undefined')return;
const $=id=>document.getElementById(id);
const N=64,NN=N*N,SPAN=640,EX=12,CELLM=SPAN/(N-1);
const clamp=Site.clamp,sm=Site.smooth;
const SOIL=['Sand','Loam','Clay loam','Clay'];
const OMBASE=[1.5,3.1,3.9,4.7];

/* ---------- build the field once ---------- */
const H=new Float32Array(NN),SAND=new Float32Array(NN),CLAY=new Float32Array(NN);
const SC=new Uint8Array(NN),OM=new Float32Array(NN),TWI=new Float32Array(NN),WET=new Float32Array(NN);
const CC=2,RR=2,TAU=Math.PI*2,VG=new Float32Array((N-1)*CC*(N-1)*RR);
const NDVI=new Float32Array(NN),NDN=new Float32Array(NN),ZONE=new Uint8Array(NN),SHADE=new Float32Array(NN);
let hMean=0,TWLO=0,TWHI=1;const SAMPLES=[],ZSTAT=[0,0,0],ZLAB=[null,null,null];
(function build(){
  const n1=Site.noise2(31),n2=Site.noise2(77),n3=Site.noise2(5);
  const g=(u,v,cu,cv_,s)=>Math.exp(-((u-cu)*(u-cu)+(v-cv_)*(v-cv_))/(2*s*s));
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const k=j*N+i,u=i/(N-1),v=j/(N-1);
    let z=3.4*(1-v)+.9*(1-u);
    z+=.55*Math.sin(u*3.3+.6)*Math.cos(v*2.7)+.3*Math.sin(v*5+u*1.7);
    const knoll=g(u,v,.27,.32,.11),knoll2=g(u,v,.84,.24,.065);
    z+=3.6*knoll+1.7*knoll2;
    const cu=.64-.12*v+.055*Math.sin(v*7+.4),d=u-cu;
    const swale=Math.exp(-d*d/(2*.068*.068))*(.55+.45*sm(0,.5,v));
    const hollow=g(u,v,.22,.82,.06);
    z-=2.5*swale+1.2*hollow;
    z+=(n1(u*9,v*9)-.5)*.32+(n2(u*26,v*26)-.5)*.07;
    H[k]=z;hMean+=z;
    SAND[k]=clamp(Math.max(knoll,.85*knoll2)*1.05+(n3(u*7,v*7)-.5)*.22,0,1);
    const wide=Math.exp(-d*d/(2*.115*.115))*(.7+.3*sm(0,.5,v));
    CLAY[k]=clamp(.88*wide+.8*g(u,v,.22,.82,.09)+(n3(u*4+9,v*4)-.5)*.5+.12*u-.05,0,1);
  }
  hMean/=NN;
  /* soil class + organic matter */
  for(let k=0;k<NN;k++){
    const s=SAND[k],c=CLAY[k];
    SC[k]=s>.42?0:c>.62?3:c>.36?2:1;
    OM[k]=OMBASE[SC[k]]+(n1((k%N)*.18+3,((k/N)|0)*.18)-.5)*1.1;
  }
  /* flow accumulation (D8) on a lightly smoothed surface */
  const Hs=new Float32Array(NN),tmp=new Float32Array(NN);
  const blur=(a,b)=>{for(let j=0;j<N;j++)for(let i=0;i<N;i++){let s=0,w=0;for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const x=i+di,y=j+dj;if(x<0||y<0||x>=N||y>=N)continue;const q=di===0&&dj===0?2:1;s+=a[y*N+x]*q;w+=q}b[j*N+i]=s/w}};
  blur(H,Hs);blur(Hs,tmp);Hs.set(tmp);
  const order=Array.from({length:NN},(_,i)=>i).sort((a,b)=>Hs[b]-Hs[a]);
  const acc=new Float32Array(NN).fill(1);
  for(const k of order){const i=k%N,j=(k/N)|0;let best=0,bn=-1;
    for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){if(!di&&!dj)continue;const x=i+di,y=j+dj;if(x<0||y<0||x>=N||y>=N)continue;
      const dr=(Hs[k]-Hs[y*N+x])/(di&&dj?1.4142:1);if(dr>best){best=dr;bn=y*N+x}}
    if(bn>=0)acc[bn]+=acc[k]}
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=j*N+i,xm=Math.max(0,i-1),xp=Math.min(N-1,i+1),ym=Math.max(0,j-1),yp=Math.min(N-1,j+1);
    const gx=(Hs[j*N+xp]-Hs[j*N+xm])/((xp-xm)*CELLM),gy=(Hs[yp*N+i]-Hs[ym*N+i])/((yp-ym)*CELLM);
    const tb=Math.max(.012,Math.hypot(gx,gy));TWI[k]=Math.log(acc[k]*CELLM/tb)}
  blur(TWI,tmp);blur(tmp,TWI);
  const so=Float32Array.from(TWI).sort(),lo=so[(NN*.04)|0],hi=so[(NN*.97)|0];TWLO=lo;TWHI=hi;
  for(let k=0;k<NN;k++)WET[k]=clamp((TWI[k]-lo)/(hi-lo),0,1);
  /* NDVI from a drone flight: a high-vigour crop, stressed by waterlogging (the swale, irregular potholes)
     and by droughty sand. Sampled through a noise warp with ragged thresholds so no patch is a neat circle. */
  const nw1=Site.noise2(113),nw2=Site.noise2(211);
  const bl=(a,x,y)=>{x=clamp(x,0,N-1.001);y=clamp(y,0,N-1.001);const i=x|0,j=y|0,fx=x-i,fy=y-j,k=j*N+i;
    return (a[k]*(1-fx)+a[k+1]*fx)*(1-fy)+(a[k+N]*(1-fx)+a[k+N+1]*fx)*fy};
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=j*N+i;
    const wi=i+(nw1(i*.11,j*.11)-.5)*7,wj=j+(nw2(i*.11+5,j*.11)-.5)*7,e=(n2(i*.45+7,j*.45)-.5)*.2;
    const wetW=bl(WET,wi,wj)+e,sandW=bl(SAND,wi,wj)+e,hl=.06*(1-sm(0,4,Math.min(i,N-1-i)));
    NDVI[k]=clamp(.88-.34*sm(.5,.92,wetW)-.3*sm(.25,.8,sandW)-.04*(SC[k]===3?1:0)-hl+(n2(i*.3,j*.3)-.5)*.07+(n1(i*.9+4,j*.9)-.5)*.03,.25,.93);
    NDN[k]=clamp((NDVI[k]-.3)/.6,0,1)}
  /* sub-cell vigour for the row texture: 2 columns x 2 rows per cell.
     Adds faint brighter tile-drain stripes (about 30 degrees to the rows, 11 m apart) that show through the wet ground,
     a weaker headland at the row ends, and sprayer tramlines (paired thin rows). */
  const MC=(N-1)*CC,MR=(N-1)*RR;
  for(let R=0;R<MR;R++)for(let C=0;C<MC;C++){
    const gi=(C+.5)/CC,gj=(R+.5)/RR,base=bl(NDVI,gi,gj),wz=sm(.35,.75,bl(WET,gi,gj));
    const pp=(-gi*.5+gj*.866)*CELLM,st=Math.max(0,Math.cos(pp/11*TAU)-.3)/.7;
    let v=base+.2*st*wz+(n3(C*.7,R*.7)-.5)*.05;
    const m=R%(RR*12);if(m===RR*5||m===RR*7)v-=.15;
    if(gi<1.2||gi>N-2.2)v-=.06;
    VG[R*MC+C]=v}
  /* management zones: A wet clay, B sandy and dry, C the rest. Smoothed so outlines read as fields. */
  let Z=new Uint8Array(NN);
  for(let k=0;k<NN;k++)Z[k]=(WET[k]>.5&&CLAY[k]>.28)?0:(SAND[k]>.4&&WET[k]<.55)?1:2;
  for(let pass=0;pass<3;pass++){const o=new Uint8Array(NN);
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){const cnt=[0,0,0];
      for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const x=i+di,y=j+dj;if(x<0||y<0||x>=N||y>=N)continue;cnt[Z[y*N+x]]++}
      const k=j*N+i;let b=Z[k];for(let q=0;q<3;q++)if(cnt[q]>cnt[b]+1)b=q;o[k]=b}
    Z=o}
  ZONE.set(Z);for(let k=0;k<NN;k++)ZSTAT[ZONE[k]]++;
  /* hillshade for mesh edge weight (light from the north-west) */
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=j*N+i,xm=Math.max(0,i-1),xp=Math.min(N-1,i+1),ym=Math.max(0,j-1),yp=Math.min(N-1,j+1);
    const gx=(H[j*N+xp]-H[j*N+xm])/((xp-xm)*CELLM)*EX,gy=(H[yp*N+i]-H[ym*N+i])/((yp-ym)*CELLM)*EX;
    SHADE[k]=clamp(.5+(gx*.7+gy*.7)*2.2,0,1)}
  /* sample points: one set per zone, where the layers agree */
  const med=(z,arr)=>{const a=[];for(let k=0;k<NN;k++)if(ZONE[k]===z)a.push(arr[k]);a.sort((x,y)=>x-y);return a[a.length>>1]||0};
  const plan=[[0,3,'A'],[1,3,'B'],[2,2,'C']];
  const why=['wet, clay and a stressed crop all agree','sandy, dry and thin crop all agree','typical of the zone: the reference to compare against'];
  for(const [z,cnt,lab] of plan){
    const mW=med(z,WET),mC=med(z,CLAY),mN=med(z,NDN),mS=med(z,SAND);
    const cand=[];
    for(let j=3;j<N-3;j++)for(let i=3;i<N-3;i++){const k=j*N+i;if(ZONE[k]!==z)continue;
      let ok=true;for(let dj=-2;dj<=2&&ok;dj++)for(let di=-2;di<=2;di++)if(ZONE[(j+dj)*N+i+di]!==z){ok=false;break}
      if(!ok)continue;
      const sc=z===0?(WET[k]+CLAY[k]+1-NDN[k])/3:z===1?(SAND[k]+1-WET[k]+1-NDN[k])/3:1-(Math.abs(WET[k]-mW)+Math.abs(CLAY[k]-mC)+Math.abs(NDN[k]-mN)+Math.abs(SAND[k]-mS))/4;
      cand.push([sc,i,j])}
    cand.sort((a,b)=>b[0]-a[0]);
    for(const minD of [9,6,4]){
      for(const [sc,i,j] of cand){
        const have=SAMPLES.filter(s=>s.z===z).length;if(have>=cnt)break;
        if(SAMPLES.some(s=>Math.hypot(s.i-i,s.j-j)<(s.z===z?minD:5)))continue;
        SAMPLES.push({i,j,z,label:lab+(have+1),why:why[z],k:j*N+i})}
      if(SAMPLES.filter(s=>s.z===z).length>=cnt)break}
    /* label spot: zone cell closest to the zone centroid */
    let cx=0,cy=0,n=0;for(let k=0;k<NN;k++)if(ZONE[k]===z){cx+=k%N;cy+=(k/N)|0;n++}
    if(n){cx/=n;cy/=n;let b=1e9;for(let k=0;k<NN;k++)if(ZONE[k]===z){const d=Math.hypot(k%N-cx,((k/N)|0)-cy);if(d<b){b=d;ZLAB[z]=k}}}
  }
})();

/* ---------- state ---------- */
let pos=0,overlay=false,swipe=.5,yaw=-.5,tilt=1.0,sway=0,hover=-1,lastInt=-1e9,tweenId=0,playing=false;
const STOPS=['Soil','TWI','NDVI','Decision'];
const INFO=[
  ['Layer 1 of 3 · Soil','Soil Texture And Organic Matter','Sand, loam, clay. Each holds a different amount of water and nitrogen.'],
  ['Layer 2 of 3 · TWI','Topographic Wetness Index','A score for how likely each spot is to collect water. Gold is the wettest ground.'],
  ['Layer 3 of 3 · NDVI','Crop Vigour From A Drone Flight','Each line is a crop row. Thin, broken gold rows are stressed plants.'],
  ['Stacked · Decision','Three Management Zones','Gold outlines are the zones. Gold crosses are the first places to sample.']
];
const bay=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(v=>(v+.5)/16);
const bayer=(i,j)=>bay[(j&3)*4+(i&3)];

/* ---------- patterns: engraved marks on a quad. P=[x00,y00,x10,y10,x01,y01,x11,y11] ---------- */
function bil(P,a,b,o){const x=(1-a)*(1-b)*P[0]+a*(1-b)*P[2]+(1-a)*b*P[4]+a*b*P[6],y=(1-a)*(1-b)*P[1]+a*(1-b)*P[3]+(1-a)*b*P[5]+a*b*P[7];o[0]=x;o[1]=y}
const T0=[0,0],T1=[0,0];
function lineI(ctx,P,b){bil(P,0,b,T0);bil(P,1,b,T1);ctx.moveTo(T0[0],T0[1]);ctx.lineTo(T1[0],T1[1])}
function lineJ(ctx,P,a){bil(P,a,0,T0);bil(P,a,1,T1);ctx.moveTo(T0[0],T0[1]);ctx.lineTo(T1[0],T1[1])}
function dot(ctx,P,a,b,r){bil(P,a,b,T0);ctx.fillRect(T0[0]-r/2,T0[1]-r/2,r,r)}
const DOTS=[[.25,.3],[.72,.25],[.5,.75],[.2,.8],[.8,.72]];
const LADDER=[[],[.5],[.33,.67],[.25,.5,.75],[.2,.4,.6,.8]];
function pat(ctx,kind,lv,P,dr){
  if(kind==='soil'){
    if(lv===0){for(let q=0;q<3;q++)dot(ctx,P,DOTS[q][0],DOTS[q][1],dr)}
    else{ctx.beginPath();
      if(lv===1)lineI(ctx,P,.5);
      else if(lv===2){ctx.moveTo(P[0],P[1]);ctx.lineTo(P[6],P[7]);lineI(ctx,P,.7)}
      else{lineI(ctx,P,.3);lineI(ctx,P,.7);lineJ(ctx,P,.3);lineJ(ctx,P,.7)}
      ctx.stroke()}
  }else if(kind==='lines'){if(lv<1)return;ctx.beginPath();for(const b of LADDER[lv])lineI(ctx,P,b);ctx.stroke()}
  else if(kind==='dots'){for(let q=0;q<lv;q++)dot(ctx,P,DOTS[q][0],DOTS[q][1],dr)}
  else if(kind==='slash'){ctx.beginPath();ctx.moveTo(P[4]+(P[6]-P[4])*.15,P[5]+(P[7]-P[5])*.15);ctx.lineTo(P[2]+(P[0]-P[2])*.15,P[3]+(P[1]-P[3])*.15);
    lineI(ctx,P,.2);ctx.stroke()}
  else if(kind==='zone'){
    if(lv===0){ctx.beginPath();for(const b of LADDER[3])lineI(ctx,P,b);ctx.stroke()}
    else if(lv===1){for(let q=0;q<3;q++)dot(ctx,P,DOTS[q][0],DOTS[q][1],dr)}
  }
}

/* NDVI as crop rows seen from above: row weight and stipple density encode vigour.
   0 stressed (gold, thin, broken) / 1 moderate (thin) / 2 vigorous (heavy ribbon + tassel specks) */
const NLW=[.7,.8,1.5];
function ndviCell(ctx,i,j,P,dr,fg,gold){
  const MC=(N-1)*CC,b0=(j*RR)*MC+i*CC;
  for(let st=0;st<3;st++){
    let any=false;ctx.beginPath();
    for(let r=0;r<RR;r++)for(let s=0;s<CC;s++){
      const v=VG[b0+r*MC+s],c=v<.56?0:v<.74?1:2;if(c!==st)continue;
      let a0=s/CC,a1=(s+1)/CC;
      if(c===0){if(((i*7+j*13+r*5+s*3)&3)===0)continue;a0+=.1;a1-=.18}
      const b=(r+.5)/RR;bil(P,a0,b,T0);ctx.moveTo(T0[0],T0[1]);bil(P,a1,b,T0);ctx.lineTo(T0[0],T0[1]);any=true}
    if(any){ctx.strokeStyle=st===0?gold:fg;ctx.lineWidth=NLW[st];ctx.stroke()}
  }
  /* tassel specks between the heavy rows */
  let dd=false;
  for(let r=1;r<RR;r++)for(let s=0;s<CC;s++){
    if(VG[b0+r*MC+s]>.82&&VG[b0+(r-1)*MC+s]>.82&&((i*3+j*5+s*7+r)&1)){if(!dd){ctx.fillStyle=fg;dd=true}dot(ctx,P,(s+.5)/CC,r/RR,Math.max(1.2,dr*.8))}}
}

/* ---------- projection ---------- */
const PX=new Float32Array(NN),PY=new Float32Array(NN),PZ=new Float32Array(NN);
let lastW=1,lastH=1;
function project(w,h){
  const Y=yaw+sway,cY=Math.cos(Y),sY=Math.sin(Y),sT=Math.sin(tilt),cT=Math.cos(tilt),R=SPAN/2;
  let S=Math.min(w/(w<520?3.05:2.25),h/(2.83*sT*.75+1.6)),cx=w/2,cy=h*(w<520?.56:.47)+S*.1;
  if(w<480){ /* a phone: the field takes the room the compact legend leaves */
    const top=62,tall=2.83*sT*.75+.9; /* room for the usual legend, whichever layer is on, so the field never changes size */
    S=Math.min(w/3.05,1.15*(h-top)/tall);cy=top+(h-top)*.5-S*.12
  }
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const k=j*N+i,x=i/(N-1)*2-1,z=j/(N-1)*2-1;
    const xr=x*cY-z*sY,zr=x*sY+z*cY,hh=(H[k]-hMean)*EX/R,sc=1+.1*zr;
    PX[k]=cx+xr*S*sc;PY[k]=cy+(zr*sT-hh*cT)*S*sc;PZ[k]=zr}
  return{S,cx,cy,sT,cT,cY,sY}
}
function baseP(pr,x,z,hh){const xr=x*pr.cY-z*pr.sY,zr=x*pr.sY+z*pr.cY,sc=1+.1*zr;return[pr.cx+xr*pr.S*sc,pr.cy+(zr*pr.sT-hh*pr.cT)*pr.S*sc]}

/* which layer does a cell show right now */
function layerFor(sx,i,j){
  const A=Math.min(2,Math.floor(pos+1e-6)),B=A+1;
  if(overlay)return sx>swipe*lastW?B:A;
  const t=clamp(pos-A,0,1);return t>bayer(i,j)?B:A;
}

/* ---------- draw ---------- */
const P=new Float32Array(8);
function draw(){
  const{ctx,w,h}=Site.fitCanvas(cv,innerWidth<=760?2:1.5);if(w<40||h<40)return;
  lastW=w;lastH=h;
  const c=Site.colors(SECT);
  ctx.clearRect(0,0,w,h);ctx.fillStyle=c.bg;ctx.fillRect(0,0,w,h);
  const pr=project(w,h);
  const dr=Math.max(1.3,w/700*1.5),fgA=[.12,.2,.3,.4].map(a=>Site.alpha(c.fg,a));
  ctx.lineJoin='round';ctx.lineCap='butt';
  /* ground frame under the mesh */
  const R=SPAN/2,hb=(Math.min(...H)-hMean-.9)*EX/R;
  const B=[[-1,-1],[1,-1],[1,1],[-1,1]].map(q=>baseP(pr,q[0],q[1],hb));
  ctx.strokeStyle=Site.alpha(c.fg,.45);ctx.lineWidth=1;ctx.beginPath();
  B.forEach((p,q)=>q?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();
  for(const[i,j]of[[0,0],[N-1,0],[N-1,N-1],[0,N-1]]){const k=j*N+i,q=baseP(pr,i/(N-1)*2-1,j/(N-1)*2-1,hb);ctx.moveTo(PX[k],PY[k]);ctx.lineTo(q[0],q[1])}
  ctx.stroke();
  /* painter's order, far to near */
  const iAsc=pr.sY>0,jAsc=pr.cY>0,fg=c.fg,gold=c.gold;
  ctx.lineWidth=1;
  const iter=(a,b,asc,fn)=>{if(asc)for(let x=a;x<b;x++)fn(x);else for(let x=b-1;x>=a;x--)fn(x)};
  iter(0,N-1,iAsc,i=>iter(0,N-1,jAsc,j=>{
    const k=j*N+i,k1=k+1,k2=k+N,k3=k+N+1;
    P[0]=PX[k];P[1]=PY[k];P[2]=PX[k1];P[3]=PY[k1];P[4]=PX[k2];P[5]=PY[k2];P[6]=PX[k3];P[7]=PY[k3];
    ctx.fillStyle=c.bg;ctx.beginPath();ctx.moveTo(P[0],P[1]);ctx.lineTo(P[2],P[3]);ctx.lineTo(P[6],P[7]);ctx.lineTo(P[4],P[5]);ctx.closePath();ctx.fill();
    /* terrain edges, weighted by hillshade so the relief reads */
    ctx.strokeStyle=fgA[Math.min(3,(SHADE[k]*4)|0)];ctx.beginPath();ctx.moveTo(P[4],P[5]);ctx.lineTo(P[0],P[1]);ctx.lineTo(P[2],P[3]);ctx.stroke();
    const L=layerFor((P[0]+P[6])/2,i,j);
    ctx.strokeStyle=fg;ctx.fillStyle=fg;ctx.lineWidth=.9;
    if(L===0)pat(ctx,'soil',SC[k],P,dr);
    else if(L===1){
      const v=WET[k],lv=clamp(Math.floor(v*4.6+(bayer(i,j)-.5)*.9),0,4);
      if(lv===4&&v>.8){ctx.strokeStyle=gold;pat(ctx,'lines',4,P,dr)}else pat(ctx,'lines',lv,P,dr)}
    else if(L===2)ndviCell(ctx,i,j,P,dr,fg,gold);
    else pat(ctx,'zone',ZONE[k],P,dr);
    ctx.lineWidth=1;
  }));
  /* field outline */
  ctx.strokeStyle=Site.alpha(c.fg,.9);ctx.lineWidth=1.2;ctx.beginPath();
  for(let q=0;q<N;q++)ctx[q?'lineTo':'moveTo'](PX[q],PY[q]);
  for(let q=1;q<N;q++)ctx.lineTo(PX[q*N+N-1],PY[q*N+N-1]);
  for(let q=N-2;q>=0;q--)ctx.lineTo(PX[(N-1)*N+q],PY[(N-1)*N+q]);
  for(let q=N-2;q>=0;q--)ctx.lineTo(PX[q*N],PY[q*N]);
  ctx.stroke();
  /* decision overlay: gold zone contours and sample crosses */
  const da=clamp(pos-2,0,1);
  if(da>0){
    const seg=(k0,k1)=>{ctx.moveTo(PX[k0],PY[k0]);ctx.lineTo(PX[k1],PY[k1])};
    ctx.beginPath();
    for(let j=0;j<N-1;j++)for(let i=0;i<N-1;i++){const k=j*N+i;
      if(i<N-2&&ZONE[k]!==ZONE[k+1])seg(k+1,k+1+N);
      if(j<N-2&&ZONE[k]!==ZONE[k+N])seg(k+N,k+N+1)}
    ctx.strokeStyle=c.bg;ctx.lineWidth=4.2;ctx.globalAlpha=da;ctx.stroke();
    ctx.strokeStyle=c.gold;ctx.lineWidth=2;ctx.stroke();ctx.globalAlpha=1;
    /* zone letters */
    ctx.font='600 12px "IBM Plex Mono",monospace';ctx.textAlign='center';ctx.textBaseline='middle';
    ['A','B','C'].forEach((l,z)=>{const k=ZLAB[z];if(k==null)return;ctx.globalAlpha=da;
      const x=PX[k],y=PY[k]-16;ctx.fillStyle=c.bg;ctx.fillRect(x-9,y-9,18,18);ctx.strokeStyle=c.gold;ctx.lineWidth=1.2;ctx.strokeRect(x-9,y-9,18,18);ctx.fillStyle=c.gold;ctx.fillText(l,x,y+.5);ctx.globalAlpha=1});
    for(const s of SAMPLES){const x=PX[s.k],y=PY[s.k],r=5.5;ctx.globalAlpha=da;
      ctx.strokeStyle=c.bg;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x-r,y);ctx.lineTo(x+r,y);ctx.moveTo(x,y-r);ctx.lineTo(x,y+r);ctx.stroke();
      ctx.strokeStyle=c.gold;ctx.lineWidth=2;ctx.stroke();ctx.globalAlpha=1}
  }
  /* north arrow: stem with an open arrowhead, half-inked, N above (it turns with the block) */
  {const a=baseP(pr,0,-1.12,hb),b=baseP(pr,0,-1.42,hb),dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d,hl=9,hw=3.6;
    const bx=b[0]-ux*hl,by=b[1]-uy*hl,lx=bx-uy*hw,ly=by+ux*hw,rx=bx+uy*hw,ry=by-ux*hw;
    ctx.strokeStyle=c.fg;ctx.fillStyle=c.fg;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(bx,by);ctx.stroke();
    ctx.beginPath();ctx.moveTo(b[0],b[1]);ctx.lineTo(lx,ly);ctx.lineTo(bx,by);ctx.lineTo(rx,ry);ctx.closePath();ctx.stroke();
    ctx.beginPath();ctx.moveTo(b[0],b[1]);ctx.lineTo(lx,ly);ctx.lineTo(bx,by);ctx.closePath();ctx.fill();
    ctx.fillStyle=c.mute;ctx.font='11px "IBM Plex Mono",monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('N',b[0]+ux*9,b[1]+uy*9)}
  frameTicks(ctx,c,B,w);
  /* swipe line */
  if(overlay){const x=swipe*w,A=Math.min(2,Math.floor(pos+1e-6));
    ctx.strokeStyle=c.bg;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();
    ctx.strokeStyle=c.gold;ctx.lineWidth=1.6;ctx.stroke();
    ctx.font='600 11px "IBM Plex Mono",monospace';ctx.textBaseline='top';ctx.fillStyle=c.gold;
    if(w<480)ctx.font='600 13px "IBM Plex Mono",monospace';
    [[STOPS[A],'right',-10],[STOPS[A+1],'left',10]].forEach(([t,al,d])=>{t=t.toUpperCase();ctx.textAlign=al;const tw=ctx.measureText(t).width;ctx.fillStyle=c.bg;ctx.fillRect(d<0?x+d-tw-3:x+d-3,h-25,tw+6,18);ctx.fillStyle=c.gold;ctx.fillText(t,x+d,h-22)})}
  /* hover marker */
  if(hover>=0){const x=PX[hover],y=PY[hover];ctx.strokeStyle=c.bg;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(x,y-7);ctx.lineTo(x+7,y);ctx.lineTo(x,y+7);ctx.lineTo(x-7,y);ctx.closePath();ctx.stroke();
    ctx.strokeStyle=c.gold;ctx.lineWidth=1.6;ctx.stroke()}
  legend(ctx,c,w);
  titleBlock(ctx,c,w,h,pr);
}

/* local-grid ticks on the ground frame: every 80 m, long at 160 m. Metres from the block's south-west corner; no geographic coordinates. */
function frameTicks(ctx,c,B,w){
  const mx=(B[0][0]+B[1][0]+B[2][0]+B[3][0])/4,my=(B[0][1]+B[1][1]+B[2][1]+B[3][1])/4,tiny=w<520;
  const edges=[[B[0],B[1],'x',0],[B[2],B[1],'y',1],[B[3],B[2],'x',2],[B[3],B[0],'y',3]]; /* every edge runs from its low metre to its high metre */
  /* label the nearer of the two x edges and the left of the two y edges */
  const midY=e=>(e[0][1]+e[1][1])/2,midX=e=>(e[0][0]+e[1][0])/2;
  const labX=midY(edges[0])>midY(edges[2])?0:2,labY=midX(edges[1])<midX(edges[3])?1:3;
  ctx.lineWidth=1;ctx.font=(tiny?'13':'12')+'px "IBM Plex Mono",monospace';ctx.textBaseline='middle';
  edges.forEach((e,ei)=>{
    const a=e[0],b=e[1],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1;
    let nx=-dy/L,ny=dx/L;const cx=(a[0]+b[0])/2-mx,cy=(a[1]+b[1])/2-my;if(nx*cx+ny*cy<0){nx=-nx;ny=-ny}
    ctx.strokeStyle=c.fg;ctx.beginPath();
    for(let q=0;q<=8;q++){const t=q/8,x=a[0]+dx*t,y=a[1]+dy*t,len=q%2?3:6;ctx.moveTo(x,y);ctx.lineTo(x+nx*len,y+ny*len)}
    ctx.stroke();
    if(w<480||ei!==labX&&ei!==labY)return;
    ctx.fillStyle=c.mute;ctx.textAlign=Math.abs(nx)>.5?(nx>0?'left':'right'):'center';
    for(let q=0;q<=8;q+=2){const t=q/8,m=q*80,off=Math.abs(nx)>.5?10:9;
      ctx.fillText(String(m)+(q===8?' m':''),a[0]+dx*t+nx*off,a[1]+dy*t+ny*off)}
  });
}

/* scale bar at block centre, plus the neatline / title block */
function titleBlock(ctx,c,w,h,pr){
  const tiny=w<520,mpp=(SPAN/2)/pr.S,px=160/mpp,x0=12,fs=tiny?13:12,lh=tiny?16:16;
  const halo=(t,x,y,col)=>{ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle=c.bg;ctx.strokeText(t,x,y);ctx.fillStyle=col;ctx.fillText(t,x,y)};
  ctx.font=fs+'px "IBM Plex Mono",monospace';ctx.textAlign='left';ctx.textBaseline='alphabetic';
  const lines=tiny?['1 px = '+mpp.toFixed(1)+' m \u00b7 VERTICAL \u00d7'+EX]
    :['SYNTHETIC 41 HA BLOCK \u00b7 LOCAL GRID, METRES \u00b7 1 px = '+mpp.toFixed(1)+' m \u00b7 VERTICAL \u00d7'+EX];
  const yT=h-10-(lines.length-1)*lh;
  const small=w<480; /* a phone drops this line, and the middle figure of a short bar */
  if(!small)lines.forEach((t,i)=>halo(t,x0,yT+i*lh,c.mute));
  /* 0 - 80 - 160 m bar, alternate segments inked; scale holds at the centre of the block */
  const by=small?h-8:yT-lh-8;
  ctx.fillStyle=c.fg;ctx.strokeStyle=c.fg;ctx.lineWidth=1;
  ctx.fillRect(x0,by,px/2,3);ctx.strokeRect(x0+.5,by+.5,px,3);
  ctx.beginPath();for(let q=0;q<=2;q++){ctx.moveTo(x0+px/2*q+.5,by);ctx.lineTo(x0+px/2*q+.5,by-5)}ctx.stroke();
  ctx.textBaseline='alphabetic';ctx.textAlign='center';
  halo('0',x0,by-8,c.mute);if(px>=70)halo('80',x0+px/2,by-8,c.mute);halo('160 m',x0+px,by-8,c.mute);
}

/* ---------- legend: one block per active layer, with units and class breaks; follows the slider ---------- */
const f1=v=>v.toFixed(1),f2=v=>v.toFixed(2);
function legendSpec(st){
  const e=[.217,.435,.652,.87].map(q=>TWLO+(TWHI-TWLO)*q);
  const ha=z=>(ZSTAT[z]*CELLM*CELLM/10000).toFixed(0);
  if(st===0)return{t:'SOIL TEXTURE',u:'class \u00b7 mean organic matter, %',rows:SOIL.map((n,q)=>['soil',q,n+'  OM '+f1(OMBASE[q])+' %'])};
  if(st===1)return{t:'TWI  ln(a / tan \u03b2)',u:'index, no units \u00b7 high = wetter',rows:[['lines',0,'< '+f1(e[0])+'  dry'],['lines',1,f1(e[0])+' \u2013 '+f1(e[1])],['lines',2,f1(e[1])+' \u2013 '+f1(e[2])],['lines',3,f1(e[2])+' \u2013 '+f1(e[3])],['lines',4,'\u2265 '+f1(e[3])+'  wettest']]};
  if(st===2)return{t:'NDVI',u:'index, no units \u00b7 range \u22121 to 1',rows:[['nrow',0,'< 0.56  stressed'],['nrow',1,'0.56 \u2013 0.74  moderate'],['nrow',2,'\u2265 0.74  vigorous']]};
  return{t:'MANAGEMENT ZONES',u:'class \u00b7 area, ha',rows:[['zone',0,'A wet clay  '+ha(0)+' ha'],['zone',1,'B sandy  '+ha(1)+' ha'],['zone',2,'C base  '+ha(2)+' ha'],['cross',0,'first sample points']]};
}
function swatch(ctx,c,kind,lv,x,y0,bw,bh){
  ctx.strokeStyle=c.line2;ctx.lineWidth=1;ctx.strokeRect(x+.5,y0+.5,bw,bh);
  const g=(kind==='nrow'&&lv===0)||(kind==='lines'&&lv===4);
  ctx.strokeStyle=g?c.gold:c.fg;ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=.9;
  if(kind==='lines'&&lv>0){ctx.beginPath();const n=lv+1;for(let q=1;q<=n;q++){const yy=y0+bh*q/(n+1);ctx.moveTo(x,yy);ctx.lineTo(x+bw,yy)}ctx.stroke()}
  else if(kind==='nrow'){ctx.lineWidth=NLW[lv];ctx.beginPath();for(let q=1;q<=3;q++){const yy=y0+bh*q/4;
      if(lv===0){ctx.moveTo(x+2,yy);ctx.lineTo(x+8,yy);ctx.moveTo(x+11,yy);ctx.lineTo(x+bw-3,yy)}else{ctx.moveTo(x,yy);ctx.lineTo(x+bw,yy)}}ctx.stroke();
    if(lv===2)for(const q of[[.25,.38],[.6,.38],[.4,.62],[.8,.62]])ctx.fillRect(x+bw*q[0],y0+bh*q[1],1.5,1.5)}
  else if(kind==='soil'){
    if(lv===0){[[.2,.3],[.5,.7],[.8,.3],[.35,.55],[.7,.8]].forEach(d=>ctx.fillRect(x+bw*d[0],y0+bh*d[1],1.6,1.6))}
    else{ctx.beginPath();if(lv===1){ctx.moveTo(x,y0+bh/2);ctx.lineTo(x+bw,y0+bh/2)}
      else if(lv===2){ctx.moveTo(x,y0+bh);ctx.lineTo(x+bw,y0);ctx.moveTo(x,y0+bh*.7);ctx.lineTo(x+bw,y0+bh*.7)}
      else{for(const f of[.3,.7]){ctx.moveTo(x,y0+bh*f);ctx.lineTo(x+bw,y0+bh*f);ctx.moveTo(x+bw*f,y0);ctx.lineTo(x+bw*f,y0+bh)}}ctx.stroke()}}
  else if(kind==='zone'){
    if(lv===0){ctx.beginPath();for(let q=1;q<=4;q++){const yy=y0+bh*q/5;ctx.moveTo(x,yy);ctx.lineTo(x+bw,yy)}ctx.stroke()}
    else if(lv===1)[[.2,.3],[.5,.7],[.8,.3]].forEach(d=>ctx.fillRect(x+bw*d[0],y0+bh*d[1],1.6,1.6))}
  else if(kind==='cross'){ctx.strokeStyle=c.gold;ctx.lineWidth=1.6;const cx=x+bw/2,cy=y0+bh/2;ctx.beginPath();ctx.moveTo(cx-5,cy);ctx.lineTo(cx+5,cy);ctx.moveTo(cx,cy-5);ctx.lineTo(cx,cy+5);ctx.stroke()}
}
/* the compact legend: one line per entry, no headings */
const legendRows=()=>{const A=Math.min(2,Math.floor(pos+1e-6));return(overlay?[legendSpec(A),legendSpec(A+1)]:[legendSpec(Math.round(pos))]).flatMap(L=>L.rows)};
function legendBox(){
  /* two columns above the field, so the field keeps the full width */
  const g=cv.getContext('2d'),rows=legendRows(),per=Math.ceil(rows.length/2),W=cv.clientWidth;let fs=14,a,b;
  do{fs--;g.font=fs+'px "IBM Plex Mono",monospace';[a,b]=[rows.slice(0,per),rows.slice(per)].map(q=>Math.ceil(Math.max(0,...q.map(r=>g.measureText(r[2]).width)))+28)}while(a+b+6>W&&fs>10);
  return{w:a+b,x2:Math.max(a+4,Math.round(W/2)<=W-b?Math.round(W/2):W-b),per,fs,h:per*18+6,rows};
}
function legend(ctx,c,w){
  if(w<480){
    const B=legendBox();ctx.font=B.fs+'px "IBM Plex Mono",monospace';ctx.textAlign='left';ctx.textBaseline='middle';
    B.rows.forEach((r,i)=>{const y=5+i%B.per*18,x=i<B.per?3:B.x2;swatch(ctx,c,r[0],r[1],x,y,16,10);ctx.fillStyle=c.fg;ctx.fillText(r[2],x+22,y+5.5)});
    return;
  }
  const tiny=w<520,fs=tiny?11:12,bw=22,bh=11,rh=tiny?17:19,x0=10,y0=10,pad=6;
  const A=Math.min(2,Math.floor(pos+1e-6)),fr=pos-Math.floor(pos);
  let list;
  if(overlay)list=[legendSpec(A),legendSpec(A+1)];
  else list=[legendSpec(Math.round(pos))];
  /* mid-slider note: which two layers the cells are showing, and how far across */
  let note='';
  if(!overlay&&pos<3&&fr>.06&&fr<.94)note=STOPS[A]+' \u2192 '+STOPS[A+1]+' '+Math.round(fr*100)+' %';
  ctx.font=fs+'px "IBM Plex Mono",monospace';ctx.textAlign='left';
  const comp=overlay;
  let wmax=0,hh=pad;
  list.forEach(L=>{
    ctx.font='600 '+fs+'px "IBM Plex Mono",monospace';wmax=Math.max(wmax,ctx.measureText(L.t).width);
    ctx.font=fs+'px "IBM Plex Mono",monospace';
    if(!comp)wmax=Math.max(wmax,ctx.measureText(L.u).width);
    L.rows.forEach(r=>{wmax=Math.max(wmax,bw+7+ctx.measureText(r[2]).width)});
    hh+=17+(comp?0:17)+L.rows.length*rh+(comp?4:6)});
  if(note){ctx.font=fs+'px "IBM Plex Mono",monospace';wmax=Math.max(wmax,ctx.measureText(note).width);hh+=18}
  const bwid=wmax+2*pad;
  ctx.fillStyle=c.bg;ctx.fillRect(x0-pad,y0-pad,bwid,hh);
  ctx.strokeStyle=c.gold;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x0-pad,y0-pad+.5);ctx.lineTo(x0-pad+bwid,y0-pad+.5);ctx.stroke();
  let y=y0+pad-2;
  list.forEach(L=>{
    ctx.textBaseline='alphabetic';ctx.font='600 '+fs+'px "IBM Plex Mono",monospace';ctx.fillStyle=c.gold;ctx.fillText(L.t,x0,y+9);y+=17;
    ctx.font=fs+'px "IBM Plex Mono",monospace';
    if(!comp){ctx.fillStyle=c.mute;ctx.fillText(L.u,x0,y+7);y+=17}
    L.rows.forEach(r=>{swatch(ctx,c,r[0],r[1],x0,y,bw,bh);ctx.fillStyle=c.fg;ctx.textBaseline='middle';ctx.fillText(r[2],x0+bw+7,y+bh/2+.5);y+=rh});
    y+=comp?4:6});
  if(note){ctx.textBaseline='alphabetic';ctx.font=fs+'px "IBM Plex Mono",monospace';ctx.fillStyle=c.gold;ctx.fillText(note,x0,y+9)}
}

/* ---------- readout panel ---------- */
const el={k:$('lyr-name'),t:$('lyr-title'),w:$('lyr-what'),soil:$('v-soil'),twi:$('v-twi'),ndvi:$('v-ndvi'),zone:$('v-zone'),probe:$('lyr-probe'),dec:$('lyr-dec'),range:$('lyr-range'),
  swipeWrap:$('lyr-swipe'),swipe:$('lyr-swipe-r'),ov:$('lyr-ov'),play:$('lyr-play')};
const ZNAME=['A wet clay swale','B sandy knoll','C base zone'];
let shownSt=-1;
function updateText(){
  const st=Math.round(pos);
  if(st!==shownSt){shownSt=st;
    el.k.textContent=INFO[st][0];el.t.textContent=INFO[st][1];el.w.textContent=INFO[st][2];
    el.dec.hidden=st<3;
    [el.soil,el.twi,el.ndvi].forEach((d,q)=>d.parentNode.classList.toggle('on',q===st));
    sec.querySelectorAll('.lyr-stops button').forEach((b,q)=>b.setAttribute('aria-current',q===st?'true':'false'));
  }
  const lo=Math.floor(pos),vt=pos-lo<.02?STOPS[lo]:pos-lo>.98?STOPS[Math.min(3,lo+1)]:'between '+STOPS[lo]+' and '+STOPS[Math.min(3,lo+1)];
  el.range.setAttribute('aria-valuetext',vt);
  if(+el.range.value!==pos)el.range.value=pos;
}
function readCell(k){
  if(k==null||k<0){
    el.soil.textContent=el.twi.textContent=el.ndvi.textContent=el.zone.textContent='\u2013';
    el.probe.textContent='Hover or tap to read all three layers.';return}
  el.soil.textContent=SOIL[SC[k]]+' · OM '+OM[k].toFixed(1)+' %';
  el.twi.textContent=TWI[k].toFixed(1)+(WET[k]>.8?' · wet':WET[k]<.25?' · dry':'');
  el.ndvi.textContent=NDVI[k].toFixed(2)+(NDVI[k]<.56?' · stressed':NDVI[k]>.78?' · vigorous':'');
  el.zone.textContent=ZNAME[ZONE[k]];
  el.probe.textContent='Cell '+(k%N+1)+', '+(((k/N)|0)+1)+' of '+N+'. Values are from the synthetic grid.';
}
function fillDecision(){
  const ha=z=>(ZSTAT[z]*CELLM*CELLM/10000).toFixed(0);
  const cnt=z=>SAMPLES.filter(s=>s.z===z).length;
  el.dec.querySelector('ul').innerHTML=
    '<li><b>Zone A · wet clay swale · ≈'+ha(0)+' ha</b>Trim N by about 20% and apply in season. Wet feet cap the yield here. '+cnt(0)+' sample points.</li>'+
    '<li><b>Zone B · sandy knoll · ≈'+ha(1)+' ha</b>Split the application. Sand holds little water or nitrate. '+cnt(1)+' sample points.</li>'+
    '<li><b>Zone C · base · ≈'+ha(2)+' ha</b>Base rate. '+cnt(2)+' reference points.</li>';
}
fillDecision();

/* ---------- state changes ---------- */
let need=false;
function schedule(){if(need)return;need=true;requestAnimationFrame(()=>{need=false;draw()})}
function setPos(p){pos=clamp(p,0,3);updateText();schedule()}
function cancelTween(){if(tweenId){cancelAnimationFrame(tweenId);tweenId=0}playing=false;el.play.setAttribute('aria-pressed','false');el.play.textContent='Walk through'}
function goTo(target,dur){
  cancelTween();
  if(!Site.motion||dur<=0){setPos(target);return}
  const p0=pos,t0=performance.now(),d=dur*Math.max(.35,Math.abs(target-p0)/1);
  const step=now=>{const k=Math.min(1,(now-t0)/d),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;setPos(p0+(target-p0)*e);tweenId=k<1?requestAnimationFrame(step):0};
  tweenId=requestAnimationFrame(step);
}
function walk(){
  if(playing){cancelTween();return}
  cancelTween();
  if(!Site.motion){setPos(pos>=2.99?0:Math.min(3,Math.round(pos)+1));return}
  playing=true;el.play.setAttribute('aria-pressed','true');el.play.textContent='Stop';
  if(pos>2.9)setPos(0);
  const p0=pos,t0=performance.now(),per=3500;
  const step=now=>{
    const e=(now-t0)/per,raw=p0+e,seg=Math.floor(raw),f=raw-seg;
    /* hold briefly on each stop, then ease to the next */
    const hold=.35,ff=f<hold?0:(f-hold)/(1-hold),eased=ff<.5?2*ff*ff:1-Math.pow(-2*ff+2,2)/2;
    const p=Math.min(3,seg+eased);setPos(p);
    if(seg>=3||p>=3){setPos(3);cancelTween();return}
    tweenId=requestAnimationFrame(step)};
  tweenId=requestAnimationFrame(step);
}
sec.querySelectorAll('.lyr-stops button').forEach((b,q)=>b.addEventListener('click',()=>goTo(q,520)));
el.range.addEventListener('input',()=>{cancelTween();setPos(+el.range.value)});
el.range.addEventListener('keydown',e=>{
  const k=e.key;let d=0;
  if(k==='ArrowRight'||k==='ArrowUp'||k==='PageUp')d=1;else if(k==='ArrowLeft'||k==='ArrowDown'||k==='PageDown')d=-1;
  else if(k==='Home'){e.preventDefault();goTo(0,450);return}else if(k==='End'){e.preventDefault();goTo(3,450);return}
  if(!d)return;e.preventDefault();
  const cur=Math.round(pos*1000)/1000,t=d>0?Math.floor(cur+1e-6)+1:Math.ceil(cur-1e-6)-1;goTo(clamp(t,0,3),420)});
el.ov.addEventListener('click',()=>{overlay=!overlay;el.ov.setAttribute('aria-pressed',overlay);el.swipeWrap.hidden=!overlay;
  if(overlay){cancelTween();setPos(Math.min(2,Math.round(pos)))}schedule()});
el.swipe.addEventListener('input',()=>{swipe=+el.swipe.value/100;schedule()});
el.play.addEventListener('click',walk);
sec.querySelectorAll('[data-rot]').forEach(b=>b.addEventListener('click',()=>{
  const d=b.dataset.rot;lastInt=performance.now();
  if(d==='l')yaw-=.3;else if(d==='r')yaw+=.3;else if(d==='u')tilt=clamp(tilt-.1,.55,1.35);else tilt=clamp(tilt+.1,.55,1.35);schedule()}));

/* ---------- interaction ---------- */
function pick(x,y){
  let best=-1,bs=1e9;
  for(let k=0;k<NN;k++){const dx=PX[k]-x,dy=PY[k]-y,d=dx*dx+dy*dy;if(d>400)continue;const s=d-PZ[k]*60;if(s<bs){bs=s;best=k}}
  return best}
Site.drag(cv,{
  onDrag(dx,dy){lastInt=performance.now();yaw+=dx*.008;tilt=clamp(tilt+dy*.004,.55,1.35);schedule()},
  onHover(x,y){const k=pick(x,y);if(k!==hover){hover=k;readCell(k);schedule()}},
  onTap(x,y){const k=pick(x,y);hover=k;readCell(k);schedule()},
  onLeave(){if(hover>=0){hover=-1;readCell(-1);schedule()}}
});
cv.addEventListener('keydown',e=>{
  const m={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.06],ArrowDown:[0,.06]}[e.key];if(!m)return;
  e.preventDefault();lastInt=performance.now();yaw+=m[0];tilt=clamp(tilt+m[1],.55,1.35);schedule()});

/* idle tilt at low fps, only while the field is mostly on screen and motion is on */
let watched=false,swayT=0;
new IntersectionObserver(es=>{const e=es[es.length-1];
  watched=e.intersectionRatio>=.55;
  if(!e.isIntersecting&&playing)cancelTween();
},{threshold:[0,.55]}).observe(cv);
Site.loop(cv,(t,dt)=>{
  if(!watched||!Site.motion||performance.now()-lastInt<3500)return;
  swayT+=dt;
  const s=Math.sin(swayT*.225)*.065;if(Math.abs(s-sway)>.0015){sway=s;draw()}
},12);
Site.on('realm',schedule);
Site.on('view',schedule);
Site.on('motion',on=>{if(!on){sway=swayT=0;cancelTween()}schedule()});
Site.onResize(schedule);
if(window.ResizeObserver)new ResizeObserver(schedule).observe(cv); /* the sheet sizes the field */
addEventListener('resize',()=>{clearTimeout(Site._lyrT);Site._lyrT=setTimeout(schedule,200)});
readCell(-1);updateText();
if(!Site.motion)sway=0;
schedule();
})();

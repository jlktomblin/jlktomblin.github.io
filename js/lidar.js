/* lidar.js: 2.5D LiDAR DEM + D8 flow lab, four sensing lenses (Canvas 2D only).
   Terrain, priority-flood, D8, accumulation, ponding, a cached engraved mesh with
   per-quad occlusion-correct layers, a light animated overlay, rain, cross-section. */
(function(){
'use strict';
const sec=document.getElementById('lidar');
const cv=document.getElementById('terrain'),pcv=document.getElementById('profile');
const SECT=document.getElementById('lidar'); // this demo's colours come from its own section
if(!sec||!cv||!pcv||typeof Site==='undefined')return;
const $=id=>document.getElementById(id);
const N=56,NN=N*N,CELL=10,SPAN=560,CHAN_T=40;

/*TERRAIN-START*/
const raw=new Float64Array(NN),filled=new Float64Array(NN),pond=new Float64Array(NN);
const recv=new Int32Array(NN).fill(-1),acc=new Float64Array(NN),slope=new Float64Array(NN);
const dStart=new Int32Array(NN+1),dList=new Int32Array(NN);
const NB=[[-1,-1,1.4142135],[0,-1,1],[1,-1,1.4142135],[-1,0,1],[1,0,1],[-1,1,1.4142135],[0,1,1],[1,1,1.4142135]];
const DIRN=['NW','N','NE','W','E','SW','S','SE'];
let zMin=1e9,zMax=-1e9,maxOutlet=-1,maxSlope=0,chanCount=0,pondCells=0;
(function buildTerrain(){
  const noise=Site.noise2(7);
  const DR=[[.16,.20,.22,.06,.80,5.5],[.24,.62,.17,.05,.92,4.2],[.90,.22,.2,.055,.76,6.4],
            [.86,.70,.20,.055,.86,5.0],[.12,.90,.14,.045,.70,3.4],[.74,.92,.12,.04,.82,3.2]];
  const KT=[[.14,.40,.034,1.8],[.74,.78,.034,1.4]];
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const u=i/(N-1),v=j/(N-1);let z=380+4.2*(.9*(1-v)+.1*(1-u));
    for(const d of DR){const dx=u-d[0],dy=v-d[1],ca=Math.cos(d[4]),sa=Math.sin(d[4]);
      const al=dx*ca+dy*sa,ac=-dx*sa+dy*ca;z+=d[5]*Math.exp(-(al*al/(2*d[2]*d[2])+ac*ac/(2*d[3]*d[3])))}
    const dc=u-(.55+.12*Math.sin(v*5));z-=(4.4+2.6*v)*Math.exp(-dc*dc/(2*.05*.05));
    for(const k of KT){const dx=u-k[0],dy=v-k[1];z-=k[3]*Math.exp(-(dx*dx+dy*dy)/(2*k[2]*k[2]))}
    z+=(noise(i*.1,j*.1)-.5)*.6*(1-.7*Math.exp(-dc*dc/(2*.07*.07)));
    raw[j*N+i]=z;if(z<zMin)zMin=z;if(z>zMax)zMax=z;
  }
  /* priority flood with epsilon */
  const EPS=1e-4,heap=new Int32Array(NN+8),closed=new Uint8Array(NN);let hn=0;
  const push=c=>{let k=hn++;while(k>0){const p=(k-1)>>1;if(filled[heap[p]]<=filled[c])break;heap[k]=heap[p];k=p}heap[k]=c};
  const pop=()=>{const top=heap[0],last=heap[--hn];let k=0;
    while(true){let l=2*k+1;if(l>=hn)break;const r=l+1;if(r<hn&&filled[heap[r]]<filled[heap[l]])l=r;if(filled[heap[l]]>=filled[last])break;heap[k]=heap[l];k=l}
    heap[k]=last;return top};
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){if(i===0||j===0||i===N-1||j===N-1){const c=j*N+i;filled[c]=raw[c];closed[c]=1;push(c)}}
  while(hn>0){const c=pop(),ci=c%N,cj=(c/N)|0;
    for(const nb of NB){const x=ci+nb[0],y=cj+nb[1];if(x<0||y<0||x>=N||y>=N)continue;const n=y*N+x;if(closed[n])continue;
      closed[n]=1;filled[n]=Math.max(raw[n],filled[c]+EPS);push(n)}}
  for(let c=0;c<NN;c++){const d=filled[c]-raw[c];pond[c]=d>.03?d:0;if(pond[c]>0)pondCells++}
  /* D8 on filled, slope on raw */
  for(let c=0;c<NN;c++){const ci=c%N,cj=(c/N)|0;let best=0,bn=-1,bs=0;
    for(const nb of NB){const x=ci+nb[0],y=cj+nb[1];if(x<0||y<0||x>=N||y>=N)continue;const n=y*N+x;
      const dr=(filled[c]-filled[n])/nb[2];if(dr>best){best=dr;bn=n}
      const sr=(raw[c]-raw[n])/nb[2]/CELL*100;if(sr>bs)bs=sr}
    recv[c]=bn;slope[c]=bs;if(bs>maxSlope)maxSlope=bs}
  /* accumulation */
  const order=Array.from({length:NN},(_,i)=>i).sort((a,b)=>filled[b]-filled[a]);
  acc.fill(1);for(const c of order){const r=recv[c];if(r>=0)acc[r]+=acc[c]}
  /* donors (CSR) */
  const cnt=new Int32Array(NN+1);for(let c=0;c<NN;c++)if(recv[c]>=0)cnt[recv[c]+1]++;
  for(let c=0;c<NN;c++)cnt[c+1]+=cnt[c];dStart.set(cnt);
  const fillp=cnt.slice(0,NN);for(let c=0;c<NN;c++){const r=recv[c];if(r>=0)dList[fillp[r]++]=c}
  for(let c=0;c<NN;c++){if(acc[c]>=CHAN_T)chanCount++;if(recv[c]<0&&(maxOutlet<0||acc[c]>acc[maxOutlet]))maxOutlet=c}
})();
/*TERRAIN-END*/

/* ponds: connected components, label the two deepest */
const pondLabels=(function(){
  const seen=new Uint8Array(NN),comps=[];
  for(let s=0;s<NN;s++){if(!pond[s]||seen[s])continue;let best=s,n=0;const st=[s];seen[s]=1;
    while(st.length){const c=st.pop();n++;if(pond[c]>pond[best])best=c;const ci=c%N,cj=(c/N)|0;
      for(const nb of NB){const x=ci+nb[0],y=cj+nb[1];if(x<0||y<0||x>=N||y>=N)continue;const m=y*N+x;if(pond[m]&&!seen[m]){seen[m]=1;st.push(m)}}}
    comps.push({c:best,d:pond[best],n})}
  comps.sort((a,b)=>b.d-a.d);return comps.slice(0,2).filter(k=>k.d>=.2);
})();

/* topographic wetness index ln(a/tanB), a = specific catchment area (m) */
const twi=new Float32Array(NN),tw01=new Float32Array(NN);
(function(){
  for(let c=0;c<NN;c++)twi[c]=Math.log((acc[c]*CELL)/Math.max(slope[c]/100,.02));
  const srt=Float32Array.from(twi).sort(),lo=srt[(NN*.08)|0],hi=srt[(NN*.97)|0];
  for(let c=0;c<NN;c++)tw01[c]=Site.clamp((twi[c]-lo)/(hi-lo||1),0,1);
})();
function hash01(a,b,c){let h=Math.imul(a+1,374761393)^Math.imul(b+7,668265263)^Math.imul(c+13,2246822519);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296}
function zb(x,y){const i=Math.min(N-2,Math.max(0,x|0)),j=Math.min(N-2,Math.max(0,y|0)),fx=Math.min(1,Math.max(0,x-i)),fy=Math.min(1,Math.max(0,y-j)),v=j*N+i;
  return(raw[v]*(1-fx)+raw[v+1]*fx)*(1-fy)+(raw[v+N]*(1-fx)+raw[v+N+1]*fx)*fy}

/* ---------- DOM ---------- */
const ro=$('cell-readout'),roHTML=ro?ro.innerHTML:'';
const zexIn=$('zex'),zexOut=$('zex-out'),cutIn=$('cut'),cutOut=$('cut-out');
const rainBtn=$('rain-btn'),narrBtn=$('narrate-btn'),profRange=$('prof-range'),stDrops=$('st-drops');
const stepBtns=[...sec.querySelectorAll('.lab-steps [data-step]')];
const lensBtns=[...sec.querySelectorAll('[data-lens]')],lensNote=$('lens-note'),hintEl=$('lab-hint'),hint0=hintEl?hintEl.textContent:'';
const capK=$('cap-k'),capT=$('cap-t');
const STEPS=[
 ['Terrain','The long ridges are drumlins, hills shaped by glaciers. The trough is an old meltwater valley.','DEMO TERRAIN · 10 m CELLS'],
 ['Flow','Each cell sends its water to its steepest downhill neighbour.','ARROW = STEEPEST DOWNHILL NEIGHBOUR'],
 ['Accumulate','Where water from more than 40 cells meets, a channel forms.','STREAM = 40+ CELLS UPSTREAM (0.4 ha)'],
 ['Pond','Hollows hold water until they spill.','HATCH = PONDED WATER, DEPTH IN m'],
 ['Rain','Rain races off the drumlins and stalls in the hollows.','DROP = RAIN · OUT = LEFT BLOCK · HELD = POOLED 3 s+']
];
const NSTEP=STEPS.length;
const SHORT=['Glacier hills and an old meltwater valley.','Water takes the steepest way down.','Water from 40+ cells forms a channel.','Hollows hold water until they spill.','Rain runs off hills and stalls in hollows.'];
const LENS=[
 ['Contours','CONTOURS 1 m · BOLD EVERY 5 m','Lines of equal elevation, 1 m apart.'],
 ['Hachures','HACHURES · DENSER = STEEPER, SHADED SIDE','Strokes run downslope, denser where it is steep.'],
 ['Point cloud','RETURNS · GOLD = CANOPY (FIRST RETURN)','Gold hits are canopy. Strip them and bare earth is left.'],
 ['Wetness','TWI ln(a/tanβ) · DENSER BLUE = WETTER','Dense blue is where water gathers.']
];
const PHONE=matchMedia('(max-width:760px)');
let FONT='500 12px "IBM Plex Mono", monospace';

/* ---------- state ---------- */
let az=.55,tilt=PHONE.matches?.7:.85,zex=zexIn?+zexIn.value||4:4,cutRow=cutIn?+cutIn.value:30,step=0,rainOn=false,lens=0;
let hoverV=-1,catchN=0,catchV=-1;const catchL=new Int32Array(NN),stackA=new Int32Array(NN);
let outN=0,heldN=0,shownOut=-1,shownHeld=-1,pend=false,meshKey='';
cutRow=Site.clamp(cutRow|0,0,N-1);
/* ---------- stats ---------- */
(function stats(){
  const set=(id,t)=>{const e=$(id);if(e)e.textContent=t};
  set('st-relief',(zMax-zMin).toFixed(1)+' m');set('st-slope',maxSlope.toFixed(1)+' %');
  set('st-chan',String(chanCount));set('st-pond',(pondCells*.01).toFixed(2)+' ha');
  set('st-out',(acc[maxOutlet]*.01).toFixed(1)+' ha');
})();

/* ---------- projection + mesh ---------- */
const PX=new Float32Array(NN),PY=new Float32Array(NN),YR=new Float32Array(NN),VIS=new Uint8Array(NN);
const V={S:1,cx:0,cy:0,ca:1,sa:0,ct:1,st:0,zmid:(zMin+zMax)/2,zex:4};
const Q=(N-1)*(N-1),qDepth=new Float32Array(Q),qIdx=new Uint16Array(Q),qRank=new Int32Array(Q);
const bestQ=new Int32Array(NN),qHead=new Int32Array(Q),itV=new Int32Array(NN*3),itT=new Uint8Array(NN*3),itN=new Int32Array(NN*3);
let mesh=null,mctx=null;
/* while a finger turns the ground, the finest lines wait; they return a moment after it stops */
let turning=false,turnT=0;
function turn(){turning=true;clearTimeout(turnT);turnT=setTimeout(()=>{turning=false;schedule()},140)}
function proj(gi,gj,z){ // grid coords in cells (float) + elevation -> sets PXo,PYo
  const xg=gi/(N-1)-.5,yg=gj/(N-1)-.5,xr=xg*V.ca-yg*V.sa,yr=xg*V.sa+yg*V.ca,zz=(z-V.zmid)/SPAN*V.zex;
  PXo=V.cx+xr*V.S;PYo=V.cy+yr*V.S*V.ct-zz*V.S*V.st;
}
let PXo=0,PYo=0;
function setView(w,h){
  V.ca=Math.cos(az);V.sa=Math.sin(az);V.ct=Math.cos(tilt);V.st=Math.sin(tilt);V.zex=zex;
  const wide=w>760,rsv=wide?52:10,zr=(zMax-zMin)/SPAN*zex;
  V.S=Math.min((w-(wide?100:12))/1.45,(h-rsv-10)/((PHONE.matches?1.2:1.42)*V.ct+zr*V.st+.06));
  V.cx=w/2+(wide?44:0);V.cy=(h-rsv)/2+4;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const v=j*N+i;proj(i,j,raw[v]);PX[v]=PXo;PY[v]=PYo;
    const xg=i/(N-1)-.5,yg=j/(N-1)-.5;YR[v]=xg*V.sa+yg*V.ca}
  if(turning)return; /* the last full drawing's answer will do for a moment */
  /* visibility: march toward the viewer, compare against the terrain */
  const cot=V.ct/Math.max(.05,V.st),sx=V.sa*.7,sy=V.ca*.7,dz=.7*(SPAN/(N-1))*cot/zex;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const v=j*N+i,z0=raw[v]+.3;let vis=1;
    for(let k=1;k<120;k++){const x=Math.round(i+k*sx),y=Math.round(j+k*sy);if(x<0||y<0||x>=N||y>=N)break;
      if(raw[y*N+x]>z0+k*dz){vis=0;break}}
    VIS[v]=vis}
}
const cqx=new Float32Array(4),cqy=new Float32Array(4);
let cza=0,czb=0,czc=0,czd=0,cx0=0,cy0=0,cx1=0,cy1=0,cx2=0,cy2=0,cx3=0,cy3=0;
function contourPass(ctx,L0,L1,thick){
  let any=false;ctx.beginPath();
  for(let L=L0;L<=L1;L++){if(((L%5)===0)!==thick)continue;let n=0;
    if((cza<L)!==(czb<L)){const t=(L-cza)/(czb-cza);cqx[n]=cx0+(cx1-cx0)*t;cqy[n]=cy0+(cy1-cy0)*t;n++}
    if((czb<L)!==(czc<L)){const t=(L-czb)/(czc-czb);cqx[n]=cx1+(cx2-cx1)*t;cqy[n]=cy1+(cy2-cy1)*t;n++}
    if((czc<L)!==(czd<L)){const t=(L-czc)/(czd-czc);cqx[n]=cx2+(cx3-cx2)*t;cqy[n]=cy2+(cy3-cy2)*t;n++}
    if((czd<L)!==(cza<L)){const t=(L-czd)/(cza-czd);cqx[n]=cx3+(cx0-cx3)*t;cqy[n]=cy3+(cy0-cy3)*t;n++}
    if(n>=2){ctx.moveTo(cqx[0],cqy[0]);ctx.lineTo(cqx[1],cqy[1]);any=true}
    if(n===4){ctx.moveTo(cqx[2],cqy[2]);ctx.lineTo(cqx[3],cqy[3])}}
  if(any)ctx.stroke();
}
/* ---------- sensing lenses (static, cached in the mesh) ---------- */
const STANDS=[[11,13,4.2],[44,9,3.6],[47,43,5],[10,46,3.8],[27,29,2.6]];
function canopyAt(x,y){let m=0;for(const s of STANDS){const d=((x-s[0])*(x-s[0])+(y-s[1])*(y-s[1]))/(s[2]*s[2]);if(d<1&&1-d>m)m=1-d}return m}
const CPMAX=1400,cpX=new Float32Array(CPMAX),cpY=new Float32Array(CPMAX),cpG=new Float32Array(CPMAX);let cpN=0;
function hatchQuad(ctx,i,j,sh,gx,gy,fg){
  const dark=Site.clamp((.64-sh)/.5,0,1),n=Math.round(dark*6);if(!n)return;
  let dx=-gx,dy=-gy;const m=Math.hypot(dx,dy);if(m<1e-6){dx=1;dy=0}else{dx/=m;dy/=m}
  const half=.22+.26*dark,mx=i+.5,my=j+.5,qx=-dy,qy=dx;
  ctx.strokeStyle=Site.alpha(fg,.55+.35*dark);ctx.lineWidth=.55+.35*dark;ctx.beginPath();
  for(let k=0;k<n;k++){const o=((k+.5)/n-.5)*.92,x=mx+qx*o,y=my+qy*o,ax=x-dx*half,ay=y-dy*half,bx=x+dx*half,by=y+dy*half;
    proj(ax,ay,zb(ax,ay));ctx.moveTo(PXo,PYo);proj(bx,by,zb(bx,by));ctx.lineTo(PXo,PYo)}
  ctx.stroke();
}
function cloudQuad(ctx,i,j,fg){
  const y=j+.5;ctx.fillStyle=Site.alpha(fg,.9);ctx.beginPath();
  for(let m=0;m<4;m++){const x=i+(m+.15+hash01(i,j,m)*.7)/4,cm=canopyAt(x,y),z=zb(x,y);
    if(cm>0){
      if(hash01(i,j,m+9)<.75*cm+.05&&cpN<CPMAX&&VIS[j*N+i]){const hgt=6+hash01(i,j,m+31)*8;
        proj(x,y,z);cpX[cpN]=PXo;cpG[cpN]=PYo;proj(x,y,z+hgt);cpY[cpN]=PYo;cpN++}
      if(hash01(i,j,m+20)<.65)continue}
    proj(x,y,z);ctx.rect(PXo-.65,PYo-.65,1.3,1.3)}
  ctx.fill();
}
function wetQuad(ctx,i,j,cy){
  const v=j*N+i,w=(tw01[v]+tw01[v+1]+tw01[v+N]+tw01[v+N+1])*.25,n=w<.12?0:Math.ceil(w*6);if(!n)return;
  ctx.strokeStyle=Site.alpha(cy,.3+.6*w);ctx.lineWidth=.5+.5*w;ctx.beginPath();
  for(let k=0;k<n;k++){const y=j+(k+.5)/n;proj(i+.04,y,zb(i+.04,y));ctx.moveTo(PXo,PYo);proj(i+.96,y,zb(i+.96,y));ctx.lineTo(PXo,PYo)}
  ctx.stroke();
}
function streamW(a){return .6+Math.log2(a)*.45}
/* a phone: fewer and longer arrows, over the finished ground, since a cell is only a few pixels wide */
function arrows(ctx,cy,cell,flags){
    ctx.strokeStyle=Site.alpha(cy,flags===1?.95:.5);ctx.lineWidth=1.4;ctx.beginPath();
    for(let j=2;j<N;j+=4)for(let i=2;i<N;i+=4){const a=j*N+i,r=recv[a];if(r<0||!VIS[a])continue;
      let dx=PX[r]-PX[a],dy=PY[r]-PY[a];const d=Math.hypot(dx,dy)||1;dx/=d;dy/=d;
      const L=cell*2.7,hx=PX[a]+dx*L*.5,hy=PY[a]+dy*L*.5,hs=4.5;
      ctx.moveTo(PX[a]-dx*L*.5,PY[a]-dy*L*.5);ctx.lineTo(hx,hy);
      ctx.moveTo(hx-dx*hs-dy*hs*.6,hy-dy*hs+dx*hs*.6);ctx.lineTo(hx,hy);ctx.lineTo(hx-dx*hs+dy*hs*.6,hy-dy*hs-dx*hs*.6)}
    ctx.stroke();
}
/* the moving picture: strips from back to front, each filled and lined in one go. Light enough to follow a finger */
function buildFast(ctx,w,c){
  const flags=Math.min(step,3),rows=Math.abs(V.ca)>=Math.abs(V.sa),asc=(rows?V.ca:V.sa)>0,node=(a,b)=>rows?a*N+b:b*N+a;
  ctx.lineJoin='round';ctx.lineCap='butt';cpN=0;
  for(let s=0;s<N-1;s++){const a=asc?s:N-2-s,dn=(s+.5)/(N-1);
    ctx.beginPath();
    for(let b=0;b<N;b++){const v=node(a,b);b?ctx.lineTo(PX[v],PY[v]):ctx.moveTo(PX[v],PY[v])}
    for(let b=N-1;b>=0;b--){const v=node(a+1,b);ctx.lineTo(PX[v],PY[v])}
    ctx.closePath();ctx.fillStyle=c.bg;ctx.fill();
    if(lens!==2){
      for(let b=0;b<N;b++){const v=node(a,b),u=node(a+1,b);ctx.moveTo(PX[v],PY[v]);ctx.lineTo(PX[u],PY[u])}
      ctx.strokeStyle=Site.alpha(c.fg,lens===0?.14+.34*dn:.06+.14*dn);ctx.lineWidth=.55;ctx.stroke()}
    if(lens===0){ctx.beginPath();
      for(let b=0;b<N-1;b++){const v=rows?a*N+b:b*N+a;cza=raw[v];czb=raw[v+1];czc=raw[v+N+1];czd=raw[v+N];
        const L=Math.ceil(Math.min(cza,czb,czc,czd)/5)*5;if(L>Math.max(cza,czb,czc,czd))continue;
        const q=[v,v+1,v+N+1,v+N];let n=0;
        for(let m=0;m<4;m++){const e=q[m],f=q[(m+1)%4];if((raw[e]<L)===(raw[f]<L))continue;
          const t=(L-raw[e])/(raw[f]-raw[e]),x=PX[e]+(PX[f]-PX[e])*t,y=PY[e]+(PY[f]-PY[e])*t;n++&1?ctx.lineTo(x,y):ctx.moveTo(x,y)}}
      ctx.strokeStyle=Site.alpha(c.fg,.9);ctx.lineWidth=1.15;ctx.stroke()}
    else for(let b=0;b<N-1;b++){const i=rows?b:a,j=rows?a:b,v=j*N+i;
      if(lens===3){wetQuad(ctx,i,j,c.cy);continue}
      if(lens===2){cloudQuad(ctx,i,j,c.fg);continue}
      const gx=((raw[v+1]+raw[v+N+1])-(raw[v]+raw[v+N]))*.5/CELL,gy=((raw[v+N]+raw[v+N+1])-(raw[v]+raw[v+1]))*.5/CELL,kx=V.zex*1.5;
      hatchQuad(ctx,i,j,(gx*kx*.6+gy*kx*.5+.62)/(Math.hypot(gx*kx,gy*kx,1)*Math.hypot(.6,.5,.62)),gx,gy,c.fg)}
  }
  if(flags>=2){ctx.strokeStyle=Site.alpha(c.cy,.5);ctx.lineWidth=2.4;ctx.beginPath();
    for(let v=0;v<NN;v++){const r=recv[v];if(r>=0&&acc[v]>=CHAN_T&&VIS[v]){ctx.moveTo(PX[v],PY[v]);ctx.lineTo(PX[r],PY[r])}}ctx.stroke()}
  if(flags>=3){ctx.strokeStyle=Site.alpha(c.cy,.8);ctx.lineWidth=.8;ctx.beginPath();const m=V.S/(N-1)*.45;
    for(let v=0;v<NN;v++)if(pond[v]>0&&VIS[v]){ctx.moveTo(PX[v]-m,PY[v]);ctx.lineTo(PX[v]+m,PY[v])}ctx.stroke()}
  if(flags>=1&&w<480)arrows(ctx,c.cy,V.S/(N-1),flags);
}
function buildMesh(w,h,dpr,c){
  if(!mesh){mesh=document.createElement('canvas');mctx=mesh.getContext('2d')}
  const W=Math.round(w*dpr),H=Math.round(h*dpr);if(mesh.width!==W||mesh.height!==H){mesh.width=W;mesh.height=H}
  const ctx=mctx;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  setView(w,h);
  if(turning){buildFast(ctx,w,c);return}
  /* painter order */
  for(let j=0;j<N-1;j++)for(let i=0;i<N-1;i++){const v=j*N+i;qDepth[j*(N-1)+i]=(YR[v]+YR[v+1]+YR[v+N]+YR[v+N+1])*.25;qIdx[j*(N-1)+i]=j*(N-1)+i}
  qIdx.sort((a,b)=>qDepth[a]-qDepth[b]);
  for(let k=0;k<Q;k++)qRank[qIdx[k]]=k;
  /* items bound to the nearest adjacent quad so they occlude correctly */
  qHead.fill(-1);let ni=0;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){let b=-1,br=-1;
    for(let dj=-1;dj<=0;dj++)for(let di=-1;di<=0;di++){const x=i+di,y=j+dj;if(x<0||y<0||x>=N-1||y>=N-1)continue;const q=y*(N-1)+x;if(qRank[q]>br){br=qRank[q];b=q}}
    bestQ[j*N+i]=b}
  cpN=0;const flags=Math.min(step,3);
  const add=(q,v,t)=>{itV[ni]=v;itT[ni]=t;itN[ni]=qHead[q];qHead[q]=ni++};
  for(let v=0;v<NN;v++){const i=v%N,j=(v/N)|0,r=recv[v];
    if(flags>=1&&w>=480&&r>=0&&(i&1)===0&&(j&1)===0)add(bestQ[v],v,2);
    if(flags>=2&&r>=0&&acc[v]>=CHAN_T){const q=qRank[bestQ[v]]>qRank[bestQ[r]]?bestQ[v]:bestQ[r];add(q,v,1)}
    if(flags>=3&&pond[v]>0)add(bestQ[v],v,0)}
  const bg=c.bg,fg=c.fg,cy=c.cy,kx=V.zex*1.5;
  const lx=-.6,ly=-.5,lz=.62,ll=Math.hypot(lx,ly,lz);
  ctx.lineJoin='round';ctx.lineCap='butt';
  const cell=V.S/(N-1);
  for(let k=0;k<Q;k++){const q=qIdx[k],i=q%(N-1),j=(q/(N-1))|0,v=j*N+i;
    const x0=PX[v],y0=PY[v],x1=PX[v+1],y1=PY[v+1],x2=PX[v+N+1],y2=PY[v+N+1],x3=PX[v+N],y3=PY[v+N];
    const dn=Site.clamp((qDepth[q]+.71)/1.42,0,1);
    ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineTo(x3,y3);ctx.closePath();
    ctx.fillStyle=bg;ctx.fill();
    if(lens===2){ctx.strokeStyle=bg;ctx.lineWidth=.8}else{ctx.strokeStyle=Site.alpha(fg,lens===0?.14+.34*dn:.06+.14*dn);ctx.lineWidth=.55}
    ctx.stroke();
    const za=raw[v],zb=raw[v+1],zc=raw[v+N+1],zd=raw[v+N];
    /* hatch where the surface turns from the light */
    const gx=((zb+zc)-(za+zd))*.5/CELL,gy=((zd+zc)-(za+zb))*.5/CELL;
    const nl=Math.hypot(gx*kx,gy*kx,1),sh=(-gx*kx*lx-gy*kx*ly+lz)/(nl*ll);
    if(lens===0&&sh<.42){ctx.strokeStyle=Site.alpha(fg,.5);ctx.lineWidth=.6;ctx.beginPath();
      ctx.moveTo((x0+x3)*.5,(y0+y3)*.5);ctx.lineTo((x1+x2)*.5,(y1+y2)*.5);
      if(sh<.26){ctx.moveTo((x0+x1)*.5,(y0+y1)*.5);ctx.lineTo((x3+x2)*.5,(y3+y2)*.5)}ctx.stroke()}
    /* contours (marching squares, drawn with the quad for correct occlusion) */
    const lo=Math.min(za,zb,zc,zd),hi=Math.max(za,zb,zc,zd),L0=Math.ceil(lo),L1=Math.floor(hi);
    if(lens===0&&L1>=L0){cza=za;czb=zb;czc=zc;czd=zd;cx0=x0;cy0=y0;cx1=x1;cy1=y1;cx2=x2;cy2=y2;cx3=x3;cy3=y3;
      ctx.strokeStyle=Site.alpha(fg,.5);ctx.lineWidth=.5;contourPass(ctx,L0,L1,false);
      ctx.strokeStyle=Site.alpha(fg,.9);ctx.lineWidth=1.15;contourPass(ctx,L0,L1,true)}
    if(lens===1)hatchQuad(ctx,i,j,sh,gx,gy,fg);else if(lens===2)cloudQuad(ctx,i,j,fg);else if(lens===3)wetQuad(ctx,i,j,cy);
    /* step layers bound to this quad */
    for(let it=qHead[q];it>=0;it=itN[it]){const t=itT[it],a=itV[it];
      if(t===0){const ai=a%N,aj=(a/N)|0,zf=filled[a];let mnx=1e9,mxx=-1e9;
        ctx.beginPath();
        for(let m=0;m<4;m++){proj(ai+(m===0||m===3?-.5:.5),aj+(m<2?-.5:.5),zf);if(m===0)ctx.moveTo(PXo,PYo);else ctx.lineTo(PXo,PYo);if(PXo<mnx)mnx=PXo;if(PXo>mxx)mxx=PXo}
        ctx.closePath();ctx.fillStyle=Site.alpha(cy,.2);ctx.fill();ctx.strokeStyle=Site.alpha(cy,.5);ctx.lineWidth=.5;ctx.stroke();
        proj(ai,aj,zf);ctx.beginPath();ctx.moveTo(PXo-cell*.45,PYo);ctx.lineTo(PXo+cell*.45,PYo);
        ctx.moveTo(PXo-cell*.3,PYo-cell*.2);ctx.lineTo(PXo+cell*.3,PYo-cell*.2);ctx.strokeStyle=Site.alpha(cy,.85);ctx.lineWidth=.7;ctx.stroke()}
      else if(t===1){const r=recv[a];ctx.strokeStyle=Site.alpha(cy,.4);ctx.lineWidth=streamW(acc[a]);ctx.beginPath();ctx.moveTo(PX[a],PY[a]);ctx.lineTo(PX[r],PY[r]);ctx.stroke()}
      else{const r=recv[a];let dx=PX[r]-PX[a],dy=PY[r]-PY[a];const d=Math.hypot(dx,dy)||1;dx/=d;dy/=d;
        const L=Math.min(cell*.9,d*.9),px=PX[a],py=PY[a],hx=px+dx*L*.5,hy=py+dy*L*.5,hs=Math.max(2,L*.32);
        ctx.strokeStyle=Site.alpha(cy,.95);ctx.lineWidth=.9;ctx.beginPath();ctx.moveTo(px-dx*L*.5,py-dy*L*.5);ctx.lineTo(hx,hy);
        ctx.moveTo(hx-dx*hs-dy*hs*.6,hy-dy*hs+dx*hs*.6);ctx.lineTo(hx,hy);ctx.lineTo(hx-dx*hs+dy*hs*.6,hy-dy*hs-dx*hs*.6);ctx.stroke()}}
  }
  if(flags>=1&&w<480)arrows(ctx,cy,cell,flags);
  if(lens===2&&cpN){ /* canopy first returns float above the ground, drawn last */
    ctx.strokeStyle=Site.alpha(c.gold,.3);ctx.lineWidth=.5;ctx.beginPath();
    for(let k=0;k<cpN;k++){ctx.moveTo(cpX[k],cpG[k]);ctx.lineTo(cpX[k],cpY[k])}ctx.stroke();
    ctx.fillStyle=c.gold;ctx.beginPath();for(let k=0;k<cpN;k++)ctx.rect(cpX[k]-1,cpY[k]-1,2.2,2.2);ctx.fill()}
}

/* stream buckets for the animated dashes */
const sBucketOf=new Map();
(function(){for(let v=0;v<NN;v++){if(recv[v]>=0&&acc[v]>=CHAN_T){const b=Math.round(streamW(acc[v])*2);if(!sBucketOf.has(b))sBucketOf.set(b,[]);sBucketOf.get(b).push(v)}}})();

/* ---------- rain ---------- */
const P=[];for(let k=0;k<160;k++)P.push({on:0,c:0,f:0,age:0,fade:-1,pt:0,tn:0,tx:new Float32Array(12),x:0,y:0});
let spawnAcc=0;
function spawn(c,delay){for(const p of P){if(p.on)continue;p.on=1;p.c=c;p.f=0;p.age=-delay;p.fade=-1;p.pt=0;p.tn=0;p.x=PX[c];p.y=PY[c];return true}return false}
function rainStep(dt){
  if(rainOn){spawnAcc+=dt*30;while(spawnAcc>=1){spawnAcc--;for(let a=0;a<4;a++){const c=(Math.random()*NN)|0;if(VIS[c]){spawn(c,0);break}}}}
  for(const p of P){if(!p.on)continue;
    if(p.age<0){p.age+=dt;continue}
    p.age+=dt;
    if(p.fade>=0){p.fade+=dt/.6;if(p.fade>=1){p.on=0;continue}}
    else if(recv[p.c]<0){outN++;p.fade=0}
    else{let sp=4*(.35+Math.min(slope[p.c]/8,2));
      if(pond[p.c]>0){sp*=.15;p.pt+=dt;if(p.pt>3){heldN++;p.fade=0}}
      if(p.fade<0){const r=recv[p.c],di=Math.abs((r%N)-(p.c%N))+Math.abs(((r/N)|0)-((p.c/N)|0));
        p.f+=sp*dt/(di>1?1.4142:1);
        while(p.f>=1){p.f-=1;p.c=recv[p.c];if(recv[p.c]<0){outN++;p.f=0;p.fade=0;break}}}}
    const r=recv[p.c],f=r>=0?p.f:0,nx=r>=0?PX[p.c]+(PX[r]-PX[p.c])*f:PX[p.c],ny=r>=0?PY[p.c]+(PY[r]-PY[p.c])*f:PY[p.c];
    if(Math.hypot(nx-p.x,ny-p.y)>1.5||p.tn===0){
      if(p.tn>=6){p.tx.copyWithin(0,2,12);p.tn=5}
      p.tx[p.tn*2]=p.x;p.tx[p.tn*2+1]=p.y;p.tn++}
    p.x=nx;p.y=ny}
}
function burst(v){
  const ci=v%N,cj=(v/N)|0;
  for(let k=0;k<30;k++){const a=Math.random()*6.283,r=Math.random()*3,x=Site.clamp(Math.round(ci+Math.cos(a)*r),0,N-1),y=Site.clamp(Math.round(cj+Math.sin(a)*r),0,N-1);spawn(y*N+x,Math.random()*.5)}
}

/* ---------- hover ---------- */
function setHover(v){
  if(v===hoverV)return;hoverV=v;
  if(v>=0&&catchV!==v){catchV=v;catchN=0;let sp=0;stackA[sp++]=v;
    while(sp>0){const c=stackA[--sp];catchL[catchN++]=c;for(let k=dStart[c];k<dStart[c+1];k++)stackA[sp++]=dList[k]}}
  if(ro){
    if(v<0)ro.innerHTML=roHTML;
    else{const i=v%N,j=(v/N)|0,r=recv[v];let dir='OFF-BLOCK';
      if(r>=0){const di=(r%N)-i,dj=((r/N)|0)-j;dir=DIRN[(dj+1)*3+(di+1)-(dj>0||(dj===0&&di>0)?1:0)]}
      ro.textContent='CELL '+i+','+j+' · '+raw[v].toFixed(1)+' m ASL · SLOPE '+slope[v].toFixed(1)+' % · FLOWS '+dir+
        ' · TWI '+twi[v].toFixed(1)+' · DRAINS '+(acc[v]*.01).toFixed(2)+' ha ('+acc[v]+' cells)'+(pond[v]>0?' · PONDING '+pond[v].toFixed(1)+' m':'')}
  }
  schedule();
}
function pick(x,y){let b=-1,bd=1e9;
  for(let v=0;v<NN;v++){if(!VIS[v])continue;const dx=PX[v]-x,dy=PY[v]-y,d=dx*dx+dy*dy;if(d<bd){bd=d;b=v}}
  const lim=Math.max(24,V.S/(N-1)*2.2);return bd<lim*lim?b:-1}

/* ---------- drawing ---------- */
let cw=0,ch=0;
function text(ctx,s,x,y,col,align,bgc){
  ctx.font=FONT;ctx.textAlign=align||'left';ctx.textBaseline='middle';
  if(bgc){const tw=ctx.measureText(s).width,x0=align==='right'?x-tw:align==='center'?x-tw/2:x;ctx.fillStyle=bgc;ctx.fillRect(x0-3,y-8,tw+6,16)}
  ctx.fillStyle=col;ctx.fillText(s,x,y)}
function render(t,dt){
  FONT='500 '+(PHONE.matches?14:12)+'px "IBM Plex Mono", monospace';
  const f=Site.fitCanvas(cv,PHONE.matches?2:1.5),w=f.w,h=f.h,dpr=f.dpr,ctx=f.ctx;
  if(w<60||h<60)return;
  const c=Site.colors(SECT),T=Site.motion?t:0;
  const key=[az.toFixed(3),tilt.toFixed(3),zex,w,h,dpr,Site.realm,Math.min(step,3),lens,turning].join('|');
  if(key!==meshKey){meshKey=key;buildMesh(w,h,dpr,c)}
  if(Site.motion&&dt>0)rainStep(dt);
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.drawImage(mesh,0,0);ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.lineCap='round';ctx.lineJoin='round';
  /* animated stream pulses */
  if(step>=2){ctx.strokeStyle=Site.alpha(c.cy,.95);
    sBucketOf.forEach((arr,b)=>{ctx.lineWidth=b/2;ctx.setLineDash([2+b*.25,5+b*.2]);ctx.lineDashOffset=-T*22;ctx.beginPath();
      for(const v of arr){if(!VIS[v])continue;const r=recv[v];ctx.moveTo(PX[v],PY[v]);ctx.lineTo(PX[r],PY[r])}ctx.stroke()});
    ctx.setLineDash([])}
  /* pond depth labels */
  if(step>=3)for(const p of pondLabels){if(!VIS[p.c])continue;text(ctx,p.d.toFixed(1)+' m',PX[p.c],PY[p.c]-12,c.cy,'center',c.bg)}
  /* the cross-section line shows only while its slider is in use */
  if(performance.now()<cutUntil)drawCut(ctx,c);
  /* hover highlight */
  if(hoverV>=0)drawHover(ctx,c);else if(step===1&&w<480)drawPath(ctx,c,LONGEST); /* no pointer to follow on a phone, so one path is shown */
  /* rain */
  drawRain(ctx,c);
  /* legend: top right, broken at the dots when the canvas is narrow */
  ctx.font=FONT;
  let ly=20;
  const key2=(s,col)=>{let line='';const put=()=>{text(ctx,line,w-ctx.measureText(line).width-17,ly,col,'left');ly+=18};
    for(const part of s.split(' \u00b7 ')){const next=line?line+' \u00b7 '+part:part;if(line&&ctx.measureText(next).width>w-24){put();line=part}else line=next}
    put();ly+=6};
  if(w>=480){ /* a phone has no room for a corner label over the ground */
    key2(STEPS[step][2],c.mute);
    if(lens>0)key2(LENS[lens][1],c.gold);
  }
  if(outN!==shownOut||heldN!==shownHeld){shownOut=outN;shownHeld=heldN;if(stDrops)stDrops.textContent=outN+' / '+heldN}
  drawProfile(t,T);
}
let cutUntil=0,cutT=0;
function drawCut(ctx,c){
  const j=cutRow,r0=j*N;
  ctx.lineWidth=1.6;ctx.strokeStyle=c.red;ctx.beginPath();let pen=false;
  for(let i=0;i<N;i++){const v=r0+i;if(VIS[v]){if(pen)ctx.lineTo(PX[v],PY[v]);else ctx.moveTo(PX[v],PY[v]);pen=true}else pen=false}
  ctx.stroke();
  ctx.lineWidth=.8;ctx.strokeStyle=Site.alpha(c.red,.35);ctx.setLineDash([2,3]);ctx.beginPath();pen=false;
  for(let i=0;i<N;i++){const v=r0+i;if(!VIS[v]){if(pen)ctx.lineTo(PX[v],PY[v]);else ctx.moveTo(PX[v],PY[v]);pen=true}else pen=false}
  ctx.stroke();ctx.setLineDash([]);
}
/* the point whose water travels furthest before it leaves the block */
const LONGEST=(()=>{let b=0,most=-1;for(let v=0;v<NN;v++){let n=0,q=v;while(q>=0&&n<NN){n++;q=recv[q]}if(n>most){most=n;b=v}}return b})();
function drawHover(ctx,c){
  const v=hoverV;
  ctx.fillStyle=Site.alpha(c.gold,.9);
  for(let k=0;k<catchN;k++){const u=catchL[k];if(u===v||!VIS[u])continue;ctx.fillRect(PX[u]-1.4,PY[u]-1.4,2.8,2.8)}
  drawPath(ctx,c,v);
}
function drawPath(ctx,c,v){
  /* downstream path */
  const pts=[];let cc=v,g=0;while(cc>=0&&g++<NN){pts.push(cc);cc=recv[cc]}
  if(pts.length>1){
    const trace=()=>{ctx.beginPath();ctx.moveTo(PX[pts[0]],PY[pts[0]]);for(let k=1;k<pts.length;k++)ctx.lineTo(PX[pts[k]],PY[pts[k]])};
    ctx.lineJoin='round';ctx.lineCap='round';
    trace();ctx.strokeStyle=c.bg;ctx.lineWidth=5.5;ctx.stroke();
    trace();ctx.strokeStyle=c.cy;ctx.lineWidth=2.6;ctx.stroke();
    const a=pts[pts.length-2],b=pts[pts.length-1];let dx=PX[b]-PX[a],dy=PY[b]-PY[a];const d=Math.hypot(dx,dy)||1;dx/=d;dy/=d;
    const bx=PX[b]+dx*5,by=PY[b]+dy*5;
    ctx.fillStyle=c.cy;ctx.beginPath();ctx.moveTo(bx+dx*5,by+dy*5);ctx.lineTo(bx-dy*5,by+dx*5);ctx.lineTo(bx+dy*5,by-dx*5);ctx.closePath();ctx.fill()}
  /* marker */
  const x=PX[v],y=PY[v];ctx.strokeStyle=c.bg;ctx.lineWidth=4;ctx.strokeRect(x-5,y-5,10,10);
  ctx.strokeStyle=c.gold;ctx.lineWidth=1.6;ctx.strokeRect(x-5,y-5,10,10);
  ctx.beginPath();ctx.moveTo(x-9,y);ctx.lineTo(x-5,y);ctx.moveTo(x+5,y);ctx.lineTo(x+9,y);ctx.moveTo(x,y-9);ctx.lineTo(x,y-5);ctx.moveTo(x,y+5);ctx.lineTo(x,y+9);ctx.stroke();
}
function drawRain(ctx,c){
  ctx.strokeStyle=Site.alpha(c.cy,.6);ctx.lineWidth=1;
  for(const p of P){if(!p.on||p.age<0)continue;
    const al=p.fade>=0?1-p.fade:1,fall=p.age<.3?(1-p.age/.3)*46:0;
    if(p.tn>0){ctx.globalAlpha=al*.7;ctx.beginPath();ctx.moveTo(p.tx[0],p.tx[1]);for(let k=1;k<p.tn;k++)ctx.lineTo(p.tx[k*2],p.tx[k*2+1]);ctx.lineTo(p.x,p.y-fall);ctx.stroke()}
    ctx.globalAlpha=al;ctx.fillStyle=c.bg;ctx.fillRect(p.x-2.6,p.y-fall-2.6,5.2,5.2);ctx.fillStyle=c.cy;ctx.fillRect(p.x-1.8,p.y-fall-1.8,3.6,3.6);
    if(fall>0){ctx.globalAlpha=al*.6;ctx.beginPath();ctx.moveTo(p.x,p.y-fall-12);ctx.lineTo(p.x,p.y-fall);ctx.stroke()}}
  ctx.globalAlpha=1;
}

/* ---------- profile ---------- */
let pCache=null,pKey='',PL={ml:PHONE.matches?58:46,mr:12,w:300,h:150};
function drawProfile(t,T){
  const f=Site.fitCanvas(pcv,PHONE.matches?2:1.5),w=f.w,h=f.h,dpr=f.dpr,ctx=f.ctx;if(w<60||h<40)return;
  const c=Site.colors(SECT),key=[cutRow,w,h,dpr,Site.realm].join('|');
  if(key!==pKey){pKey=key;buildProfile(w,h,dpr,c)}
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,pcv.width,pcv.height);ctx.drawImage(pCache,0,0);ctx.setTransform(dpr,0,0,dpr,0,0);
  const pw=w-PL.ml-PL.mr,r0=cutRow*N,yb=h-PL.mb;
  if(hoverV>=0&&((hoverV/N)|0)===cutRow){const i=hoverV%N,x=PL.ml+i/(N-1)*pw,y=PL.mt+(PL.zhi-raw[hoverV])/(PL.zhi-PL.zlo)*(yb-PL.mt);
    ctx.strokeStyle=c.gold;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,PL.mt);ctx.lineTo(x,yb);ctx.stroke();
    ctx.fillStyle=c.gold;ctx.fillRect(x-3,y-3,6,6);
    const s=raw[hoverV].toFixed(1)+' m',left=x>w*.7;text(ctx,s,left?x-6:x+6,PL.mt+7,c.gold,left?'right':'left',c.bg)}
}
PL.mb=24;PL.mt=12;
function buildProfile(w,h,dpr,c){
  if(!pCache)pCache=document.createElement('canvas');
  pCache.width=Math.round(w*dpr);pCache.height=Math.round(h*dpr);
  const ctx=pCache.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
  const ml=PL.ml,mr=PL.mr,mt=PL.mt,mb=PL.mb,pw=w-ml-mr,yb=h-mb,ph=yb-mt,r0=cutRow*N;
  let lo=1e9,hi=-1e9;for(let i=0;i<N;i++){lo=Math.min(lo,raw[r0+i]);hi=Math.max(hi,filled[r0+i])}
  const zlo=Math.floor(lo-1),zhi=Math.ceil(hi+.5);PL.zlo=zlo;PL.zhi=zhi;
  const Y=z=>mt+(zhi-z)/(zhi-zlo)*ph,X=i=>ml+i/(N-1)*pw;
  const zAt=(arr,x)=>{const fi=Site.clamp((x-ml)/pw*(N-1),0,N-1),i=Math.min(N-2,Math.floor(fi)),f=fi-i;return arr[r0+i]*(1-f)+arr[r0+i+1]*f};
  if(profRange)profRange.textContent='row '+cutRow+' · '+Math.round(lo)+'–'+Math.round(hi)+' m';
  /* grid + axis labels */
  ctx.lineWidth=1;ctx.strokeStyle=c.line;ctx.fillStyle=c.mute;
  const low=h<120;
  for(let k=0;k<3;k+=low?2:1){const z=zlo+(zhi-zlo)*k/2,y=Y(z);ctx.beginPath();ctx.moveTo(ml,y);ctx.lineTo(w-mr,y);ctx.stroke();text(ctx,Math.round(z)+' m',ml-6,y,c.mute,'right')}
  const wide=w>600;for(let m=0;m<=SPAN;m+=wide?140:280){const x=ml+m/SPAN*pw;ctx.beginPath();ctx.moveTo(x+.5,yb);ctx.lineTo(x+.5,yb+4);ctx.stroke();
    if(m>0&&(!low||m===SPAN))text(ctx,m+' m',Math.min(x,w-mr-18),yb+13,c.mute,'center')}
  /* hatch below ground */
  ctx.strokeStyle=Site.alpha(c.fg,.22);ctx.lineWidth=.6;ctx.beginPath();
  for(let x=ml;x<=w-mr;x+=4){ctx.moveTo(x,Y(zAt(raw,x))+1);ctx.lineTo(x,yb)}ctx.stroke();
  /* water */
  ctx.fillStyle=Site.alpha(c.cy,.28);ctx.strokeStyle=c.cy;ctx.lineWidth=1.1;ctx.beginPath();let run=false;
  for(let x=ml;x<=w-mr;x+=2){const zr=zAt(raw,x),zf=zAt(filled,x);
    if(zf-zr>.03){ctx.fillRect(x,Y(zf),2,Y(zr)-Y(zf));if(run)ctx.lineTo(x,Y(zf));else ctx.moveTo(x,Y(zf));run=true}else run=false}
  ctx.stroke();
  ctx.strokeStyle=Site.alpha(c.cy,.8);ctx.lineWidth=.6;ctx.beginPath();
  for(let x=ml;x<=w-mr;x+=2){const zr=zAt(raw,x),zf=zAt(filled,x);if(zf-zr>.03){for(let y=Y(zf)+3;y<Y(zr);y+=3){ctx.moveTo(x,y);ctx.lineTo(x+2,y)}}}
  ctx.stroke();
  /* ground */
  ctx.strokeStyle=c.fg;ctx.lineWidth=1.3;ctx.beginPath();for(let i=0;i<N;i++){const x=X(i),y=Y(raw[r0+i]);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)}ctx.stroke();
  /* stream crossings */
  let lastLx=-99,i=0;
  let most=0;for(let q=0;q<N;q++)most=Math.max(most,acc[r0+q]);
  while(i<N){if(acc[r0+i]<CHAN_T){i++;continue}let b=i,k=i;while(k<N&&acc[r0+k]>=CHAN_T){if(acc[r0+k]>acc[r0+b])b=k;k++}i=k;
    const x=X(b),y=Y(raw[r0+b]);ctx.strokeStyle=c.cy;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(x,y-3);ctx.lineTo(x,y-14);ctx.stroke();
    ctx.fillStyle=c.cy;ctx.beginPath();ctx.moveTo(x-3,y-14);ctx.lineTo(x+3,y-14);ctx.lineTo(x,y-9);ctx.closePath();ctx.fill();
    if(low?acc[r0+b]===most:x-lastLx>52){text(ctx,(acc[r0+b]*.01).toFixed(1)+' ha',Site.clamp(x,ml+18,w-mr-18),Math.max(mt+6,y-22),c.cy,'center',c.bg);lastLx=x}}
  /* red baseline */
  ctx.strokeStyle=c.red;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(ml,yb);ctx.lineTo(w-mr,yb);ctx.stroke();
  text(ctx,'ROW '+cutRow,ml+2,yb+13,c.red,'left');
}

/* ---------- steps + narration ---------- */
/* The story loops while the terrain is on screen, until the reader touches a control; then it never
   restarts by itself. "Replay story" turns the looping on again. */
const STEP_MS=6500,END_MS=8000;
let narr=0,auto=true,watched=false;
function clearBars(){stepBtns.forEach(b=>{const s=b.querySelector('.bar');if(s)s.remove()})}
function pauseNarr(){clearTimeout(narr);narr=0;clearBars()}
function stopNarr(){auto=false;pauseNarr()}
function showBar(ms){clearBars();const b=stepBtns[step];if(!b)return;const s=document.createElement('span');s.className='bar';s.style.width='0';s.style.transition='width '+ms+'ms linear';b.appendChild(s);void s.offsetWidth;s.style.width='100%'}
function setRain(on){rainOn=on;if(rainBtn){rainBtn.textContent='Rain: '+(on?'on':'off');rainBtn.setAttribute('aria-pressed',on)}}
function caption(full,short){if(capT)capT.replaceChildren(...[['cap-full',full],['cap-short',short]].map(([cls,t])=>{const e=document.createElement('span');e.className=cls;e.textContent=t;return e}))}
function setStep(s){
  const prev=step;step=Site.clamp(s|0,0,NSTEP-1);
  stepBtns.forEach(b=>b.setAttribute('aria-selected',+b.dataset.step===step));
  if(capK)capK.textContent='Step '+(step+1)+' · '+STEPS[step][0];caption(STEPS[step][1],SHORT[step]);
  if(step===4)setRain(true);else if(prev===4)setRain(false);
  schedule();
}
function hold(){const ms=step>=NSTEP-1?END_MS:STEP_MS;showBar(ms);narr=setTimeout(()=>{setStep((step+1)%NSTEP);hold()},ms)}
function runNarr(){pauseNarr();if(!auto||!Site.motion||Site.view!=='codex')return;setStep(0);hold()}
stepBtns.forEach(b=>b.addEventListener('click',()=>{stopNarr();setStep(+b.dataset.step)}));
narrBtn&&narrBtn.addEventListener('click',()=>{auto=true;if(Site.motion)runNarr();else Site.toast('The story needs Motion on (top bar).')});
new IntersectionObserver(es=>{const e=es[es.length-1];
  /* 60% of the canvas, or 60% of the screen if the canvas is taller than it */
  if(e.intersectionRatio>=.6||e.intersectionRect.height>=innerHeight*.6){if(!watched){watched=true;runNarr()}}
  else if(!e.isIntersecting){watched=false;pauseNarr()}
},{threshold:[0,.2,.4,.6]}).observe(cv);

/* ---------- controls ---------- */
rainBtn&&rainBtn.addEventListener('click',()=>{stopNarr();setRain(!rainOn);if(rainOn&&!Site.motion)Site.toast('Rain needs Motion on (top bar).');schedule()});
zexIn&&zexIn.addEventListener('input',()=>{stopNarr();zex=+zexIn.value||4;if(zexOut)zexOut.textContent=zex+'×';schedule()});
cutIn&&cutIn.addEventListener('input',()=>{stopNarr();cutRow=Site.clamp(+cutIn.value|0,0,N-1);if(cutOut)cutOut.textContent='row '+cutRow;cutUntil=performance.now()+1600;clearTimeout(cutT);cutT=setTimeout(schedule,1650);schedule()});
if(zexOut)zexOut.textContent=zex+'×';if(cutOut)cutOut.textContent='row '+cutRow;
lensBtns.forEach(b=>b.addEventListener('click',()=>{stopNarr();lens=Site.clamp(+b.dataset.lens|0,0,LENS.length-1);
  lensBtns.forEach(o=>o.setAttribute('aria-pressed',+o.dataset.lens===lens));if(lensNote)lensNote.textContent=LENS[lens][2];schedule()}));
Site.drag(cv,{
  onDrag(dx,dy,e){stopNarr();if(e&&e.pointerType!=='mouse')turn();
    az+=dx*.008;tilt=Site.clamp(tilt-dy*.005,.35,1.2);schedule()},
  onTap(x,y){stopNarr();const v=pick(x,y);
    if(v>=0){setHover(v);if(PHONE.matches)caption(STEPS[step][1],(acc[v]*.01).toFixed(2)+' ha drains here. Blue shows where it goes.');if(Site.motion)burst(v);else Site.toast('Cloudbursts need Motion on (top bar).');schedule()}},
  onHover(x,y){setHover(pick(x,y))},
  onLeave(){setHover(-1)}
});
cv.addEventListener('keydown',e=>{
  let used=true;
  if(e.key==='ArrowLeft')az-=5*Math.PI/180;else if(e.key==='ArrowRight')az+=5*Math.PI/180;
  else if(e.key==='ArrowUp')tilt=Site.clamp(tilt-.05,.35,1.2);else if(e.key==='ArrowDown')tilt=Site.clamp(tilt+.05,.35,1.2);else used=false;
  if(used){e.preventDefault();stopNarr();schedule()}
});
Site.drag(pcv,{
  onHover(x){const pw=PL.w;setHover(profV(x))},
  onTap(x){stopNarr();setHover(profV(x))},
  onLeave(){setHover(-1)},
  onDrag(dx,dy,e){stopNarr();setHover(profV(e.clientX-pcv.getBoundingClientRect().left))}
});
function profV(x){const w=pcv.clientWidth,pw=w-PL.ml-PL.mr,i=Math.round(Site.clamp((x-PL.ml)/pw,0,1)*(N-1));return cutRow*N+i}

/* ---------- scheduling ---------- */
const lp=Site.loop(cv,(t,dt)=>{cw=cv.clientWidth;render(t,dt)},30);
function schedule(){if(lp.running||pend)return;pend=true;requestAnimationFrame(()=>{pend=false;cw=cv.clientWidth;render(0,0)})}
Site.on('realm',()=>{meshKey='';pKey='';schedule()});
Site.on('motion',on=>{if(!on){pauseNarr();for(const p of P)p.on=0;setRain(false)}else{if(step===4)setRain(true);if(watched)runNarr()}schedule()});
Site.on('view',v=>{if(v!=='codex'){watched=false;pauseNarr()}meshKey='';pKey='';schedule()});
Site.onResize(()=>{meshKey='';pKey='';schedule()});
/* the sheet sizes the canvases, so follow their boxes. Both keys carry width and height */
if(window.ResizeObserver){const fit=new ResizeObserver(()=>schedule());fit.observe(cv);fit.observe(pcv)}
/* narrow screens: profile or numbers. Both keep their size, so nothing needs redrawing */
const flips=[...sec.querySelectorAll('[data-flip]')],labEl=sec.querySelector('.lab');
flips.forEach(b=>b.addEventListener('click',()=>{labEl.dataset.pane=b.dataset.flip;flips.forEach(o=>o.setAttribute('aria-pressed',o===b))}));

/* a phone has a third pane, View, which holds the controls of the picture */
const pane=k=>flips.forEach(b=>b.dataset.flip===k&&b.click()),fitPane=()=>pane(PHONE.matches?'v':'a');
PHONE.addEventListener('change',fitPane);fitPane();

/* initial state: motion on tells the story; motion off shows accumulation */
setRain(false);
setStep(Site.motion?0:2);
cw=cv.clientWidth;schedule();
})();

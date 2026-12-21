/* systems.js: Build I (two prototype Slack bots: this season's growing degree days against past seasons,
   then nitrogen released from organic matter, wetness and that heat) and Build II (reconciliation).
   All data is synthetic. Nothing is built until the section is one screen away, and nothing repaints
   unless a pixel would change. */
(function(){
'use strict';
const Site=window.Site,sec=document.getElementById('systems');
if(!Site||!sec)return;
const $=id=>document.getElementById(id),clamp=Site.clamp;
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};

/* ================= I. the model (a simplified teaching version) ================= */
const ND=153,REST=75,PLAY_S=12; /* May 1 = day 0, Sep 30 = day 152, resting day Jul 15 */
const K=.016; /* kg N/ha per percent organic matter per GDD at the best wetness */
/* share of full mineralization allowed by wetness: rises from dry to moist, holds mid-range,
   falls when waterlogged. Two decimals, so the printed sum can be checked by hand. */
const wetFactor=twi=>Math.round(100*(twi<8.8?.5+.5*Site.smooth(3.5,8.3,twi):1-.65*Site.smooth(8.8,12.6,twi)))/100;
/* N released to date, kg/ha = K x organic matter % x wetness factor x GDD since May 1.
   The one formula behind the surface, the readout and the post. */
const nRelease=(om,twi,gdd)=>K*om*wetFactor(twi)*gdd;

const dayDate=d=>d<31?'May '+(d+1):d<61?'Jun '+(d-30):d<92?'Jul '+(d-60):d<123?'Aug '+(d-91):'Sep '+(d-122);

/* ---------- heat: ten synthetic past seasons and this one, daily GDD base 10 C summed from May 1 ---------- */
const TN=[[0,11.6],[30,16.4],[61,20.6],[80,22.2],[105,21.4],[130,18.6],[152,14.6]]; /* usual daily mean, C */
const lerpAt=(P,d)=>{let i=1;while(i<P.length-1&&d>P[i][0])i++;const a=P[i-1],b=P[i];return a[1]+(b[1]-a[1])*clamp((d-a[0])/(b[0]-a[0]),0,1)};
const ANOM=[[0,-2.4],[22,-2.6],[32,1.6],[40,5],[52,5],[63,3.6],[76,1.6],[90,.2],[105,-.8],[130,-.6],[152,0]]; /* this season: cool May, warm June */
function season(seed,shift){
  const r=Site.rng(seed),out=new Float32Array(ND);
  for(let d=0,a=0,sum=0;d<ND;d++){a=a*.7+(r()-.5)*4.6;sum+=Math.max(0,lerpAt(TN,d)+shift(d)+a-10);out[d]=sum}
  return out;
}
const PAST=[-.7,.4,-.2,.8,-.5,.1,.6,-.9,.3,.1].map((s,i)=>season(901+i*37,()=>s));
const AVG=new Float32Array(ND);
for(let d=0;d<ND;d++){let s=0;for(const p of PAST)s+=p[d];AVG[d]=s/PAST.length}
const NOW=season(5150,d=>lerpAt(ANOM,d));
const GDD=Int16Array.from(NOW,v=>Math.round(v));
const interp=(A,p)=>{const i=Math.min(ND-2,p|0);return A[i]+(A[i+1]-A[i])*(p-i)};
/* per day: GDD difference, the (fractional) day the average reaches this season's total, and days ahead */
const DIFF=new Int16Array(ND),WHEN=new Float32Array(ND),DAYS=new Int16Array(ND),STATE=[];
for(let d=0;d<ND;d++){
  const g=NOW[d];DIFF[d]=GDD[d]-Math.round(AVG[d]);
  let t=0;
  if(g>AVG[ND-1])t=-1;
  else if(g>AVG[0]){let i=1;while(AVG[i]<g)i++;t=i-1+(g-AVG[i-1])/((AVG[i]-AVG[i-1])||1)}
  WHEN[d]=t;DAYS[d]=t<0?0:Math.round(t-d);
  STATE[d]=Math.max(g,AVG[d])<15?'early':t<0?'beyond':DAYS[d]>0?'ahead':DAYS[d]<0?'behind':'level';
}
/* the strip under the chart: days ahead or behind. Once the average season never reaches this total,
   the last measurable value is held and the bar is drawn open-ended. */
const HELD=new Int16Array(ND),OPEN=new Uint8Array(ND);
for(let d=0;d<ND;d++){OPEN[d]=STATE[d]==='beyond'?1:0;HELD[d]=OPEN[d]?HELD[d-1]:STATE[d]==='early'?0:DAYS[d]}
const DMAX=Math.max(2,...Array.from(HELD,Math.abs));
const plural=n=>n+(n===1?' day':' days');
const post1=d=>'GDD bot: '+({early:'too early to call',ahead:plural(DAYS[d])+' ahead of normal',behind:plural(-DAYS[d])+' behind normal',level:'on pace with normal',beyond:DIFF[d]+' GDD above normal'})[STATE[d]];

/* ---------- the field: N x N points, organic matter % and topographic wetness index ---------- */
const N=40,NN=N*N;
const OM=new Float32Array(NN),TWI=new Float32Array(NN),U=new Float32Array(NN); /* U = OM x wetness factor */
const SPOT={loam:[.7,.36],knoll:[.26,.27],hollow:[.34,.76]};
const tenth=v=>Math.round(v*10)/10;
let avgOM=0,avgTWI=0;
(function(){
  const a=Site.noise2(61),b=Site.noise2(17);
  const bump=(u,v,p,s)=>Math.exp(-((u-p[0])**2+(v-p[1])**2)/(2*s*s));
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const k=j*N+i,u=i/(N-1),v=j/(N-1);
    let om=3.3+1.1*(a(u*4,v*4)-.5)+.3*(a(u*11,v*11)-.5),tw=7.3+2.2*(b(u*4,v*4)-.5)+.6*(b(u*11,v*11)-.5);
    const mix=(w,o,t)=>{om+=(o-om)*w;tw+=(t-tw)*w};
    mix(.95*bump(u,v,SPOT.loam,.17),4.8,8.5);
    mix(.97*bump(u,v,SPOT.knoll,.15),2.1,4.6);
    mix(.98*bump(u,v,SPOT.hollow,.13),5.4,13);
    OM[k]=tenth(clamp(om,1.8,5.5));TWI[k]=tenth(clamp(tw,4,13));
    avgOM+=OM[k];avgTWI+=TWI[k];
  }
  avgOM=tenth(avgOM/NN);avgTWI=tenth(avgTWI/NN);
})();
/* the field with one input varying and the others held at the field average (mode '' = all of them) */
const omAt=(k,mode)=>!mode||mode==='om'?OM[k]:avgOM,twiAt=(k,mode)=>!mode||mode==='twi'?TWI[k]:avgTWI;
const FIELD={};
['','om','twi','gdd'].forEach(m=>{const f=FIELD[m]=new Float32Array(NN);for(let k=0;k<NN;k++)f[k]=nRelease(omAt(k,m),twiAt(k,m),1)});
U.set(FIELD['']);
let meanU=0,bestK=0;
for(let k=0;k<NN;k++){meanU+=U[k]/NN;if(U[k]>U[bestK])bestK=k}
/* the printed sum for one point */
function sum(k,d,mode){
  const om=omAt(k,mode),tw=twiAt(k,mode),g=GDD[d],n=Math.round(nRelease(om,tw,g));
  const held=x=>mode&&mode!==x?' avg':'';
  return{n,a:'OM '+om.toFixed(1)+' %'+held('om')+' \u00b7 TWI '+tw.toFixed(1)+held('twi')+' \u00b7 '+g+' GDD = '+n+' kg N/ha',
    b:K+' \u00d7 '+om.toFixed(1)+' \u00d7 '+wetFactor(tw).toFixed(2)+' wetness \u00d7 '+g};
}
const bestName=()=>{const u=(bestK%N)/(N-1),v=((bestK/N)|0)/(N-1);let m='loam',b=9;for(const s in SPOT){const d=Math.hypot(u-SPOT[s][0],v-SPOT[s][1]);if(d<b){b=d;m=s}}return{loam:'organic loam',knoll:'sandy knoll',hollow:'wet hollow'}[m]};
const post2=d=>{const n=Math.round(meanU*GDD[d]);return'N bot: '+(n?n+' kg N/ha released, most on the '+bestName():'no nitrogen released yet')};

/* ================= I. the pictures ================= */
function board(){
  const root=$('syn'),cvA=$('syn-a'),cvB=$('syn-b'),slider=$('syn-day'),playBtn=$('syn-play'),dateEl=$('syn-date'),
    p1=$('syn-p1'),p2=$('syn-p2'),titleB=$('syn-bt'),read=$('syn-read'),link=$('syn-link'),gddText=$('syn-gdd'),
    inputs=Array.from(root.querySelectorAll('.syn-in button'),b=>({b,mode:b.dataset.in,cv:b.querySelector('canvas'),base:document.createElement('canvas')}));
  const TITLE={'':'Nitrogen released',om:'If only organic matter mattered',twi:'If only wetness mattered',gdd:'Heat is the same everywhere: it sets how much, not where'};
  const MONO='px "IBM Plex Mono",monospace';
  let pos=Site.motion?0:REST,target=pos,playing=false,auto=false,autoDone=!Site.motion;
  let mode='',pin=-1,kept=-1,hoverS=-1,yaw=innerWidth<=760?-.28:-.42,tilt=.6,yawT=yaw,tiltT=tilt;
  let seen=false,raf=0,last=0,morph=false,dA=true,dB=true,dI=true,shownDay=-1,drawn=-1;
  const day=()=>Math.round(pos);

  /* ---------- 1. GDD against history ---------- */
  const A={w:0,h:0,dpr:1,base:document.createElement('canvas'),x0:38,x1:0,y0:14,y1:0,top:1600,strip:80,zero:0,amp:0};
  const ax=d=>A.x0+(A.x1-A.x0)*d/(ND-1),ay=g=>A.y1-(A.y1-A.y0)*g/A.top;
  const trace=(c,S,to)=>{c.moveTo(ax(0),ay(S[0]));for(let d=1;d<=to;d++)c.lineTo(ax(d),ay(S[d]))};
  function halo(c,t,x,y,col,align){
    const C=Site.colors(),tw=c.measureText(t).width;
    x=align==='right'?clamp(x,tw+2,A.w-2):align==='center'?clamp(x,tw/2+2,A.w-tw/2-2):clamp(x,2,A.w-tw-2);
    c.textAlign=align;c.lineJoin='round';c.lineWidth=4;c.strokeStyle=C.bg;c.strokeText(t,x,y);c.fillStyle=col;c.fillText(t,x,y);
  }
  function baseA(){
    const f=Site.fitCanvas(cvA,2),C=Site.colors(),b=A.base;
    A.w=f.w;A.h=f.h;A.dpr=f.dpr;A.x1=f.w-10;
    A.strip=f.h<=330?80:Math.round(f.h*.3);A.y1=f.h-18-A.strip;
    A.amp=(A.strip-42)/2;A.zero=A.y1+40+A.amp; /* strip: title row, value row, then the bars */
    let m=NOW[ND-1];for(const p of PAST)m=Math.max(m,p[ND-1]);A.top=Math.ceil((m+200)/200)*200; /* headroom for the difference label */
    b.width=cvA.width;b.height=cvA.height;const c=b.getContext('2d');c.setTransform(f.dpr,0,0,f.dpr,0,0);
    c.font='11'+MONO;c.textBaseline='middle';c.lineWidth=1;
    for(let g=0;g<=A.top;g+=400){
      c.strokeStyle=g?C.line:C.line2;c.beginPath();c.moveTo(A.x0,ay(g));c.lineTo(A.x1,ay(g));c.stroke();
      c.fillStyle=C.mute;c.textAlign='right';c.fillText(String(g),A.x0-5,ay(g));
    }
    c.textAlign='left';c.fillText('GDD, base 10 \u00b0C',A.x0+4,A.y0-5);
    /* legend in the empty upper left */
    [[C.gold,3,'this season'],[C.fg,1.6,'average of 10 seasons']].forEach(([col,lw,t],i)=>{
      const y=A.y0+12+i*14;c.strokeStyle=col;c.lineWidth=lw;c.beginPath();c.moveTo(A.x0+6,y);c.lineTo(A.x0+20,y);c.stroke();
      c.fillStyle=col;c.fillText(t,A.x0+25,y)});
    c.fillStyle=C.mute;c.fillText('days ahead / behind normal',A.x0,A.y1+8);
    c.lineWidth=1;c.strokeStyle=C.line2;c.beginPath();c.moveTo(A.x0,A.zero);c.lineTo(A.x1,A.zero);c.stroke();
    c.textAlign='right';c.fillStyle=C.mute;c.fillText('0',A.x0-5,A.zero);
    c.textAlign='left';
    ['May','Jun','Jul','Aug','Sep'].forEach((t,i)=>{const d=[0,31,61,92,123][i];c.fillStyle=C.mute;c.fillText(t,ax(d)+2,A.h-7);
      c.strokeStyle=C.line2;c.beginPath();c.moveTo(ax(d),A.h-15);c.lineTo(ax(d),A.h-1);c.stroke()});
    c.strokeStyle=Site.alpha(C.fg,.2);c.lineWidth=.7;
    for(const p of PAST){c.beginPath();trace(c,p,ND-1);c.stroke()}
    c.strokeStyle=C.fg;c.lineWidth=1.6;c.beginPath();trace(c,AVG,ND-1);c.stroke();
  }
  /* fine hatching in the space between this season and the average: ahead leans one way, behind the other */
  function hatch(c,ahead,d,now){
    const C=Site.colors(),edge=(a,b)=>ahead?Math.max(a,b):Math.min(a,b),n=d|0;
    c.save();c.beginPath();
    c.moveTo(ax(0),ay(edge(NOW[0],AVG[0])));
    for(let q=1;q<=n;q++)c.lineTo(ax(q),ay(edge(NOW[q],AVG[q])));
    const av=interp(AVG,d);c.lineTo(ax(d),ay(edge(now,av)));c.lineTo(ax(d),ay(av));
    for(let q=n;q>=0;q--)c.lineTo(ax(q),ay(AVG[q]));
    c.closePath();c.clip();
    const H=A.y1-A.y0,s=ahead?1:-1;
    c.strokeStyle=ahead?Site.alpha(C.gold,.75):Site.alpha(C.fg,.5);c.lineWidth=.8;c.beginPath();
    for(let x=A.x0-H;x<ax(d)+H;x+=5){c.moveTo(x,A.y1);c.lineTo(x+s*H,A.y0)}
    c.stroke();c.restore();
  }
  function drawA(){
    const c=cvA.getContext('2d'),C=Site.colors(),d=day(),now=interp(NOW,pos),mx=ax(pos),my=ay(now);
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cvA.width,cvA.height);c.drawImage(A.base,0,0);
    c.setTransform(A.dpr,0,0,A.dpr,0,0);c.font='11'+MONO;c.textBaseline='middle';
    if(hoverS>=0){
      const p=PAST[hoverS];c.strokeStyle=C.fg;c.lineWidth=1.2;c.beginPath();trace(c,p,ND-1);c.stroke();
      halo(c,'Season '+(hoverS+1),A.x0+6,A.y0+40,C.fg,'left');
    }
    hatch(c,true,pos,now);hatch(c,false,pos,now);
    c.strokeStyle=C.gold;c.lineWidth=3;c.lineJoin='round';c.beginPath();trace(c,NOW,pos|0);c.lineTo(mx,my);c.stroke();
    c.strokeStyle=C.line2;c.lineWidth=1;c.beginPath();c.moveTo(mx,A.y1);c.lineTo(mx,my);c.stroke();
    const st=STATE[d],av=interp(AVG,pos),vy=ay(av);
    if(st!=='early'){
      c.strokeStyle=C.gold;c.lineWidth=1.4;
      if(st==='beyond'){c.setLineDash([3,3]);c.beginPath();c.moveTo(mx,my);c.lineTo(A.x1,my);c.stroke();c.setLineDash([])}
      else if(st!=='level'){const tx=ax(WHEN[d]);c.beginPath();c.moveTo(mx,my);c.lineTo(tx,my);c.moveTo(tx,my-5);c.lineTo(tx,my+5);c.stroke()}
      c.beginPath();c.moveTo(mx,my);c.lineTo(mx,vy);c.moveTo(mx-5,vy);c.lineTo(mx+5,vy);c.stroke();
      /* the GDD difference sits up and to the left of the marker, clear of both curves */
      const t=(DIFF[d]>0?'+':'')+DIFF[d]+' GDD';
      c.font='600 12'+MONO;
      const tw=c.measureText(t).width,y=Math.max(8,Math.min(my,vy)-26);let x=clamp(mx-16-tw,A.x0+4,A.x1-tw);
      if(y<A.y0+40)x=Math.max(x,A.x0+31+c.measureText('average of 10 seasons').width); /* keep off the legend */
      c.strokeStyle=C.line2;c.lineWidth=1;c.beginPath();c.moveTo(Math.min(x+tw+3,mx),y+5);c.lineTo(mx,my);c.stroke();
      halo(c,t,x,y,C.gold,'left');
    }
    drawStrip(c,d,mx);
    c.fillStyle=C.gold;c.beginPath();c.moveTo(mx,my-6);c.lineTo(mx+6,my);c.lineTo(mx,my+6);c.lineTo(mx-6,my);c.closePath();c.fill();
  }
  /* one bar per day up to the chosen day: up and gold when ahead, down and bone when behind */
  function drawStrip(c,d,mx){
    const C=Site.colors(),step=(A.x1-A.x0)/(ND-1),bw=Math.max(1,step-.7),unit=A.amp/DMAX;
    for(let q=0;q<=d;q++){
      const n=HELD[q];if(!n)continue;
      const x=ax(q)-bw/2,h=Math.abs(n)*unit,y=n>0?A.zero-h:A.zero,col=n>0?C.gold:C.fg;
      c.fillStyle=col;
      if(OPEN[q]){c.fillRect(x,y,.7,h);c.fillRect(x+bw-.7,y,.7,h)}else c.fillRect(x,y,bw,h);
    }
    const n=HELD[d],open=OPEN[d],col=n>0?C.gold:C.fg;
    if(open){const tip=A.zero-n*unit;c.strokeStyle=col;c.lineWidth=1.2;c.setLineDash([2,2]);c.beginPath();c.moveTo(mx,tip);c.lineTo(mx,tip-7);c.stroke();c.setLineDash([])}
    const t=STATE[d]==='early'?'too early':!n?'on pace':Math.abs(n)+(open?'+':'')+(Math.abs(n)===1&&!open?' day ':' days ')+(n>0?'ahead':'behind');
    c.font='600 22px "Cormorant Garamond",Georgia,serif';
    halo(c,t,mx,A.y1+26,col,'center');
    c.font='11'+MONO;
  }
  /* thin gold line: the heat at the marker feeds the heat input of the nitrogen estimate */
  const L={ox:0,oy:0,ex:0,gx:0,gy:0,on:false};
  const offs=e=>{let x=0,y=0;while(e&&e!==root){x+=e.offsetLeft;y+=e.offsetTop;e=e.offsetParent}return[x,y]};
  function measureLink(){
    const a=offs(cvA),g=offs(inputs[0].cv),side=Math.min(inputs[0].cv.clientWidth,inputs[0].cv.clientHeight);
    L.ox=a[0];L.oy=a[1];L.gx=g[0]+(inputs[0].cv.clientWidth-side)/2;L.gy=g[1]+side/2;L.ex=a[0]+cvA.clientWidth+9;
    L.on=g[0]>a[0]+cvA.clientWidth&&g[1]<a[1]+cvA.clientHeight;
  }
  function drawLink(){
    const x=L.ox+ax(pos),y=L.oy+ay(interp(NOW,pos));
    link.setAttribute('d',L.on?'M'+x.toFixed(1)+' '+y.toFixed(1)+'H'+L.ex+'V'+L.gy.toFixed(1)+'H'+(L.gx-2).toFixed(1):'');
  }

  /* ---------- 2. the field in three dimensions: height is kg N/ha released ---------- */
  const PX=new Float32Array(NN),PY=new Float32Array(NN),PZ=new Float32Array(NN),V=new Float32Array(NN);
  const seg=[new Float32Array(2400),new Float32Array(2400),new Float32Array(1200)],segN=[0,0,0]; /* thin and bold contours, hatching: one strip at a time */
  const ex=new Float32Array(8),labs=[];
  const B={w:0,h:0,dpr:1,S:1,cx:0,cy:0,cyT:0,cY:1,sY:0,cT:1,sT:0,rows:true,asc:true};
  const HK=1.05/115,FLOOR=-.14; /* world height per kg N/ha, and the base plane */
  const prj=(x,z,h)=>{const xr=x*B.cY-z*B.sY,zr=x*B.sY+z*B.cY,s=1+.07*zr;return[B.cx+xr*B.S*s,B.cy+(zr*B.sT-h*B.cT)*B.S*s]};
  function sizeB(){const f=Site.fitCanvas(cvB,1.5);B.w=f.w;B.h=f.h;B.dpr=f.dpr}
  function project(){
    B.cY=Math.cos(yaw);B.sY=Math.sin(yaw);B.cT=Math.cos(tilt);B.sT=Math.sin(tilt);
    /* extent in world units: now (to centre the block) and at Sep 30 (so the size holds as it grows) */
    const g=interp(NOW,pos),gEnd=NOW[ND-1];
    let lo=1e9,hi=-1e9,end=1e9;
    for(let j=0,k=0;j<N;j++){const z=j/(N-1)*2-1;
      for(let i=0;i<N;i++,k++){
        const x=i/(N-1)*2-1,xr=x*B.cY-z*B.sY,zr=x*B.sY+z*B.cY,s=1+.07*zr,v=U[k]*g,y=(zr*B.sT-v*HK*B.cT)*s;
        V[k]=v;PX[k]=xr*s;PY[k]=y;PZ[k]=zr;
        if(y<lo)lo=y;
        const base=(zr*B.sT-FLOOR*B.cT)*s;if(base>hi)hi=base;
        const e=(zr*B.sT-U[k]*gEnd*HK*B.cT)*s;if(e<end)end=e;
      }}
    B.S=Math.min((B.w-10)/(2*(Math.abs(B.cY)+Math.abs(B.sY))*1.045),(B.h-50)/(hi-end));
    B.cx=B.w/2;B.cyT=(B.h+34)/2-B.S*(lo+hi)/2; /* 34 px of headroom for the flag and its label */
    if(!B.cy||!Site.motion)B.cy=B.cyT;
    for(let k=0;k<NN;k++){PX[k]=B.cx+PX[k]*B.S;PY[k]=B.cy+PY[k]*B.S}
    B.rows=Math.abs(B.cY)>=Math.abs(B.sY);B.asc=(B.rows?B.cY:B.sY)>0;
  }
  const node=(a,b)=>B.rows?a*N+b:b*N+a; /* point b along strip a */
  const push=(t,x0,y0,x1,y1)=>{const s=seg[t];let n=segN[t];if(n+4>s.length)return;s[n]=x0;s[n+1]=y0;s[n+2]=x1;s[n+3]=y1;segN[t]=n+4};
  function strokeSeg(c,t,col,lw){
    const s=seg[t],n=segN[t];if(!n)return;
    c.strokeStyle=col;c.lineWidth=lw;c.beginPath();for(let q=0;q<n;q+=4){c.moveTo(s[q],s[q+1]);c.lineTo(s[q+2],s[q+3])}c.stroke();
  }
  /* contour lines through one quad, every 10 kg N/ha; every 20 is bold */
  function contour(k){
    const k1=k+1,k2=k+N+1,k3=k+N,a=V[k],b=V[k1],d=V[k2],e=V[k3];
    const lo=Math.min(a,b,d,e),hi=Math.max(a,b,d,e);
    for(let lv=Math.floor(lo/10)*10+10;lv<=hi;lv+=10){
      let n=0;
      const cut=(p,q)=>{if((V[p]<lv)!==(V[q]<lv)){const t=(lv-V[p])/(V[q]-V[p]);ex[n++]=PX[p]+(PX[q]-PX[p])*t;ex[n++]=PY[p]+(PY[q]-PY[p])*t}};
      cut(k,k1);cut(k1,k2);cut(k3,k2);cut(k,k3);
      const bold=lv%20===0?1:0;
      for(let q=0;q+3<n;q+=4){
        push(bold,ex[q],ex[q+1],ex[q+2],ex[q+3]);
        if(bold&&q===0){const L=labs[lv/20]||(labs[lv/20]=[]);L.push({x:(ex[0]+ex[2])/2,y:(ex[1]+ex[3])/2,k})}
      }
    }
  }
  const inQuad=(x,y,a,b,c,d)=>{let inside=false;const q=[a,b,c,d];for(let i=0,j=3;i<4;j=i++){const p=q[i],r=q[j];if((PY[p]>y)!==(PY[r]>y)&&x<(PX[r]-PX[p])*(y-PY[p])/(PY[r]-PY[p])+PX[p])inside=!inside}return inside};
  /* is a surface point of quad k hidden behind a nearer strip */
  function hidden(x,y,k){
    const at=B.rows?(k/N)|0:k%N;
    for(let a=0;a<N-1;a++){
      if(B.asc?a<=at+1:a>=at-1)continue;
      for(let b=0;b<N-1;b++){const p=node(a,b),q=node(a,b+1),r=node(a+1,b+1),s=node(a+1,b);if(inQuad(x,y,p,q,r,s))return true}
    }
    return false;
  }
  function drawB(){
    project();
    const c=cvB.getContext('2d'),C=Site.colors();
    c.setTransform(B.dpr,0,0,B.dpr,0,0);c.clearRect(0,0,B.w,B.h);c.lineJoin='round';c.lineCap='butt';
    const corner=[[-1,-1],[1,-1],[1,1],[-1,1]],base=corner.map(q=>prj(q[0],q[1],FLOOR));
    c.strokeStyle=C.line2;c.lineWidth=1;c.beginPath();base.forEach((p,q)=>q?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();
    const ci=[0,N-1,NN-1,NN-N];
    ci.forEach((k,q)=>{c.moveTo(PX[k],PY[k]);c.lineTo(base[q][0],base[q][1])});c.stroke();

    const mesh=Site.alpha(C.fg,.24),shade=Site.alpha(C.fg,.34),thin=Site.alpha(C.fg,.62);
    labs.length=0;
    for(let s=0;s<N-1;s++){
      const a=B.asc?s:N-2-s;
      c.beginPath();
      for(let b=0;b<N;b++){const k=node(a,b);b?c.lineTo(PX[k],PY[k]):c.moveTo(PX[k],PY[k])}
      for(let b=N-1;b>=0;b--){const k=node(a+1,b);c.lineTo(PX[k],PY[k])}
      c.closePath();c.fillStyle=C.bg;c.fill();
      segN[0]=segN[1]=segN[2]=0;
      for(let b=0;b<N-1;b++){
        const k=B.rows?a*N+b:b*N+a,fall=(V[k]-V[k+1])+(V[k]-V[k+N]); /* light from the north-west: faces that fall away are hatched */
        if(fall>1.6){push(2,PX[k+N],PY[k+N],PX[k+1],PY[k+1]);
          if(fall>4.5)push(2,(PX[k]+PX[k+N])/2,(PY[k]+PY[k+N])/2,(PX[k]+PX[k+1])/2,(PY[k]+PY[k+1])/2)}
        contour(k);
      }
      c.strokeStyle=mesh;c.lineWidth=.6;c.beginPath();
      for(let e=0;e<2;e++)for(let b=0;b<N;b++){const k=node(a+e,b);b?c.lineTo(PX[k],PY[k]):c.moveTo(PX[k],PY[k])}
      for(let b=0;b<N;b++){const k=node(a,b),m=node(a+1,b);c.moveTo(PX[k],PY[k]);c.lineTo(PX[m],PY[m])}
      c.stroke();
      strokeSeg(c,2,shade,.7);strokeSeg(c,0,thin,.8);strokeSeg(c,1,C.fg,1.7);
    }
    /* skirts: the two sides that face the viewer, dropped to the base plane */
    const sides=[[0,1,0,-1,0,1],[N-1,N,1,0,1,2],[NN-N,1,0,1,3,2],[0,N,-1,0,0,3]]; /* first point, step, outward x, outward z, base corners */
    for(const[k0,step,nx,nz,q0,q1]of sides){
      if(nx*B.sY+nz*B.cY<=.02)continue;
      const P=base[q0],Q=base[q1];
      c.beginPath();for(let t=0;t<N;t++){const k=k0+t*step;t?c.lineTo(PX[k],PY[k]):c.moveTo(PX[k],PY[k])}
      c.lineTo(Q[0],Q[1]);c.lineTo(P[0],P[1]);c.closePath();c.fillStyle=C.bg;c.fill();
      c.strokeStyle=C.fg;c.lineWidth=1.1;c.stroke();
      c.strokeStyle=C.line2;c.lineWidth=.7;c.beginPath();
      for(let t=1;t<N-1;t++){const k=k0+t*step,u=t/(N-1);c.moveTo(PX[k],PY[k]);c.lineTo(P[0]+(Q[0]-P[0])*u,P[1]+(Q[1]-P[1])*u)}
      c.stroke();
    }

    c.textBaseline='middle';c.textAlign='center';
    /* names and the flag claim their space first; contour numbers go only where nothing else is */
    const taken=[];
    const box=(t,x,y)=>{const tw=c.measureText(t).width;x=clamp(x,tw/2+3,B.w-tw/2-3);y=Math.max(9,y);return[x-tw/2-3,y-8,x+tw/2+3,y+8,x,y]};
    const clash=r=>taken.some(o=>r[0]<o[2]&&r[2]>o[0]&&r[1]<o[3]&&r[3]>o[1]);
    const word=(t,r,col)=>{taken.push(r);c.lineWidth=4;c.strokeStyle=C.bg;c.strokeText(t,r[4],r[5]);c.fillStyle=col;c.fillText(t,r[4],r[5])};
    const lead=(k,up,col)=>{c.strokeStyle=col;c.lineWidth=1;c.beginPath();c.moveTo(PX[k],PY[k]);c.lineTo(PX[k],PY[k]-up);c.stroke()};
    const top=Math.round(V[bestK]);
    if(top&&mode!=='gdd'){
      const x=PX[bestK],y=PY[bestK];lead(bestK,40,C.gold);
      c.fillStyle=C.gold;c.beginPath();c.moveTo(x,y-40);c.lineTo(x+13,y-35.5);c.lineTo(x,y-31);c.closePath();c.fill();
      c.font='600 11'+MONO;const t='best '+sum(bestK,day(),mode).n;word(t,box(t,x,y-49),C.gold);
    }
    c.font='11'+MONO;
    for(const[s,t]of[['knoll','sandy knoll'],['hollow','wet hollow']]){
      const k=Math.round(SPOT[s][1]*(N-1))*N+Math.round(SPOT[s][0]*(N-1));
      let up=38,r=box(t,PX[k],PY[k]-up);
      while(clash(r)&&up<100&&PY[k]-up>24){up+=16;r=box(t,PX[k],PY[k]-up)}
      lead(k,up-8,C.line2);word(t,r,C.fg);
    }
    c.font='600 11'+MONO;
    labs.forEach((list,i)=>{
      const t=String(i*20),n=list.length;
      for(let q=0;q<n;q++){ /* start a third of the way along the line and walk on */
        const l=list[((n/3|0)+q*7)%n],r=box(t,l.x,l.y);
        if(!clash(r)&&!hidden(l.x,l.y,l.k)){word(t,r,C.fg);break}
      }
    });
    const p=pin>=0?pin:kept;
    if(p>=0){
      const x=PX[p],y=PY[p];lead(p,22,C.gold);c.strokeStyle=C.bg;c.lineWidth=5;c.beginPath();c.arc(x,y-27,5,0,7);c.stroke();
      c.strokeStyle=C.gold;c.lineWidth=2;c.stroke();
      c.fillStyle=C.gold;c.fillRect(x-2,y-2,4,4);
    }
  }

  /* ---------- the three inputs, seen from above ---------- */
  function sizeInputs(){
    const C=Site.colors();
    for(const q of inputs){
      const f=Site.fitCanvas(q.cv,2),side=Math.min(f.w,f.h)-2;
      q.side=side;q.x=Math.round((f.w-side)/2);q.y=1;q.dpr=f.dpr;
      q.base.width=q.cv.width;q.base.height=q.cv.height;
      const c=q.base.getContext('2d');c.setTransform(f.dpr,0,0,f.dpr,0,0);
      if(q.mode!=='gdd'){
        const wet=q.mode==='twi',F=wet?TWI:OM,lo=wet?4:1.8,hi=wet?13:5.5,G=20,s=side/G;
        c.strokeStyle=wet?C.cy:C.fg;c.lineWidth=.8;c.beginPath();
        for(let j=0;j<G;j++)for(let i=0;i<G;i++){
          const lv=clamp(Math.floor((F[(2*j+1)*N+2*i+1]-lo)/(hi-lo)*5),0,4),x=q.x+i*s,y=q.y+j*s;
          if(!lv){c.moveTo(x+s*.45,y+s*.5);c.lineTo(x+s*.6,y+s*.5);continue}
          for(let n=0;n<lv;n++){
            const t=(n+.5)/lv;
            if(wet){c.moveTo(x,y+s*t);c.lineTo(x+s,y+s*t)}
            else{const o=s*(2*t-1);c.moveTo(x+Math.max(0,o),y+s+Math.min(0,o));c.lineTo(x+s+Math.min(0,o),y+Math.max(0,o))}
          }
        }
        c.stroke();
      }
      c.strokeStyle=C.line2;c.lineWidth=1;c.strokeRect(q.x+.5,q.y+.5,side-1,side-1);
    }
  }
  function drawInputs(){
    const C=Site.colors(),p=pin>=0?pin:kept,fill=clamp(interp(NOW,pos)/1500,0,1);
    for(const q of inputs){
      const c=q.cv.getContext('2d');
      c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,q.cv.width,q.cv.height);c.drawImage(q.base,0,0);c.setTransform(q.dpr,0,0,q.dpr,0,0);
      if(q.mode==='gdd'){
        const top=q.y+q.side*(1-fill);
        c.strokeStyle=Site.alpha(C.fg,.6);c.lineWidth=.8;c.beginPath();
        for(let y=q.y+q.side-3;y>top;y-=4){c.moveTo(q.x,y);c.lineTo(q.x+q.side,y)}
        c.stroke();
        c.strokeStyle=C.gold;c.lineWidth=1.6;c.beginPath();c.moveTo(q.x,top);c.lineTo(q.x+q.side,top);c.stroke();
      }
      if(p>=0){
        const x=q.x+q.side*(p%N)/(N-1),y=q.y+q.side*((p/N)|0)/(N-1);
        c.beginPath();c.moveTo(x-6,y);c.lineTo(x+6,y);c.moveTo(x,y-6);c.lineTo(x,y+6);
        c.strokeStyle=C.bg;c.lineWidth=4;c.stroke();c.strokeStyle=C.gold;c.lineWidth=1.8;c.stroke();
      }
    }
  }

  /* ---------- words ---------- */
  const put=(el,t)=>{if(el.textContent!==t)el.textContent=t};
  function words(){
    const d=day(),p=pin>=0?pin:kept;
    put(p1,post1(d));put(p2,post2(d));put(dateEl,dayDate(d));put(gddText,GDD[d]+' GDD');
    if(+slider.value!==d)slider.value=d;
    slider.setAttribute('aria-valuetext',dayDate(d));
    if(p>=0){const s=sum(p,d,mode);put(read.firstElementChild,s.a);put(read.lastElementChild,s.b)}
    else{put(read.firstElementChild,'Height is kg N/ha released.');put(read.lastElementChild,'Point at the field to see the sum.')}
  }

  /* ---------- screen readers: the two posts, once, after the day has settled ---------- */
  const say=document.createElement('p');say.className='sr';say.setAttribute('role','status');root.appendChild(say);
  let sayT=0,owed=false,held=false,touched=false; // the opening run stays silent
  ['pointerdown','keydown','input','click'].forEach(t=>root.addEventListener(t,()=>{touched=true},true));
  function announce(){
    if(!touched)return;
    owed=true;clearTimeout(sayT);
    sayT=setTimeout(()=>{if(!owed||held||playing)return;owed=false;say.textContent=post1(day())+'. '+post2(day())},600);
  }
  const letGo=()=>{if(held){held=false;if(owed)announce()}};
  [slider,cvA].forEach(el=>el.addEventListener('pointerdown',()=>{held=true}));
  addEventListener('pointerup',letGo);addEventListener('pointercancel',letGo);addEventListener('blur',letGo);

  /* ---------- one frame: advance, then repaint only what moved ---------- */
  const ease=(v,to,k,eps)=>Math.abs(to-v)<eps||!Site.motion?to:v+(to-v)*k;
  function frame(t){
    raf=0;
    if(!seen||document.hidden||Site.view!=='codex'){last=0;return}
    const dt=last?Math.min(.05,(t-last)/1000):1/60;last=t;
    const wy=yaw,wt=tilt;
    if(playing){
      pos=Math.min(ND-1,pos+dt*(ND-1)/PLAY_S);target=pos;
      if(pos>=ND-1){setPlaying(false);if(auto){auto=false;target=REST}}
    }else pos=ease(pos,target,1-Math.exp(-dt*(Math.abs(target-pos)>40?6:18)),.03);
    const k=1-Math.exp(-dt*16);
    yaw=ease(yaw,yawT,k,.001);tilt=ease(tilt,tiltT,k,.001);
    if(B.cy!==B.cyT){B.cy=ease(B.cy,B.cyT,1-Math.exp(-dt*7),.4);dB=true}
    let moving=false;
    if(morph){
      const to=FIELD[mode],km=1-Math.exp(-dt*9);let left=0;
      for(let q=0;q<NN;q++){U[q]=ease(U[q],to[q],km,1e-5);left+=Math.abs(to[q]-U[q])}
      moving=morph=left>0;dB=true;
    }
    if(pos!==drawn){drawn=pos;dA=dB=dI=true}
    if(yaw!==wy||tilt!==wt)dB=true;
    const d=day();if(d!==shownDay){shownDay=d;words();announce()}
    if(dA){drawA();drawLink();dA=false}
    if(dB){drawB();dB=false}
    if(dI){drawInputs();dI=false}
    if(playing||moving||B.cy!==B.cyT||pos!==target||yaw!==yawT||tilt!==tiltT)kick();else last=0;
  }
  function kick(){if(!raf)raf=requestAnimationFrame(frame)}

  /* ---------- controls ---------- */
  function setPlaying(on){
    if(playing&&!on)announce();
    playing=on&&Site.motion;
    put(playBtn.firstElementChild,playing?'Pause':'Play');
  }
  /* a hand on any control ends the opening run */
  function take(){autoDone=true;auto=false;if(playing){setPlaying(false);target=pos=day()}}
  function setDay(d){take();target=clamp(Math.round(d),0,ND-1);if(!Site.motion)pos=target;kick()}
  function setPin(k,keep){
    if(keep)kept=k;
    if(pin===k&&!keep)return;
    pin=keep?-1:k;words();dB=dI=true;kick();
  }
  function setMode(m){
    take();mode=mode===m?'':m;morph=true;
    inputs.forEach(q=>q.b.setAttribute('aria-pressed',q.mode===mode));
    put(titleB,TITLE[mode]);words();dB=true;kick();
  }
  slider.max=ND-1;
  slider.addEventListener('input',()=>setDay(+slider.value));
  playBtn.addEventListener('click',()=>{
    autoDone=true;auto=false;
    if(playing){setPlaying(false);target=pos=day();words()}
    else{if(day()>=ND-1)pos=0;target=pos;setPlaying(true)}
    kick();
  });

  const atX=clientX=>(clientX-cvA.getBoundingClientRect().left-A.x0)/(A.x1-A.x0)*(ND-1);
  function overSeason(i){if(i!==hoverS){hoverS=i;dA=true;kick()}}
  Site.drag(cvA,{
    onDown(x,y,e){if(e.pointerType==='mouse')setDay(atX(e.clientX))},
    onDrag(dx,dy,e){setDay(atX(e.clientX))},
    onTap(x,y,e){setDay(atX(e.clientX))},
    onHover(x,y){
      const d=clamp(Math.round((x-A.x0)/(A.x1-A.x0)*(ND-1)),0,ND-1);
      let best=-1,bd=7;PAST.forEach((p,i)=>{const gap=Math.abs(ay(p[d])-y);if(gap<bd){bd=gap;best=i}});
      overSeason(best);
    },
    onLeave(){overSeason(-1)}
  });

  function pick(x,y){
    let best=-1,score=1e9;
    for(let k=0;k<NN;k++){const dx=PX[k]-x,dy=PY[k]-y,d=dx*dx+dy*dy;if(d>500)continue;const s=d-PZ[k]*90;if(s<score){score=s;best=k}}
    return best;
  }
  const turn=(a,b)=>{yawT+=a;tiltT=clamp(tiltT+b,.4,1.15);kick()};
  Site.drag(cvB,{
    onDrag(dx,dy){take();turn(dx*.008,dy*.005)},
    onHover(x,y){setPin(pick(x,y),false)},
    onTap(x,y){take();setPin(pick(x,y),true)},
    onLeave(){setPin(-1,false)}
  });
  cvB.addEventListener('keydown',e=>{
    const m={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.08],ArrowDown:[0,.08]}[e.key];if(!m)return;
    e.preventDefault();take();turn(m[0],m[1]);
  });

  for(const q of inputs){
    const at=e=>{
      const r=q.cv.getBoundingClientRect(),u=(e.clientX-r.left-q.x)/q.side,v=(e.clientY-r.top-q.y)/q.side;
      return u<0||u>1||v<0||v>1?-1:Math.round(v*(N-1))*N+Math.round(u*(N-1));
    };
    q.b.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')setPin(at(e),false)});
    q.b.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')setPin(-1,false)});
    q.b.addEventListener('click',e=>{const k=e.detail?at(e):-1;if(k>=0)setPin(k,true);setMode(q.mode)});
  }

  /* ---------- size, visibility, motion ---------- */
  function rebuild(){
    if(Site.view!=='codex'||!cvA.clientWidth)return;
    baseA();sizeB();B.cy=0;sizeInputs();measureLink();
    words();shownDay=day();drawA();drawLink();drawB();drawInputs();dA=dB=dI=false;kick();
  }
  const still=()=>{
    setPlaying(false);auto=false;autoDone=true;pos=target=REST;yaw=yawT;tilt=tiltT;U.set(FIELD[mode]);morph=false;B.cy=0;
    words();shownDay=day();drawA();drawLink();drawB();drawInputs();
  };
  playBtn.disabled=!Site.motion;
  rebuild();
  new IntersectionObserver(es=>{seen=es[es.length-1].isIntersecting;if(seen){last=0;kick()}}).observe(root);
  new IntersectionObserver((es,io)=>{
    if(!es.some(e=>e.isIntersecting&&e.intersectionRatio>=.55))return;
    io.disconnect();
    if(!autoDone&&Site.motion){autoDone=true;auto=true;seen=true;setPlaying(true);kick()}
  },{threshold:.6}).observe(cvA);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){last=0;kick()}});
  Site.onResize(rebuild);
  Site.on('motion',on=>{playBtn.disabled=!on;if(!on)still()});
  Site.on('view',v=>{if(v==='codex')rebuild()});
  if(document.fonts)document.fonts.ready.then(rebuild);
}

/* ================= II. reconciliation ================= */
function ledger(){
  const box=$('sy-c3'),replay=$('sy-replay'),skip=$('sy-skip');
  /* sheet row, then for a mismatch: wrong side, wrong column, wrong value, note */
  const ROWS=[
    ['ES-0408','0-15','06-02'],
    ['ES-0409','15-30','06-02'],
    ['ES-0410','15-30','06-02','b',1,'0-15','ES-0410 depth: core tag photo = 15-30'],
    ['ES-0411','0-15','06-03'],
    ['ES-0412','15-30','06-03','a',2,'06-30','ES-0412 date: truck log = 06-03'],
    ['ES-0413','30-45','06-03'],
    ['ES-0414','0-15','06-03','b',0,'ES-0141','ES-0414 id: digits swapped; re-keyed'],
    ['ES-0415','15-30','06-04']
  ];
  const list=box.querySelector('ol'),notes=box.querySelector('ul'),stamp=box.querySelector('.sy-stamp');
  const steps=[]; /* [row, state, ms before it] */
  const rows=ROWS.map((r,i)=>{
    const li=make('li'),row={li,side:r[3],col:r[4],bad:r[5],val:r.slice(0,3)};
    ['a','b'].forEach(s=>{const half=make('span',s);row[s]=row.val.map((v,c)=>half.appendChild(make('b','',s===row.side&&c===row.col?row.bad:v)));li.appendChild(half)});
    list.appendChild(li);
    if(row.side){row.note=notes.appendChild(make('li','',r[6]));row[row.side][row.col].className='wrong';steps.push([i,'bad',350],[i,'ok',1500])}
    else steps.push([i,'ok',320]);
    return row;
  });
  /* method hash: FNV-1a (32 bit) over the blueprint steps of this build, one step per line */
  let hash=0x811c9dc5;
  const txt=Array.from(box.closest('article').querySelectorAll('.blueprint li'),e=>e.textContent.replace(/\s+/g,' ').trim()).join('\n');
  for(let i=0;i<txt.length;i++)hash=Math.imul(hash^(txt.charCodeAt(i)&255),0x01000193)>>>0;
  stamp.querySelector('span').textContent='method '+hash.toString(16).padStart(8,'0')+' \u00b7 FNV-1a of the 4 steps';

  let at=0,timer=0;
  function show(n){
    at=n;
    const state=rows.map(()=>'');
    steps.slice(0,n).forEach(s=>state[s[0]]=s[1]);
    rows.forEach((r,i)=>{
      r.li.className=state[i]+(r.side?' off-'+r.side:'');
      if(!r.side)return;
      r[r.side][r.col].textContent=state[i]==='ok'?r.val[r.col]:r.bad;
      r.note.classList.toggle('on',state[i]==='ok');
    });
    stamp.classList.toggle('on',n>steps.length);
    skip.disabled=n>steps.length;replay.disabled=!Site.motion;
  }
  function run(){
    clearTimeout(timer);
    if(at>steps.length)return;
    timer=setTimeout(()=>{show(at+1);run()},at<steps.length?steps[at][2]:600);
  }
  const finish=()=>{clearTimeout(timer);show(steps.length+1)};
  replay.addEventListener('click',()=>{show(0);run()});
  skip.addEventListener('click',finish);
  Site.on('motion',on=>{if(!on)finish();else replay.disabled=false});
  show(Site.motion?0:steps.length+1);
  if(Site.motion){
    const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();run()}},{threshold:.9,rootMargin:'0px 0px -12% 0px'});
    io.observe(list);
  }
}

const near=new IntersectionObserver(es=>{
  if(!es.some(e=>e.isIntersecting))return;
  near.disconnect();board();ledger();
},{rootMargin:'100% 0px'});
near.observe(sec);
})();

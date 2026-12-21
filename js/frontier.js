/* frontier.js: "Not yet surveyed", a printed survey map. Built when it is one screen away; after that
   only the reticle's own square repaints. No coordinates are shown. */
(function(){
'use strict';
const cv=document.getElementById('frontier-map');
if(!cv||!window.Site||!window.GEO)return;
const LAT0=44.0,LON0=-80.0,B={latMin:42.0,latMax:45.6,lonMin:-82.95,lonMax:-77.85}; 
const MONO='"IBM Plex Mono",ui-monospace,Menlo,monospace',SERIF='"Cormorant Garamond",Georgia,serif';
const TAU=Math.PI*2,A=Site.alpha,clamp=Site.clamp;

/* ---------- projected, screen independent ---------- */
const P=(lat,lon)=>GEO.proj(lat,lon,LAT0,LON0);
const c0=P(B.latMax,B.lonMin),c1=P(B.latMin,B.lonMax);
const X0=c0[0],X1=c1[0],Y0=c0[1],Y1=c1[1];
const WP=GEO.water.map(w=>({w,pts:w.pts.map(p=>P(p[0],p[1]))}));

function pip(poly,x,y){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];
  if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c}
function convexHull(pts){
  pts=pts.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const lo=[];for(const p of pts){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}
  const up=[];for(let i=pts.length-1;i>=0;i--){const p=pts[i];while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p)}
  up.pop();lo.pop();return lo.concat(up);
}
/* surveyed region: stations inflated, convex hull, resampled, hand-wobbled, Chaikin-smoothed */
const HULL=(function(){
  const R=0.3,pts=[];
  GEO.stations.forEach(st=>{const c=P(st.lat,st.lon);for(let i=0;i<32;i++){const a=i/32*TAU;pts.push([c[0]+Math.cos(a)*R,c[1]+Math.sin(a)*R])}});
  const h=convexHull(pts),n=h.length,seg=[];let per=0;
  for(let i=0;i<n;i++){const a=h[i],b=h[(i+1)%n],d=Math.hypot(b[0]-a[0],b[1]-a[1]);seg.push(d);per+=d}
  const N=120,out=[];let i=0,acc=0;
  for(let k=0;k<N;k++){const t=k/N*per;while(i<n-1&&acc+seg[i]<t){acc+=seg[i];i++}
    const f=seg[i]?(t-acc)/seg[i]:0,a=h[i],b=h[(i+1)%n];out.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f])}
  let cx=0,cy=0;out.forEach(p=>{cx+=p[0];cy+=p[1]});cx/=N;cy/=N;
  const w=out.map((p,k)=>{const th=k/N*TAU,dx=p[0]-cx,dy=p[1]-cy,l=Math.hypot(dx,dy)||1;
    const o=.035*Math.sin(5*th+1)+.025*Math.sin(8*th+2)+.015*Math.sin(13*th);return[p[0]+dx/l*o,p[1]+dy/l*o]});
  const sm=[];for(let k=0;k<N;k++){const a=w[k],b=w[(k+1)%N];
    sm.push([.75*a[0]+.25*b[0],.75*a[1]+.25*b[1]],[.25*a[0]+.75*b[0],.25*a[1]+.75*b[1]])}
  return sm;
})();
const HB=HULL.reduce((m,p)=>({x0:Math.min(m.x0,p[0]),x1:Math.max(m.x1,p[0]),y0:Math.min(m.y0,p[1]),y1:Math.max(m.y1,p[1])}),{x0:9,x1:-9,y0:9,y1:-9});

const LBL={'Lake Simcoe':[44.3,-79.0]}; // nudged east, clear of the Blue Mountain label
const STN=GEO.stations.map(st=>P(st.lat,st.lon));
const SC=GEO.stations.find(s=>s.id==='chatham'),SP=GEO.stations.find(s=>s.id==='paisley');
const RANGE=GEO.distBearing(SC.lat,SC.lon,SP.lat,SP.lon);
/* surveyed land area, grid-sampled, water excluded */
function area(){
  const st=.02;let n=0;
  for(let y=HB.y0;y<HB.y1;y+=st)for(let x=HB.x0;x<HB.x1;x+=st){const cx=x+st/2,cy=y+st/2;
    if(pip(HULL,cx,cy)&&!WP.some(w=>pip(w.pts,cx,cy)))n++}
  return n*st*st*111.19*111.19;
}
const fmtKm=n=>Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,',');
/* triangulation network: Delaunay triangles of the stations (n is tiny, brute force) */
const NET=(function(){
  const e=new Map(),n=STN.length;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)for(let k=j+1;k<n;k++){
    const a=STN[i],b=STN[j],c=STN[k],d=2*(a[0]*(b[1]-c[1])+b[0]*(c[1]-a[1])+c[0]*(a[1]-b[1]));
    if(Math.abs(d)<1e-9)continue;
    const a2=a[0]*a[0]+a[1]*a[1],b2=b[0]*b[0]+b[1]*b[1],c2=c[0]*c[0]+c[1]*c[1];
    const ux=(a2*(b[1]-c[1])+b2*(c[1]-a[1])+c2*(a[1]-b[1]))/d,uy=(a2*(c[0]-b[0])+b2*(a[0]-c[0])+c2*(b[0]-a[0]))/d,r=Math.hypot(a[0]-ux,a[1]-uy);
    let ok=true;for(let m=0;m<n;m++){if(m===i||m===j||m===k)continue;if(Math.hypot(STN[m][0]-ux,STN[m][1]-uy)<r-1e-9){ok=false;break}}
    if(ok)[[i,j],[j,k],[i,k]].forEach(q=>e.set(q.join('-'),q));
  }
  return [...e.values()];
})();

/* closed traverse round the stations: a small synthetic error on every leg (scaled to 1:25 000),
   the misclosure computed from departures and latitudes, then shared out by the Bowditch rule */
const TRAV=(function(){
  const K=111.19,ring=convexHull(STN),n=ring.length,rr=Site.rng(2718);
  const legs=ring.map((a,i)=>{const b=ring[(i+1)%n],dx=(b[0]-a[0])*K,dy=(b[1]-a[1])*K;return{d:Math.hypot(dx,dy),az:Math.atan2(dx,-dy),ed:(rr()-.5)*2,ea:(rr()-.5)*2}});
  const obs=k=>legs.map(l=>({d:l.d*(1+k*l.ed*1e-4),az:l.az+k*l.ea*2e-5})),sum=a=>a.reduce((t,v)=>t+v,0);
  const close=o=>[sum(o.map(l=>l.d*Math.sin(l.az))),sum(o.map(l=>l.d*Math.cos(l.az)))];
  const o=obs(sum(legs.map(l=>l.d))/25000/(Math.hypot(...close(obs(1)))||1)),mc=close(o),mis=Math.hypot(...mc),per=sum(o.map(l=>l.d));
  const fix=o.map(l=>[-mc[0]*l.d/per,-mc[1]*l.d/per]),res=Math.hypot(mc[0]+sum(fix.map(v=>v[0])),mc[1]+sum(fix.map(v=>v[1])));
  return{ring,line1:'Traverse closed \u00b7 '+n+' legs \u00b7 '+per.toFixed(1)+' km \u00b7 misclosure '+(mis*1000).toFixed(1)+' m \u00b7 1:'+String(Math.round(per/mis/100)*100).replace(/\B(?=(\d{3})+$)/g,'\u202f'),
    line2:'Bowditch adjusted \u00b7 largest leg correction '+(Math.max(...fix.map(v=>Math.hypot(...v)))*1000).toFixed(1)+' m \u00b7 residual '+(res*1000).toFixed(3)+' m \u00b7 synthetic error'};
})();
const travEl=document.getElementById('frontier-trav'),TRAV_DUR=4.2;
let travT0=-1,travDone=false;

/* ---------- layout + state ---------- */
const L={},off=document.createElement('canvas');
let built=false,ptr=null,ptrRot=.4,shown=null,raf=0,holdT=0,AREA=0,drawn=0,lastT=0;
const toS=(x,y)=>[L.ox+(x-X0)*L.s,L.oy+(y-Y0)*L.s];
const ll=(lat,lon)=>toS(...P(lat,lon));
const now=()=>performance.now()/1000;

function layout(f){
  L.w=f.w;L.h=f.h;L.dpr=f.dpr;L.phone=f.w<520;
  const m=L.phone?22:44,padT=L.phone?0:26,padB=L.phone?94:26; // phone: the FIELD RANGE plate sits below the map
  L.b=L.phone?5:8;
  const bw=X1-X0,bh=Y1-Y0,aw=L.w-2*m,ah=L.h-2*m-padT-padB+(L.phone?m:0);
  L.s=Math.max(10,Math.min(aw/bw,ah/bh));L.mw=bw*L.s;L.mh=bh*L.s;
  L.ox=(L.w-L.mw)/2;L.oy=m+padT+(L.phone?0:(ah-L.mh)/2);
}
/* phones: size the canvas to its contents, so nothing floats apart under the map */
function fit(){
  const w=cv.clientWidth,h=w&&w<520?Math.round((w-44)*(Y1-Y0)/(X1-X0))+22+94:0;
  cv.style.height=h?h+'px':'';
}

/* ---------- printed ground: engraved relief on surveyed land, wave cuts on the lakes ---------- */
const PR=Site.ink?Site.ink(2):null,RELIEF=Site.noise2(23);
function printGround(hull,water){
  PR.size(L.w,L.h);const W=PR.W,H=PR.H,g=PR.g,k=1/PR.px;
  g.setTransform(1,0,0,1,0,0);g.fillStyle='#000';g.fillRect(0,0,W,H);g.setTransform(k,0,0,k,0,0);
  g.fillStyle='#f00';poly(g,hull,true);g.fill();
  g.fillStyle='#00f';water.forEach(w=>{poly(g,w.pts,true);g.fill()});
  const m=g.getImageData(0,0,W,H).data,tone=new Float32Array(W*H);
  const height=(x,y)=>.72*RELIEF(x*2.6,y*2.6)+.28*RELIEF(x*7+5,y*7+9);
  const x0=L.ox/PR.px,x1=(L.ox+L.mw)/PR.px,y0=L.oy/PR.px,y1=(L.oy+L.mh)/PR.px;
  for(let y=Math.ceil(y0);y<y1;y++)for(let x=Math.ceil(x0);x<x1;x++){
    const n=y*W+x,j=n<<2;
    const gx=(x*PR.px-L.ox)/L.s+X0,gy=(y*PR.px-L.oy)/L.s+Y0;
    if(m[j+2]>127){ /* lake: black, with short swells */
      /* rows of broken wave cuts, each a short run with its own rise and fall */
      const row=Math.floor(y/9),u=x+row*17,seg=Math.floor(u/16),v=u-seg*16;
      if(v<11&&RELIEF(seg*1.7+31,row*2.3)>.56&&((y%9+9)%9)===4+Math.round(Math.sin(v*.9)))tone[n]=1;
    }else if(m[j]>127){ /* land: cuts that bend with the ground, fat where the north-west light lands */
      const h=height(gx,gy),shade=clamp(.62+(h-height(gx-.07,gy-.07))*4.2,.1,1);
      const f=(y*.2+x*.08+h*7)%1;
      tone[n]=f<shade?1:0;
    }
  }
  PR.print(tone,null,true);
}

/* ---------- drawing helpers ---------- */
function poly(g,pts,close){g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));if(close)g.closePath()}
function smoothPath(g,pts){
  g.beginPath();g.moveTo(pts[0][0],pts[0][1]);
  for(let i=1;i<pts.length-1;i++){const a=pts[i],b=pts[i+1];g.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2)}
  const z=pts[pts.length-1];g.lineTo(z[0],z[1]);
}
function walk(Pt,step,cb,closed){
  const n=Pt.length,m=closed?n:n-1;let carry=step*.5,idx=0;
  for(let i=0;i<m;i++){const a=Pt[i],b=Pt[(i+1)%n],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);if(!len)continue;
    const tx=dx/len,ty=dy/len;let d=carry;while(d<=len){cb(a[0]+tx*d,a[1]+ty*d,tx,ty,idx++);d+=step}carry=d-len}
}
/* text on solid cut ground; ls letter-spaces it */
function spacedW(g,s,font,ls){g.font=font;let t=0;for(const ch of s)t+=g.measureText(ch).width+ls;return t-ls}
function txt(g,s,x,y,font,color,align,ground,ls){
  const w=ls?spacedW(g,s,font,ls):(g.font=font,g.measureText(s).width);
  let cx=align==='center'?x-w/2:align==='right'?x-w:x;
  g.textAlign='left';g.textBaseline='middle';
  if(ground){const h=Math.max(14,parseFloat(font.match(/([\d.]+)px/)[1])+4);g.fillStyle=ground;g.fillRect(cx-3,y-h/2,w+6,h)}
  g.fillStyle=color;
  if(!ls)g.fillText(s,cx,y);else for(const ch of s){g.fillText(ch,cx,y);cx+=g.measureText(ch).width+ls}
}
/* compass rose from lines; half of each cardinal point is inked when `ink` */
function rose(g,cx,cy,R,col,ink){
  g.strokeStyle=col;g.fillStyle=col;g.lineWidth=ink?.9:.8;g.setLineDash([]);
  g.beginPath();g.arc(cx,cy,R*.5,0,TAU);g.stroke();
  if(ink){g.beginPath();g.arc(cx,cy,R*.72,0,TAU);g.stroke()}
  for(let k=0;k<8;k++){
    const card=k%2===0,a=k*Math.PI/4-Math.PI/2,len=card?R:R*.58,sh=R*.2,ax=Math.cos(a),ay=Math.sin(a);
    const tx=cx+ax*len,ty=cy+ay*len,s1=[cx+Math.cos(a+Math.PI/4)*sh,cy+Math.sin(a+Math.PI/4)*sh],s2=[cx+Math.cos(a-Math.PI/4)*sh,cy+Math.sin(a-Math.PI/4)*sh];
    g.beginPath();g.moveTo(tx,ty);g.lineTo(s1[0],s1[1]);g.lineTo(cx,cy);g.lineTo(s2[0],s2[1]);g.closePath();g.stroke();
    if(ink){g.beginPath();g.moveTo(tx,ty);g.lineTo(s1[0],s1[1]);g.lineTo(cx,cy);g.closePath();g.fill()}
    g.beginPath();g.moveTo(cx,cy);g.lineTo(tx,ty);g.stroke();
  }
}

/* ---------- static plate ---------- */
function build(){
  fit();
  const f=Site.fitCanvas(cv,1.5);
  if(f.w<80||f.h<80)return;
  layout(f);
  const C=Site.colors();
  off.width=cv.width;off.height=cv.height;
  const g=off.getContext('2d');g.setTransform(L.dpr,0,0,L.dpr,0,0);
  const {ox,oy,mw,mh,s,b}=L;
  g.fillStyle=C.bg;g.fillRect(0,0,L.w,L.h);
  const sp=pts=>pts.map(p=>toS(p[0],p[1]));
  const hull=sp(HULL),water=WP.map(w=>({w:w.w,pts:sp(w.pts)}));
  const OB=[],rect=(x,y,w,h)=>OB.push({x0:x,y0:y,x1:x+w,y1:y+h});
  const cw=L.phone?mw:250,ch=L.phone?72:86,cx0=L.phone?ox:ox+14,cy0=L.phone?oy+mh+b+12:oy+14;
  if(!L.phone)rect(cx0-2,cy0-2,cw+4,ch+4);

  g.save();g.beginPath();g.rect(ox,oy,mw,mh);g.clip();

  /* UNSURVEYED: bare paper, only the coastline as a faint dotted line */
  g.save();g.lineCap='round';g.setLineDash([1,4.5]);g.strokeStyle=A(C.mute,.8);g.lineWidth=1.2;
  water.forEach(w=>{poly(g,w.pts,true);g.stroke()});g.restore();

  /* the print: lit relief on surveyed ground, dark lakes */
  if(PR){printGround(hull,water);PR.blit(g,0,0)}
  AREA=AREA||area();
  /* every line across the lit ground is cut in black first, then inked */
  const lines=[]; // screen points of linework, so labels can keep off it
  const mark=(pts,closed)=>walk(pts,7,(x,y)=>lines.push([x,y]),closed);

  /* SURVEYED ground */
  g.save();poly(g,hull,true);g.clip();
  g.setLineDash([]);g.lineJoin='round';
  water.forEach(w=>{g.strokeStyle=C.bg;g.lineWidth=4;poly(g,w.pts,true);g.stroke();g.strokeStyle=C.fg;g.lineWidth=1.3;g.stroke();mark(w.pts,true)});
  // rivers
  GEO.lines.filter(l=>l.kind==='river').forEach(l=>{
    const pts=sp(l.pts.map(p=>P(p[0],p[1])));mark(pts);
    smoothPath(g,pts);g.lineCap='round';g.strokeStyle=C.bg;g.lineWidth=4.5;g.stroke();g.strokeStyle=C.cy;g.lineWidth=1.5;g.stroke()});
  // escarpment hachures
  GEO.lines.filter(l=>l.kind==='escarpment').forEach(l=>{
    const pts=sp(l.pts.map(p=>P(p[0],p[1])));
    mark(pts);
    g.strokeStyle=C.bg;g.lineWidth=2.6;smoothPath(g,pts);g.stroke();
    g.lineWidth=2;g.beginPath();
    walk(pts,4.5,(x,y,tx,ty,i)=>{const len=i%2?5:9;g.moveTo(x,y);g.lineTo(x-ty*len,y+tx*len)});g.stroke();
  });
  // triangulation network between stations (engraved, ends stop short of the markers)
  const SPT=GEO.stations.map(st=>ll(st.lat,st.lon));
  g.lineCap='butt';g.beginPath();
  NET.forEach(e=>{
    const A1=GEO.stations[e[0]],B1=GEO.stations[e[1]];
    if((A1===SC&&B1===SP)||(A1===SP&&B1===SC))return;
    const a=SPT[e[0]],b=SPT[e[1]],dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);if(d<30)return;const ux=dx/d,uy=dy/d;
    mark([a,b]);g.moveTo(a[0]+ux*10,a[1]+uy*10);g.lineTo(b[0]-ux*10,b[1]-uy*10);
    const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2;g.moveTo(mx-uy*2.5,my+ux*2.5);g.lineTo(mx+uy*2.5,my-ux*2.5)});
  g.strokeStyle=C.bg;g.lineWidth=3.6;g.stroke();g.strokeStyle=C.fg;g.lineWidth=1;g.stroke();
  // baseline Chatham to Paisley: double rule with a tick every 25 km
  if(SC&&SP){
    const a=ll(SC.lat,SC.lon),b=ll(SP.lat,SP.lon),dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy),ux=dx/d,uy=dy/d,nx=-uy,ny=ux;
    mark([a,b]);
    g.beginPath();
    [-1.3,1.3].forEach(o=>{g.moveTo(a[0]+ux*10+nx*o,a[1]+uy*10+ny*o);g.lineTo(b[0]-ux*10+nx*o,b[1]-uy*10+ny*o)});
    const tk=25*s/111.19*(RANGE.km?d/(RANGE.km*s/111.19):1);
    for(let t=tk;t<d-14;t+=tk){const x=a[0]+ux*t,y=a[1]+uy*t;g.moveTo(x-nx*5,y-ny*5);g.lineTo(x+nx*5,y+ny*5)}
    g.strokeStyle=C.bg;g.lineWidth=5.5;g.stroke();g.strokeStyle=C.fg;g.lineWidth=.9;g.stroke();
    let ang=Math.atan2(dy,dx);if(Math.abs(ang)>Math.PI/2)ang+=Math.PI;
    g.save();g.translate((a[0]+b[0])/2,(a[1]+b[1])/2);g.rotate(ang);
    txt(g,'BASELINE · '+RANGE.km.toFixed(0)+' KM',0,-13,'500 '+(L.phone?9:10)+'px '+MONO,C.fg,'center',C.bg);g.restore();
    for(let k=-56;k<=56;k+=14){const x=(a[0]+b[0])/2+Math.cos(ang)*k+Math.sin(ang)*13,y=(a[1]+b[1])/2+Math.sin(ang)*k-Math.cos(ang)*13;rect(x-8,y-8,16,16)}
  }
  // water names that fall on the surveyed ground
  const wf='italic 400 '+(L.phone?14:16)+'px '+SERIF;
  water.forEach(w=>{const wl=LBL[w.w.name]||w.w.label,lp=P(wl[0],wl[1]);g.font=wf;const ww=g.measureText(w.w.name).width,q=toS(lp[0],lp[1]);
    if(pip(HULL,lp[0],lp[1])){txt(g,w.w.name,q[0],q[1],wf,A(C.cy,.95),'center',C.bg)}
    rect(q[0]-ww/2-2,q[1]-9,ww+4,18)});
  g.restore(); // hull clip

  /* the survey edge: big dotted boundary + outward tick marks */
  g.save();g.lineCap='round';g.lineJoin='round';g.setLineDash([1.5,5]);g.strokeStyle=A(C.fg,.9);g.lineWidth=1.6;poly(g,hull,true);g.stroke();g.restore();
  g.save();g.strokeStyle=A(C.fg,.8);g.fillStyle=A(C.fg,.8);g.lineWidth=.8;g.beginPath();
  const dots=[];
  walk(hull,17,(x,y,tx,ty)=>{let nx=ty,ny=-tx;if(pip(hull,x+nx*3,y+ny*3)){nx=-nx;ny=-ny}
    g.moveTo(x,y);g.lineTo(x+nx*7,y+ny*7);dots.push([x+nx*9.5,y+ny*9.5])},true);
  g.stroke();dots.forEach(d=>{g.beginPath();g.arc(d[0],d[1],1,0,TAU);g.fill()});g.restore();

  /* stations: survey triangles, labels placed greedily so none collide; minor labels drop on phones */
  SPT.forEach(q=>rect(q[0]-10,q[1]-10,20,20));
  const PRI=['chatham','paisley','bluemtn','kitchener','guelph','wallenstein'];
  const MIN=['kitchener','guelph','wallenstein'],placed=[];
  const hit=(r)=>{let t=0;for(const o of OB.concat(placed)){const w=Math.min(r.x1,o.x1)-Math.max(r.x0,o.x0),h=Math.min(r.y1,o.y1)-Math.max(r.y0,o.y0);if(w>0&&h>0)t+=w*h}
    if(!L.phone&&r.x0<cx0+cw+4&&r.y0<cy0+ch+4)t+=1e5;
    for(const q of lines)if(q[0]>r.x0-2&&q[0]<r.x1+2&&q[1]>r.y0-1&&q[1]<r.y1+1)t+=14;
    if(r.x0<ox+6||r.x1>ox+mw-6||r.y0<oy+6||r.y1>oy+mh-6)t+=1e5;return t};
  const nf='500 11px '+MONO,pf='400 11px '+MONO;
  GEO.stations.map((st,i)=>({st,q:SPT[i]})).sort((a,b)=>PRI.indexOf(a.st.id)-PRI.indexOf(b.st.id)).forEach(o=>{
    const st=o.st,x=o.q[0],y=o.q[1],col=C.fg;
    // marker: engraved triangle with centre dot
    const r=5.5;
    g.strokeStyle=col;g.fillStyle=C.bg;g.lineWidth=1.2;g.setLineDash([]);
    g.beginPath();g.moveTo(x,y-r);g.lineTo(x+r*.95,y+r*.62);g.lineTo(x-r*.95,y+r*.62);g.closePath();g.fill();g.stroke();
    g.fillStyle=col;g.beginPath();g.arc(x,y,1.2,0,TAU);g.fill();
    if(L.phone&&(MIN.includes(st.id)||st.minor))return;
    const nm=st.name.toUpperCase(),wN=spacedW(g,nm,nf,1.2);
    const tries=[true,false];let best=null;
    for(const note of tries){
      if(note&&(L.phone||L.mw<560))continue;
      g.font=pf;const w=Math.max(wN,note?g.measureText(st.note).width:0),h=note?26:13;
      const C8=[['R',x+13,y-h/2],['L',x-13-w,y-h/2],['T',x-w/2,y-10-h],['B',x-w/2,y+10],['TR',x+9,y-9-h],['BR',x+9,y+9],['TL',x-9-w,y-9-h],['BL',x-9-w,y+9]];
      for(const c of C8){const rc={x0:c[1],y0:c[2],x1:c[1]+w,y1:c[2]+h},sc=hit(rc)+(c[0].length>1?.5:0)+(note||L.phone?0:90);
        if(!best||sc<best.sc)best={sc,rc,a:c[0],note,w,h};
        if(sc<.6&&note)break}
      if(best&&best.sc<.6)break;
    }
const b=best,al=b.a[0]==='L'||b.a==='TL'||b.a==='BL'?'right':(b.a==='T'||b.a==='B')?'center':'left';
    const ax=al==='right'?b.rc.x1:al==='center'?(b.rc.x0+b.rc.x1)/2:b.rc.x0;
    txt(g,nm,ax,b.rc.y0+6,nf,col,al,C.bg,1.2);
    if(b.note)txt(g,st.note,ax,b.rc.y0+20,pf,C.fg,al,C.bg);
    placed.push(b.rc);
  });
  /* towns: same rule, after the stations */
  if(!L.phone)GEO.cities.forEach(c=>{const p=P(c.lat,c.lon);if(!pip(HULL,p[0],p[1]))return;const q=toS(p[0],p[1]),x=q[0],y=q[1];
    const cf='400 11px '+MONO,nm=c.name.toUpperCase();g.font=cf;const w=g.measureText(nm).width+6,h=14;
    let best=null;
    for(const [tx,ty] of [[x+6,y-7],[x-6-w,y-7],[x-w/2,y-21],[x-w/2,y+7],[x+8,y-22],[x+8,y+8],[x-8-w,y-22],[x-8-w,y+8]]){
      const rc={x0:tx,y0:ty,x1:tx+w,y1:ty+h},sc=hit(rc);if(!best||sc<best.sc)best={sc,rc}}
    g.fillStyle=C.bg;g.beginPath();g.arc(x,y,3.4,0,TAU);g.fill();g.fillStyle=C.fg;g.beginPath();g.arc(x,y,2,0,TAU);g.fill();
    txt(g,nm,best.rc.x0+3,best.rc.y0+7,cf,C.fg,'left',C.bg);placed.push(best.rc)});

  /* unsurveyed annotations */
  // lake names that lie out on the unsurveyed side
  {const wf='italic 400 '+(L.phone?13:16)+'px '+SERIF;
  water.forEach(w=>{const wl=LBL[w.w.name]||w.w.label,lp=P(wl[0],wl[1]);if(pip(HULL,lp[0],lp[1]))return;
    g.font=wf;const ww=g.measureText(w.w.name).width,q=toS(lp[0],lp[1]);
    txt(g,w.w.name,clamp(q[0],ox+ww/2+8,ox+mw-ww/2-8),clamp(q[1],oy+14,oy+mh-14),wf,A(C.cy,.8),'center',C.bg)})}


  const lab=ll(44.93,-78.55);
  let size=clamp(Math.floor(Math.min(mw*.62,mw*2*Math.min(.3,(lab[0]-ox)/mw))/(16*.92)),11,20);
  const bigFont='500 '+size+'px '+MONO,ls=size*.32,tw=spacedW(g,'NOT YET SURVEYED',bigFont,ls);
  const lx=clamp(lab[0],ox+tw/2+8,ox+mw-tw/2-8),ly=lab[1];
  txt(g,'NOT YET SURVEYED',lx,ly,bigFont,C.fg,'center',C.bg,ls);
  g.strokeStyle=A(C.fg,.6);g.lineWidth=.8;g.beginPath();g.moveTo(lx-tw/2,ly+size*.8);g.lineTo(lx+tw/2,ly+size*.8);g.moveTo(lx-tw/2,ly+size*.8+3);g.lineTo(lx+tw/2,ly+size*.8+3);g.stroke();
  const q=ll(43.05,-79.2);L.rest={x:q[0],y:q[1]}; // the reticle waits out on blank paper
  const ifont='italic 400 '+(L.phone?14:17)+'px '+SERIF;
  const a1=ll(45.46,-79.45),a2=ll(42.62,-78.7);
  g.font=ifont;
  const w1=g.measureText('terra incognita').width,w2=g.measureText('here be work').width;
  txt(g,'terra incognita',clamp(a1[0],ox+w1/2+8,ox+mw-w1/2-8),a1[1],ifont,C.mute,'center',C.bg);
  if(!L.phone)txt(g,'here be work',clamp(a2[0],ox+w2/2+8,ox+mw-w2/2-8),a2[1],ifont,C.mute,'center',C.bg);

  /* big compass rose + scale bar */
  const R=L.phone?20:30;
  const rcx=L.phone?ox+mw-R-14:ox+mw-R-20,rcy=L.phone?oy+mh-R-16:oy+R+36;
  rose(g,rcx,rcy,R,C.fg,true);
  g.fillStyle=C.fg;g.beginPath();g.moveTo(rcx,rcy-R-13);g.lineTo(rcx-3.5,rcy-R-4);g.lineTo(rcx+3.5,rcy-R-4);g.closePath();g.fill();
  txt(g,'N',rcx,rcy-R-21,'600 11px '+MONO,C.fg,'center',C.bg);
  const kmPx=s/111.19,steps=[10,20,25,50,100,200],maxPx=mw*.42;
  let km=steps[0];steps.forEach(k=>{if(k*kmPx<=maxPx)km=k});
  const sbw=km*kmPx,sbx=L.phone?ox+12:ox+mw-36-sbw,sby=L.phone?oy+22:oy+mh-24;
  g.strokeStyle=C.fg;g.fillStyle=C.fg;g.lineWidth=.9;
  for(let i=0;i<4;i++){const x=sbx+sbw/4*i;if(i%2===0)g.fillRect(x,sby-3,sbw/4,3);g.strokeRect(x,sby-3,sbw/4,3)}
  g.beginPath();for(let i=0;i<=4;i++){const x=sbx+sbw/4*i;g.moveTo(x,sby-3);g.lineTo(x,sby-8)}g.stroke();
  txt(g,'0',sbx,sby+8,'400 10px '+MONO,C.fg,'center',C.bg);
  txt(g,String(km/2),sbx+sbw/2,sby+8,'400 10px '+MONO,C.fg,'center',C.bg);
  txt(g,km+' KM',sbx+sbw,sby+8,'400 10px '+MONO,C.fg,'center',C.bg);
  g.restore(); // map clip

  /* FIELD RANGE cartouche */
  {const fs=L.phone?9:10.5,lh=L.phone?14:17,x=cx0,y=cy0;
    g.fillStyle=C.bg;g.fillRect(x,y,cw,ch);g.strokeStyle=C.fg;g.lineWidth=1.1;g.strokeRect(x,y,cw,ch);g.lineWidth=.6;g.strokeRect(x+3,y+3,cw-6,ch-6);
    txt(g,'FIELD RANGE',x+10,y+(L.phone?13:16),'600 '+(L.phone?10:11)+'px '+MONO,C.gold,'left',C.bg,2);
    g.strokeStyle=A(C.fg,.5);g.lineWidth=.6;g.beginPath();g.moveTo(x+8,y+(L.phone?21:26));g.lineTo(x+cw-8,y+(L.phone?21:26));g.stroke();
    const rows=[['CHATHAM ▸ PAISLEY',RANGE.km.toFixed(0)+' km'],['SURVEYED LAND','≈ '+fmtKm(Math.round(AREA/100)*100)+' km²'],['STATIONS',String(GEO.stations.length)]];
    rows.forEach((r,i)=>{const yy=y+(L.phone?31:38)+i*lh;txt(g,r[0],x+10,yy,'400 '+fs+'px '+MONO,C.mute,'left');txt(g,r[1],x+cw-10,yy,'500 '+fs+'px '+MONO,C.fg,'right')});}

  /* engraved border: double frame, alternating blocks, ticks, corner rosettes */
  g.strokeStyle=C.fg;g.fillStyle=C.fg;g.setLineDash([]);
  g.lineWidth=1.3;g.strokeRect(ox,oy,mw,mh);
  g.lineWidth=.8;g.strokeRect(ox-b,oy-b,mw+2*b,mh+2*b);
  const lonX=k=>ll(LAT0,k/4)[0],latY=k=>ll(k/4,LON0)[1],cl=clamp;
  g.lineWidth=.9;
  for(let k=Math.floor(B.lonMin*4);k<B.lonMax*4;k++){const x=lonX(k),a=cl(x,ox,ox+mw),w=cl(lonX(k+1),ox,ox+mw)-a;
    if(!(k&1)){g.fillRect(a,oy-b,w,b);g.fillRect(a,oy+mh,w,b)}
    if(k%4===0&&x>=ox){g.fillRect(x-.45,oy-b-4,.9,4);g.fillRect(x-.45,oy+mh+b,.9,4)}}
  for(let k=Math.floor(B.latMin*4);k<B.latMax*4;k++){const y=latY(k),a=cl(latY(k+1),oy,oy+mh),h=cl(y,oy,oy+mh)-a;
    if(!(k&1)){g.fillRect(ox-b,a,b,h);g.fillRect(ox+mw,a,b,h)}
    if(k%4===0&&y<=oy+mh){g.fillRect(ox-b-4,y-.45,4,.9);g.fillRect(ox+mw+b,y-.45,4,.9)}}
  const rR=L.phone?7:10,off2=b+rR+3;
  [[ox-off2,oy-off2],[ox+mw+off2,oy-off2],[ox-off2,oy+mh+off2],[ox+mw+off2,oy+mh+off2]].forEach(p=>rose(g,p[0],p[1],rR,C.fg,false));
  built=true;shown=null;drawn=0;
}

/* ---------- painting: the plate once, then only the squares that change ---------- */
const outside=(x,y)=>x<L.ox||x>L.ox+L.mw||y<L.oy||y>L.oy+L.mh||!pip(HULL,(x-L.ox)/L.s+X0,(y-L.oy)/L.s+Y0);
/* the gold traverse only ever grows, so each step adds just its new piece to the plate and the screen */
function traverse(g,from,to){
  const ease=p=>p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2,C=Site.colors(),V=TRAV.ring.map(q=>toS(...q));
  const segs=V.map((a,i)=>{const b=V[(i+1)%V.length],dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
    return{x:a[0]+ux*9,y:a[1]+uy*9,ux,uy,l:Math.max(0,d-18)}});
  const total=segs.reduce((t,s)=>t+s.l,0),run=new Path2D(),ticks=new Path2D();
  let a=total*ease(from),b=total*ease(to);
  for(const s of segs){const k0=clamp(a,0,s.l),k1=clamp(b,0,s.l);a-=s.l;b-=s.l;if(k1<=k0)continue;
    run.moveTo(s.x+s.ux*k0,s.y+s.uy*k0);run.lineTo(s.x+s.ux*k1,s.y+s.uy*k1);
    for(const [d,h] of [[s.l/2,3],[s.l,4]])if(k0<d&&k1>=d){const x=s.x+s.ux*d,y=s.y+s.uy*d;ticks.moveTo(x-s.uy*h,y+s.ux*h);ticks.lineTo(x+s.uy*h,y-s.ux*h)}}
  g.setTransform(L.dpr,0,0,L.dpr,0,0);g.setLineDash([]);g.lineCap='butt';
  g.strokeStyle=C.bg;g.lineWidth=4.5;g.stroke(run);g.strokeStyle=C.gold;g.lineWidth=1.4;g.stroke(run);g.lineWidth=1;g.stroke(ticks);
}
/* copy the plate back over the reticle's square; no argument copies it all */
function restore(ctx,r){
  const d=L.dpr,x=r?Math.max(0,Math.floor((r.x-18)*d)):0,y=r?Math.max(0,Math.floor((r.y-18)*d)):0,
    w=r?Math.min(cv.width-x,Math.ceil(36*d)+1):cv.width,h=r?Math.min(cv.height-y,Math.ceil(36*d)+1):cv.height;
  if(w<1||h<1)return;
  ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(off,x,y,w,h,x,y,w,h);
}
function reticle(ctx,p){
  const C=Site.colors(),col=outside(p.x,p.y)?C.gold:C.fg;
  ctx.setTransform(L.dpr,0,0,L.dpr,0,0);
  ctx.fillStyle=C.bg;ctx.beginPath();ctx.arc(p.x,p.y,10,0,TAU);ctx.fill();
  ctx.strokeStyle=col;ctx.lineWidth=1;ctx.beginPath();ctx.arc(p.x,p.y,8,0,TAU);
  for(let k=0;k<8;k++){const a=ptrRot+k*Math.PI/4,c=Math.cos(a),s=Math.sin(a),r0=k%2?8:5,r1=k%2?11:15;ctx.moveTo(p.x+c*r0,p.y+s*r0);ctx.lineTo(p.x+c*r1,p.y+s*r1)}
  ctx.stroke();ctx.fillStyle=col;ctx.fillRect(p.x-.75,p.y-.75,1.5,1.5);
}
function paint(){
  raf=0;if(!built)return;
  const ctx=cv.getContext('2d');
  restore(ctx,shown);
  if(drawn<1&&(travT0>=0||travDone||!Site.motion)){
    const prog=travDone||!Site.motion?1:clamp((now()-travT0)/TRAV_DUR,0,1);
    if(prog>=1||now()-lastT>.05){
      traverse(off.getContext('2d'),drawn,prog);traverse(ctx,drawn,prog);drawn=prog;lastT=now()}
    if(drawn<1)poke();
    else if(!travDone){travDone=true;if(travEl){travEl.hidden=false;travEl.querySelector('.tv1').textContent=TRAV.line1;travEl.querySelector('.tv2').textContent=TRAV.line2}}
  }
  shown=ptr||L.rest;reticle(ctx,shown);
}
function poke(){if(!raf)raf=requestAnimationFrame(paint)}
function rebuild(){build();poke()}

/* ---------- interaction ---------- */
function setPtr(x,y){
  clearTimeout(holdT);
  if(ptr)ptrRot+=Math.hypot(x-ptr.x,y-ptr.y)*.012;
  ptr={x:clamp(x,0,L.w),y:clamp(y,0,L.h)};poke();
}
const drop=()=>{ptr=null;poke()};
Site.drag(cv,{
  onHover:setPtr,
  onDrag(dx,dy,e){const r=cv.getBoundingClientRect();setPtr(e.clientX-r.left,e.clientY-r.top)},
  onTap(x,y){setPtr(x,y)},
  onLeave(e){clearTimeout(holdT);if(e&&e.pointerType==='touch')holdT=setTimeout(drop,4000);else drop()}
});
cv.tabIndex=0;
cv.addEventListener('keydown',e=>{
  const st=e.shiftKey?36:12,d={ArrowLeft:[-st,0],ArrowRight:[st,0],ArrowUp:[0,-st],ArrowDown:[0,st]}[e.key];
  if(!d||!built)return;
  e.preventDefault();const p=ptr||L.rest;setPtr(p.x+d[0],p.y+d[1]);ptr.kbd=true;
});
cv.addEventListener('blur',()=>{if(ptr&&ptr.kbd)drop()});

/* ---------- wiring: nothing is built until the map is a screen away ---------- */
let near=false;
const later=()=>{if(near&&!built){rebuild()}};
new IntersectionObserver(es=>{near=es[es.length-1].isIntersecting;if(near)later()},{rootMargin:'100% 0px'}).observe(cv);
new IntersectionObserver((es,io)=>{if(es.some(e=>e.isIntersecting)){travT0=now();poke();io.disconnect()}},{threshold:.35}).observe(cv);
const stale=()=>{fit();built=false;later()};
Site.onResize(stale);
Site.on('view',v=>{if(v==='codex')stale()});
Site.on('motion',poke);
fit();
/* labels are measured in the real faces: rebuild once if they arrive late */
const faces=['500 11px "IBM Plex Mono"','400 11px "IBM Plex Mono"','italic 400 16px "Cormorant Garamond"'];
if(document.fonts&&!faces.every(f=>document.fonts.check(f)))Promise.all(faces.map(f=>document.fonts.load(f))).then(stale,()=>0);
})();

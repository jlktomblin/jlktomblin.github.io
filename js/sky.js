/* sky.js: tools are stars, jobs are constellations, on a globe printed by js/ink.js.
   Canvas 2D. Nothing repaints at rest: every frame answers a change. */
(function(){
'use strict';
const cv=document.getElementById('sky');
const kEl=document.getElementById('sky-k'),hEl=document.getElementById('sky-h'),pEl=document.getElementById('sky-p'),listEl=document.getElementById('sky-list');
if(!cv||!kEl||!hEl||!pEl||!listEl||!window.Site||!Site.ink)return;
const lensBtns=[...document.querySelectorAll('.sky-lens [data-lens]')];
const D=Math.PI/180,TAU=Math.PI*2;

/* ---------- data ---------- */
/* Stars = tools/skills. Magnitude 1 = used most, 3 = used occasionally. Every "where" line comes from his own documents. */
const USE={1:'Used most',2:'Used often',3:'Used sometimes'};
const DOMS={field:'Field',geo:'Geospatial',code:'Data & code',comm:'Communication',ops:'Operations & safety'};
const TOOLS=[
  ['arc','ArcGIS Pro','geo',2,180,'Spatial analysis that combined orthomosaics, soil characteristics and field data into maps and reports.'],
  ['qgis','QGIS','geo',1,180,'Field-level spatial analysis and maps at Upside Robotics that informed which fields got attention first.'],
  ['ortho','Orthomosaic imagery','geo',2,180,'Drone orthomosaics combined with soil and field data in QGIS analysis.'],
  ['lidar','Open-source LiDAR','geo',2,180,'Open-source LiDAR with internal planting data fed a drainage dashboard and the tools that track soil layers and field conditions.'],
  ['pix4d','Pix4D','geo',2,180,'Photogrammetry software used with the drone imagery at Upside Robotics.'],
  ['sar','Satellite radar (SAR) test','geo',3,180,'A proof of concept comparing satellite radar to drone flights. It was never put into production.'],
  ['ndvi','NDVI / NDRE analysis','geo',2,180,'Vegetation-index analysis of drone imagery during crop walks and scouting.'],
  ['drone','Drone flight','field',1,180,'Drone scouting and mapping flights: about 40 fields and 200+ flights, in rain or shine. Transport Canada RPAS Basic Operations certificate.'],
  ['soil','Soil & tissue sampling','field',1,108,'Soil and plant-tissue sampling across farm sites, thousands of samples in rain or shine; sample IDs logged before leaving the field.'],
  ['scout','Crop scouting','field',1,108,'Crop walks and field identification of insect pests and crop diseases.'],
  ['moist','Soil-moisture sensors & loggers','field',2,108,'Installed, calibrated and maintained sensors; downloaded logger data and checked it for gaps and errors.'],
  ['wx','Weather stations','field',2,108,'Installed, calibrated and maintained weather stations at Upside Robotics.'],
  ['solv','Solvita CO\u2082 jar test','field',3,108,'Soil respiration, one of the lab measures in the soil-health trial he designed and led.'],
  ['robot','Robot field deployment','field',3,108,'Robot assembly, field deployments, troubleshooting and row calibration on autonomous fertilizer robots.'],
  ['py','Python','code',2,252,'Python tools on open LiDAR and planting data: nitrogen-leaching risk, organic-matter mineralization, soil layers.'],
  ['sql','SQL','code',2,252,'Paired with Python in tracking tools built on LiDAR and internal planting data.'],
  ['ssh','SSH / Bash','code',3,252,'Remote monitoring of robots and systems.'],
  ['qa','Data validation & QA','code',1,252,'Validated field and sample data, reconciled field records with system outputs, documented methods so results were reproducible.'],
  ['excel','Excel','code',2,252,'Fluent in Excel for data handling and reporting.'],
  ['ppt','Briefings & PowerPoint','comm',1,324,'Regular findings presentations to the CEO, CTO and founding agronomist.'],
  ['write','Technical writing','comm',2,324,'Design-improvement reports at Earthscape Play, presented to engineering and management.'],
  ['speak','Public speaking / MC','comm',2,324,'Master of Ceremonies at public events; represented Upside Robotics at field days with large Ontario producers, to crowds of 100+.'],
  ['law','Environmental law & policy','comm',2,36,'University of Guelph coursework in environmental law and policy, environmental economics and cost-benefit analysis, and Indigenous-settler environmental governance.'],
  ['plan','Land-use planning','comm',3,36,'Coursework: land-use planning, including the Planning Act and the Provincial Planning Statement.'],
  ['hear','Mock regulatory hearings','comm',2,36,'Coursework: argued two mock hearings from the evidence, the Highway 413 Environmental Assessment and DDT toxicity versus policy.'],
  ['whmis','WHMIS, First Aid, full G','ops',3,36,'WHMIS, Standard First Aid and a full G licence.'],
  ['logi','Truck & shipping logistics','ops',2,36,'Earthscape Play, summers 2022\u20132024: shipping schedules, receiving and working with truck drivers.']
].map(a=>({id:a[0],name:a[1],dom:a[2],mag:a[3],band:a[4],where:a[5],cons:[]}));
/* short star labels used on narrow screens only */
const SHORT={law:'Env. law & policy',moist:'Moisture sensors',sar:'SAR test',hear:'Mock hearings',logi:'Truck logistics',whmis:'WHMIS, First Aid',ortho:'Orthomosaics',soil:'Soil sampling',speak:'Public speaking',ppt:'Briefings',robot:'Robots',lidar:'LiDAR',qa:'Data QA',ndvi:'NDVI / NDRE',write:'Tech writing',solv:'Solvita CO\u2082'};
const TBY={};TOOLS.forEach(t=>TBY[t.id]=t);
const CONS=[
  ['dash','Agronomy dashboards','DASHBOARDS','Upside Robotics','Python and SQL tools on open LiDAR and planting data: nitrogen-leaching risk, organic-matter mineralization, soil layers.',['lidar','py','sql','qa']],
  ['logger','Sensor & logger network','LOGGERS','Upside Robotics','Sensors and weather stations installed and calibrated; logger data checked before analysis.',['moist','wx','py','qa']],
  ['mapping','Drone & field mapping','MAPPING','Upside Robotics','Drone imagery, NDVI/NDRE and orthomosaics turned into maps and recommendations.',['drone','pix4d','ndvi','ortho','qgis','arc','sar']],
  ['trial','Soil-health trial','TRIAL','Upside Robotics \u00b7 designed and led','Does precision fertilizing change soil biology? Solvita CO\u2082 jar test was one lab measure.',['soil','solv','scout','qa']],
  ['brief','Executive briefings','BRIEFINGS','CEO \u00b7 CTO \u00b7 founding agronomist','Findings presented regularly; demonstration and field days with large producers.',['qgis','arc','ppt','speak']],
  ['samp','Sampling program','SAMPLING','Farm sites across Southwestern Ontario','Soil and plant-tissue sampling with consistent labelling protocols.',['soil','scout','qa']],
  ['robot','Robot deployment','ROBOTS','Upside Robotics','Autonomous fertilizer robots: assembly, field deployment, remote monitoring.',['robot','ssh']],
  ['earth','Earthscape Play','EARTHSCAPE','Wallenstein \u00b7 summers 2022\u20132024','Shipping and receiving, truck logistics, design-improvement reports.',['logi','write']],
  ['guelph','Guelph coursework','GUELPH','University of Guelph \u00b7 Environmental Management co-op','GIS and spatial analysis, environmental law and policy, land-use planning, mock regulatory hearings.',['law','plan','hear','arc','qgis']],
  ['creds','Field-ready credentials','CREDENTIALS','Certificates','Transport Canada RPAS pilot, WHMIS, Standard First Aid, full G licence.',['whmis','drone']]
].map(a=>({id:a[0],name:a[1],sn:a[2],where:a[3],desc:a[4],tools:a[5].map(i=>TBY[i])}));
const CBY={};CONS.forEach(c=>{CBY[c.id]=c;c.tools.forEach(t=>t.cons.push(c.id))});
/* Recruiter lenses: what a hiring manager might be looking for */
const LENSES=[
  ['agro','Ag-tech & field research','Three co-op terms in the field with an agricultural robotics startup.',
   ['scout','soil','drone','ndvi','moist','wx','solv','robot','py','qa','ppt'],['samp','trial','logger','mapping','robot','dash','brief'],
   ['About 40 fields, 200+ drone flights and thousands of samples across Southwestern Ontario, in rain or shine.',
    'Installed, calibrated and maintained soil-moisture sensors and weather stations.',
    'Designed and led a soil-health trial on precision fertilizing; Solvita CO\u2082 jar test was one lab measure.',
    'Robot assembly, field deployments, troubleshooting and row calibration.',
    'Soil and tissue sampling with sample IDs logged before leaving the field; presented findings to the CEO, CTO and founding agronomist.']],
  ['gis','GIS & remote sensing','Maps, imagery and elevation data turned into field decisions.',
   ['arc','qgis','pix4d','ortho','lidar','ndvi','drone','sar','py','qa'],['mapping','dash','brief','guelph'],
   ['QGIS and ArcGIS analysis combining orthomosaics, soil characteristics and field data into maps and reports.',
    'Open LiDAR with planting data in a drainage dashboard and Python and SQL tools that track soil layers.',
    'NDVI/NDRE analysis of drone imagery, Pix4D processing, and a satellite-radar (SAR) proof of concept that was never put into production.',
    'Maps that helped decide which fields got visited first.',
    'University of Guelph GIS and spatial analysis coursework.']],
  ['data','Data & automation','Python and SQL tools, with the data checked before anyone relies on it.',
   ['py','sql','ssh','qa','excel','moist','wx','lidar'],['dash','logger','robot'],
   ['Built Python and SQL tools on open LiDAR and planting data: nitrogen-leaching risk, organic-matter mineralization, soil layers.',
    'Downloaded continuous logger data and checked it for gaps and errors before analysis.',
    'Validated incoming data and resolved discrepancies between field records and system outputs.',
    'Documented sources and methods so results were reproducible.',
    'Remote monitoring over SSH/Bash; fluent in Excel.']],
  ['plan','Planning & policy','A strong policy foundation from coursework, plus practice presenting evidence to decision makers.',
   ['hear','law','plan','arc','qgis','ppt','write'],['guelph','brief','earth'],
   ['University of Guelph coursework: environmental law and policy, environmental economics and cost-benefit analysis.',
    'Land-use planning coursework: the Planning Act and the Provincial Planning Statement.',
    'Argued two mock regulatory hearings from the evidence: the Highway 413 Environmental Assessment, and DDT toxicity versus policy.',
    'Environmental governance classes, including Indigenous-settler governance; GIS and spatial analysis.',
    'Presented evidence to decision makers: the CEO and CTO at Upside Robotics, design-improvement reports to engineering at Earthscape Play.']],
  ['comm','Communication & leadership','Explaining technical work to executives, farmers and the public.',
   ['ppt','speak','write','hear'],['brief','earth','guelph'],
   ['Presented findings regularly to the CEO, CTO and founding agronomist.',
    'Represented the company at demonstration and field days.',
    'Wrote design-improvement reports presented to engineering and management.',
    'Master of Ceremonies for public events.',
    'Argued mock regulatory hearings (Highway 413 EA, DDT use).']]
].map(a=>({id:a[0],name:a[1],sum:a[2],tools:a[3],cons:a[4],ev:a[5]}));
const LBY={};LENSES.forEach(l=>LBY[l.id]=l);

/* ---------- star positions and lines ---------- */
const vec=(lon,lat)=>[Math.cos(lat)*Math.cos(lon),Math.sin(lat),Math.cos(lat)*Math.sin(lon)];
const nrm=v=>{const l=Math.hypot(v[0],v[1],v[2])||1;v[0]/=l;v[1]/=l;v[2]/=l;return v};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const centre=ts=>nrm(ts.reduce((m,t)=>[m[0]+t.v[0],m[1]+t.v[1],m[2]+t.v[2]],[0,0,0]));
(function layout(){
  const rnd=Site.rng(20240917);
  TOOLS.forEach(t=>{const lon=(t.band+(rnd()-.5)*56)*D;t.v=vec(lon,(rnd()-.5)*(t.mag===1?64:98)*D)});
  for(let it=0;it<16;it++){
    if(it<4)CONS.forEach(c=>{const m=centre(c.tools);c.tools.forEach(t=>{for(let k=0;k<3;k++)t.v[k]+=(m[k]-t.v[k])*.14;nrm(t.v)})});
    for(let i=0;i<TOOLS.length;i++)for(let j=i+1;j<TOOLS.length;j++){
      const a=TOOLS[i].v,b=TOOLS[j].v,d=[a[0]-b[0],a[1]-b[1],a[2]-b[2]],l=Math.hypot(d[0],d[1],d[2]);
      if(l<.34&&l>1e-6){const k=(.34-l)*.5/l;for(let n=0;n<3;n++){a[n]+=d[n]*k;b[n]-=d[n]*k}nrm(a);nrm(b)}
    }
  }
  TOOLS.forEach(t=>{const lat=Site.clamp(Math.asin(t.v[1]),-62*D,62*D);t.v=vec(Math.atan2(t.v[2],t.v[0]),lat)});
})();
/* shortest spanning lines over a set of stars; `ok` may veto a pair */
function span(tools,ok){
  const pairs=[],group=new Map(tools.map(t=>[t,t])),out=[];
  tools.forEach((a,i)=>tools.slice(i+1).forEach(b=>pairs.push([a,b])));
  const root=t=>{while(group.get(t)!==t)t=group.get(t);return t};
  pairs.sort((p,q)=>dot(q[0].v,q[1].v)-dot(p[0].v,p[1].v)).forEach(([a,b])=>{
    if(root(a)===root(b)||(ok&&!ok(a,b,out)))return;
    group.set(root(a),root(b));out.push([a,b]);
  });
  return out;
}
function arc([a,b]){
  const om=Math.acos(Site.clamp(dot(a.v,b.v),-1,1)),so=Math.sin(om)||1,pts=[];
  for(let i=0;i<=8;i++){const u=i/8,s=Math.sin((1-u)*om)/so,t=Math.sin(u*om)/so;pts.push(a.v.map((n,k)=>n*s+b.v[k]*t))}
  return{a,b,pts,cons:[]};
}
const EDGES=[];
CONS.forEach(c=>span(c.tools).forEach(([a,b])=>{
  let ed=EDGES.find(x=>(x.a===a&&x.b===b)||(x.a===b&&x.b===a));
  if(!ed)EDGES.push(ed=arc([a,b]));
  ed.cons.push(c.id);
}));
/* a picked job kind: only matching stars that share a job are joined, and no line crosses another */
const crosses=(a,b,c,d)=>{
  if(a===c||a===d||b===c||b===d)return false;
  const n=cross(a.v,b.v),m=cross(c.v,d.v);
  return dot(c.v,n)*dot(d.v,n)<0&&dot(a.v,m)*dot(b.v,m)<0&&dot(a.v,c.v)+dot(a.v,d.v)+dot(b.v,c.v)+dot(b.v,d.v)>0;
};
LENSES.forEach(l=>l.lines=span(l.tools.map(id=>TBY[id]),(a,b,out)=>a.cons.some(c=>b.cons.includes(c))&&!out.some(([c,d])=>crosses(a,b,c,d))).map(arc));

/* background stars and the graticule (unit-sphere points) */
const BG=[];
(function(){const r=Site.rng(777);for(let i=0;i<350;i++){const lat=Math.asin(2*r()-1),lon=r()*TAU,q=r(),s=.5+q*q*q,a=.18+.4*r(),ray=r()<.14;r();BG.push({v:vec(lon,lat),s,a,ray})}})();
const GRID=[],TICKS=[];
(function(){
  const E=23.4*D,se=Math.sin(E),ce=Math.cos(E);
  const ring=(fn,n,a,closed)=>{const g=[];for(let i=0;i<=n;i++)g.push(fn(i/n));GRID.push({g,a,closed})};
  ring(u=>[Math.cos(u*TAU),0,Math.sin(u*TAU)],120,.4);
  ring(u=>[Math.cos(u*TAU),Math.sin(u*TAU)*se,Math.sin(u*TAU)*ce],120,.4);
  for(let k=0;k<12;k++)ring(u=>vec(k*30*D,(u-.5)*Math.PI),72,.14);
  [-60,-30,30,60].forEach(dl=>ring(u=>vec(u*TAU,dl*D),120,.14));
  for(let d=0;d<360;d+=5){
    const len=d%30===0?.034:d%15===0?.022:.011,c=Math.cos(d*D),s=Math.sin(d*D);
    TICKS.push({p:[c,0,s],n:[0,1,0],len},{p:[c,s*se,s*ce],n:[0,ce,-se],len});
  }
})();

/* ---------- state ---------- */
let ctx=null,w=0,h=0,cx=0,cy=0,R=100;
let yaw=.6,pitch=.35,yawT=0,pitchT=0,aim=false;
let lens=null,sel=null,hov=null,foc=false;
let hiTools=new Set(),hiCons=new Set();
let cyw=1,syw=0,cp=1,sp=0,rx=0,ry=0,rz=0,gx=0,gy=0,gv=0;
const FONT11='500 11px "IBM Plex Mono", ui-monospace, monospace',NAME='600 12px "IBM Plex Mono", ui-monospace, monospace';
function rot(v){
  const x=v[0]*cyw+v[2]*syw,z=-v[0]*syw+v[2]*cyw;
  rx=x;ry=v[1]*cp-z*sp;rz=v[1]*sp+z*cp;
}
function proj(v){rot(v);gx=cx+R*rx;gy=cy-R*ry;gv=rz>0?1:.2}
const wrapA=a=>{while(a>Math.PI)a-=TAU;while(a<-Math.PI)a+=TAU;return a};
const setSpacing=v=>{if('letterSpacing' in ctx)ctx.letterSpacing=v};

/* ---------- printed body: a dithered sphere under the crisp stars ----------
   Lit limb from the upper left, a faint milky band fixed to the sky so it turns with it. */
let INK=null,NZ=null,POLE=null,tone=null,fixed=null,bodyKey=null,bodyAt=0,bodyLater=0;
/* trilinear value noise; written flat because it runs for every dot of the band */
function noise3(x,y,z){
  const X=x|0,Y=y|0,Z=z|0,u=x-X,v=y-Y,q=z-Z;
  const i=(X&31)|((Y&31)<<5)|((Z&31)<<10),dx=(X&31)===31?-31:1,dy=(Y&31)===31?-992:32,j=(i+dy)&32767,k=(i+1024)&32767,m=(j+1024)&32767;
  const a=NZ[i]+(NZ[(i+dx)&32767]-NZ[i])*u,b=NZ[j]+(NZ[(j+dx)&32767]-NZ[j])*u,c=NZ[k]+(NZ[(k+dx)&32767]-NZ[k])*u,d=NZ[m]+(NZ[(m+dx)&32767]-NZ[m])*u;
  const e=a+(b-a)*v;
  return e+(c+(d-c)*v-e)*q;
}
function printBody(){
  if(!INK){INK=Site.ink(2);POLE=nrm([.42,.8,-.43]);const r=Site.rng(9151);NZ=Float32Array.from({length:32768},()=>r())}
  const size=Math.round(R*2)+4,resized=INK.size(size,size),W=INK.W,now=performance.now();
  if(!resized&&bodyKey){
    if(bodyKey.f===foc&&Math.abs(wrapA(yaw-bodyKey.y))+Math.abs(pitch-bodyKey.p)<.005)return;
    if(now-bodyAt<83){clearTimeout(bodyLater);bodyLater=setTimeout(redraw,83);return} // 12 fps at most
  }
  bodyKey={y:yaw,p:pitch,f:foc};bodyAt=now;
  const ar=R/INK.px,half=W/2;
  if(resized){ // the light never moves: compute it once per size
    tone=new Float32Array(W*W);fixed=new Float32Array(W*W*4);
    for(let j=0,n=0;j<W;j++)for(let i=0;i<W;i++,n++){
      const nx=(i+.5-half)/ar,ny=-(j+.5-half)/ar,rr=nx*nx+ny*ny;
      if(rr>1){fixed[n*4+3]=-1;continue}
      const nz=Math.sqrt(1-rr),rho=Math.sqrt(rr)||1e-6,side=(-.66*nx+.75*ny)/rho;
      const rim=Site.smooth(.84,1,rho)*Site.smooth(-.3,.95,side);
      let v=rim*rim*1.05+Math.max(0,-.55*nx+.62*ny+.56*nz-.6)*.12;
      if(rho>.975&&side<-.2)v=.3;           // reflected light keeps the dark edge readable
      fixed[n*4]=nx;fixed[n*4+1]=ny;fixed[n*4+2]=nz;fixed[n*4+3]=v;
    }
  }
  rot(POLE);const bx=rx,by=ry,bz=rz,dim=foc?.55:1;
  for(let n=0;n<W*W;n++){
    let v=fixed[n*4+3];
    if(v<0){tone[n]=0;continue}
    const nx=fixed[n*4],ny=fixed[n*4+1],nz=fixed[n*4+2],d=nx*bx+ny*by+nz*bz;
    if(d<.25&&d>-.25){
      const oy=ny*cp+nz*sp,z1=-ny*sp+nz*cp,ox=nx*cyw-z1*syw,oz=nx*syw+z1*cyw;
      const a=noise3(ox*6+9,oy*6+9,oz*6+9),b=noise3(ox*17+3,oy*17+3,oz*17+3);
      const k=1-d*d/.0625,rift=Math.max(0,1-Math.abs(d+(a-.5)*.2)/.06);
      v+=Math.max(0,k*k*(a*.5+b*.55-.38)-rift*.22)*dim;
    }
    tone[n]=v;
  }
  INK.print(tone,null,true);
}

/* ---------- drawing ---------- */
function drawDressing(C){
  const circle=(r,wd,col)=>{ctx.lineWidth=wd;ctx.strokeStyle=col;ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.stroke()};
  circle(R,1,Site.alpha(C.fg,.5));
  ctx.lineWidth=1;
  GRID.forEach(({g,a})=>{
    const q=g.map(v=>{rot(v);return[cx+R*rx,cy-R*ry,rz]});
    for(let back=0;back<2;back++){ // the far side is dashed and fainter
      ctx.strokeStyle=Site.alpha(C.fg,back?a*.4:a);ctx.setLineDash(back?[2,4]:[]);ctx.beginPath();
      for(let i=1;i<q.length;i++)if((q[i-1][2]>0)!==!!back&&(q[i][2]>0)!==!!back){ctx.moveTo(q[i-1][0],q[i-1][1]);ctx.lineTo(q[i][0],q[i][1])}
      ctx.stroke();
    }
  });
  ctx.setLineDash([]);
  ctx.lineWidth=.8;ctx.strokeStyle=Site.alpha(C.fg,.7);ctx.beginPath();
  TICKS.forEach(({p,n,len})=>{
    rot(p);if(rz<=0)return;
    proj(p.map((v,k)=>v+n[k]*len));ctx.moveTo(gx,gy);
    proj(p.map((v,k)=>v-n[k]*len));ctx.lineTo(gx,gy);
  });
  ctx.stroke();
  const r0=R+7;
  circle(r0,3,C.fg);
  ctx.lineWidth=1;ctx.strokeStyle=Site.alpha(C.fg,.8);ctx.beginPath();
  for(let d=0;d<360;d+=3){
    const c=Math.cos(d*D),s=Math.sin(d*D),L=d%30===0?10:d%15===0?7:4;
    ctx.moveTo(cx+c*(r0+2),cy+s*(r0+2));ctx.lineTo(cx+c*(r0+2+L),cy+s*(r0+2+L));
  }
  ctx.stroke();
}
function glyph(x,y,mag,col,alpha,big,bg){
  const r0=(mag===1?3:mag===2?2.4:1.9)+(big?1.8:0),L=(mag===1?13:mag===2?9:6)+(big?3:0);
  ctx.globalAlpha=1;ctx.fillStyle=bg;ctx.beginPath();ctx.arc(x,y,r0+3,0,TAU);ctx.fill();
  ctx.globalAlpha=alpha;ctx.fillStyle=ctx.strokeStyle=col;
  ctx.beginPath();ctx.arc(x,y,r0,0,TAU);ctx.fill();
  ctx.lineWidth=big?1.8:1;ctx.beginPath();
  for(let k=0;k<(mag===1?8:4);k++){
    const d=k<4?1:.7,c=[1,0,-1,0,1,-1,-1,1][k]*d,s=[0,1,0,-1,1,1,-1,-1][k]*d,len=k<4?r0+L:r0+L*.55;
    ctx.moveTo(x+c*(r0+1.5),y+s*(r0+1.5));ctx.lineTo(x+c*len,y+s*len);
  }
  ctx.stroke();ctx.globalAlpha=1;
}
/* labels: placed greedily on solid ground, never over each other, a star or the frame */
let boxes=[];
const clear=(x,y,bw,bh)=>x>=2&&y>=2&&x+bw<=w-2&&y+bh<=h-2&&!boxes.some(b=>x<b[0]+b[2]&&x+bw>b[0]&&y<b[1]+b[3]&&y+bh>b[1]);
function place(txt,x,y,off,col,ground){
  const bw=Math.ceil(ctx.measureText(txt).width)+8,bh=17;
  const at=[[off,-bh/2],[-off-bw,-bh/2],[-bw/2,-off-bh+3],[-bw/2,off-3],[off-5,-off-bh+8],[off-5,off-8],[-off-bw+5,-off-bh+8],[-off-bw+5,off-8],[-bw/2,-off-bh-14],[-bw/2,off+14]];
  for(const [dx,dy] of at){
    const bx=Math.round(x+dx),by=Math.round(y+dy);
    if(!clear(bx,by,bw,bh))continue;
    boxes.push([bx,by,bw,bh]);
    ctx.fillStyle=ground;ctx.fillRect(bx,by,bw,bh);
    ctx.fillStyle=col;ctx.fillText(txt,bx+4,by+bh/2+1);
    return;
  }
}

function draw(){
  const f=Site.fitCanvas(cv,1.5);ctx=f.ctx;w=f.w;h=f.h;
  if(w<10||h<10)return;
  const C=Site.colors(),narrow=w<500,kind=lens&&!sel; // kind: a job kind is picked
  foc=!!(sel||lens);
  cyw=Math.cos(yaw);syw=Math.sin(yaw);cp=Math.cos(pitch);sp=Math.sin(pitch);
  cx=w/2;cy=h/2;R=Math.max(60,Math.floor(Math.min(w,h)/2-(narrow?16:24)));
  ctx.clearRect(0,0,w,h);ctx.lineCap='butt';ctx.lineJoin='miter';
  printBody();
  const s=INK.W*INK.px;INK.blit(ctx,Math.round(cx-s/2),Math.round(cy-s/2));
  drawDressing(C);

  ctx.fillStyle=C.fg;
  BG.forEach(o=>{
    proj(o.v);const x=Math.round(gx),y=Math.round(gy),d=o.s>1?2:1;
    ctx.globalAlpha=o.a*gv*(sel?.6:1);ctx.fillRect(x-1,y-1,d,d);
    if(o.ray&&gv>.6){ctx.fillRect(gx-2.5,gy-.3,5,.6);ctx.fillRect(gx-.3,gy-2.5,.6,5)}
  });
  ctx.globalAlpha=1;
  TOOLS.forEach(o=>{proj(o.v);o.x=gx;o.y=gy;o.vis=gv});

  // lines: quiet ones first, the chosen on top in gold, cased in black
  const lines=(list,width,casing,style)=>list.forEach(ed=>{
    ctx.beginPath();let px=0,py=0,pv=0;
    ed.pts.forEach(v=>{proj(v);if(pv>.6&&gv>.6){ctx.moveTo(px,py);ctx.lineTo(gx,gy)}px=gx;py=gy;pv=gv});
    ctx.lineCap='round';
    if(casing){ctx.lineWidth=casing;ctx.strokeStyle=C.bg;ctx.stroke()}
    ctx.lineWidth=width;ctx.strokeStyle=style;ctx.stroke();ctx.lineCap='butt';
  });
  if(kind)lines(lens.lines,1.6,4,C.gold);
  else{
    const hi=ed=>foc&&ed.cons.some(c=>hiCons.has(c));
    lines(EDGES.filter(e=>!hi(e)),1.2,foc?0:4,Site.alpha(C.fg,foc?.16:.6));
    lines(EDGES.filter(hi),3.5,9,C.gold);
  }

  boxes=[];
  const front=[];
  TOOLS.forEach(o=>{
    const hi=foc&&hiTools.has(o.id),a=(foc&&!hi?.35:1)*o.vis;
    if(o.vis<.6){ // back hemisphere: tiny dot only
      ctx.globalAlpha=a;ctx.fillStyle=C.fg;ctx.fillRect(Math.round(o.x)-1,Math.round(o.y)-1,2,2);ctx.globalAlpha=1;return}
    glyph(o.x,o.y,o.mag,hi?C.gold:C.fg,a,hi,C.bg);
    boxes.push([o.x-6,o.y-6,12,12]);
    const isSel=sel&&sel.type==='tool'&&sel.id===o.id;
    if(isSel){
      ctx.lineWidth=2;ctx.strokeStyle=C.gold;ctx.beginPath();
      [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([i,j])=>{ctx.moveTo(o.x+i*17,o.y+j*10);ctx.lineTo(o.x+i*17,o.y+j*17);ctx.lineTo(o.x+i*10,o.y+j*17)});
      ctx.stroke();
    }
    if(hi||hov===o||isSel||(!foc&&o.mag===1))front.push({o,hi,rank:isSel?0:hov===o?1:o.mag+1});
  });
  ctx.textAlign='left';ctx.textBaseline='middle';
  const toolNames=()=>{
    ctx.font=FONT11;setSpacing(narrow?'0px':'.5px');
    front.sort((p,q)=>p.rank-q.rank).forEach(({o,hi})=>
      place(((narrow&&SHORT[o.id])||o.name).toUpperCase(),o.x,o.y,o.mag===1?14:11,hi?C.gold:C.fg,C.bg));
  };
  // job names sit at the middle of their stars; the chosen job is printed in solid gold
  const jobNames=()=>{
    ctx.font=NAME;setSpacing(narrow?'1px':'2.5px');
    const one=sel&&sel.type==='con'?sel.id:null;
    CONS.slice().sort((p,q)=>(q.id===one)-(p.id===one)).forEach(c=>{
      const hi=foc&&hiCons.has(c.id),seen=c.tools.filter(o=>o.vis>.9);
      if((foc&&!hi)||seen.length<Math.min(2,c.tools.length))return;
      const mean=k=>seen.reduce((a,o)=>a+o[k],0)/seen.length,solid=c.id===one;
      place(c.sn,mean('x'),mean('y'),4,solid?C.bg:hi?C.gold:C.mute,solid?C.gold:C.bg);
    });
  };
  if(sel&&sel.type==='con'){jobNames();toolNames()}else{toolNames();if(!kind)jobNames()}

  if(hov&&hov.vis>.9){
    ctx.font=FONT11;
    const l1=hov.name.toUpperCase(),l2=DOMS[hov.dom].toUpperCase()+' \u00b7 '+USE[hov.mag].toUpperCase();
    const wd=Math.max(ctx.measureText(l1).width,ctx.measureText(l2).width)+20,ht=40;
    let bx=hov.x+16,by=hov.y-ht-12;
    if(bx+wd>w-4)bx=hov.x-16-wd;if(bx<4)bx=4;if(by<4)by=hov.y+16;if(by+ht>h-4)by=h-4-ht;
    ctx.fillStyle=C.bg;ctx.fillRect(bx,by,wd,ht);
    ctx.lineWidth=1;ctx.strokeStyle=C.fg;ctx.strokeRect(bx+.5,by+.5,wd,ht);
    ctx.fillStyle=C.fg;ctx.fillText(l1,bx+10,by+14);
    ctx.fillStyle=C.mute;ctx.fillText(l2,bx+10,by+29);
  }
  setSpacing('0px');
}

/* ---------- paint only on change, only within a screen of the viewport ---------- */
let near=false,dirty=true,queued=0,drawn=0;
function redraw(){dirty=true;if(near&&!queued)queued=requestAnimationFrame(frame)}
function frame(t){
  if(t-drawn<30){queued=requestAnimationFrame(frame);return} // 30 fps at most
  drawn=t;queued=0;dirty=false;
  if(aim){ // turning toward a pick
    const dy=wrapA(yawT-yaw),k=Site.motion?.3:1;yaw+=dy*k;pitch+=(pitchT-pitch)*k;
    if(Math.abs(dy)<.003&&Math.abs(pitchT-pitch)<.003)aim=false;
  }
  draw();
  if(aim)redraw();
}
new IntersectionObserver(es=>{near=es[es.length-1].isIntersecting;if(near&&dirty)redraw()},{rootMargin:'100% 0px'}).observe(cv);

/* ---------- panel ---------- */
function el(tag,txt){const n=document.createElement(tag);if(txt!=null)n.textContent=txt;return n}
function button(label,small,pressed,act){
  const li=el('li'),b=el('button',label);b.type='button';b.setAttribute('aria-pressed',String(pressed));
  if(small)b.appendChild(el('small',small));
  b.addEventListener('click',act);li.appendChild(b);listEl.appendChild(li);
}
const conBtn=c=>button(c.name,c.where+': '+c.desc,!!sel&&sel.id===c.id&&sel.type==='con',()=>choose({type:'con',id:c.id},true));
const toolBtn=t=>button(t.name,DOMS[t.dom]+' \u00b7 '+USE[t.mag],false,()=>choose({type:'tool',id:t.id},true));
const backBtn=()=>button(lens?'\u2190 Back to '+lens.name:'\u2190 Whole sky','',false,()=>choose(null,true));
function head(txt){const li=el('li',txt);li.className='hd';listEl.appendChild(li)}
function panel(focusFirst){
  listEl.textContent='';
  const set=(k,title,text)=>{kEl.textContent=k;hEl.textContent=title;pEl.textContent=text};
  if(sel&&sel.type==='tool'){
    const t=TBY[sel.id],n=t.cons.length;
    set(DOMS[t.dom]+' \u00b7 '+USE[t.mag],t.name,t.where);
    head(n?'Used on '+n+' job'+(n===1?'':'s')+' (tap to see it)':'Not tied to a single job');
    t.cons.forEach(id=>conBtn(CBY[id]));backBtn();
  }else if(sel){
    const c=CBY[sel.id];
    set('Job \u00b7 '+c.where,c.name,c.desc);
    head(c.tools.length+' tools used here');
    c.tools.forEach(toolBtn);backBtn();
  }else if(lens){
    set('2 \u00b7 The proof: '+lens.name,lens.name,lens.sum);
    head('Tools that match (tap one)');lens.tools.forEach(id=>toolBtn(TBY[id]));
    head('What I did with them');lens.ev.forEach(t=>{const li=el('li',t);li.className='ev';listEl.appendChild(li)});
    head('Jobs where these were used');lens.cons.forEach(id=>conBtn(CBY[id]));
  }else{
    set('2 \u00b7 The proof','Instruments','Tools, methods and training, joined into '+CONS.length+' groups by the job they were used on. Bigger stars are tools I used more. Pick a job above, or tap any tool.');
    head('Jobs, joined by lines');CONS.forEach(conBtn);
    head('All tools, most used first');TOOLS.slice().sort((p,q)=>p.mag-q.mag).forEach(toolBtn);
  }
  if(focusFirst){const b=listEl.querySelector('button');if(b)b.focus({preventScroll:true})}
}
const stEl=document.getElementById('sky-status'),hintEl=document.getElementById('sky-hint');
function hideHint(){if(hintEl)hintEl.classList.add('gone')}
function refresh(){
  hiTools=new Set();hiCons=new Set();
  if(sel&&sel.type==='tool'){TBY[sel.id].cons.forEach(id=>{hiCons.add(id);CBY[id].tools.forEach(t=>hiTools.add(t.id))});hiTools.add(sel.id)}
  else if(sel){hiCons.add(sel.id);CBY[sel.id].tools.forEach(t=>hiTools.add(t.id))}
  else if(lens){lens.cons.forEach(id=>hiCons.add(id));lens.tools.forEach(id=>hiTools.add(id))}
  if(stEl)stEl.textContent=sel?(sel.type==='tool'?TBY[sel.id].name+' selected. Details are in the panel.':CBY[sel.id].name+' selected: its tools are lit.')
    :lens?lens.tools.length+' stars match '+lens.name+'. Gold stars are the matches.':'Pick a job above to light up the matching tools.';
}
function aimAt(tools){
  const m=centre(tools),lon=Math.atan2(m[2],m[0]);
  yawT=wrapA(lon-Math.PI/2);pitchT=Site.clamp(Math.asin(Site.clamp(m[1],-1,1)),-1.1,1.1);
  yaw=wrapA(yaw);aim=true;
}
function choose(s,fromPanel){
  sel=s;refresh();panel(!!fromPanel);
  if(s&&s.type==='con')aimAt(CBY[s.id].tools);
  redraw();
}
function setLens(id){
  lens=LBY[id]||null;sel=null;refresh();
  lensBtns.forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.lens||'none')===(lens?lens.id:'none'))));
  if(lens)aimAt(lens.tools.map(i=>TBY[i]));
  panel(false);redraw();
}

/* phones: the long list folds behind its heading */
const fold=document.getElementById('sky-more'),small=matchMedia('(max-width:760px)');
if(fold){const set=()=>fold.open=!small.matches;set();small.addEventListener('change',set)}

/* ---------- interaction ---------- */
function pick(x,y){
  let best=null,bd=14;
  TOOLS.forEach(o=>{if(o.vis<.9)return;const d=Math.hypot(o.x-x,o.y-y);if(d<=bd){bd=d;best=o}});
  return best;
}
const turn=(dy,dp)=>{aim=false;hideHint();yaw+=dy;pitch=Site.clamp(pitch+dp,-1.2,1.2);redraw()};
Site.drag(cv,{
  onDrag(dx,dy){turn(dx*.006,dy*.006)},
  onTap(x,y){const o=pick(x,y);if(o)choose({type:'tool',id:o.id},false);else if(sel)choose(null,false)},
  onHover(x,y){const o=pick(x,y);if(o!==hov){hov=o;cv.style.cursor=o?'pointer':'';redraw()}},
  onLeave(){if(hov){hov=null;cv.style.cursor='';redraw()}}
});
cv.addEventListener('keydown',ev=>{
  const step={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]}[ev.key];
  if(step){ev.preventDefault();turn(step[0],step[1])}
  else if(ev.key==='Escape'&&sel)choose(null,false);
});
lensBtns.forEach(b=>b.addEventListener('click',()=>setLens(b.dataset.lens)));
Site.onResize(redraw);
Site.on('view',v=>{if(v==='codex')redraw()});
setLens('none');
})();

/* sensorium.js: seven field instruments as turnable solid engravings (flat-shaded facets, painter-sorted,
   printed 1-bit through Site.ink) beside the signal each one records. The working part is gold; a leader
   runs from it to the panel edge, level with the point it records. */
(function(){
'use strict';
const sec=document.getElementById('sensorium'),cv=document.getElementById('sens-cv'),segEl=document.getElementById('sens-seg');
if(!sec||!cv||!segEl||typeof Site==='undefined'||!Site.ink)return;
const $=id=>document.getElementById(id);
const PI=Math.PI,TAU=PI*2,clamp=Site.clamp,lerp=(a,b,t)=>a+(b-a)*t,FONT='500 11px "IBM Plex Mono", monospace';


function tx(ctx,s,x,y,col,al,bg){
  ctx.font=FONT;ctx.textAlign=al||'left';ctx.textBaseline='middle';
  if(bg){const w=ctx.measureText(s).width;box(ctx,bg,x-(al==='right'?w:al==='center'?w/2:0)-4,y-8,w+8,16)}
  ctx.fillStyle=col;ctx.fillText(s,x,y)}
function txc(ctx,s,x,y,col,lo,hi,bg){ctx.font=FONT;const w=ctx.measureText(s).width;tx(ctx,s,clamp(x-w/2,lo,Math.max(lo,hi-w)),y,col,'left',bg)}
function box(ctx,col,x,y,w,h){ctx.fillStyle=col;ctx.fillRect(x,y,w,h)}
function rules(ctx,col,width,list,dash){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.setLineDash(dash||[]);ctx.beginPath();
  for(const r of list){ctx.moveTo(r[0],r[1]);ctx.lineTo(r[2],r[3])}ctx.stroke();ctx.setLineDash([])}
function goldMark(ctx,c,x,y){box(ctx,c.bg,x-7,y-7,14,14);box(ctx,c.gold,x-4,y-4,8,8);return[x,y]}

const MAT={p:{a:2.4},w:{a:1},g:{a:.68},k:{a:.34},au:{a:1.1,au:true},ink:{a:0},
  topsoil:{a:1,soil:0},sub:{a:1,soil:1},parent:{a:1,soil:2},void:{a:0,hide:true}};
const vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const d=Math.hypot(...a)||1;return[a[0]/d,a[1]/d,a[2]/d]};
const mid=p=>p.reduce((s,q)=>[s[0]+q[0]/p.length,s[1]+q[1]/p.length,s[2]+q[2]/p.length],[0,0,0]);

function Mesh(){
  const F=[];
  const M={F,
    face(p,m,o={},from){let n=unit(cross(vsub(p[1],p[0]),vsub(p[2],p[0])));
      if(from){const d=vsub(mid(p),from);if(n[0]*d[0]+n[1]*d[1]+n[2]*d[2]<0)n=n.map(v=>-v)}
      F.push({p,m:MAT[m],n,two:o.two,smooth:o.smooth,inner:o.inner,bias:o.bias||0})},
    line(a,b,col,w=1,bias=0){F.push({p:[a,b],col,w,line:true,bias})},
    /* a tapered tube between any two points, cut into lengths so the painter can sort it */
    tube(a,b,r0,r1,n,m,o={}){const d=unit(vsub(b,a)),u=unit(cross(d,Math.abs(d[1])<.9?[0,1,0]:[1,0,0])),v=cross(d,u),segs=o.segs||1;
      const along=f=>[0,1,2].map(k=>lerp(a[k],b[k],f));
      const at=(f,i)=>{const r=lerp(r0,r1,f),t=i/n*TAU,c=Math.cos(t)*r,s=Math.sin(t)*r;
        return[lerp(a[0],b[0],f)+u[0]*c+v[0]*s,lerp(a[1],b[1],f)+u[1]*c+v[1]*s,lerp(a[2],b[2],f)+u[2]*c+v[2]*s]};
      for(let s=0;s<segs;s++){const f0=s/segs,f1=(s+1)/segs,cen=along((f0+f1)/2);
        for(let i=0;i<n;i++)M.face([at(f0,i),at(f0,i+1),at(f1,i+1),at(f1,i)],m,{smooth:n>6,inner:o.inner,bias:o.bias},cen)}
      if(o.caps!==false&&!o.inner)for(const[f,r]of[[0,r0],[1,r1]])
        if(r>.005)M.face(Array.from({length:n},(_,i)=>at(f,i)),o.cap||m,{bias:(o.bias||0)+.002},along(.5))},
    post(x,z,y0,y1,r0,r1,n,m,o){M.tube([x,y0,z],[x,y1,z],r0,r1,n,m,o)},
    /* a line drawn round the upright axis, a=0 facing the reader at azimuth az */
    arc(r,y,a0,a1,n,w,col,bias,az){const p=a=>[Math.sin(a-az)*r,y,Math.cos(a-az)*r];
      for(let i=0;i<n;i++)M.line(p(lerp(a0,a1,i/n)),p(lerp(a0,a1,(i+1)/n)),col,w,bias)},
    box(c,hx,hy,hz,m,o){const v=[];for(let i=0;i<8;i++)v.push([c[0]+(i&1?hx:-hx),c[1]+(i&2?hy:-hy),c[2]+(i&4?hz:-hz)]);
      for(const q of[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])M.face(q.map(i=>v[i]),m,o,c)},
    dome(c,r,n,m,o={},sy=1){const at=(j,i)=>{const e=j/3*PI/2,t=i/n*TAU;return[c[0]+Math.cos(t)*Math.cos(e)*r,c[1]+Math.sin(e)*r*sy,c[2]+Math.sin(t)*Math.cos(e)*r]};
      for(let j=0;j<3;j++)for(let i=0;i<n;i++)M.face([at(j,i),at(j,i+1),at(j+1,i+1),at(j+1,i)],m,{smooth:true,two:o.two,bias:o.bias},[c[0],c[1]-r*.3,c[2]])},
    /* fixed parts from a table. Each row: kind, material, numbers, then s(egments) b(ias) c(ap material).
       B box: centre, half sizes. T tube: end, end, radii, sides. P upright: x z y0 y1, radii, sides.
       D dome: centre, radius, sides. F flat sheet: corners. L line: end, end, width. */
    parts(table){for(const row of table.split(';')){
      const[kind,m,...rest]=row.trim().split(/\s+/),n=[],o={};
      for(const t of rest){if(t[0]==='s')o.segs=+t.slice(1);else if(t[0]==='b')o.bias=+t.slice(1);else if(t[0]==='c')o.cap=t.slice(1);else n.push(+t)}
      const v=i=>n.slice(i,i+3);
      if(kind==='B')M.box(v(0),...v(3),m,o);
      else if(kind==='T')M.tube(v(0),v(3),n[6],n[7],n[8],m,o);
      else if(kind==='P')M.post(...n,m,o);
      else if(kind==='D')M.dome(v(0),n[3],n[4],m,o);
      else if(kind==='L')M.line(v(0),v(3),m,n[6],o.bias);
      else{o.two=true;M.face(Array.from({length:n.length/3},(_,i)=>v(i*3)),m,o)}}}
  };
  return M}

/* signal data (illustrative) */
const NZ=Site.noise2(11),D=150,GAP0=88,GAP1=97,day=p=>clamp(Math.floor(p*(D-1)),0,D-1);
const RAIN=new Float32Array(D),MOI=[0,1,2].map(()=>new Float32Array(D));
'6 9 14 5 22 14 31 8 40 3 47 16 58 6 66 11 75 4 84 12 100 10 109 5 118 15 127 7 138 9'.split(' ').forEach((v,i,a)=>{if(i%2===0)RAIN[v]=+a[i+1]});
for(let d=0,v1=.16,v2=.2,v3=.24;d<D;d++){v1=v1*.94+RAIN[d]*.012+.012;v2+=(v1-v2)*.12-.0015;v3+=(v2-v3)*.05-.0008;MOI[0][d]=v1;MOI[1][d]=v2;MOI[2][d]=v3}
const wetness=(i,d)=>{const lo=Math.min(...MOI[i]);return(MOI[i][d]-lo)/(Math.max(...MOI[i])-lo)};
const HEAT=new Float32Array(D),CUM=new Float32Array(D);
for(let d=0,s=0;d<D;d++){const tmax=8+19*Math.sin(PI*(d+20)/180)+(NZ(d*.3,2)-.5)*8,tmin=tmax-11+(NZ(d*.3,9)-.5)*3;
  const ym=tmax>10?3.33*(tmax-10)-.084*(tmax-10)**2:0,yn=tmin>4.4?1.8*(tmin-4.4):0;
  HEAT[d]=Math.max(0,(ym+yn)/2);CUM[d]=s+=HEAT[d]}
const co2=t=>.78*(1-Math.exp(-t/3))+.22*t/24;

/* a corn blade's half width along its length, 0 to 1: clasping base, near parallel middle, long fine taper */
const strap=t=>t<.4?.8+.2*Math.sin(t/.4*PI/2):t<.6?1:Math.max(0,1-((t-.6)/.4)**1.35);
/* shared by the panels: a printed area (heavy crest, upright engraving down to the floor) and the month axis */
function area(t,x0,w,base,yOf,period,drop){t.fillStyle='#fff';
  for(let x=0;x<w;x+=2){const y=yOf(x);if(y==null)continue;t.fillRect(x0+x,y,2,drop-4);if(x%period<4)t.fillRect(x0+x,y+drop,2,Math.max(0,base-y-drop))}}
function months(ctx,c,x0,w,y){['MAY','JUN','JUL','AUG','SEP'].forEach((m,i)=>tx(ctx,m,x0+[0,31,61,92,123][i]/D*w+2,y,c.mute))}
/* a polyline path through f(x) */
function trace(t,x0,x1,step,f){for(let x=x0;x<=x1;x+=step)t.lineTo(x,f(x))}
function curve(t,w,x0,x1,step,f){t.strokeStyle='#fff';t.lineWidth=w;t.beginPath();trace(t,x0,x1,step,f);t.stroke()}

/* The seven. build(M,s) models it (s: p sweep 0..1, az, spin, v reading) and returns the recording point.
   art: ink (printed, revealed by the sweep), frame (labels and rules), over (live; returns the matching point).
   view: the azimuth and tilt that show the silhouette best. */
const INS=[
{short:'Drone',name:'RPAS drone with multispectral camera',view:[.5,.46],
 sense:'Light the eye cannot split: red, red-edge and near-infrared reflectance, turned into NDVI and NDRE maps. Healthy rows read dense; a stressed patch thins out, so you know where to walk first.',
 used:'Drone scouting over crop rows at Upside Robotics, flown under my Transport Canada pilot certificate (Basic Operations, RPAS).',
 spec:'Platform|Multirotor RPAS|Sensor|Multispectral|Product|NDVI · NDRE|Certified|Transport Canada',
 build(M,s){
  M.parts(`B w 0 0 0 .23 .075 .17;B g 0 .095 .02 .15 .025 .11;P k 0 -.07 .1 .2 .025 .025 8;
    T w -.3 -.46 -.34 -.3 -.46 .34 .028 .028 8 s3;T w .3 -.46 -.34 .3 -.46 .34 .028 .028 8 s3;
    T k 0 -.07 .05 0 -.17 .08 .04 .04 8;B g 0 -.25 .1 .17 .085 .09`);
  M.dome([0,.2,-.07],.1,14,'w',{},.7);
  const A=.66;
  for(const x of[-1,1])for(const z of[-1,1]){
    M.tube([x*.17,0,z*.12],[x*A,.03,z*A],.05,.038,8,'g',{segs:3});
    M.post(x*A,z*A,-.02,.13,.085,.075,12,'w');M.post(x*A,z*A,.13,.17,.03,.03,8,'k');
    const r=s.spin*3.5*x*z+(x>0?.6:-.4)+z*.5,cs=Math.cos(r),sn=Math.sin(r);
    for(const k of[1,-1]){const pt=(a,b)=>[x*A+(cs*a-sn*b)*k,.175,z*A+(sn*a+cs*b)*k];
      M.face([pt(.02,-.025),pt(.22,-.062),pt(.46,-.035),pt(.45,.012),pt(.2,.03),pt(.02,.022)],'w',{two:true,bias:.04})}
    M.tube([x*.14,-.06,z*.1],[x*.3,-.46,z*.22],.028,.022,6,'g',{segs:2})}
  for(const[x,y]of[[-.1,-.22],[0,-.22],[.1,-.22],[-.05,-.29],[.05,-.29]])M.tube([x,y,.19],[x,y,.225],.034,.034,10,'au',{bias:.05});
  const gx=lerp(-.62,.62,s.p),gy=-.82,gz=.3;
  M.line([0,-.3,.19],[gx,gy,gz],'au',1.6,.02);
  for(const d of[-.11,.11])M.line([0,-.3,.19],[gx+d,gy,gz],'w',.6);
  M.face([[gx-.11,gy,gz-.1],[gx+.11,gy,gz-.1],[gx+.11,gy,gz+.1],[gx-.11,gy,gz+.1]],'au',{two:true});
  return[gx,gy,gz]},
 art:{title:'NDVI · crop-row vigour',
  /* vigour 0..1: high base, a meandering swale, two potholes, tile-drain stripes, weak headland, tramlines */
  pots:[[.26,.68,.055,.13],[.84,.22,.04,.1]],
  vig(u,v,w,h,n){
    const d=(u-.58-.1*Math.sin(v*5.5+.6)-.04*Math.sin(v*14)+(NZ(u*5,v*5+7)-.5)*.07)/.036,swale=Math.exp(-d*d)*(.55+.45*Math.min(1,v*1.6));
    let pot=0;for(const q of this.pots){const du=(u-q[0]+(NZ(u*9+3,v*9)-.5)*.07)/q[2],dv=(v-q[1]+(NZ(u*9,v*9+5)-.5)*.14)/q[3];pot=Math.max(pot,Math.exp(-(du*du+dv*dv))*(1+(NZ(u*24,v*24)-.5)*.5))}
    pot=Math.min(1,pot);
    const stripe=Math.max(0,Math.cos((-u*w*.5+v*h*.866)/24*TAU)-.3)/.7,wet=clamp((Math.min(1,swale+pot)-.15)/.4,0,1);
    return .84+(NZ(u*3+3,v*2+1)-.5)*.12-.52*swale-.58*pot+.14*stripe*wet-(u<.045||u>.955?.1:0)-(n%24===10||n%24===14?.14:0)},
  field(g){return{x:g.x0,y:g.y0,w:g.x1-g.x0,h:g.y1-26-g.y0}},
  ink(t,g){const b=this.field(g);t.fillStyle='#fff';
    for(let y=b.y,n=0;y<b.y+b.h-6;y+=10,n++)for(let x=b.x,k=0;x<b.x+b.w;x+=4,k++){
      const v=this.vig((x-b.x)/b.w,(y-b.y)/b.h,b.w,b.h,n),w=Math.min(4,b.x+b.w-x);
      if(v>=.7)t.fillRect(x,y,w,k%5===4?4:6);else if(v>=.5)t.fillRect(x,y+2,w,4);else if((k+n)%3===0)t.fillRect(x,y+2,w,2)}},
  frame(ctx,g,c){const y=g.y1-8;for(let i=0;i<4;i++)box(ctx,c.fg,g.x0+34+i*14,y-i-1,12,i*2+2);
    tx(ctx,'LOW',g.x0,y,c.mute);tx(ctx,'HIGH NDVI',g.x0+96,y,c.mute)},
  over(ctx,g,c,p,fr){const b=this.field(g),q=this.pots[0],px=b.x+q[0]*b.w,py=b.y+q[1]*b.h;
    if(fr>px+30){ctx.strokeStyle=c.fg;ctx.lineWidth=1.5;ctx.strokeRect(px-b.w*.075,py-b.h*.16,b.w*.15,b.h*.32);
      txc(ctx,'LOW-VIGOUR POTHOLE · SCOUT FIRST',px,b.y+b.h-10,c.fg,b.x+2,b.x+b.w-2,c.bg)}
    const x=lerp(b.x+6,b.x+b.w-6,p),y=b.y+b.h*.46;
    rules(ctx,c.gold,2,[[x,b.y,x,b.y+b.h-24]]);return goldMark(ctx,c,x,y)}}},

{short:'LiDAR',name:'Airborne LiDAR (open data)',view:[.35,.34],
 sense:'A laser counting its own echoes. First returns catch the canopy, last returns reach bare earth, and the difference is height. Strip the trees and the drainage shows.',
 used:'Processed open-source LiDAR into the drainage and terrain dashboards I built (see the terrain lab above).',
 spec:'Source|Open airborne LiDAR|Returns|First · last|Derived|Bare-earth DEM|Tools|Python · SQL',
 build(M,s){
  M.parts(`B g 0 .86 0 .5 .05 .34;P w 0 0 .55 .68 .4 .26 18;P g 0 0 .49 .55 .45 .45 18;
    P w 0 0 .07 .2 .45 .45 18;P g 0 0 -.02 .07 .34 .45 18;B k 0 -.95 0 1.05 .09 .22`);
  M.post(0,0,.2,.49,.39,.39,18,'k',{caps:false});
  for(const x of[-.34,.34])for(const z of[-.18,.18])M.tube([x*.7,.64,z],[x,.82,z],.035,.035,6,'w');
  /* two crowns on the ground, so the first echo is not the last */
  const gy=-.86,trees=[[-.56,.3],[.46,.42]];
  for(const[x,h]of trees){M.post(x,0,gy,gy+h*.35,.03,.03,6,'g');M.post(x,0,gy+h*.3,gy+h,.19,.01,10,'w')}
  const hit=x=>trees.reduce((y,[at,h])=>{const d=Math.abs(x-at);return d<.19?Math.max(y,gy+h-h*.7*d/.19):y},gy);
  for(let k=-4;k<=4;k++)M.line([0,.02,0],[k*.23,hit(k*.23),0],'w',.55,-.02);
  const x=lerp(-.95,.95,s.p),y=hit(x),a=s.az+lerp(-1,1,s.p);
  M.line([0,.03,0],[x,y,0],'au',2,.3);M.box([x,y+.03,0],.045,.045,.045,'au',{bias:.35});
  M.box([Math.sin(-a)*.4,.34,Math.cos(a)*.4],.055,.09,.055,'au',{bias:.06});
  return[x,y,0]},
 art:{title:'LiDAR · first + last returns',
  gy(g,x){return g.y0+(g.y1-g.y0)*.8-16*NZ((x-g.x0)/(g.x1-g.x0)*3,.5)},
  /* each crown: centre x, half width, half height, centre y */
  crowns(g){const k=clamp((g.y1-g.y0)/250,1,2);
    return[[.12,.8],[.2,.62],[.28,1],[.36,.7],[.66,.9],[.74,.72],[.81,.85]].map(([u,s])=>{
      const x=g.x0+u*(g.x1-g.x0),ht=(44+s*40)*k,ry=ht*.38;return[x,(g.w<340?14:20)*k,ry,this.gy(g,x)-ht+ry]})},
  top(g,x){return this.crowns(g).reduce((t,[cx,rx,ry,cy])=>{const d=(x-cx)/rx;return Math.abs(d)<1?Math.min(t,cy-ry*Math.sqrt(1-d*d)):t},1e9)},
  ink(t,g){const soil=x=>this.gy(g,x);
    for(const[cx,rx,ry,cy]of this.crowns(g)){t.fillStyle='#fff';t.fillRect(cx-2,cy,4,soil(cx)-cy);
      t.save();t.beginPath();t.ellipse(cx,cy,rx,ry,0,0,TAU);t.fillStyle='#000';t.fill();t.clip();t.fillStyle='#fff';
      for(let y=cy-ry;y<cy+ry;y+=5){const f=(y-cy+ry)/(2*ry);t.fillRect(cx-rx,y,rx*(2-f*1.1),4.6*(1-f*.6))}t.restore()}
    t.save();t.beginPath();trace(t,g.x0,g.x1,4,soil);t.lineTo(g.x1,g.y1-12);t.lineTo(g.x0,g.y1-12);t.clip();
    const hatch=[];for(let x=g.x0-200;x<g.x1;x+=9)hatch.push([x,g.y1,x+120,g.y1-120]);rules(t,'#fff',2.4,hatch);t.restore();
    curve(t,5,g.x0,g.x1,4,soil);
    for(let x=g.x0+3;x<g.x1;x+=9){const y=this.top(g,x);if(y<soil(x)-6){t.fillStyle='#000';t.fillRect(x-3,y-7,8,8);t.fillStyle='#fff';t.fillRect(x-1,y-5,4,4)}}},
  frame(ctx,g,c){ctx.strokeStyle=c.fg;ctx.lineWidth=1.4;ctx.strokeRect(g.x0+.5,g.y0-3,5,5);tx(ctx,'FIRST RETURN (CANOPY)',g.x0+12,g.y0,c.mute);
    box(ctx,c.fg,g.x0,g.y0+12,7,7);tx(ctx,'LAST RETURN (BARE EARTH)',g.x0+12,g.y0+16,c.mute)},
  over(ctx,g,c,p,fr){const w=g.x1-g.x0,x=lerp(g.x0+2,g.x1-2,p),y=Math.min(this.top(g,x),this.gy(g,x));
    rules(ctx,c.gold,2,[[x,g.y0+28,x,y]]);
    const t0=g.x0+.28*w,top=this.top(g,t0);
    if(fr>t0+10){const base=this.gy(g,t0),ax=g.x0+.46*w;
      rules(ctx,c.fg,1,[[t0,top,ax+6,top],[ax,top,ax,base],[ax-4,base,ax+6,base]]);tx(ctx,'CANOPY HEIGHT',ax+10,(top+base)/2,c.fg,'left',c.bg)}
    if(fr>g.x0+.52*w+30)txc(ctx,'OPEN GROUND: FIRST = LAST',g.x0+.54*w+10,g.y1-4,c.fg,g.x0,g.x1,c.bg);
    return goldMark(ctx,c,x,y)}}},

{short:'Moisture',name:'Soil-moisture probe and data logger',view:[-.62,.44],
 sense:'Water content at stacked depths, logged all season. Rain hits the top trace first and reaches depth softened and late. A hole in the record is flagged, never quietly filled.',
 used:'Installed, calibrated and maintained the sensors, then downloaded the logger data and checked it for gaps and errors before analysis.',
 spec:'Depths|Stacked sensors|Logging|Continuous|QC|Gaps · errors|Checked|Before analysis',
 reading:p=>[0,1,2].map(i=>.12+.88*wetness(i,day(p))),
 build(M,s){
  [[-.28,0,'topsoil'],[-.68,-.28,'sub'],[-1,-.68,'parent']].forEach(([y0,y1,m])=>{const y=(y0+y1)/2,h=(y1-y0)/2-.008;
    M.box([0,y,-.36],.9,h,.3,m);M.box([-.6,y,.24],.3,h,.3,m)});
  const r=Site.rng(4);
  for(let i=0;i<26;i++){const y=-.72-r()*.24,x=-.25+r()*1.1;M.line([x,y,-.055],[x+.035,y,-.055],'k',1.4,.05)}
  for(let i=0;i<34;i++){const x=-.86+r()*1.72,z=-.62+r()*.5;M.line([x,0,z],[x+(r()-.5)*.06,.07+r()*.05,z],'w',.8,.02)}
  M.parts(`P w .02 .14 -.94 .34 .065 .065 12 s6 b.06;P g .02 .14 -1.02 -.94 .008 .065 10 b.06;
    B w .02 .48 .14 .2 .15 .13 b.08;B k .02 .48 .275 .1 .06 .004 b.1;P g -.55 -.35 0 .62 .03 .03 8 s2;
    F k -.86 .58 -.22 -.24 .58 -.22 -.24 .82 -.5 -.86 .82 -.5;L w -.86 .7 -.36 -.24 .7 -.36 .8 b.03;L w -.55 .55 -.35 -.15 .45 .1 .8`);
  [-.16,-.48,-.84].forEach((y,i)=>{M.post(.02,.14,y-.05,y+.05,.095,.095,12,'k',{bias:.1});
    M.box([.16+s.v[i]*.34,y,.14],s.v[i]*.34,.033,.03,'au',{bias:.14})});
  for(let i=0;i<=4;i++){const x=-.86+i*.155;M.line([x,.58,-.22],[x,.82,-.5],'w',.8,.03)}
  return[.16+s.v[0]*.68,-.16,.14]},
 art:{title:'Soil moisture · three depths',
  geo(g){return{px0:g.x0+38,pw:g.x1-g.x0-38,bh:(g.y1-g.y0-38)/3}},
  y(g,i,d){const q=this.geo(g);return g.y0+i*(q.bh+8)+q.bh-8-wetness(i,d)*(q.bh-22)},
  ink(t,g){const q=this.geo(g),dw=q.pw/D;t.fillStyle='#fff';
    RAIN.forEach((r,d)=>{if(r)t.fillRect(q.px0+d*dw-1,g.y0,4,r*1.1)});
    for(let i=0;i<3;i++)area(t,q.px0,q.pw,g.y0+i*(q.bh+8)+q.bh,x=>{const d=Math.min(D-1,Math.floor(x/dw));return d>=GAP0&&d<=GAP1?null:this.y(g,i,d)},6+i*2,9)},
  frame(ctx,g,c){const q=this.geo(g);
    ['10 CM','30 CM','60 CM'].forEach((s,i)=>{const t=g.y0+i*(q.bh+8)+q.bh;box(ctx,c.fg,q.px0,t,q.pw,1.5);tx(ctx,s,g.x0,t-8,c.fg)});
    months(ctx,c,q.px0,q.pw,g.y1-7)},
  over(ctx,g,c,p,fr){const q=this.geo(g),x0=q.px0+GAP0/D*q.pw,x1=q.px0+(GAP1+1)/D*q.pw,d=day(p),x=q.px0+d/D*q.pw,gap=d>=GAP0&&d<=GAP1;
    if(fr>x1){ctx.strokeStyle=c.fg;ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.strokeRect(x0+.5,g.y0+.5,x1-x0,3*q.bh+8);ctx.setLineDash([]);
      txc(ctx,'LOGGER GAP · FLAGGED, NOT FILLED',(x0+x1)/2,g.y0+q.bh*.45,c.fg,q.px0,g.x1,c.bg)}
    rules(ctx,c.gold,1.5,[[x,g.y0,x,g.y1-20]]);
    if(!gap)for(let i=0;i<3;i++)goldMark(ctx,c,x,this.y(g,i,d));
    return[x,gap?g.y0+q.bh*.4:this.y(g,0,d)]}}},

{short:'Weather',name:'Weather station (anemometer, rain gauge)',view:[.2,.26],
 sense:'Temperature collected day by day becomes crop heat units: a staircase that says how far the season has come and which fields are ahead.',
 used:'Installed and maintained weather stations; their data fed the team\'s heat-unit tracking and my nitrogen tools.',
 spec:'Sensors|Wind · rain · temp|Product|Weather record|Used for|Field decisions|Upkeep|Installed · maintained',
 reading:p=>[CUM[day(p)]/CUM[D-1]],
 build(M,s){
  M.parts(`P w 0 0 -.55 .94 .045 .045 10 s8;T g -.6 .9 0 .6 .9 0 .028 .028 6 s6;P w -.6 0 .9 1.1 .025 .025 8;
    P w .6 0 .9 1.12 .022 .022 8;T w .28 1.12 0 .92 1.12 0 .018 .018 6 s3;F w .2 1.12 0 .34 1.2 0 .34 1.04 0;
    F w .72 1.12 0 .98 1.33 0 1.04 1.33 0 1.04 .94 0 .95 .94 0;T g 0 .3 .02 0 .34 .28 .022 .022 6;
    T g 0 -.05 0 .48 -.05 .1 .022 .022 6 s2;P w .52 .1 -.3 .08 .14 .14 14;P g .52 .1 .08 .2 .14 .21 14 cink;
    B g -.02 -.24 .13 .17 .19 .09;B k -.02 -.2 .225 .1 .06 .004 b.02;B k -.42 .12 .2 .075 .46 .02;L w -.2 .2 .12 -.42 .2 .18 1.4`);
  for(const a of[90,210,330]){const x=Math.cos(a*PI/180)*.62,z=Math.sin(a*PI/180)*.62;
    M.tube([0,-.35,0],[x,-1,z],.03,.03,6,'g',{segs:3});M.post(x,z,-1.02,-.98,.07,.07,10,'w')}
  for(let i=0;i<3;i++){const a=s.spin+i*TAU/3,x=-.6+Math.cos(a)*.27,z=Math.sin(a)*.27;
    M.line([-.6,1.08,0],[x,1.08,z],'w',1.6);M.dome([x,1.05,z],.1,10,'w',{two:true})}
  for(let i=0;i<5;i++){const y=.2+i*.085;M.post(0,.3,y,y+.035,i===4?.16:.19,.14,16,'w')}
  const h=.06+.7*s.v[0];
  M.box([-.42,-.3+h/2,.24],.036,h/2,.012,'au',{bias:.05});M.dome([-.42,-.36,.24],.08,10,'au',{bias:.08});
  for(let i=0;i<=5;i++){const y=-.24+i*.13;M.line([-.375,y,.23],[-.335,y,.23],'w',1,.06)}
  return[-.42,-.3+h,.24]},
 art:{title:'Crop heat units · day by day',
  geo(g){const px0=g.x0+40,py0=g.y0+18,py1=g.y1-24,top=Math.ceil(CUM[D-1]/500)*500;return{px0,pw:g.x1-px0,py0,py1,top,Y:v=>py1-v/top*(py1-py0)}},
  ink(t,g){const q=this.geo(g),bw=q.pw/D;
    area(t,q.px0,q.pw,q.py1,x=>q.Y(CUM[Math.min(D-1,Math.floor(x/bw))]),8,10);
    t.fillStyle='#000';t.fillRect(q.px0,q.py1-46,q.pw,46);t.fillStyle='#fff';
    for(let d=0;d<D;d+=2){const h=HEAT[d]*1.1;t.fillRect(q.px0+d*bw,q.py1-h,Math.max(2,bw),h)}},
  frame(ctx,g,c){const q=this.geo(g);
    for(let v=0;v<=q.top;v+=500){box(ctx,c.line2,q.px0-6,q.Y(v),6,1.5);tx(ctx,String(v),g.x0,q.Y(v),c.mute)}
    box(ctx,c.fg,q.px0,q.py1+1,q.pw,2);months(ctx,c,q.px0,q.pw,g.y1-8);
    tx(ctx,'EXAMPLE: CUMULATIVE CHU',q.px0+8,q.py0,c.fg,'left',c.bg)},
  over(ctx,g,c,p){const q=this.geo(g),d=day(p),x=q.px0+(d+.5)*q.pw/D,y=q.Y(CUM[d]);
    goldMark(ctx,c,x,y);txc(ctx,'DAY '+(d+1)+' · '+Math.round(CUM[d])+' CHU',x-40,Math.max(q.py0+18,y-20),c.gold,q.px0,g.x1,c.bg);return[x,y]}}},

{short:'Core',name:'Soil probe and core sampler',view:[.3,.22],
 sense:'A column of ground read top to bottom: dark organic topsoil, banded subsoil, pale parent material. The ID tag matters as much as the soil.',
 used:'Soil sampling across farm sites with consistent labelling; sample IDs logged before leaving the field. The same chain of custody carries into excess-soil work at Amrize in 2027.',
 spec:'Sample|Soil core|Record|ID logged in field|Label|Consistent protocol|Chain|Field to lab',
 build(M,s){
  M.parts(`T k -.5 1.04 0 -.2 1.04 0 .085 .085 12;T k .2 1.04 0 .5 1.04 0 .085 .085 12;T w -.2 1.04 0 .2 1.04 0 .055 .055 10;
    P w 0 0 .56 1.01 .06 .06 10 s3;B w .3 .55 0 .24 .03 .07;P w 0 0 .52 .6 .27 .1 16;
    P topsoil 0 0 .17 .5 .19 .19 16;P sub 0 0 -.39 .17 .19 .19 16;P parent 0 0 -.88 -.39 .19 .19 16`);
  /* the barrel: only its far wall, so the core lies open whichever way it turns */
  M.post(0,0,-.9,.52,.28,.28,18,'k',{inner:true,segs:8,bias:-.4});
  for(const a of[-PI/2,PI/2]){const x=Math.sin(a-s.az)*.28,z=Math.cos(a-s.az)*.28;M.line([x,-.9,z],[x,.52,z],'w',2,.3)}
  for(const y of[.17,-.39])M.arc(.194,y,-1.6,1.6,16,1.6,'w',.14,s.az);
  M.post(0,0,-1.08,-.9,.17,.29,18,'w',{caps:false});
  const y=.5-1.36*s.p;M.post(0,0,y-.028,y+.028,.33,.33,18,'au',{caps:false,bias:.02});
  return[.33*Math.cos(s.az),y,.33*Math.sin(s.az)]},
 art:{title:'Soil core · horizons + chain of custody',down:true,
  geo(g){const w=g.w<340?48:clamp((g.x1-g.x0)*.2,56,100),x=g.x0+30,y=g.y0+2,H=g.y1-38-y;return{w,x,y,H,at:f=>y+H*f}},
  ink(t,g){const{x:x0,w,y,at}=this.geo(g),r=Site.rng(21),yA=at(.25),yB=at(.65),y1=at(1);
    const wave=(v,x)=>v+4*Math.sin((x-x0)*.11);
    const zone=(a,b,fill)=>{t.save();t.beginPath();trace(t,x0,x0+w,3,x=>a===y?a:wave(a,x));for(let x=x0+w;x>=x0;x-=3)t.lineTo(x,b===y1?b:wave(b,x));t.clip();t.fillStyle=t.strokeStyle='#fff';fill();t.restore()};
    zone(y,yA,()=>{for(let i=0;i<w*(yA-y)/90;i++)t.fillRect(x0+r()*w,y+r()*(yA-y),4,3)});
    zone(yA,yB,()=>{const beds=[];for(let v=yA-w;v<yB+w;v+=12)beds.push([x0,v,x0+w,v+w*.45]);rules(t,'#fff',5,beds)});
    zone(yB,y1,()=>{t.fillRect(x0,yB-8,w,y1-yB+8);t.fillStyle='#000';for(let i=0;i<24;i++){t.beginPath();t.ellipse(x0+r()*w,yB+8+r()*(y1-yB-10),3+r()*6,2+r()*4,r(),0,TAU);t.fill()}});
    t.fillStyle='#000';for(let v=y;v<y1;v+=5)t.fillRect(x0+w*.74,v,w*.26,2.4);
    for(const v of[yA,yB])curve(t,3,x0,x0+w,3,x=>wave(v,x));
    t.strokeRect(x0,y,w,y1-y)},
  frame(ctx,g,c){const q=this.geo(g),lx=q.x+q.w+10;
    for(let i=0;i<=10;i++){rules(ctx,c.fg,1,[[q.x-(i%2?4:7),q.at(i/10),q.x,q.at(i/10)]]);if(i%2===0)tx(ctx,String(i*10),g.x0-2,q.at(i/10),c.mute)}
    rules(ctx,c.line2,1,[.25,.65].map(f=>[q.x+q.w,q.at(f),g.x1,q.at(f)]),[3,3]);
    [['A · TOPSOIL','0-25 CM',0],['B · SUBSOIL','25-65 CM',.25],['C · PARENT MATERIAL','65-100 CM',.65]].forEach(([name,depth,f])=>{
      tx(ctx,name,lx,q.at(f)+11,c.fg);tx(ctx,depth,lx,q.at(f)+26,c.mute)});
    const ty=q.at(.84);rules(ctx,c.fg,1,[[q.x+q.w,ty+16,lx-2,ty+16]]);
    tx(ctx,'SAMPLE ID',lx,ty+9,c.mute);tx(ctx,'SITE-C3-D1',lx,ty+23,c.fg);
    box(ctx,c.line2,g.x0,g.y1-24,g.x1-g.x0,1);
    ['1 LOG ID','2 LABEL','3 BAG','4 LAB'].forEach((s,i)=>tx(ctx,s,g.x0+i*(g.x1-g.x0)/4+4,g.y1-12,c.fg))},
  over(ctx,g,c,p){const q=this.geo(g),bw=(g.x1-g.x0)/4,y=q.at(p);
    box(ctx,c.gold,g.x0+Math.min(3,Math.floor(p*4.2))*bw,g.y1-25,bw-8,3);
    box(ctx,c.bg,q.x-3,y-4,q.w+6,8);box(ctx,c.gold,q.x-3,y-2,q.w+6,4);return[q.x,y]}}},

{short:'Solvita',name:'Solvita CO2 jar test',view:[0,.34],
 sense:'A fresh field core sealed in a jar with a gel probe. The probe changes colour with the CO2 the living soil breathes out: 215 readings across 37 fields.',
 used:'One of the lab measures in the soil-health trial I designed and led, testing whether precision fertilizing changes soil biology.',
 spec:'Measures|Soil respiration|Method|Fresh-core jar|Readout|Gel colour step|Trial|Precision fertilizing',
 reading:p=>[Math.min(5,Math.floor(co2(p*24)*5.99))],
 build(M,s){
  const prof=[[.58,-.95],[.66,-.85],[.66,.28],[.6,.42],[.47,.52],[.47,.68]],ca=Math.cos(s.az),sa=Math.sin(s.az);
  const at=(a,r,y)=>[Math.sin(a-s.az)*r,y,Math.cos(a-s.az)*r];
  for(let i=1;i<prof.length;i++){const[r0,y0]=prof[i-1],[r1,y1]=prof[i];
    M.tube([0,y0,0],[0,y1,0],r0,r1,22,'void',{inner:true,bias:-1});
    for(const a of[-PI/2,PI/2])M.line(at(a,r0,y0),at(a,r1,y1),'w',2.4,.8)}
  for(const[r,y,w]of[[.66,-.85,1],[.58,-.95,2],[.47,.56,1.6],[.47,.68,1.6]])M.arc(r,y,-PI/2,PI/2,18,w,'w',.3,s.az);
  for(const[a,w]of[[-1.02,3.4],[-.86,1.2]])M.line(at(a,.665,-.68),at(a,.665,.2),'w',w,.9);
  M.post(0,0,-.92,-.58,.56,.54,20,'sub',{cap:'topsoil',bias:-.2});
  const r=Site.rng(9);
  for(let i=0;i<34;i++){const a=r()*TAU,d=Math.sqrt(r())*.47;M.dome([Math.cos(a)*d,-.58,Math.sin(a)*d],.055+r()*.05,7,r()<.6?'topsoil':'sub',{},1.1)}
  M.parts('P w 0 0 .71 .9 .53 .53 26 cg;P g 0 0 -.6 -.34 .035 .035 8');
  for(let i=0;i<30;i++){const a=i/30*TAU,x=Math.cos(a)*.534,z=Math.sin(a)*.534;M.line([x,.73,z],[x,.88,z],'k',1,.03)}
  const q=(u,y,d=0)=>[u*ca-d*sa,y,u*sa+d*ca],quad=(u,y0,y1,d)=>[q(-u,y0,d),q(u,y0,d),q(u,y1,d),q(-u,y1,d)];
  M.face(quad(.19,-.34,.34,0),'w',{two:true,bias:.3});
  for(let i=0;i<6;i++){const y=-.3+i*.103;M.face(quad(.14,y,y+.082,.012),i<=s.v[0]?'au':'ink',{two:true,bias:.36})}
  return q(.19,-.26+s.v[0]*.103,.02)},
 art:{title:'Solvita · CO2 jar test',
  geo(g){const px0=g.x0+8,py0=g.y0+6,sy0=g.y1-46,py1=sy0-46;return{px0,pw:g.x1-px0,py0,py1,sy0,sw:(g.x1-g.x0)/6,Y:v=>py1-v*(py1-py0-30)}},
  ink(t,g){const q=this.geo(g);area(t,q.px0,q.pw,q.py1,x=>q.Y(co2(x/q.pw*24)),10,11)},
  frame(ctx,g,c){const q=this.geo(g);box(ctx,c.fg,q.px0-2,q.py0,2,q.py1-q.py0);box(ctx,c.fg,q.px0-2,q.py1,q.pw+2,2);
    tx(ctx,'SEALED',q.px0,q.py1+13,c.mute);tx(ctx,'12 H',q.px0+q.pw*.5,q.py1+13,c.mute,'center');tx(ctx,'24 H',g.x1,q.py1+13,c.mute,'right');
    tx(ctx,'CO2 RELEASED',q.px0+8,q.py0+6,c.fg,'left',c.bg);
    tx(ctx,'GEL PROBE COLOUR STEP',g.x0,q.sy0-12,c.mute);
    for(let i=0;i<6;i++){const x=g.x0+i*q.sw,w=q.sw-4;ctx.strokeStyle=c.fg;ctx.lineWidth=1;ctx.strokeRect(x+.5,q.sy0+.5,w-1,23);
      if(i)for(let y=q.sy0+2;y<q.sy0+21;y+=5)box(ctx,c.fg,x,y,w,i*.9);
      tx(ctx,String(i),x+w/2,q.sy0+36,c.mute,'center')}},
  over(ctx,g,c,p){const q=this.geo(g),v=co2(p*24),x=q.px0+p*q.pw,y=q.Y(v)+3;
    goldMark(ctx,c,x,y);ctx.strokeStyle=c.gold;ctx.lineWidth=3;ctx.strokeRect(g.x0+Math.min(5,Math.floor(v*5.99))*q.sw,q.sy0-1,q.sw-4,26);return[x,y]}}},

{short:'Leaf',name:'Plant tissue sample (ear leaf)',view:[.42,.8],
 sense:'The plant as its own sensor. The whole ear leaf goes to the lab and comes back as a nitrogen reading to set against a reference band.',
 used:'Plant-tissue sampling alongside soil sampling on farm sites.',
 spec:'Sample|Whole ear leaf|Analysis|Lab|Readout|Nitrogen %|Record|Sample ID',
 build(M,s){
  /* a corn leaf, whole from collar to tip: long narrow blade, shallow fold, broad pale midrib, the tip drooping.
     It comes away from the stalk at the collar, carrying its sample tag. */
  const away=.16*Site.smooth(0,.5,s.p);
  const N=30,X=t=>-1.3+away+2.8*t,Y=t=>.62*Math.sin(PI*.9*t)-.42*t**3,W=t=>.14*strap(t)*(1+.07*Math.sin(t*41));
  const pt=(i,f,up=0)=>{const t=i/N;return[X(t),Y(t)+Math.abs(f)*W(t)*.18+up,f*W(t)]};
  for(let i=0;i<N;i++){
    for(const[a,b]of[[-1,-.5],[-.5,0],[0,.5],[.5,1]])M.face([pt(i,a),pt(i+1,a),pt(i+1,b),pt(i,b)],'k',{two:true,smooth:true});
    const side=(j,k)=>[X(j/N),Y(j/N)+W(j/N)*.02+.012,k*.032*(1-j/N*.85)];
    M.face([side(i,-1),side(i+1,-1),side(i+1,1),side(i,1)],'p',{two:true,smooth:true,bias:.14});
    for(const f of[-1,1])M.line(pt(i,f,.006),pt(i+1,f,.006),'w',1.4,.05);
    for(const f of[-.66,-.34,.34,.66])M.line(pt(i,f,.008),pt(i+1,f,.008),'w',1,.05)}
  /* the margins turn over in three places and show the darker underside */
  for(const[j,f]of[[7,-1],[14,1],[21,-1]])for(let i=j;i<j+4;i++){const d=k=>.75*Math.sin(PI*(k-j)/4);
    M.face([pt(i,f,.02),pt(i+1,f,.02),pt(i+1,f*(1-d(i+1)),.05),pt(i,f*(1-d(i)),.05)],'ink',{two:true,smooth:true,bias:.2});
    M.line(pt(i,f*(1-d(i)),.052),pt(i+1,f*(1-d(i+1)),.052),'w',1.4,.24)}
  for(const f of[-1,1])M.dome([X(.012),Y(.012),f*W(0)],.045,8,'p',{two:true,bias:.2},.4);
  M.tube([-1.55,-.55,0],[-1.47,.3,0],.075,.06,8,'g',{segs:4});
  M.line(pt(0,-1.9,.03),pt(0,1.9,.03),'au',3.4,.3);
  const tag=[X(0)+.34,-.5,.34];
  M.line(pt(1,.8),[tag[0]-.22,tag[1],tag[2]],'w',1.2,.3);
  M.face([[-.22,0],[-.12,.13],[.27,.13],[.27,-.13],[-.12,-.13]].map(q=>[tag[0]+q[0],tag[1]+q[1],tag[2]]),'p',{two:true,bias:.3});
  for(const[y,x1]of[[.045,.21],[-.045,.13]])M.line([tag[0]-.07,tag[1]+y,tag[2]+.005],[tag[0]+x1,tag[1]+y,tag[2]+.005],'k',2,.34);
  return tag},
 art:{title:'Leaf tissue · nitrogen reading',
  geo(g){const gh=g.y1-g.y0,x0=g.x0+6,x1=g.x1-10;return{cy:g.y0+gh*.3,hh:Math.min(gh*.6,(g.x1-g.x0)*.62),x0,x1,ny:g.y1-18,N:v=>x0+(v-1.5)/3*(x1-x0)}},
  /* a point on the drawn blade: u along it, f across it */
  at(g,u,f){const q=this.geo(g),L=g.x1-g.x0;
    return[g.x0+u*L,q.cy-L*.17*Math.sin(PI*.9*u)+L*.13*u**3+f*L/20*strap(u)*(1+.07*Math.sin(u*47+f))]},
  ink(t,g){const n=60,run=(f,from,to)=>{for(let i=from;i!==to;i+=Math.sign(to-from))t.lineTo(...this.at(g,i/n,f))};
    const stroke=(col,w,f,a,b)=>{t.strokeStyle=col;t.lineWidth=w;t.beginPath();run(f,a,b);t.stroke()};
    for(const[f,col]of[[-1,'#fff'],[1,'#000']]){t.beginPath();run(0,0,n+1);run(f,n,-1);t.fillStyle=col;t.fill()}
    for(const f of[-.7,-.45])stroke('#000',1.6,f,1,n-1);
    for(const f of[.35,.62,.9])stroke('#fff',1.8,f,1,n-1);
    /* margins turned over, underside dark with a pale fold */
    for(const[a,b,s]of[[13,22,-1],[27,38,1],[41,49,-1]]){
      const fold=i=>this.at(g,i/n,s*(1-.8*Math.sin(PI*(i-a)/(b-a))));
      t.beginPath();for(let i=a;i<=b;i++)t.lineTo(...this.at(g,i/n,s*1.08));for(let i=b;i>=a;i--)t.lineTo(...fold(i));t.fillStyle='#000';t.fill();
      t.strokeStyle='#fff';t.lineWidth=2.4;t.beginPath();for(let i=a;i<=b;i++)t.lineTo(...fold(i));t.stroke();
      t.lineWidth=1.4;t.beginPath();for(let i=a;i<=b;i++)t.lineTo(...this.at(g,i/n,s*1.08));t.stroke()}
    /* auricles, then the midrib: thick at the base, fading to the tip */
    const L=g.x1-g.x0;t.fillStyle='#fff';
    for(const s of[-1,1]){t.beginPath();t.arc(...this.at(g,.012,s*.85),L/66,0,TAU);t.fill()}
    for(const[col,k]of[['#000',L/65+3],['#fff',L/100+1]]){t.fillStyle=col;t.beginPath();
      for(let i=0;i<=n;i++){const p=this.at(g,i/n,0);t.lineTo(p[0],p[1]-k*(1-i/n))}
      for(let i=n;i>=0;i--){const p=this.at(g,i/n,0);t.lineTo(p[0],p[1]+k*(1-i/n)+.5)}
      t.fill()}},
  frame(ctx,g,c){const q=this.geo(g);box(ctx,c.fg,q.x0,q.ny,q.x1-q.x0,2);
    for(let v=1.5;v<=4.5;v+=.5)box(ctx,c.fg,q.N(v),q.ny,1.5,v%1?3:6);
    for(let v=2;v<=4;v++)tx(ctx,v.toFixed(1),q.N(v),q.ny+15,c.mute,'center');
    tx(ctx,'LEAF N, % OF DRY MATTER',q.x0,q.ny-52,c.mute);
    /* Ontario: 2.5 critical, 3.5 maximum normal, ear leaf at silking (fieldcropnews.com, Table 1) */
    box(ctx,c.fg,q.N(2.5),q.ny-9,q.N(3.5)-q.N(2.5),5);
    txc(ctx,'NORMAL AT SILKING',q.N(3),q.ny-22,c.fg,q.x0,q.x1)},
  over(ctx,g,c,p){const q=this.geo(g),v=1.6+1.8*p,x=q.N(v);
    /* the cut at the collar, and the tag tied just inside it */
    const base=this.at(g,0,0),next=this.at(g,.02,0),an=Math.atan2(next[1]-base[1],next[0]-base[0]),R=(g.x1-g.x0)/20*1.5,
      nx=-Math.sin(an)*R,ny=Math.cos(an)*R,top=[base[0]-nx+3,base[1]-ny],bot=[base[0]+nx+3,base[1]+ny],knot=this.at(g,.05,.8),tw=76,tX=knot[0]+6,tY=knot[1]+24;
    rules(ctx,c.bg,7,[[top[0]-3,top[1],bot[0]-3,bot[1]]]);rules(ctx,c.gold,3,[[top[0]-3,top[1],bot[0]-3,bot[1]]]);
    rules(ctx,c.fg,1.2,[[...knot,tX+8,tY]]);
    ctx.fillStyle=c.fg;ctx.beginPath();ctx.moveTo(tX,tY+9);ctx.lineTo(tX+9,tY);ctx.lineTo(tX+tw,tY);ctx.lineTo(tX+tw,tY+18);ctx.lineTo(tX+9,tY+18);ctx.fill();
    tx(ctx,'SAMPLE ID',tX+10,tY+9.5,c.bg);
    ctx.fillStyle=c.gold;
    ctx.beginPath();ctx.moveTo(x,q.ny+1);ctx.lineTo(x-7,q.ny-11);ctx.lineTo(x+7,q.ny-11);ctx.fill();
    tx(ctx,'N '+v.toFixed(1)+' %',x,q.ny-37,c.gold,v>3.6?'right':'center',c.bg);return[x,q.ny-8]}}}
];

/* a tiny 1-bit rasteriser: no anti-aliasing to mud the edges. B holds 0 paper, 1 ink, 2 gold per art pixel */
let B=new Uint8Array(1),TN=new Float32Array(1),AU=new Uint8Array(1),BW=0,BH=0;
const xs=new Float32Array(48);
/* ink: a number, or a function of (x,y) */
function poly(q,ink){
  let y0=1e9,y1=-1e9;for(const p of q){if(p[1]<y0)y0=p[1];if(p[1]>y1)y1=p[1]}
  const fn=typeof ink==='function';
  for(let y=Math.max(0,Math.ceil(y0-.5)),ye=Math.min(BH-1,Math.floor(y1-.5));y<=ye;y++){
    const Y=y+.5;let n=0;
    for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[j],b=q[i];
      if((a[1]<=Y)!==(b[1]<=Y)){const x=a[0]+(Y-a[1])/(b[1]-a[1])*(b[0]-a[0]);let k=n++;while(k>0&&xs[k-1]>x){xs[k]=xs[k-1];k--}xs[k]=x}}
    for(let k=0;k+1<n;k+=2)for(let x=Math.max(0,Math.ceil(xs[k]-.55)),xe=Math.min(BW-1,Math.floor(xs[k+1]-.45));x<=xe;x++)B[y*BW+x]=fn?ink(x,y):ink}
}
function stroke(a,b,w,ink,dash){
  const dx=b[0]-a[0],dy=b[1]-a[1];
  if(w>1.3){const l=Math.hypot(dx,dy)||1,nx=-dy/l*w/2,ny=dx/l*w/2,ex=dx/l*w*.35,ey=dy/l*w*.35;
    poly([[a[0]+nx-ex,a[1]+ny-ey],[b[0]+nx+ex,b[1]+ny+ey],[b[0]-nx+ex,b[1]-ny+ey],[a[0]-nx-ex,a[1]-ny-ey]],ink);return}
  const L=Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)))||1;
  for(let i=0;i<=L;i++){if(dash&&i%6>2)continue;const x=Math.floor(a[0]+dx*i/L),y=Math.floor(a[1]+dy*i/L);if(x>=0&&y>=0&&x<BW&&y<BH)B[y*BW+x]=ink}
}
const ring=(q,w,ink)=>{for(let i=0,j=q.length-1;i<q.length;j=i++)stroke(q[j],q[i],w,ink)};
/* topsoil: dark crumb; subsoil: slanted beds; parent: pale with stones. Lit and shaded states */
const SOILS=[0,1].map(dim=>[
  (x,y)=>{const u=x%7,v=y%7;return(v===1&&(u===1||u===2))||(!dim&&v>3&&v<6&&u>3&&u<6)?1:0},
  (x,y)=>(x+y)%6<(dim?1:3)?1:0,
  dim?(x,y)=>y%3?0:1:(x,y)=>{const u=x%9,v=y%9;return(u>1&&u<4&&v>1&&v<4)||(v===6&&u>5&&u<8)?0:1}]);

let idx=0,az=0,tilt=.46,T=0,raf=0,last=0,drawn=0,vis=false,pend=false,near=false;
let R3={x:0,y:0,w:0,h:0},RA={x:0,y:0,w:0,h:0},cKey='',FIT=null,mark=[0,0];
const SWEEP=8.5,artF=document.createElement('canvas'),PM=Site.ink(2),PA=Site.ink(2);

const btns=INS.map((ins,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-pressed','false');
  b.innerHTML='<b>'+(i+1)+'</b><span>'+ins.short+'</span>';b.addEventListener('click',()=>select(i));segEl.appendChild(b);return b});
function setCaption(){
  const ins=INS[idx];
  $('sens-no').textContent='Plate '+(idx+1)+' of '+INS.length;$('sens-name').textContent=ins.name;
  $('sens-sense').textContent=ins.sense;$('sens-used').textContent=ins.used;
  $('sens-spec').innerHTML=ins.spec.replace(/([^|]+)\|([^|]+)\|?/g,'<div><dt>$1</dt><dd>$2</dd></div>');
  btns.forEach((b,i)=>b.setAttribute('aria-pressed',i===idx));
}
/* one sweep: frames are asked for only while it plays on screen; at rest there are none */
function tick(t){
  raf=0;
  if(!vis||!Site.motion||Site.view!=='codex'||document.hidden||T>=SWEEP){last=0;return}
  if(!last||t-last>=70){T=Math.min(SWEEP,T+(last?Math.min(.1,(t-last)/1000):0));last=t;render()}
  run()}
function run(){if(!raf&&near)raf=requestAnimationFrame(tick)}
function play(){T=0;last=0;schedule();run()}
/* one redraw, no sooner than 80 ms after the last; a turn repaints the model side only */
let whole=false;
function schedule(turnOnly){
  if(turnOnly!==true)whole=true;
  if(pend||!near)return;pend=true;
  setTimeout(()=>requestAnimationFrame(()=>{pend=false;const all=whole;whole=false;render(!all)}),Math.max(0,80-(performance.now()-drawn)))}
function select(i,focusBtn){
  idx=(i+INS.length)%INS.length;[az,tilt]=INS[idx].view;cKey='';setCaption();
  if(focusBtn)btns[idx].focus({preventScroll:true});play()}
const step=e=>e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
segEl.addEventListener('keydown',e=>{const d=step(e)||(e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0);if(d){e.preventDefault();select(idx+d,true)}});
cv.addEventListener('keydown',e=>{const d=step(e),tip=e.key==='ArrowUp'?-.05:e.key==='ArrowDown'?.05:0;
  if(d){e.preventDefault();select(idx+d)}else if(tip){e.preventDefault();tilt=clamp(tilt+tip,.1,.9);schedule(true)}});
Site.drag(cv,{onDrag(dx,dy,e){az+=dx*.011;if(e&&e.pointerType==='mouse')tilt=clamp(tilt-dy*.004,.1,.9);schedule(true)},onTap:play});

/* layout + caches: two halves, side by side or stacked */
function gOf(){const pad=R3.x===RA.x?8:26;return{x0:pad,y0:40,x1:RA.w-8,y1:RA.h-30,w:RA.w,h:RA.h}}
function buildCaches(w,h,dpr,c){
  if(w>=680){const half=Math.round(w*.5);R3={x:0,y:0,w:half,h};RA={x:half,y:0,w:w-half,h}}
  else{const t=Math.round(h*.48);R3={x:0,y:0,w,h:t};RA={x:0,y:t,w,h:h-t}}
  /* how large the model can stand, whichever way it is turned */
  const M=Mesh(),art=INS[idx].art,g=gOf();INS[idx].build(M,{p:0,az:0,v:[.5,.5,.5],spin:0});
  const rim=M.F.flatMap(f=>f.p);
  FIT={rim,rad:Math.max(...rim.map(p=>Math.hypot(p[0],p[2]))),y0:Math.min(...rim.map(p=>p[1]))};
  PM.size(R3.w,R3.h);PA.size(RA.w,RA.h);
  if(PM.W!==BW||PM.H!==BH){BW=PM.W;BH=PM.H;B=new Uint8Array(BW*BH);TN=new Float32Array(BW*BH);AU=new Uint8Array(BW*BH)}
  const t=PA.g;t.setTransform(1,0,0,1,0,0);t.fillStyle='#000';t.fillRect(0,0,PA.W,PA.H);t.setTransform(.5,0,0,.5,0,0);
  art.ink(t,g);PA.print();
  artF.width=Math.round(RA.w*dpr);artF.height=Math.round(RA.h*dpr);
  const x=artF.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);art.frame(x,g,c);
}

/* the model: project, sort far to near, engrave */
function draw3d(s){
  const W=PM.W,H=PM.H,M=Mesh();
  B.fill(0);
  const tip=INS[idx].build(M,s);
  const ca=Math.cos(s.az),sa=Math.sin(s.az),ct=Math.cos(tilt),st=Math.sin(tilt);
  /* scale from the widest the swing will reach */
  const ringR=FIT.rad*.8;
  let mx=.01,lo=FIT.y0*ct-ringR*st,hi=-1e9;
  for(const a of[s.az-.3,s.az,s.az+.3]){const c_=Math.cos(a),s_=Math.sin(a);for(const p of FIT.rim){const x=p[0]*c_+p[2]*s_,z=-p[0]*s_+p[2]*c_,y=p[1]*ct-z*st;mx=Math.max(mx,Math.abs(x));lo=Math.min(lo,y);hi=Math.max(hi,y)}}
  const top=22,bot=18,S=Math.min((W-14)/(2*mx),(H-top-bot)/(hi-lo)),cx=W/2,cy=top+(H-top-bot)/2+(hi+lo)/2*S;
  const P=p=>{const x=p[0]*ca+p[2]*sa,z=-p[0]*sa+p[2]*ca;return[cx+x*S,cy-(p[1]*ct-z*st)*S,p[1]*st+z*ct]};
  const list=[];
  for(const f of M.F){
    const q=f.p.map(P);let d=f.bias;for(const p of q)d+=p[2]/q.length;
    let lum=1;
    if(!f.line){const n=f.n,z=-n[0]*sa+n[2]*ca;let x=n[0]*ca+n[2]*sa,y=n[1]*ct-z*st,v=n[1]*st+z*ct;
      if(f.inner){if(v>0)continue;x=-x;y=-y;v=-v}else if(v<0){if(!f.two)continue;x=-x;y=-y;v=-v}
      lum=f.m.a*(.2+.95*Math.max(0,-.56*x+.62*y+.55*v))}
    list.push({f,q,d,lum})}
  list.sort((a,b)=>a.d-b.d);
  /* the turning table: a dashed ring under the foot */
  for(let i=0,prev;i<=64;i++){const a=i/64*TAU,p=P([Math.cos(a)*ringR,FIT.y0,Math.sin(a)*ringR]);if(prev)stroke(prev,p,1,1,true);prev=p}
  /* one white halo behind every solid leaves a crisp silhouette */
  for(const{f,q}of list)if(!f.line&&!f.inner&&!f.m.hide)ring(q,3,1);
  for(const{f,q,lum}of list){
    if(f.line){stroke(q[0],q[1],f.w,f.col==='au'?2:f.col==='k'?0:1);continue}
    if(f.m.hide)continue;
    if(f.m.soil!=null){poly(q,SOILS[lum>.55?0:1][f.m.soil]);continue}
    const solid=f.m.au?2:1,lv=Math.round(Math.min(1,f.m.au?.3+lum:lum*1.3)*4);
    let ink=lv<=0?0:solid;
    if(lv>0&&lv<4){
      /* burin strokes run along the longest edge of the facet, so they follow the form */
      let bx=1,by=0,bl=0;for(let i=1;i<q.length;i++){const dx=q[i][0]-q[i-1][0],dy=q[i][1]-q[i-1][1],l=dx*dx+dy*dy;if(l>bl){bl=l;bx=dx;by=dy}}
      const a=Math.round(Math.atan2(by,bx)/(PI/8))*(PI/8),sn=-Math.sin(a),cs=Math.cos(a);
      ink=(x,y)=>((x*sn+y*cs+4000.3)%4)<lv?solid:0}
    poly(q,ink);
    if(!f.smooth)ring(q,1,lv>=2?0:1);
  }
  for(let i=0;i<B.length;i++){TN[i]=B[i]?1:0;AU[i]=B[i]===2?1:0}
  PM.print(TN,AU);
  const q=P(tip);return[R3.x+q[0]*2,R3.y+q[1]*2];
}

/* one frame. turnOnly: the signal panel has not changed, so leave it on the canvas */
function render(turnOnly){
  const f=Site.fitCanvas(cv,1.5),{w,h,dpr,ctx}=f;if(w<120||h<120)return;
  drawn=performance.now();
  const c=Site.colors(),key=[w,h,dpr,idx].join('|');
  if(key!==cKey){cKey=key;turnOnly=false;buildCaches(w,h,dpr,c)}
  const mo=Site.motion,ins=INS[idx],art=ins.art,p=mo?T/SWEEP:.72,g=gOf(),side=RA.x>0;
  const tip=draw3d({p,az:az+(mo?.28*Math.sin(p*TAU):0),v:ins.reading?ins.reading(p):[0],spin:mo?T*2.6:0});
  box(ctx,c.bg,0,0,side?RA.x:w,side?h:RA.y);
  PM.blit(ctx,R3.x,R3.y);
  if(!turnOnly){
    box(ctx,c.bg,RA.x,RA.y,RA.w,RA.h);
    ctx.save();ctx.translate(RA.x,RA.y);
    /* the signal prints in step with the sweep: across, or down the core */
    const fr=p>=1||!mo?(art.down?RA.h:RA.w):art.down?lerp(.1*RA.h,g.y1-38,p):g.x1*p;
    const cut=clamp(Math.round(fr/2),1,art.down?PA.H:PA.W),cw=art.down?PA.W:cut,ch=art.down?cut:PA.H;
    const smooth=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
    ctx.drawImage(PA.canvas,0,0,cw,ch,0,0,cw*2,ch*2);
    ctx.imageSmoothingEnabled=smooth;
    ctx.drawImage(artF,0,0,RA.w,RA.h);
    mark=art.over(ctx,g,c,p,fr);
    ctx.restore();
    tx(ctx,'SENSED · '+art.title.toUpperCase(),RA.x+g.x0,RA.y+16,c.fg,'left',c.bg);
    tx(ctx,'ILLUSTRATIVE SIGNAL',RA.x+RA.w-8,RA.y+RA.h-10,c.mute,'right',c.bg);
  }
  box(ctx,c.line2,side?RA.x-1:0,side?26:RA.y-1,side?1:w,side?h-52:1);
  /* leader from the working part to the panel edge, and a tick there level with the matching point */
  const ex=side?RA.x-1:RA.x+mark[0],ey=side?RA.y+mark[1]:RA.y-1;
  rules(ctx,c.bg,3,[[...tip,ex,ey]]);rules(ctx,c.gold,1.2,[[...tip,ex,ey]],[4,4]);
  if(side)box(ctx,c.gold,RA.x-1,ey-1.5,9,3);else box(ctx,c.gold,ex-1.5,RA.y-1,3,8);
  ctx.strokeStyle=c.gold;ctx.lineWidth=1.4;ctx.strokeRect(tip[0]-6,tip[1]-6,12,12);
  tx(ctx,'PLATE III·'+(idx+1)+' · '+ins.short.toUpperCase(),R3.x+2,R3.y+10,c.fg,'left',c.bg);
  tx(ctx,'AZ '+String(Math.round(((az*180/PI)%360+360)%360)).padStart(3,'0')+'°',R3.x+R3.w-(side?14:2),R3.y+10,c.mute,'right',c.bg);
  tx(ctx,'DRAG TO TURN',R3.x+2,R3.y+R3.h-10,c.mute,'left',c.bg);
}
const redraw=()=>{cKey='';schedule()};
Site.on('motion',()=>{cKey='';play()});
Site.on('view',()=>{redraw();run()});
document.addEventListener('visibilitychange',run);
new IntersectionObserver(es=>{vis=es[es.length-1].isIntersecting;run()}).observe(cv);
Site.onResize(redraw);
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(redraw);
/* build nothing until the section is within a screen of the viewport */
new IntersectionObserver((es,io)=>{if(es.some(e=>e.isIntersecting)){io.disconnect();near=true;play()}},{rootMargin:'100% 0px'}).observe(cv);
[az,tilt]=INS[0].view;setCaption();
})();

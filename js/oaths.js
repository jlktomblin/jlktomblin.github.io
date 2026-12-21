/* oaths.js: five working principles, each a woodcut medallion printed by js/ink.js.
   Text lives in the HTML. Nothing repaints at rest. */
(function(){
'use strict';
const ring=document.getElementById('oaths-ring');
const items=[...document.querySelectorAll('#oaths .oath')];
if(!ring||items.length!==5||!window.Site||!Site.ink)return;
const minis=items.map(li=>li.querySelector('.oath-mini'));
const TAU=Math.PI*2,N=5;

/* ---------- medallions: woodcuts in greys, pressed to 1-bit by js/ink.js ----------
   Emblems are drawn on a -100..100 field, lit from the upper left. */
const grey=v=>{const n=Math.round(v*255);return'rgb('+n+','+n+','+n+')'};
function path(g,pts){g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath()}
function fill(g,pts,v){path(g,pts);g.fillStyle=grey(v);g.fill()}
function line(g,pts,w,v){g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.lineWidth=w;g.strokeStyle=grey(v);g.stroke()}
function disc(g,x,y,r,v){g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=grey(v);g.fill()}
function cut(g,pts,v,w=4){fill(g,pts,v);path(g,pts);g.lineWidth=w;g.strokeStyle='#000';g.stroke()}
/* parallel engraved strokes inside a shape */
function hatch(g,pts,step,w,v,slope){g.save();path(g,pts);g.clip();for(let k=-260;k<260;k+=step)line(g,[[-120,k],[120,k+240*slope]],w,v);g.restore()}

const EMBLEMS=[
  g=>{ // measure: a pair of dividers stepping along a graduated rule
    cut(g,[[-72,40],[72,40],[72,66],[-72,66]],1);
    for(let x=-60;x<=60;x+=12)line(g,[[x,41],[x,x%24===0?55:49]],3,0);
    fill(g,[[-72,66],[72,66],[72,72],[-72,72]],.45);
    g.beginPath();g.arc(0,-48,58,.28*Math.PI,.72*Math.PI);g.lineWidth=7;g.strokeStyle='#fff';g.stroke();
    cut(g,[[-13,-52],[6,-44],[-30,26],[-44,42],[-44,20]],1);
    cut(g,[[13,-52],[-6,-44],[30,26],[44,42],[44,20]],.68);
    line(g,[[-5,-42],[-35,22]],3,.3);
    cut(g,[[-6,-78],[6,-78],[6,-60],[-6,-60]],1);
    disc(g,0,-52,18,0);disc(g,0,-52,14,1);disc(g,0,-52,6,0);disc(g,-2,-54,2,1);
  },
  g=>{ // log the sample: a soil jar with its tag already on
    cut(g,[[-50,-44],[14,-44],[22,-30],[22,66],[14,74],[-50,74],[-58,66],[-58,-30]],1,5);
    fill(g,[[-50,-30],[14,-30],[14,66],[-50,66]],0);
    const top=[[-50,-12],[-30,-18],[-8,-9],[14,-15],[14,12],[-50,14]];fill(g,top,.3);hatch(g,top,9,3,.9,.35);
    fill(g,[[-50,14],[14,12],[14,40],[-18,34],[-50,42]],.62);
    fill(g,[[-50,42],[-18,34],[14,40],[14,66],[-50,66]],.22);
    [[-34,54,6],[-4,50,4],[2,61,5],[-44,62,3],[-20,24,3]].forEach(c=>disc(g,c[0],c[1],c[2],1));
    line(g,[[-43,-26],[-43,60]],4,1);
    cut(g,[[-46,-68],[10,-68],[10,-44],[-46,-44]],1);for(let x=-38;x<8;x+=9)line(g,[[x,-66],[x,-46]],3,.35);
    g.beginPath();g.moveTo(8,-52);g.quadraticCurveTo(46,-64,50,-26);g.lineWidth=4;g.strokeStyle='#fff';g.stroke();
    cut(g,[[46,-34],[72,-18],[64,40],[28,34],[34,-16]],1,5);
    disc(g,50,-21,5,0);
    [-2,10,22].forEach(y=>line(g,[[38,y-2],[63,y+2]],4,0));
  },
  g=>{ // a record others can trust: the open field book
    fill(g,[[-82,-28],[0,-12],[82,-28],[82,54],[0,72],[-82,54]],.45);
    const page=(dx,v)=>{g.beginPath();g.moveTo(0,-30);g.bezierCurveTo(dx*22,-52,dx*52,-52,dx*74,-40);g.lineTo(dx*74,42);
      g.bezierCurveTo(dx*52,30,dx*22,34,0,56);g.closePath();g.fillStyle=grey(v);g.fill();g.lineWidth=4;g.strokeStyle='#000';g.stroke()};
    page(-1,1);page(1,1);
    fill(g,[[0,-30],[14,-40],[14,38],[0,56]],.55);
    line(g,[[0,-30],[0,58]],4,0);
    for(let k=0;k<5;k++){const y=-23+k*12;line(g,[[-64,y-2],[-40,y-7],[-13,y]],3.5,0)}
    for(let k=0;k<2;k++){const y=-23+k*12;line(g,[[20,y-4],[40,y-8],[64,y-3]],3.5,0)}
    line(g,[[22,12],[35,27],[63,-4]],10,0);
    cut(g,[[-8,52],[8,52],[10,88],[1,78],[-8,88]],.7,3);
  },
  g=>{ // easy to decide on: a balance that has visibly come down on one side
    cut(g,[[-6,-56],[7,-56],[9,60],[-8,60]],1,3);fill(g,[[1,-56],[7,-56],[9,60],[1,60]],.55);
    cut(g,[[-40,60],[40,60],[50,76],[-50,76]],1);fill(g,[[4,62],[40,62],[47,74],[4,74]],.55);
    const L=[-60,-58],R=[60,-34];
    const pan=(x,y,dy,v)=>{line(g,[[x,y],[x-24,y+dy]],3,1);line(g,[[x,y],[x+24,y+dy]],3,1);
      g.beginPath();g.arc(x,y+dy,28,0,Math.PI);g.closePath();g.fillStyle=grey(v);g.fill();
      line(g,[[x-28,y+dy],[x+28,y+dy]],5,1);disc(g,x,y,5,1)};
    pan(L[0],L[1],50,.7);
    cut(g,[[42,0],[52,-14],[68,-14],[78,0]],1,3);
    pan(R[0],R[1],58,1);
    line(g,[L,R],10,0);line(g,[L,R],7,1);
    disc(g,0,-46,13,0);disc(g,0,-46,10,1);disc(g,0,-46,4,0);
    fill(g,[[-7,-58],[0,-80],[7,-58]],1);
  },
  g=>{ // the hard ground: a laced work boot on furrows, in the rain
    for(let x=-80;x<=90;x+=22)line(g,[[x,-92],[x-30,-26]],2.5,.6);
    fill(g,[[-100,62],[-40,54],[10,62],[60,52],[100,58],[100,100],[-100,100]],.12);
    for(let k=-4;k<=4;k++)line(g,[[k*9,60],[k*42,104]],k<0?7:5,k<1?1:.6);
    const boot=[[-46,-66],[2,-66],[6,-14],[24,0],[58,8],[70,24],[70,40],[-50,40],[-54,4],[-44,-22]];
    cut(g,boot,1,5);
    const back=[[-46,-66],[-30,-66],[-26,-14],[-34,40],[-50,40],[-54,4],[-44,-22]];fill(g,back,.5);hatch(g,back,7,2,0,-.5);
    fill(g,[[36,14],[58,16],[66,28],[66,38],[34,38]],.62);
    line(g,[[34,38],[36,14],[58,8]],3,0);
    line(g,[[-48,-55],[3,-55]],4,0);
    for(let k=0;k<4;k++){const y=-44+k*12,x=-12+k*5;line(g,[[x,y],[x+19,y+7]],4.5,0);disc(g,x,y,3,0);disc(g,x+19,y+7,3,0)}
    cut(g,[[-56,40],[74,40],[72,54],[-56,54]],1,4);
    for(let x=-44;x<70;x+=14)fill(g,[[x,47],[x+7,47],[x+7,55],[x,55]],0);
  }
];

function paint(g,i,D,dim,on){
  const r=D/2,k=(r-1)/120;
  g.save();g.translate(r,r);
  g.beginPath();g.arc(0,0,r-1,0,TAU);g.fillStyle=on?'#ff0':grey(dim);g.fill();
  g.scale(k,k);disc(g,0,0,111,0);
  g.lineWidth=3;g.strokeStyle=on?'#ff0':grey(dim);g.beginPath();g.arc(0,0,104,0,TAU);g.stroke();
  g.restore();
  /* the emblem on its own sheet, so that dimming is just less ink */
  const s=document.createElement('canvas');s.width=s.height=D;const e=s.getContext('2d');
  e.translate(r,r);e.scale(k,k);e.lineCap='round';e.lineJoin='round';
  e.beginPath();e.arc(0,0,100,0,TAU);e.clip();
  for(let n=0;n<48;n++){const a=n*TAU/48;line(e,[[Math.cos(a)*74,Math.sin(a)*74],[Math.cos(a)*101,Math.sin(a)*101]],1.8,.34)}
  disc(e,0,0,86,0);
  EMBLEMS[i](e);
  g.save();g.globalAlpha=dim;g.globalCompositeOperation='lighter';g.drawImage(s,0,0);g.restore();
}

/* one press per medallion per place; reprints only when its state changes */
function press(){return{P:Site.ink(2),key:''}}
function stamp(m,i,size,q,on){
  const step=Math.round(q*12)/12,key=size+'|'+step+'|'+(on?1:0),P=m.P;
  if(key===m.key)return P;
  m.key=key;P.size(size,size);
  const g=P.g,D=P.W;
  g.fillStyle='#000';g.fillRect(0,0,D,D);
  paint(g,i,D,step>=1?1:.36,on);
  if(step>0&&step<1){ // cut in clockwise from the top
    g.save();g.beginPath();g.moveTo(D/2,D/2);g.arc(D/2,D/2,D,-Math.PI/2,-Math.PI/2+step*TAU);g.clip();
    g.fillStyle='#000';g.fillRect(0,0,D,D);paint(g,i,D,1,on);g.restore();
  }
  P.print(null,null,true);
  return P;
}
const ringPress=items.map(()=>press()),miniPress=items.map(()=>press());

/* ---------- state ---------- */
const sw=items.map(()=>false),p=items.map(()=>0);   // reached by scroll; 0..1 cut progress
let closure=0,wheelT=0,active=-1,hover=-1,near=false,timer=0,last=0;

function complete(){for(let i=0;i<N;i++){sw[i]=true;p[i]=1}closure=1;wheelT=1}
const allCut=()=>p.every(v=>v>=1);
const busy=()=>p.some((v,i)=>sw[i]&&v<1)||(allCut()&&wheelT<1);
function advance(dt){
  p.forEach((v,i)=>{if(sw[i])p[i]=Math.min(1,v+dt/.9)});
  if(!allCut())return;
  if(closure<1)closure=Math.min(1,closure+dt/1.6);
  else wheelT=Math.min(1,wheelT+dt/7);
}

/* ---------- drawing ---------- */
const ease=t=>t*t*(3-2*t);
/* ring layout, shared by drawing and hit testing */
function geo(w,h){const m=Math.min(w,h);return{m,cx:w/2,cy:h/2-6,R:m*.305,sr:Math.floor(m*.169/2)*2}}

function drawRing(){
  if(ring.clientWidth<10||ring.clientHeight<10)return;
  const f=Site.fitCanvas(ring,2),ctx=f.ctx,w=f.w,h=f.h,C=Site.colors();
  ctx.clearRect(0,0,w,h);
  const{m,cx,cy,R,sr}=geo(w,h),ang=i=>-Math.PI/2+i*TAU/N;
  const arc=(r,a0,a1,width,style)=>{ctx.lineWidth=width;ctx.strokeStyle=style;ctx.beginPath();ctx.arc(cx,cy,r,a0,a1);ctx.stroke()};
  const ticks=(r,rot,n,len)=>{ctx.beginPath();for(let k=0;k<n;k++){const a=rot+k*TAU/n,c=Math.cos(a),s=Math.sin(a);ctx.moveTo(cx+c*r,cy+s*r);ctx.lineTo(cx+c*(r+len),cy+s*(r+len))}ctx.lineWidth=2;ctx.stroke()};
  // ring: dashed until cut, then a solid bone band
  ctx.setLineDash([2,5]);arc(R,0,TAU,1,Site.alpha(C.fg,.35));ctx.setLineDash([]);
  const gap=sr*1.08/R;
  for(let i=0;i<N;i++){
    const q=i<N-1?p[i+1]:closure;
    if(q>0)arc(R,ang(i)+gap,ang(i)+gap+(TAU/N-2*gap)*q,6,C.fg);
  }
  // wheel within a wheel, turning once when the ring closes
  if(closure>0){
    const th=ease(wheelT)*TAU,A=(R-sr)*.82,B=A*.56;
    ctx.globalAlpha=closure;
    arc(A,0,TAU,5,C.fg);ticks(A-12,th,40,7);
    ctx.lineWidth=4;ctx.beginPath();
    for(let k=0;k<N;k++){const a=ang(k)+th;ctx.moveTo(cx+Math.cos(a)*B,cy+Math.sin(a)*B);ctx.lineTo(cx+Math.cos(a)*(A-12),cy+Math.sin(a)*(A-12))}
    ctx.stroke();
    arc(B,0,TAU,4,C.fg);ticks(B-9,-th,24,6);
    ctx.fillStyle=C.fg;ctx.beginPath();ctx.arc(cx,cy,A*.1,0,TAU);ctx.fill();
    ctx.globalAlpha=1;
  }
  // the five medallions
  ctx.font='italic 500 18px "Cormorant Garamond", Georgia, serif';ctx.textAlign='center';ctx.textBaseline='middle';
  for(let i=0;i<N;i++){
    const c=Math.cos(ang(i)),s=Math.sin(ang(i)),x=cx+c*R,y=cy+s*R,on=hover>=0?i===hover:i===active;
    ctx.fillStyle=C.bg;ctx.beginPath();ctx.arc(x,y,sr+5,0,TAU);ctx.fill();
    stamp(ringPress[i],i,sr*2,p[i],on).blit(ctx,Math.round(x-sr),Math.round(y-sr));
    if(m>=420){ctx.fillStyle=on?C.fg:C.mute;ctx.fillText(i+1,cx+c*(R+sr+14),cy+s*(R+sr+14))}
  }
}
function drawMini(cv,i){
  if(!cv||cv.clientWidth<10)return;
  const size=Math.min(cv.clientWidth,cv.clientHeight),key=size+'|'+Math.round(p[i]*12);
  if(cv.dataset.cut===key)return;
  cv.dataset.cut=key;
  const f=Site.fitCanvas(cv,3);
  f.ctx.clearRect(0,0,f.w,f.h);
  stamp(miniPress[i],i,size,p[i],false).blit(f.ctx,0,0);
}

/* ---------- one timer, running only while something is being cut ---------- */
function paintAll(){
  if(!near)return;
  if(!Site.motion)complete();
  drawRing();minis.forEach(drawMini);
  if(!timer&&Site.motion&&busy()){last=performance.now();timer=setTimeout(tick,66)}
}
function tick(){
  timer=0;
  const now=performance.now();advance(Math.min(.1,(now-last)/1000));
  paintAll();
}

new IntersectionObserver(es=>{near=es[es.length-1].isIntersecting;paintAll()},{rootMargin:'100% 0px'}).observe(document.getElementById('oaths'));
const swear=new IntersectionObserver(es=>es.forEach(e=>{
  if(e.isIntersecting||e.boundingClientRect.top<0){sw[+e.target.dataset.i]=true;paintAll()}
}),{rootMargin:'0px 0px -12% 0px',threshold:.15});
const act=new IntersectionObserver(es=>es.forEach(e=>{
  const i=+e.target.dataset.i;
  if(!e.isIntersecting||i===active)return;
  active=i;items.forEach((li,k)=>li.classList.toggle('on',k===i));
  paintAll();
}),{rootMargin:'-42% 0px -42% 0px',threshold:0});
items.forEach(li=>{swear.observe(li);act.observe(li)});

/* click or tap a medallion to scroll to its principle; hover lights it */
function hit(e){
  const b=ring.getBoundingClientRect(),{cx,cy,R,sr}=geo(b.width,b.height);
  const x=e.clientX-b.left,y=e.clientY-b.top;
  for(let i=0;i<N;i++){const a=-Math.PI/2+i*TAU/N;if(Math.hypot(x-(cx+Math.cos(a)*R),y-(cy+Math.sin(a)*R))<=sr*1.08)return i}
  return -1;
}
function point(i){if(i!==hover){hover=i;ring.style.cursor=i>=0?'pointer':'';drawRing()}}
ring.addEventListener('pointermove',e=>point(hit(e)));
ring.addEventListener('pointerleave',()=>point(-1));
ring.addEventListener('click',e=>{const i=hit(e);if(i>=0)items[i].scrollIntoView({behavior:Site.motion?'smooth':'auto',block:'center'})});

function repaint(){minis.forEach(cv=>{if(cv)delete cv.dataset.cut});paintAll()}
Site.onResize(repaint);
Site.on('motion',paintAll);
Site.on('view',v=>{if(v==='codex')repaint()});
})();

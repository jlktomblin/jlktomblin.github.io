/* orch.js: Build III, a small quiet diagram. TASK -> ROUTER -> four cost-tiered workers -> ANSWER.
   Gold runs through once each time it comes into view, then it rests. */
(function(){
'use strict';
const cv=document.getElementById('sy-c4'),Site=window.Site;
if(!cv||!Site)return;
const WORKERS=[['PLAN','HIGH'],['FETCH','LOW'],['DRAFT','LOW'],['CHECK','MID']];
let p=1,timer=0;

function draw(){
  const{ctx:c,w,h}=Site.fitCanvas(cv),C=Site.colors();
  c.clearRect(0,0,w,h);
  const xr=w*.24,xw=w*.38,ww=Math.max(84,w*.2),xo=w-62,my=(h-34)/2+4,xe=xr+(xw-xr)*.55,xm=xo-(xo-xw-ww)*.45;
  const txt=(s,x,y,col,al)=>{c.font='500 11px "IBM Plex Mono",monospace';c.fillStyle=col;c.textAlign=al||'center';c.fillText(s,x,y+4)};
  const stroke=(pts,col,dash,off)=>{c.strokeStyle=col;c.lineWidth=col===C.gold?2:1;c.setLineDash(dash||[]);c.lineDashOffset=off||0;c.beginPath();pts.forEach((q,i)=>i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]));c.stroke();c.setLineDash([])};
  const box=(x,y,bw,col)=>{c.strokeStyle=col;c.lineWidth=1;c.strokeRect(x+.5,y-9.5,bw,19)};
  WORKERS.forEach((r,i)=>{
    const y=my+(i-1.5)*28,q=Site.clamp(p*1.25-i*.07,0,1),busy=q>.35&&q<.65,
      into=[[46,my],[xr,my],[xe,y],[xw,y]],back=[[xw+ww,y],[xm,y],[xo,my]];
    stroke(into,C.line2);stroke(back,C.line2);
    if(q>0&&q<.35)stroke(into,C.gold,[40,w],40-q/.35*(w*.45));
    if(q>.65&&q<1)stroke(back,C.gold,[40,w],40-(q-.65)/.35*(w*.45));
    box(xw,y,ww,busy?C.gold:C.line2);
    txt(r[0],xw+6,y,C.fg,'left');txt(r[1],xw+ww-6,y,busy?C.gold:C.mute,'right');
  });
  box(2,my,44,C.fg);txt('TASK',24,my,C.fg);
  c.fillStyle=C.bg;c.fillRect(xr-30,my-9,60,18);txt('ROUTER',xr,my,C.mute);
  box(xo,my,60,p>=1?C.gold:C.fg);txt('ANSWER',xo+30,my,C.fg);
  /* tally: routed work against one big model */
  const bw=Math.min(150,w-170);
  txt('COST',2,h-13,C.mute,'left');
  c.fillStyle=C.mute;c.fillRect(44,h-20,bw,5);
  c.fillStyle=C.gold;c.fillRect(44,h-10,bw*.32*p,5);
  txt('one big model',52+bw,h-18,C.mute,'left');txt('routed',52+bw,h-7,C.gold,'left');
}
function rest(){clearInterval(timer);p=1;draw()}
function run(){
  rest();
  if(!Site.motion)return;
  p=0;timer=setInterval(()=>{p=Math.min(1,p+1/75);draw();if(p>=1)rest()},66);
}
new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting?run():rest()),{threshold:.6}).observe(cv);
Site.onResize(draw);Site.on('motion',rest);
if(document.fonts)document.fonts.ready.then(draw);
})();

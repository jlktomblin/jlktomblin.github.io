/* orch.js: Build III, a small quiet diagram. TASK -> ROUTER -> four cost-tiered workers -> ANSWER.
   While it is being looked at, gold draws through once (about 9 s), holds, fades and starts again.
   Wide canvases run left to right, narrow ones top to bottom. Still: the finished diagram. */
(function(){
'use strict';
const cv=document.getElementById('sy-c4'),Site=window.Site;
const SECT=document.getElementById('checks'); // this demo's colours come from its own section
if(!cv||!Site)return;
const WORKERS=[['PLAN','HIGH'],['FETCH','LOW'],['DRAFT','LOW'],['CHECK','MID']];
const RUN=9,HOLD=5,FADE=.8,TICK=50;
let t=0,timer=0,shown='';
const clamp=Site.clamp;

function draw(){
  const{ctx:c,w,h}=Site.fitCanvas(cv),C=Site.colors(SECT);
  const p=Site.motion?clamp(t/RUN,0,1):1,gold=Site.motion?clamp((RUN+HOLD-t)/FADE,0,1):1;
  c.clearRect(0,0,w,h);
  c.font='500 '+(innerWidth<=760?16:14)+'px "IBM Plex Mono",monospace';c.textBaseline='middle';c.lineJoin='round';
  const txt=(s,x,y,col,al)=>{c.fillStyle=col;c.textAlign=al||'center';c.fillText(s,x,y+.5)};
  const path=pts=>{c.beginPath();pts.forEach((q,i)=>i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]));c.stroke()};
  /* a grey line, with the first f of it drawn over in gold */
  const wire=(pts,f)=>{
    c.strokeStyle=C.line2;c.lineWidth=1;path(pts);
    if(f<=0||gold<=0)return;
    let len=0;for(let i=1;i<pts.length;i++)len+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
    c.save();c.globalAlpha=gold;c.strokeStyle=C.gold;c.lineWidth=2;c.setLineDash([len*f,len+4]);path(pts);c.restore();
  };
  /* box centred on (x,y); lit goes gold and fades with the rest of the run */
  const box=(x,y,bw,bh,lit,col)=>{
    c.fillStyle=C.bg;c.fillRect(x-bw/2,y-bh/2,bw,bh);
    c.lineWidth=1;c.strokeStyle=col||C.line2;c.strokeRect(x-bw/2+.5,y-bh/2+.5,bw-1,bh-1);
    if(lit&&gold>0){c.save();c.globalAlpha=gold;c.lineWidth=2;c.strokeStyle=C.gold;c.strokeRect(x-bw/2+1,y-bh/2+1,bw-2,bh-2);c.restore()}
  };
  const qs=WORKERS.map((r,i)=>clamp(p*1.25-i*.07,0,1));
  const lead=clamp(p/.06,0,1),done=p>=.98;
  const worker=(i,x,y,ww,bh)=>{
    const q=qs[i],busy=q>.35&&q<.65;
    box(x+ww/2,y,ww,bh,busy);
    txt(WORKERS[i][0],x+9,y,C.fg,'left');txt(WORKERS[i][1],x+ww-9,y,busy||q>=.65?C.gold:C.mute,'right');
  };
  const foot=62,H=h-foot; /* the cost tally keeps the bottom strip */

  if(w>=560){
    const bh=34,my=H/2,xr=w*.23,xw=w*.4,ww=clamp(w*.24,130,300),xo=w-39;
    const xe=(xr+38+xw)/2,xm=(xw+ww+xo-38)/2;
    wire([[56,my],[xr-38,my]],lead);
    WORKERS.forEach((r,i)=>{
      const y=2+bh/2+i*(H-4-bh)/3,q=qs[i];
      wire([[xr+38,my],[xe,y],[xw,y]],clamp(q/.35,0,1));
      wire([[xw+ww,y],[xm,y],[xo-38,my]],clamp((q-.65)/.35,0,1));
      worker(i,xw,y,ww,bh);
    });
    box(29,my,56,bh,false,C.fg);txt('TASK',29,my,C.fg);
    box(xr,my,76,bh,lead>=1);txt('ROUTER',xr,my,C.fg);
    box(xo,my,76,bh,done,C.fg);txt('ANSWER',xo,my,C.fg);
  }else{
    const cx=w/2,gap=(H-8)/7,bh=Math.min(30,gap-7),row=i=>4+gap*(i+.5);
    const ww=Math.min(w-60,250),xl=cx-ww/2,tl=xl-18,tr=xl+ww+18,yr=row(1),ya=row(6);
    wire([[cx,row(0)],[cx,yr]],lead);
    WORKERS.forEach((r,i)=>{
      const y=row(i+2),q=qs[i];
      wire([[cx-38,yr],[tl,yr],[tl,y],[xl,y]],clamp(q/.35,0,1));
      wire([[xl+ww,y],[tr,y],[tr,ya],[cx+38,ya]],clamp((q-.65)/.35,0,1));
      worker(i,xl,y,ww,bh);
    });
    box(cx,row(0),76,bh,false,C.fg);txt('TASK',cx,row(0),C.fg);
    box(cx,yr,76,bh,lead>=1);txt('ROUTER',cx,yr,C.fg);
    box(cx,ya,76,bh,done,C.fg);txt('ANSWER',cx,ya,C.fg);
  }
  /* tally: routed work against one big model */
  const lx=Math.ceil(c.measureText('one big model').width)+12,bw=Math.max(40,Math.min(240,w-lx-2));
  txt('COST',0,h-49,C.mute,'left');
  txt('one big model',0,h-29,C.mute,'left');c.fillStyle=C.mute;c.fillRect(lx,h-33,bw,7);
  txt('routed',0,h-10,C.gold,'left');c.fillStyle=C.gold;c.fillRect(lx,h-14,bw*.32*p,7);
}
function step(){
  t+=TICK/1000;
  if(t>=RUN+HOLD)t=0;
  /* nothing changes during the hold, so do not repaint it */
  const sig=t<RUN?'run'+t:t<RUN+HOLD-FADE?'hold':'fade'+t;
  if(sig!==shown){shown=sig;draw()}
}
function stop(){clearInterval(timer);timer=0;t=0;shown=''}
function start(){if(!timer&&Site.motion){t=0;draw();timer=setInterval(step,TICK)}}
let watched=false;
new IntersectionObserver(es=>{const e=es[es.length-1];
  if(e.intersectionRatio>=.55){watched=true;start()}
  else if(!e.isIntersecting){watched=false;stop();draw()}
},{threshold:[0,.55]}).observe(cv);
Site.onResize(draw);
if(window.ResizeObserver)new ResizeObserver(draw).observe(cv); /* the sheet sizes the diagram */
Site.on('motion',on=>{stop();if(on&&watched)start();else draw()});
if(document.fonts)document.fonts.ready.then(draw);
draw();
})();

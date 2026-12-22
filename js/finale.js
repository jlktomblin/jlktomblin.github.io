/* finale.js: the last plate. Scroll raises the light and the great eye opens and looks down at the
   person; then it stays open. While the plate is on screen the gaze drifts slowly between the person
   and the reader, with a soft blink now and then. Redraws at most 12 times a second and only when
   something visibly changed. Still: eye open, looking at the person, drawn once. */
(function(){
'use strict';
const Site=window.Site,sec=document.getElementById('finale'),cv=document.getElementById('finale-cv'),
  ground=document.getElementById('finale-ground'),back=document.getElementById('finale-back');
if(!Site||!Site.ink||!sec||!cv||!ground)return;
const TAU=Math.PI*2,clamp=Site.clamp,sm=Site.smooth,lerp=(a,b,t)=>a+(b-a)*t;
const P=Site.ink(2),g=P.g,out=cv.getContext('2d');
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d',{willReadFrequently:true});return c};

let W,H,Yg=0,Yh=0,vx=0,ax=0,ay=0,Ra=0,fx=0,fy=0,fh=0,narrow=false,built=false,boxW=0,boxH=0,boxG=0;
let land=null,sky=null,skyKey=-1,wings=null,rays=[];

/* p: scroll 0..1; clock: seconds the plate has been watched; gz: 1 looks at the person, 0 at the reader;
   bk: how far the blink has the lid down */
let p=0,clock=0,gz=1,bk=0,blinkAt=7,near=false,raf=0,last=0,drawn='';
const MOVE=5,EASE=1.5,BLINK=.35;

/* ---------- wings ---------- */
function feather(q,x,y,a,L,w,r){
  q.save();q.translate(x,y);q.rotate(a);const bend=L*.09;
  q.beginPath();q.moveTo(0,0);q.bezierCurveTo(L*.2,-w,L*.72,-w+bend,L,bend);q.bezierCurveTo(L*.8,w*.9+bend,L*.25,w,0,0);
  q.lineWidth=3;q.strokeStyle='#000';q.stroke();q.fillStyle='#fff';q.fill();
  q.strokeStyle='#000';q.lineWidth=1;q.beginPath();q.moveTo(0,0);q.quadraticCurveTo(L*.5,0,L*.93,bend);
  for(let i=3;i<L*.9;i+=3+r()){const t=i/L,h=w*Math.sin(Math.PI*Math.min(1,t*.86+.12))*.9;q.moveTo(i,bend*t*t);q.lineTo(i+h*.7,bend*t*t-h)}
  q.stroke();q.restore();
}
function wing(L,a0,a1,r){
  const s=mk(Math.ceil(L*2.4),Math.ceil(L*2.4)),q=s.getContext('2d'),o=s.width/2;q.translate(o,o);
  [[9,1,.0],[7,.62,.02],[5,.36,.04]].forEach(([n,len])=>{
    for(let i=0;i<n;i++){const t=i/(n-1),d=L*.42*Math.pow(t,.8),b=a0-.34*Math.sin(t*Math.PI*.9);
      feather(q,Math.cos(b)*d,Math.sin(b)*d,a1+(a0-a1)*Math.pow(t,.72)+(r()-.5)*.06,L*len*(.44+.2*t),L*.065,r)}});
  return{s,o};
}

/* ---------- wheels and eyes ---------- */
const V=(a,b,r,t)=>{const x=Math.cos(t)*r,y=Math.sin(t)*r,y2=y*Math.cos(a),z2=y*Math.sin(a);return[x*Math.cos(b)+z2*Math.sin(b),y2,-x*Math.sin(b)+z2*Math.cos(b)]};
/* a small almond eye in unit space: open 0 is a closed lid */
function almond(q,open,lx,ly){
  const up=lerp(.55,-1.15,open),dn=lerp(.55,1,open);
  q.beginPath();q.moveTo(-1,0);q.quadraticCurveTo(0,up,1,0);q.quadraticCurveTo(0,dn,-1,0);
  if(open>.14){q.fillStyle='#fff';q.fill();q.save();q.clip();q.fillStyle='#000';q.beginPath();q.arc(lx*.36,ly*.2,.42,0,TAU);q.fill();q.restore()}
}
function ring(r,w,a,b,ph,front){
  const n=44,at=(R,t)=>{const v=V(a,b,R,t),k=1/(1-v[2]/(Ra*7));return[ax+v[0]*k,ay+v[1]*k,v[2]]};
  for(let i=0;i<n;i++){const t=i/n*TAU+ph,t2=t+TAU/n*1.06,m=at(r,t+TAU/n/2);if((m[2]>0)!==front)continue;
    const A=at(r-w,t),B=at(r+w,t),C=at(r+w,t2),D=at(r-w,t2);
    g.beginPath();g.moveTo(A[0],A[1]);g.lineTo(B[0],B[1]);g.lineTo(C[0],C[1]);g.lineTo(D[0],D[1]);g.fillStyle='#000';g.fill();
    g.strokeStyle='#fff';g.lineWidth=front?1.7:1;g.beginPath();g.moveTo(B[0],B[1]);g.lineTo(C[0],C[1]);g.moveTo(A[0],A[1]);g.lineTo(D[0],D[1]);g.stroke()}
}
/* eyes on a wheel: few and large enough to read from the ground; each looks where the great eye looks */
function rimEyes(r,a,b,ph,n,size,front,open,lookX,lookY){
  for(let i=0;i<n;i++){const t=i/n*TAU+ph,v=V(a,b,r,t);if((v[2]>0)!==front)continue;
    const k=1/(1-v[2]/(Ra*7)),u=V(a,b,r,t+.04),x=ax+v[0]*k,y=ay+v[1]*k;
    let rot=Math.atan2(u[1]-v[1],u[0]-v[0]);if(Math.cos(rot)<0)rot+=Math.PI;
    const s=size*Ra*(front?1:.82),c0=Math.cos(rot),s0=Math.sin(rot);
    g.save();g.translate(x,y);g.rotate(rot);g.scale(s,s);
    g.fillStyle='#000';g.beginPath();g.ellipse(0,0,1.3,.88,0,0,TAU);g.fill();
    almond(g,open,lookX*c0+lookY*s0,lookY*c0-lookX*s0);
    g.strokeStyle='#fff';g.lineWidth=(open>.14?1:1.4)/s;g.stroke();g.restore()}
}
/* the great eye. o: openness; (gx,gy): where the iris rests, in eye half-widths */
function greatEye(o,gx,gy){
  const e=Ra*.46,up=lerp(.52,-1.18,o)*e,dn=lerp(.52,1,o)*e;
  g.save();g.translate(ax,ay);
  const almondPath=()=>{g.beginPath();g.moveTo(-e,0);g.quadraticCurveTo(0,up,e,0);g.quadraticCurveTo(0,dn,-e,0)};
  almondPath();g.strokeStyle='#000';g.lineWidth=6;g.stroke();g.fillStyle='#000';g.fill();
  if(o>.06){almondPath();g.fillStyle='#fff';g.fill();g.save();g.clip();
    const ix=gx*e,iy=gy*e+(1-o)*e*.2,ir=e*.43;
    g.fillStyle='#000';g.beginPath();g.arc(ix,iy,ir,0,TAU);g.fill();
    g.strokeStyle='#fff';g.lineWidth=1;g.beginPath();for(let i=0;i<30;i++){const a=i/30*TAU;g.moveTo(ix+Math.cos(a)*ir*.5,iy+Math.sin(a)*ir*.5);g.lineTo(ix+Math.cos(a)*ir*.86,iy+Math.sin(a)*ir*.86)}g.stroke();
    g.fillStyle='#fff';g.beginPath();g.arc(ix-ir*.3,iy-ir*.34,ir*.13,0,TAU);g.fill();g.restore()}
  /* lids: the upper one carries the blink, with a crease and lashes while it is down */
  g.strokeStyle='#fff';g.lineCap='round';
  g.lineWidth=lerp(2.6,1.6,o);g.beginPath();g.moveTo(-e,0);g.quadraticCurveTo(0,up,e,0);g.stroke();
  g.lineWidth=1.3;g.beginPath();g.moveTo(-e,0);g.quadraticCurveTo(0,dn,e,0);g.stroke();
  g.beginPath();g.moveTo(-e*.86,-e*.26);g.quadraticCurveTo(0,lerp(-.34,-1.6,o)*e,e*.86,-e*.26);g.stroke();
  const sh=1-sm(.05,.5,o);
  if(sh>0){g.lineWidth=1.5;g.beginPath();for(let i=1;i<10;i++){const t=i/10,x=(2*t-1)*e,y=2*t*(1-t)*up,l=e*.17*sh*(.6+Math.sin(Math.PI*t));
    g.moveTo(x,y+1);g.lineTo(x+(t-.5)*l*1.1,y+1+l)}g.stroke()}
  g.restore();
}

/* ---------- the land: silhouettes, rows, the one person ---------- */
function canopy(q,x0,x1,base,h,r,hole,col='#000',up=0){
  for(let x=x0;x<x1;x+=h*.27){
    const k=h*(.5+.5*r())*(hole?hole(x):1);if(k<1.5)continue;
    const R=k*.3,cy=base-k+R;
    q.fillStyle=col;q.fillRect(x-R,cy,R*2,base-cy+1);
    q.beginPath();q.arc(x,cy-up,R,0,TAU);q.fill();
    for(let n=0;n<9;n++){const a=Math.PI*(1+n/8),d=R*(.8+.35*r());q.beginPath();q.arc(x+Math.cos(a)*d,cy+Math.sin(a)*d-up,R*(.16+.16*r()),0,TAU);q.fill()}
    if(k>14&&!up){q.strokeStyle='#fff';q.lineWidth=1;q.beginPath();q.arc(x,cy+R*.3,R*.7,-1.1,.1);q.stroke()}
  }
}
const poly=(q,pts,fill,stroke)=>{q.beginPath();pts.forEach((v,i)=>i?q.lineTo(v[0],v[1]):q.moveTo(v[0],v[1]));q.closePath();if(fill){q.fillStyle=fill;q.fill()}if(stroke){q.strokeStyle=stroke;q.lineWidth=1;q.stroke()}};
function barn(q,x,base,u){
  /* bank barn: earth ramp, stone foundation, board walls, gambrel roof; silo at the gable end */
  const w=u*3.1,l=x-w/2,rt=x+w/2,eave=base-u*1.25;
  poly(q,[[l-u*1.25,base+2],[l,base-u*.48],[l,base+2]],'#000','#fff');
  poly(q,[[l,base+2],[l,eave],[rt,eave],[rt,base+2]],'#000');
  poly(q,[[l-u*.2,eave],[l+u*.28,eave-u*.72],[x,eave-u*1.18],[rt-u*.28,eave-u*.72],[rt+u*.2,eave]],'#000','#fff');
  q.strokeStyle='#fff';q.lineWidth=.8;q.beginPath();
  for(let k=l+3;k<rt-1;k+=4){q.moveTo(k,eave+2);q.lineTo(k,base-u*.34)}
  q.moveTo(l+u*.28,eave-u*.72);q.lineTo(rt-u*.28,eave-u*.72);
  q.moveTo(l,base-u*.3);q.lineTo(rt,base-u*.3);q.stroke();
  q.fillStyle='#000';q.fillRect(x-u*.34,base-u*1.02,u*.68,u*.7);
  q.strokeStyle='#fff';q.lineWidth=1.2;q.strokeRect(x-u*.34,base-u*1.02,u*.68,u*.7);
  q.beginPath();q.moveTo(x-u*.34,base-u*1.02);q.lineTo(x+u*.34,base-u*.32);q.moveTo(x+u*.34,base-u*1.02);q.lineTo(x-u*.34,base-u*.32);q.stroke();
  const sx=rt+u*.72,sr=u*.5,top=base-u*2.85;
  q.fillStyle='#000';q.fillRect(sx-sr,top,sr*2,base-top+2);q.beginPath();q.arc(sx,top,sr,Math.PI,TAU);q.fill();q.fillRect(sx-1,top-sr-u*.22,2,u*.3);
  q.strokeStyle='#fff';q.lineWidth=1;q.beginPath();q.moveTo(sx-sr,base);q.lineTo(sx-sr,top);q.arc(sx,top,sr,Math.PI,TAU);q.lineTo(sx+sr,base);q.moveTo(sx-sr,top);q.lineTo(sx+sr,top);
  for(let y=top+3;y<base-3;y+=5){q.moveTo(sx-sr*.9,y);q.quadraticCurveTo(sx-sr*.3,y+2,sx+sr*.1,y+1.6)}
  q.moveTo(sx+sr*.55,top+2);q.lineTo(sx+sr*.55,base);q.stroke();
}
function person(q,x,feet,h){
  /* seen side on, facing the sun and the sky; head tipped back; soil probe planted at arm's length */
  const s=(u,v)=>[x+u*h,feet-v*h];
  const body=(dx,col)=>{
    q.save();q.translate(dx,0);q.fillStyle=col;q.strokeStyle=col;q.lineCap='round';q.lineJoin='round';
    const limb=(a,w)=>{q.lineWidth=w*h;q.beginPath();a.forEach((v,i)=>{const t=s(v[0],v[1]);i?q.lineTo(t[0],t[1]):q.moveTo(t[0],t[1])});q.stroke()};
    limb([[-.02,.45],[-.09,.24],[-.12,.03]],.085);limb([[.02,.45],[.075,.24],[.09,.03]],.085);
    limb([[-.13,.02],[-.07,.02]],.05);limb([[.08,.02],[.15,.02]],.05);
    poly(q,[s(-.09,.43),s(-.12,.62),s(-.09,.77),s(.02,.8),s(.09,.73),s(.085,.57),s(.075,.43)],col);
    limb([[-.02,.77],[0,.83]],.055);
    const hd=s(.005,.875);q.beginPath();q.arc(hd[0],hd[1],h*.072,0,TAU);q.fill();
    /* cap, tipped back with the head, peak toward the sky */
    q.save();q.translate(hd[0],hd[1]);q.rotate(-.55);q.beginPath();q.arc(0,-h*.012,h*.077,Math.PI,TAU);q.fill();q.fillRect(0,-h*.035,h*.15,h*.028);q.restore();
    limb([[.02,.74],[.13,.6],[.25,.64]],.06);
    limb([[-.07,.73],[-.13,.56],[-.09,.45]],.055);
    limb([[.26,.0],[.26,.74]],.022);limb([[.19,.74],[.33,.74]],.038);limb([[.24,.07],[.28,.07]],.04);
    q.restore();
  };
  q.fillStyle='#000';q.beginPath();q.ellipse(x+h*.06,feet,h*.3,h*.035,0,0,TAU);q.fill();
  body(3.2,'#000');body(-3.2,'#000');body(1.8,'#fff');body(-1,'#fff');body(0,'#000');
}
function buildLand(){
  land=mk(W,H);const q=land.getContext('2d'),r=Site.rng(41),depth=Yg-Yh;
  q.save();q.beginPath();q.rect(0,Yh,W,Yg-Yh+2);q.clip();
  q.fillStyle='#000';q.fillRect(0,Yh,W,H);
  /* lit furrows run to the sun; the rows between them stay in shadow */
  const gap=Math.max(W*.11,H*.13),n=Math.ceil(W*1.6/gap)+1,bx=k=>vx+k*gap;
  q.fillStyle='#fff';
  for(let k=-n;k<=n;k++)poly(q,[[vx,Yh],[bx(k+.16),Yg+4],[bx(k+.6),Yg+4]],'#fff');
  /* the far field catches the light first: close-set level cuts */
  for(let i=0,y=Yh+2;y<Yh+depth*.2;y+=3,i++){q.fillStyle='#fff';q.fillRect(0,y,W,i<3?2:1)}
  /* engraved clods across the furrows, thinning with distance */
  q.strokeStyle='#000';
  for(let t=.17;t<1.05;t*=1.2){const y=Yh+depth*t;q.lineWidth=.5+t*1.5;q.beginPath();
    for(let x=-10;x<W;x+=5+t*16){const xx=x+r()*8;q.moveTo(xx,y+r()*2);q.lineTo(xx+2+t*8*r(),y-t*3*r())}q.stroke()}
  /* young corn down each shadow row */
  for(let t=.22;t<1.1;t*=1.2){
    const y=Yh+depth*t,s=Math.max(1.4,depth*.19*t);
    for(let k=-n;k<=n;k++){const x=lerp(vx,bx(k-.12),t)+(r()-.5)*s*.3;if(x<-s||x>W+s)continue;
      if(Math.abs(x-(fx+fh*.07))<fh*.3&&Math.abs(y-fy)<fh*.34)continue;
      const leaf=(col,lw,ox)=>{q.strokeStyle=col;q.lineWidth=lw;q.lineCap='round';q.beginPath();
        q.moveTo(x+ox,y);q.lineTo(x+ox,y-s*.8);
        q.moveTo(x+ox,y-s*.38);q.quadraticCurveTo(x+ox-s*.45,y-s*.86,x+ox-s*.74,y-s*.36);
        q.moveTo(x+ox,y-s*.55);q.quadraticCurveTo(x+ox+s*.42,y-s*1.05,x+ox+s*.7,y-s*.58);q.stroke()};
      leaf('#fff',Math.max(.8,s*.1),s*.09);leaf('#000',Math.max(1,s*.13),0)}
  }
  q.restore();
  /* far tree line, open where the sun comes up, and the woodlot */
  canopy(q,-6,W+8,Yh+1,H*.022,r,x=>sm(W*.07,W*.2,Math.abs(x-vx)));
  [['#fff',1.6],['#000',0]].forEach(([col,up])=>canopy(q,-8,W*(narrow?.1:.22),Yh+2,H*.1,Site.rng(8),x=>1-.45*sm(W*.08,W*(narrow?.12:.24),x),col,up));
  const u=H*(narrow?.038:.054);
  barn(q,W*(narrow?.74:.755),Yh+2,u);
  q.fillStyle='#fff';q.fillRect(0,Yh+1,vx-H*.09,1);q.fillRect(vx+H*.09,Yh+1,W,1);
  /* fence: posts stepping out of the distance along the right */
  const post=t=>[lerp(vx,W*(narrow?1.0:.9),t),Yh+depth*t*.96,depth*.56*t];
  q.lineCap='butt';let prev=null;
  for(let t=.16;t<1.02;t*=1.34){const m=post(t),w=Math.max(1.5,m[2]*.1);
    if(prev){[.82,.5].forEach(k=>{q.strokeStyle='#000';q.lineWidth=Math.max(1,w*.34);q.beginPath();q.moveTo(prev[0],prev[1]-prev[2]*k);q.lineTo(m[0],m[1]-m[2]*k);q.stroke()})}
    q.fillStyle='#fff';q.fillRect(m[0]-w/2-1.4,m[1]-m[2]-1,w+1.4,m[2]+1);q.fillStyle='#000';q.fillRect(m[0]-w/2,m[1]-m[2],w,m[2]);prev=m}
  person(q,fx,fy,fh);
  /* solid ground under the words: a ragged cut edge, then nothing */
  q.fillStyle='#000';q.beginPath();q.moveTo(0,H);q.lineTo(0,Yg-2);
  for(let x=0;x<=W+4;x+=4)q.lineTo(x,Yg-r()*4);
  q.lineTo(W,H);q.fill();
}

/* ---------- sky: rays, dawn, sun. Depends only on p, so it is cached ---------- */
function buildSky(l){
  const q=sky.getContext('2d'),r=Site.rng(7),far=Math.hypot(W,H);
  q.fillStyle='#000';q.fillRect(0,0,W,H);
  q.save();q.beginPath();q.rect(0,0,W,Yh);q.clip();
  const reach=Ra*1.9+far*(.04+.96*l);
  q.fillStyle='#fff';q.strokeStyle='#fff';
  for(const y of rays){
    const ca=Math.cos(y.a),sa=Math.sin(y.a),r0=Ra*y.r0,r1=Math.min(reach,far*y.len);if(r1<=r0)continue;
    if(y.w){const w=y.w,m=r0+(r1-r0)*.42,mx=ax+ca*m,my=ay+sa*m;q.beginPath();q.moveTo(ax+ca*r0,ay+sa*r0);q.lineTo(mx-sa*w,my+ca*w);q.lineTo(ax+ca*r1,ay+sa*r1);q.lineTo(mx+sa*w,my-ca*w);q.fill()}
    else{q.lineWidth=.8;q.beginPath();for(let d=r0;d<r1;){const s=46+y.len*90;q.moveTo(ax+ca*d,ay+sa*d);q.lineTo(ax+ca*Math.min(r1,d+s),ay+sa*Math.min(r1,d+s));d+=s+5+y.len*9}q.stroke()}
  }
  /* first light: cut lines, solid at the horizon, thinning upward, highest over the sun */
  const base=H*(.014+.118*l);
  for(let x=0;x<W;x+=5){
    const k=Math.round(base*(1+.6*Math.exp(-Math.pow((x-vx)/(W*(narrow?.34:.2)),2)))*(.9+.2*r()));
    q.fillStyle='#000';q.fillRect(x,Yh-k,5,k);q.fillStyle='#fff';
    for(let y=Yh-1;y>Yh-k;y-=4){const d=(Yh-y)/k,t=Math.min(4,Math.round(4.6*Math.pow(1-d,.85)));if(t>0)q.fillRect(x,y-t+1,d>.72?3:5,t)}
  }
  /* sun, its rings cut into the light */
  const sr=sunR(),sy=Yh+sr*.55*(1-l);
  q.strokeStyle='#000';
  for(let i=1;i<4;i++){q.lineWidth=2.6-i*.5;q.beginPath();q.arc(vx,sy,sr+4+i*i*2.2+i*3,Math.PI,TAU);q.stroke()}
  q.fillStyle='#000';q.beginPath();q.arc(vx,sy,sr+5,0,TAU);q.fill();
  q.globalAlpha=.25+.75*l;q.fillStyle='#fff';q.beginPath();q.arc(vx,sy,sr,0,TAU);q.fill();q.globalAlpha=1;
  q.restore();
  const fade=q.createLinearGradient(0,0,0,H*.12);fade.addColorStop(0,'#000');fade.addColorStop(1,'rgba(0,0,0,0)');q.fillStyle=fade;q.fillRect(0,0,W,H*.12);
}
const sunR=()=>Math.min(H*.062,W*.15);

/* ---------- build + draw ---------- */
function build(){
  const bw=sec.clientWidth,bh=sec.clientHeight,gt=ground.offsetTop;if(bw<50||bh<50)return false;
  boxW=bw;boxH=bh;boxG=gt;
  P.size(bw,bh);W=P.W;H=P.H;cv.width=W;cv.height=H;cv.style.width=W*P.px+'px';cv.style.height=H*P.px+'px';
  narrow=bw/bh<.8;
  Yg=Math.round(gt/P.px);Yh=Math.round(Math.min(H*.68,Yg-H*.15));
  vx=Math.round(W*(narrow?.56:.5));
  Ra=Math.min(H*.158,W*.29);ax=Math.round(W*(narrow?.5:.57));ay=Math.round(Math.max(Ra*1.5+30,H*(narrow?.28:.33)));
  fh=H*.2;fx=W*(narrow?.22:.32);fy=Yg-H*.022;
  const r=Site.rng(19);
  /* six wings, stamped once into one plate: the wheels carry the movement */
  const six=[[wing(Ra*1.55,-1.12,-.4,r),-.06],[wing(Ra*2.5,-.22,.3,r),0],[wing(Ra*1.6,.75,1.5,r),.08]];
  wings=mk(W,H);const wq=wings.getContext('2d');
  for(const k of[2,1,0])for(const side of[1,-1]){const[w,dy]=six[k];wq.save();wq.translate(ax,ay+Ra*dy);wq.scale(side,1);wq.drawImage(w.s,-w.o,-w.o);wq.restore()}
  rays=[];const n=narrow?84:132;
  for(let i=0;i<n;i++){const a=i/n*TAU+(r()-.5)*.02,maj=i%5===0;rays.push({a,w:maj?2.2+r()*2.2:0,r0:1.65+r()*.5,len:maj?.6+r()*.5:.24+r()*.7})}
  sky=mk(W,H);skyKey=-1;drawn='';buildLand();built=true;return true;
}
function draw(){
  if(!built)return;
  const still=!Site.motion,pp=still?1:p;
  const l=sm(.12,1,pp),key=Math.round(l*48);
  /* gaze: from straight ahead down to the person, then between the person and the reader */
  const look=Math.round(sm(.5,.97,pp)*(still?1:gz)*40)/40;
  const open=Math.round((.3+.7*sm(.15,.8,pp))*(1-(still?0:bk))*20)/20;
  const sig=[Math.round(pp*200),look,open].join();
  if(sig===drawn)return;drawn=sig;
  if(key!==skyKey){skyKey=key;buildSky(key/48)}
  g.globalAlpha=1;g.drawImage(sky,0,0);

  const dx=fx-ax,dy=(fy-fh*.8)-ay,dl=Math.hypot(dx,dy)||1,ux=dx/dl,uy=dy/dl,rimOpen=.95;
  g.drawImage(wings,0,0);
  const ph=.12+pp*.35,R=[[1.14,.165,1.05,.32+ph*.4,ph*1.6],[.84,.12,-1.0,.9-ph*.3,-ph*2],[.62,.05,.45,-.75+ph*.5,ph*2.4]].map(v=>[v[0]*Ra,v[1]*Ra,...v.slice(2)]);
  const eyes=(front)=>{rimEyes(R[0][0],R[0][2],R[0][3],R[0][4],11,.17,front,rimOpen,ux*look,uy*look);rimEyes(R[1][0],R[1][2],R[1][3],R[1][4],7,.13,front,rimOpen,ux*look,uy*look)};
  R.forEach(v=>ring(...v,false));eyes(false);
  g.fillStyle='#000';g.beginPath();g.arc(ax,ay,Ra*.66,0,TAU);g.fill();
  /* halo */
  const nT=72;
  for(let i=0;i<nT;i++){const a=i/nT*TAU-Math.PI/2,r0=Ra*.54,r1=Ra*(i%3?.62:.66);
    g.strokeStyle='#ff0';g.lineWidth=i%3?1.1:1.8;
    g.beginPath();g.moveTo(ax+Math.cos(a)*r0,ay+Math.sin(a)*r0);g.lineTo(ax+Math.cos(a)*r1,ay+Math.sin(a)*r1);g.stroke()}
  greatEye(open,ux*look*.3,uy*look*.3);
  R.slice(0,2).forEach(v=>ring(...v,true));eyes(true);

  g.drawImage(land,0,0);
  /* before dawn the land sits in the dark; the light comes up through the dither */
  if(l<1){g.globalAlpha=(1-l)*.82;g.fillStyle='#000';g.fillRect(0,Yh,W,Yg-Yh);g.globalAlpha=1}
  /* the sun's rim is gold from the start */
  {const sr=sunR(),sy=Yh+sr*.55*(1-l);
    g.save();g.beginPath();g.rect(0,0,W,Yh+1);g.clip();g.lineCap='butt';
    g.strokeStyle='#000';g.lineWidth=7;g.beginPath();g.arc(vx,sy,sr+1,Math.PI,TAU);g.stroke();
    g.strokeStyle='#ff0';g.lineWidth=3;g.stroke();g.restore()}
  P.print();out.drawImage(P.canvas,0,0);
}

/* ---------- time and scroll: one frame chain, alive only while the plate is moving or being watched ---------- */
const progress=()=>{const r=sec.getBoundingClientRect(),h=Math.min(r.height,innerHeight);return h?clamp((innerHeight-r.top)/h,0,1):0};
const seen=()=>{const r=sec.getBoundingClientRect(),h=Math.min(r.height,innerHeight);return h?clamp((Math.min(innerHeight,r.bottom)-Math.max(0,r.top))/h,0,1):0};
/* every MOVE seconds the gaze eases to the other one; every 7 to 9 seconds one blink */
function live(dt){
  clock+=dt;
  const k=Math.floor(clock/MOVE),to=k%2?0:1;
  gz=k?lerp(1-to,to,sm(0,EASE,clock-k*MOVE)):1;
  if(clock>=blinkAt+BLINK)blinkAt=clock+7+Math.random()*2;
  bk=clock>blinkAt?Math.sin(Math.PI*(clock-blinkAt)/BLINK):0;
}
function wake(){if(!raf&&near&&built&&Site.motion&&Site.view==='codex')raf=requestAnimationFrame(tick)}
function tick(t){
  raf=0;
  if(!Site.motion||Site.view!=='codex')return;
  if(t-last<82){wake();return}
  const dt=Math.min(.1,(t-last)/1000),goal=progress(),watched=seen()>=.55;last=t;
  p+=(goal-p)*Math.min(1,dt*3);if(Math.abs(goal-p)<.004)p=goal;
  if(watched)live(dt);else bk=0;
  draw();
  if(p!==goal||watched)wake();
}
function show(){if(!built&&build())draw();wake()}
function rebuild(){built=false;if(near)show()}
new IntersectionObserver(es=>{near=es[es.length-1].isIntersecting;if(near)show()},{rootMargin:'100% 0px'}).observe(sec);
addEventListener('scroll',wake,{passive:true});
Site.onResize(rebuild);
Site.on('view',v=>{if(v==='codex')rebuild()});
Site.on('motion',()=>{if(built){draw();wake()}});
document.fonts&&document.fonts.ready.then(()=>{if(built&&ground.offsetTop!==boxG)rebuild()});
back&&back.addEventListener('click',e=>{
  scrollTo({top:0,behavior:Site.motion?'smooth':'instant'});
  if(!e.detail){const b=document.querySelector('.brand');if(b)b.focus({preventScroll:true})}
});
})();

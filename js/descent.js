/* descent.js: five full-bleed woodcuts, 450 km to 40 um. Each is painted once per size (greys plus a
   gold mask) in idle slices and dithered. Scrolling falls from one into the next, each fall its own way.
   The survey drone flies on its own canvas above the plates, so flying never reprints one. */
(function(){
'use strict';
const cv=document.getElementById('descent-canvas'),sec=document.getElementById('descent');
if(!cv||!sec||!window.Site||!window.GEO||!window.Site.ink)return;
const Site=window.Site,GEO=window.GEO;
const TAU=Math.PI*2,PX=2,clamp=Site.clamp,smooth=Site.smooth;
const $=id=>document.getElementById(id);
const all=q=>[...sec.querySelectorAll(q)],rail=all('.d-rail a'),steps=all('.d-step'),cards=all('.d-card'),hudEl=sec.querySelector('.d-hud');
const elScale=$('d-scale'),elBar=$('d-bar'),elBarL=$('d-bar-label');
const FOV=['450 km','120 m','1.5 m','0.3 m','40 µm'];
const SPANM=[450000,120,1.5,0.3,40e-6];      /* metres across the larger screen side */
const FONT='500 13px "IBM Plex Mono",ui-monospace,Menlo,monospace';

let C,W=0,H=0,ctx,AW,AH,tt=0,NARROW,plates=[],gens=[],F,dis,clouds=null,cloudGen=null,idle=0;
let lastKey='',pending=0,near=false,hold=-1,Pd=null,open=0,cur=0;
const fly=$('descent-fly');

/* ====================================================================
   Painting helpers (all in ART pixels, 1 art px = 2 CSS px)
   ==================================================================== */
const grey=v=>{const n=Math.round(clamp(v,0,1)*255);return'rgb('+n+','+n+','+n+')'};
const GOLD='#ff0';
/* engraved stroke screen: phase in stroke periods, lum = fraction of each period that is inked */
function eng(phase,lum,period){
  if(lum>=.97)return 1;if(lum<=.03)return 0;
  const d=Math.abs(phase-Math.floor(phase)-.5)*2;
  return clamp((lum-d)*period*.5+.5,0,1);
}
function path(g,pts){g.beginPath();g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1])}
function poly(g,pts){path(g,pts);g.closePath()}
function line(g,pts,w,col){path(g,pts);g.lineWidth=w;g.strokeStyle=col;g.stroke()}
function disc(g,x,y,r,col){g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=col;g.fill()}
/* run fn(x,y,current 0..1) => new 0..1 (or -1 to keep) over a box of the paint buffer */
function*pixels(g,x0,y0,x1,y1,fn){
  x0=Math.max(0,Math.floor(x0));y0=Math.max(0,Math.floor(y0));x1=Math.min(g.canvas.width,Math.ceil(x1));y1=Math.min(g.canvas.height,Math.ceil(y1));
  if(x1<=x0||y1<=y0)return;
  const img=g.getImageData(x0,y0,x1-x0,y1-y0),d=img.data;let j=0;
  const step=Math.max(1,Math.floor(1600/(x1-x0)));
  const rows=(a,b)=>{for(let y=a;y<b;y++)for(let x=x0;x<x1;x++,j+=4){const v=fn(x+.5,y+.5,d[j]/255);if(v>=0){d[j]=d[j+1]=d[j+2]=v*255;d[j+3]=255}}};
  for(let y=y0;y<y1;y+=step){rows(y,Math.min(y1,y+step));if((x1-x0)*(y1-y0)>4000)yield}
  g.putImageData(img,x0,y0);
}
/* a lit solid body: ellipsoid with engraved contour strokes. o.bars = grana stripes, o.rough = lobed edge */
function*body(g,cx,cy,rx,ry,rot,o){
  const c=Math.cos(rot),s=Math.sin(rot),R=Math.max(rx,ry)*1.25,k=o.k==null?1:o.k,nz=o.nz,per=o.per||4;
  yield*pixels(g,cx-R,cy-R,cx+R,cy+R,(x,y)=>{
    const dx=x-cx,dy=y-cy,u=(dx*c+dy*s)/rx,v=(-dx*s+dy*c)/ry;let r=Math.hypot(u,v);
    if(o.rough)r+=(nz(x/o.cell,y/o.cell)-.5)*o.rough;
    if(r>1){return(o.rim&&(r-1)*Math.min(rx,ry)<o.rim)?0:-1}
    const z=Math.sqrt(1-Math.min(1,r*r)),ex=u*c-v*s,ey=u*s+v*c;          /* normal in screen space */
    let l=ex*-.55+ey*-.62+z*.56;
    if(o.rough)l+=(nz(x/o.cell*2.1+7,y/o.cell*2.1)-.5)*1.1;
    let lum=clamp((l+.12)*1.12,0,1)*k;
    let out=eng(Math.hypot(u+.45,v+.5)*Math.min(rx,ry)/per,lum,per);
    if(o.bars){const a=u*o.bars+.5,f=a-Math.floor(a);if(f<.36&&Math.abs(v)<.62&&Math.abs(u)<.8)out=lum>.62?0:.62*k}
    return out;
  });
}

/* ====================================================================
   PLATE 0 · ORBIT. The lit limb over the Great Lakes peninsula.
   ==================================================================== */
/* shore points that replace the straight data edges of geo.js, so no lake ends in a ruler line */
const WATER={
  'Lake Huron':[[45.6,-80.1],[46.0,-80.8],[46.0,-81.8],[46.2,-84.2],[45.6,-84.6],[45.0,-83.4],[44.3,-83.3],[44.05,-83.75],[43.9,-83.5],[44.05,-82.95],[43.8,-82.62]],
  'Lake Ontario':[[43.98,-77.8],[44.05,-77.2],[44.15,-76.55],[43.9,-76.2],[43.45,-76.2],[43.25,-76.9],[43.28,-77.8]],
  'Lake Erie':[[41.6,-83.2],[41.45,-82.7],[41.4,-82.2],[41.55,-81.6]]};
function shores(){
  return GEO.water.map(w=>{
    let pts=w.pts.slice();const ext=WATER[w.name];
    if(ext){
      const bad=p=>w.name==='Lake Huron'?(p[0]>=45.59||p[1]<=-83.39):w.name==='Lake Ontario'?p[1]>=-77.81:p[0]<=41.61;
      let i0=pts.findIndex(bad),i1=i0;while(i1+1<pts.length&&bad(pts[i1+1]))i1++;
      if(i0>=0)pts.splice(i0,i1-i0+1,...ext);
    }
    return{name:w.name,pts};
  });
}
function*paint0(g,pl){
  const nz=Site.noise2(17),nz2=Site.noise2(29),rng=Site.rng(4501);
  const Fx=AW*(NARROW?.5:.665),Fy=AH*(NARROW?.265:.575);
  const s=NARROW?Math.min(AW/4.5,AH*.33/3.4):Math.min(AW*.46/3.9,AH*.78/3.7);
  const lat0=43.6,lon0=-80.55,kc=Math.cos(lat0*Math.PI/180),c=.075;
  const Re=AW*(NARROW?1.05:.7),top=NARROW?AH*.1:AH*.165,Ex=Fx,Ey=top+Re;
  const fwd=(lat,lon)=>{const my=lat-lat0,v=(-1+Math.sqrt(Math.max(0,1+4*c*my)))/(2*c);return[Fx+(lon-lon0)*kc*s/(1+c*v),Fy-v*s]};
  /* water mask in screen space, shorelines lightly carved, then distance to shore both ways */
  g.fillStyle='#000';g.fillRect(0,0,AW,AH);g.fillStyle='#fff';
  for(const w of shores()){
    const out=[],n=w.pts.length;
    for(let i=0;i<n;i++){const a=fwd(w.pts[i][0],w.pts[i][1]),b=fwd(w.pts[(i+1)%n][0],w.pts[(i+1)%n][1]),dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,m=Math.max(1,Math.ceil(L/3));
      for(let j=0;j<m;j++){const t=j/m,x=a[0]+dx*t,y=a[1]+dy*t,q=(nz(x/5.5,y/5.5)-.5)*(NARROW?2.2:4.5);out.push(x-dy/L*q,y+dx/L*q)}}
    poly(g,out);g.fill();
  }
  const md=g.getImageData(0,0,AW,AH).data,N=AW*AH,wat=new Uint8Array(N),dist=new Float32Array(N);
  for(let i=0;i<N;i++)wat[i]=md[4*i]>127?1:0;
  const edges=(y0,y1)=>{for(let y=y0,i=y0*AW;y<y1;y++)for(let x=0;x<AW;x++,i++){
    const edge=(x>0&&wat[i-1]!==wat[i])||(y>0&&wat[i-AW]!==wat[i])||(x<AW-1&&wat[i+1]!==wat[i])||(y<AH-1&&wat[i+AW]!==wat[i]);dist[i]=edge?0:999}};
  const relax=(i,j,d)=>{if(dist[j]+d<dist[i])dist[i]=dist[j]+d};
  const down=y=>{for(let x=1;x<AW-1;x++){const i=y*AW+x;relax(i,i-1,1);relax(i,i-AW,1);relax(i,i-AW-1,1.41);relax(i,i-AW+1,1.41)}};
  const up=y=>{for(let x=AW-2;x>0;x--){const i=y*AW+x;relax(i,i+1,1);relax(i,i+AW,1);relax(i,i+AW+1,1.41);relax(i,i+AW-1,1.41)}};
  for(let y=0;y<AH;y+=32){edges(y,Math.min(AH,y+32));yield}
  for(let y=1;y<AH;y++){down(y);if((y&31)===31)yield}
  for(let y=AH-2;y>=0;y--){up(y);if((y&31)===31)yield}
  yield;
  const hill=(x,y)=>nz2(x/11,y/11)*.62+nz2(x/4.5,y/4.5)*.38;
  const img=g.createImageData(AW,AH),d=img.data;
  const termX=Fx+AW*(NARROW?.43:.27);
  /* the opening: when each dot arrives. Stars, then the limb sweeping on, then shores, then tone. */
  const at=pl.at=new Uint8Array(N),lim=pl.lim=new Uint8Array(N);
  const toneRow=y=>{for(let x=0,i=y*AW;x<AW;x++,i++){
    const dx=x-Ex,dy=y-Ey,r=Math.hypot(dx,dy),dl=r-Re;
    /* q > 0 is night; the terminator leans across the right side of the globe */
    const q=(x-termX)+(y-Fy)*.42+(nz(x/9,y/9)-.5)*5;
    let v=0;
    if(dl>0){
      const day=smooth(AW*.12,-AW*.2,q);
      if(dl<1.6)v=q<AW*.04?1:.15;else if(dl>4&&dl<5.2)v=.55*day;else if(dl>8&&dl<30&&day>.3){v=(1-(dl-8)/22)*.2*day}
    }else if(q<0){
      const toLimb=-dl,soft=smooth(0,-AW*.14,q),limb=smooth(2,18,toLimb);
      if(wat[i]){
        const k=dist[i];
        if(k<1.2)v=0;else if(k>=2.6&&k<3.8)v=.9;else if(k>=6.4&&k<7.4)v=.62;else if(k>=11&&k<12)v=.38;
        else if(k>14){const row=Math.floor((y+Math.sin(x/17)*2)/6),f=(y+Math.sin(x/17)*2)-row*6;if(f<1.1&&nz(x/13+row*7.3,row*.9)>.66)v=.7}
        v*=soft;
      }else{
        const gx=x/s*15,gy=y/s*15,fx=Math.floor(gx+nz(x/30,y/30)*1.6),fy=Math.floor(gy+nz(y/30,x/30)*1.6);
        const patch=nz(fx*3.7+.3,fy*5.1+.7);
        const relief=(hill(x-2,y-2)-hill(x+1,y+1))*1.7;
        let lum=clamp(.95+(patch-.55)*.34+relief*.75,0,1)*(.22+.78*soft);
        const flow=(y+(x-Fx)*(x-Fx)/(Re*1.6)+nz(x/46,y/46)*11)/5.5;
        v=eng(flow,lum,5.5);
        if(dist[i]<2.2&&soft>.5)v=1;
      }
      if(limb<1)v=Math.max(v*(.55+.45*limb),toLimb<2.5?1:0);
    }else if(dl<=0&&-dl<1.4&&q<AW*.04)v=1;
    else if(!wat[i]&&dist[i]<1&&q<AW*.09&&((x+y)&3)===0)v=.55;           /* the coast carries a little way into dusk */
    const j=4*i;d[j]=d[j+1]=d[j+2]=v*255;d[j+3]=255;
    if(Math.abs(dl)<5.5){lim[i]=1;at[i]=8+clamp((Math.atan2(dy,dx)+Math.PI*.85)/(Math.PI*.7),0,1)*100}
    else if(dl>0)at[i]=dis[i]*.3;
    else if(dist[i]<2.3)at[i]=95+clamp(x/AW,0,1)*75+dis[i]*.04;
    else at[i]=165+dis[i]*.35;
  }};
  for(let y=0;y<AH;y++){toneRow(y);if((y&7)===7)yield}
  g.putImageData(img,0,0);
  g.lineCap='round';g.lineJoin='round';
  /* escarpment: a black cut with a lit lip */
  for(const l of GEO.lines){
    if(l.kind!=='escarpment')continue;
    const p=[];for(const q of l.pts){const a=fwd(q[0],q[1]);p.push(a[0],a[1])}
    line(g,p,NARROW?1.2:2,'#000');g.save();g.translate(-1.6,-1.4);line(g,p,1,'#fff');g.restore();
  }
  /* stars */
  for(let i=0;i<70;i++){const x=rng()*AW,y=rng()*AH*.55;if(Math.hypot(x-Ex,y-Ey)<Re+12)continue;
    g.fillStyle='#fff';const big=i%11===0;g.fillRect(Math.round(x),Math.round(y),1,1);
    if(big){g.fillRect(Math.round(x)-3,Math.round(y),7,1);g.fillRect(Math.round(x),Math.round(y)-3,1,7)}}
  /* the one gold mark: where the fall is headed */
  const m=fwd(43.45,-80.95);
  disc(g,m[0],m[1],9.5,'#000');disc(g,m[0],m[1],7.5,GOLD);disc(g,m[0],m[1],4.8,'#000');disc(g,m[0],m[1],2.4,GOLD);
  pl.focus=m;
  const lab=(t,lat,lon)=>{const a=fwd(lat,lon);pl.labels.push({t,x:a[0],y:a[1],al:'center'})};
  lab('LAKE HURON',44.35,NARROW?-82.3:-82.45);lab('LAKE ERIE',42.3,-81.1);lab('LAKE ONTARIO',43.6,NARROW?-78.75:-78.55);
}

/* ====================================================================
   PLATE 1 · DRONE, 120 m. The trial block: treatment strips in two reps.
   ==================================================================== */
/* the trial block, in art px: shared by the plate and by the drone's survey */
function block(){
  const Fx=AW*(NARROW?.5:.66),Fy=AH*(NARROW?.268:.49);
  const bw=NARROW?AW*.8:Math.min(AW*.46,AH*.9),bh=NARROW?AH*.245:AH*.56,A=-.11,ca=Math.cos(A),sa=Math.sin(A);
  return{x:Fx,y:Fy,bw,bh,A,R:(u,v)=>[Fx+u*ca-v*sa,Fy+u*sa+v*ca]};
}
function*paint1(g,pl){
  const nz=Site.noise2(31),rng=Site.rng(1101);
  const{x:Fx,y:Fy,bw,bh,A,R}=block();
  const quad=(u0,v0,u1,v1,col)=>{const a=R(u0,v0),b=R(u1,v0),c=R(u1,v1),d=R(u0,v1);poly(g,[a[0],a[1],b[0],b[1],c[0],c[1],d[0],d[1]]);g.fillStyle=col;g.fill()};
  g.fillStyle='#000';g.fillRect(0,0,AW,AH);g.lineCap='butt';g.lineJoin='round';
  const big=Math.hypot(AW,AH);
  /* the rest of the field: quiet rows */
  g.save();g.translate(Fx,Fy);g.rotate(A);
  for(let u=-big;u<big;u+=6){for(let v=-big;v<big;v+=22){const k=nz(u*.02,v*.012);g.fillStyle=grey(.13+k*.2);g.fillRect(u,v,k>.62?2:1,21)}}
  g.restore();
  yield;
  /* headlands: rows turned across, top and bottom of the block */
  const hd=NARROW?12:26,gap=NARROW?5:9;
  for(const sgn of[-1,1]){
    const a=sgn*(bh/2+gap),b=sgn*(bh/2+gap+hd);
    quad(-big,Math.min(a,b)-4,big,Math.max(a,b)+4,'#000');
    for(let v=Math.min(a,b);v<Math.max(a,b);v+=5){const p=R(-big,v),q=R(big,v);line(g,[p[0],p[1],q[0],q[1]],2,grey(.62))}
  }
  /* creek below the bottom headland, tile lines feeding it */
  const vc=bh/2+gap+hd+(NARROW?13:34),cr=[];
  for(let u=-big;u<=big;u+=5){const p=R(u,vc+Math.sin(u*.021)*(NARROW?4:13)+Math.sin(u*.063+2)*(NARROW?2:5));cr.push(p[0],p[1])}
  for(let u=-big;u<big;u+=NARROW?30:58){const p=R(u,vc),q=R(u+(NARROW?40:90),vc+big);g.setLineDash([9,5]);line(g,[p[0],p[1],q[0],q[1]],1.5,'#fff');g.setLineDash([])}
  line(g,cr,NARROW?11:24,'#000');
  for(const o of NARROW?[-5,5]:[-11,11]){g.save();g.translate(0,o);line(g,cr,o<0?3:1.5,'#fff');g.restore()}
  g.setLineDash([12,9]);line(g,cr,1,grey(.7));g.setLineDash([]);
  /* trial block on its own black ground */
  quad(-bw/2-9,-bh/2-7,bw/2+9,bh/2+7,'#000');
  const TRT=[[0,1,2,3],[2,0,3,1]],TN=['CHK','T1','T2','T3'],sw=bw/4,al=NARROW?11:15,rh=(bh-al)/2;
  const RW=[.8,2.7,5.2,3.9],TONE=[.62,.95,1,1];
  for(let rep=0;rep<2;rep++)for(let i=0;i<4;i++){
    const t=TRT[rep][i],u0=-bw/2+i*sw+2.5,u1=-bw/2+(i+1)*sw-2.5,v0=-bh/2+rep*(rh+al),v1=v0+rh;
    const sp=6,n=Math.floor((u1-u0)/sp),pad=(u1-u0-n*sp)/2;
    for(let k=0;k<n;k++){const u=u0+pad+k*sp+sp/2;
      for(let v=v0;v<v1;v+=4){const w=Math.max(.8,RW[t]+(nz(u*.11,v*.09)-.5)*(t===2?1.2:1.8));quad(u-w/2,v,u+w/2,Math.min(v1,v+4.3),grey(TONE[t]))}}
    const a=R(u0,v0),b=R(u1,v0),c=R(u1,v1),d=R(u0,v1);line(g,[a[0],a[1],b[0],b[1],c[0],c[1],d[0],d[1],a[0],a[1]],1.2,'#fff');
    const lp=R((u0+u1)/2,rep?v1+(NARROW?1:3):v0-(NARROW?1:3));
    pl.labels.push({t:TN[t],x:lp[0],y:lp[1],al:'center'});
  }
  yield;
  /* woodlots: cast shadows first, then crowns lit from the upper left */
  const trees=[];
  const lot=(x,y,rx,ry,n,r)=>{for(let i=0;i<n;i++){const a=rng()*TAU,q=Math.sqrt(rng());trees.push([x+Math.cos(a)*q*rx,y+Math.sin(a)*q*ry,r*(.65+rng()*.6)])}};
  if(NARROW){lot(AW*.07,AH*.1,34,20,26,8);lot(AW*.99,AH*.4,22,34,22,8);lot(AW*.93,AH*.085,26,14,14,7)}
  else{lot(Fx-bw*.82,Fy-bh*.76,AW*.14,AH*.14,95,13);lot(AW*.985,Fy-bh*.42,AW*.055,AH*.25,70,14);lot(AW*.05,AH*.93,AW*.09,AH*.07,34,13)}
  trees.sort((a,b)=>a[1]-b[1]);
  for(const t of trees){g.beginPath();g.ellipse(t[0]+t[2]*1.15,t[1]+t[2]*.85,t[2]*1.3,t[2]*.95,.55,0,TAU);g.fillStyle='#000';g.fill()}
  for(const t of trees){yield*body(g,t[0],t[1],t[2],t[2],0,{rough:.55,nz,cell:2.6,per:3.4,rim:1.6});yield}
  pl.focus=[Fx,Fy];
}
/* ====================================================================
   PLATE 2 · ROWS, 1.5 m. Standing inside a corn row.
   ==================================================================== */
function bez(p,t){const m=1-t,a=m*m*m,b=3*m*m*t,c=3*m*t*t,d=t*t*t;return[a*p[0]+b*p[2]+c*p[4]+d*p[6],a*p[1]+b*p[3]+c*p[5]+d*p[7]]}
/* a long strap to a fine taper: rippled margins, one pale midrib, veins that swell where the blade
   turns from the light, so lit and shaded faces alternate along it. k<.6 is a flat leaf far off. */
function blade(g,path,hw,k,ph,sick){
  const N=72,S=[];
  for(let i=0;i<=N;i++){
    const t=i/N,p=bez(path,t),a=bez(path,Math.max(0,t-.01)),b=bez(path,Math.min(1,t+.01)),dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1;
    S.push([p[0],p[1],-dy/L,dx/L,hw*(t<.28?.55+.45*Math.sin(t/.28*Math.PI/2):Math.pow((1-t)/.72,.85)),t]);
  }
  const at=(i,f,s)=>{const q=S[i],r=f>.9?1+.17*Math.sin(q[5]*21+ph+s*2)*Math.min(1,q[5]*4):1,w=q[4]*f*r*s;return[q[0]+q[2]*w,q[1]+q[3]*w]};
  const band=(f0,f1,s,col,i0=0,i1=N)=>{const a=[],b=[];for(let i=i0;i<=i1;i++){a.push(...at(i,typeof f1==='function'?f1(i):f1,s));b.push(at(i,typeof f0==='function'?f0(i):f0,s))}
    for(let i=b.length-1;i>=0;i--)a.push(...b[i]);poly(g,a);g.fillStyle=col;g.fill()};
  const out=[];for(let i=0;i<=N;i++)out.push(...at(i,1,1));for(let i=N;i>=0;i--)out.push(...at(i,1,-1));
  poly(g,out);g.lineJoin='round';g.lineWidth=k<.6?2:4.5;g.strokeStyle='#000';g.stroke();g.fillStyle=grey(k);g.fill();
  if(k<.6){band(0,.14,1,'#000',0,N-12);return}
  let up=0;for(const q of S)up-=q[2]*.35+q[3];
  for(const s of[-1,1]){
    const away=s*up<0;
    for(const f of[.46,.72]){
      const th=i=>.13*clamp((away?.58:.08)+.56*Math.sin(S[i][5]*14+ph+(away?2.2:0)),.05,.96);
      band(i=>f-th(i),i=>f+th(i),s,'#000',4,N-5);
    }
  }
  const mr=i=>Math.min(.45,Math.max(1.8,hw*.25*(1-S[i][5]*.8))/Math.max(1,S[i][4]));
  for(const s of[-1,1]){band(0,i=>Math.min(.7,mr(i)*2.2),s,'#000',0,N-8);band(0,mr,s,'#fff',0,N-8)}
  /* nitrogen short: a yellow V from the tip, running back along the midrib */
  if(sick){
    const i0=Math.round(N*.36),f=i=>.96*Math.pow((i-i0)/(N-i0),.8);
    for(const s of[-1,1]){band(0,i=>f(i)+.12,s,'#000',i0,N);band(0,f,s,GOLD,i0,N)}
    const rib=[];for(let i=i0;i<N-8;i++)rib.push(S[i][0],S[i][1]);line(g,rib,1.4,'#000');
  }
  return{S};
}
function ear(g,x,y,s,len,hw){
  const ux=s*.45,uy=-.893,nx=-uy,ny=ux,at=(t,f)=>{const w=hw*Math.pow(Math.sin(Math.PI*(.1+t*.82)),.8)*f;return[x+ux*len*t+nx*w,y+uy*len*t+ny*w]};
  const rng=Site.rng(77),tip=at(1,0);
  /* silks first: fine strands leaving the tip and hanging */
  g.lineCap='round';
  for(let i=0;i<34;i++){
    const a=rng(),l=len*(.3+rng()*.5),b=rng();
    g.beginPath();g.moveTo(tip[0]-ux*5,tip[1]-uy*5);g.bezierCurveTo(tip[0]+ux*l*.55,tip[1]+uy*l*.45,tip[0]+s*l*(.3+a*.55),tip[1]-l*(.45-b*.5),tip[0]+s*l*(.25+a*.6),tip[1]+l*(b*.75-.08));
    g.lineWidth=i%3?1.3:2;g.strokeStyle='#fff';g.stroke();
  }
  const edge=(f,t0,t1)=>{const a=[];for(let i=0;i<=24;i++){const t=t0+(t1-t0)*i/24;a.push(...at(t,typeof f==='function'?f((t-t0)/(t1-t0)):f))}return a};
  const shape=edge(1,0,1).concat((()=>{const a=[];for(let i=24;i>=0;i--)a.push(...at(i/24,-1));return a})());
  poly(g,shape);g.lineWidth=6;g.strokeStyle='#000';g.stroke();g.fillStyle='#fff';g.fill();
  /* husk: veins down the shaded side, then the overlapping wraps */
  for(let i=2;i<=6;i+=2)line(g,edge(s*(i/6.8),.04,.93),i*.5,'#000');
  for(const q of[[-.9,.5,.05,.72],[.95,-.45,.18,.9],[-.8,.2,.42,.98]]){const a=edge(u=>q[0]+(q[1]-q[0])*u,q[2],q[3]);line(g,a,3.4,'#000');g.save();g.translate(-1.6,-1);line(g,a,1.2,'#fff');g.restore()}
}
function*paint2(g,pl){
  const rng=Site.rng(2202);
  const Fx=AW*(NARROW?.5:.67),Fy=AH*(NARROW?.262:.5),U=NARROW?AH*.46:AH,sx=Fx,sw=U*.021;
  g.fillStyle='#000';g.fillRect(0,0,AW,AH);g.lineCap='round';
  /* collar height, side, length, rise, reach, where the tip hangs */
  const plant=(x,base,sc,k,list)=>list.forEach((q,n)=>{
    const y=base+q[0]*U*sc,s=q[1],L=q[2]*U*sc;
    const b=blade(g,[x+s*sw*sc,y,x+s*L*.17,y-L*q[3],x+s*L*q[4]*.82,y-L*q[3]*1.22,x+s*L*q[4],y+L*q[5]],Math.max(k<.6?2:8,L/14),k,n*2.3+x,q[6]);
    q.b=b;
  });
  for(const r of[[.14,.34,7,.74],[.25,.47,5,.86],[.4,.66,4,1.02]]){
    for(let i=0;i<r[2];i++){
      yield;
      const x=AW*(i+.2+rng()*.6)/r[2],base=AH*r[3]-(NARROW?AH*.45:0),sc=r[1]*(.85+rng()*.3);
      if(r[0]>.3&&Math.abs(x-sx)<U*.3)continue;
      line(g,[x,base+U*sc*.3,x+rng()*4-2,base-U*sc*.62],Math.max(1.5,sw*sc*1.3),grey(r[0]));
      const list=[];for(let j=0;j<6;j++)list.push([.1-j*.11-rng()*.04,j%2?1:-1,.5+rng()*.25,.3+rng()*.3,.45+rng()*.3,rng()*.3-.16]);
      plant(x,base,sc,r[0],list);
    }
  }
  yield*pixels(g,sx-sw*2,0,sx+sw*2,NARROW?Fy+U*.75:AH,(x,y)=>{
    const u=(x-sx)/sw;if(Math.abs(u)>1.3)return-1;if(Math.abs(u)>1)return 0;
    return eng(u*sw/4.5,clamp(Math.sqrt(1-u*u)*.5-u*.95+.08,0,1),4.5);
  });
  const leaves=[[-.38,1,.42,.62,.5,-.22],[-.23,-1,.52,.56,.55,-.1],[-.07,1,.6,.46,.64,-.06],[.12,-1,.6,.2,.76,.12],[.28,1,.62,.44,.66,.07,true],[.45,-1,.58,.3,.74,.2]];
  for(const q of leaves){
    yield;
    const y=Fy+q[0]*U,s=q[1],foot=y+U*.11;
    plant(sx,Fy,1,1,[q]);
    /* the sheath wraps the stalk from its node up to the collar */
    const a=[sx-sw*1.2,foot,sx+sw*1.2,foot,sx+sw*(s>0?1.6:1.2),y-(s>0?4:0),sx-sw*(s<0?1.6:1.2),y-(s<0?4:0)];
    poly(g,a);g.lineWidth=4;g.strokeStyle='#000';g.stroke();
    yield*pixels(g,sx-sw*2,y-6,sx+sw*2,foot+2,(px,py)=>{if(!g.isPointInPath(px,py))return-1;const u=(px-sx)/(sw*1.35);return eng((px-sx)/3.6+(py-foot)*s*.012,clamp(.62-u*.7,0,1),3.6)});
    line(g,[a[6],a[7]+1,sx,y+sw*.5,a[4],a[5]+1],5,'#000');line(g,[a[6],a[7],sx,y+sw*.5-1,a[4],a[5]],2,'#fff');
    line(g,[sx-sw*1.3,foot,sx,foot+sw*.45,sx+sw*1.3,foot],5,'#000');line(g,[sx-sw*1.2,foot-1,sx,foot+sw*.45-1,sx+sw*1.2,foot-1],2,'#fff');
  }
  ear(g,sx-sw*.9,Fy+U*.09,-1,U*.33,U*.062);
  /* where the ear leaf hangs, and its outline, so the fall can take it off the plant */
  {const q=leaves[3],y=Fy+q[0]*U,L=q[2]*U,m=document.createElement('canvas');m.width=AW;m.height=AH;
    const mg=m.getContext('2d',{willReadFrequently:true}),Sb=q.b.S,out=[];
    for(let i=0;i<Sb.length;i++)out.push(Sb[i][0]+Sb[i][2]*(Sb[i][4]*1.2+3),Sb[i][1]+Sb[i][3]*(Sb[i][4]*1.2+3));
    for(let i=Sb.length-1;i>=0;i--)out.push(Sb[i][0]-Sb[i][2]*(Sb[i][4]*1.2+3),Sb[i][1]-Sb[i][3]*(Sb[i][4]*1.2+3));
    poly(mg,out);mg.fillStyle='#fff';mg.fill();
    const md=mg.getImageData(0,0,AW,AH).data;pl.M=new Uint8Array(AW*AH);for(let i=0;i<pl.M.length;i++)pl.M[i]=md[4*i+3]>127?1:0;
    const cx=sx+q[1]*sw,tx=sx+q[1]*L*q[4];
    pl.ear={x:cx,y,ang:Math.atan2(L*q[5],tx-cx),len:Math.hypot(tx-cx,L*q[5]),hw:Math.max(8,L/14)};
  }
  /* the thing to look at: the yellowing lower leaf */
  const S=leaves[4].b.S,p=S[56];
  pl.focus=[p[0],p[1]];
  pl.labels.push({t:'PROBLEM SPOT',x:p[0]-(NARROW?14:40),y:p[1]+U*(NARROW?.2:.14),al:'center',lead:[p[0],p[1]],col:'gold'});
}

/* ====================================================================
   PLATE 3 · LEAF, 0.3 m. The whole ear leaf, taken at the collar, tagged.
   ==================================================================== */
function*paint3(g,pl){
  const nz=Site.noise2(3303);
  /* the midrib: base low on the left, rising, the tip drooping at the right */
  const curve=(NARROW?[.11,.43,.3,.29,.68,.14,.95,.27]:[.4,.76,.53,.52,.73,.22,.945,.45]).map((v,i)=>v*(i&1?AH:AW));
  const N=128,S=[];let len=0;
  for(let i=0;i<=N;i++){const p=bez(curve,i/N);if(i)len+=Math.hypot(p[0]-S[i-1][0],p[1]-S[i-1][1]);S.push([p[0],p[1],len])}
  const hw=len/19;                                     /* about ten times as long as it is wide */
  const width=t=>t<0||t>1?0:t<.4?.8+.2*Math.sin(t/.4*Math.PI/2):t<.6?1:1-Math.pow((t-.6)/.4,1.35);
  const ripple=(u,side)=>.05*Math.sin(u/11+side)+.025*Math.sin(u/4.7+side*2);
  /* a point u along the midrib and v across it (positive is the lower side) */
  const at=(u,v)=>{let i=1;while(i<N&&S[i][2]<u)i++;const p=S[i-1],q=S[i],d=q[2]-p[2]||1,k=(u-p[2])/d,dx=(q[0]-p[0])/d,dy=(q[1]-p[1])/d;
    return[p[0]+(q[0]-p[0])*k-dy*v,p[1]+(q[1]-p[1])*k+dx*v]};
  /* and back again: the nearest place on the midrib */
  const uv=[0,0];
  const locate=(x,y)=>{
    let best=1e12,n=0;const d2=i=>{const dx=x-S[i][0],dy=y-S[i][1];return dx*dx+dy*dy};
    for(let i=0;i<=N;i+=8){const d=d2(i);if(d<best){best=d;n=i}}
    if(best>(hw*4)*(hw*4))return false;
    for(let i=Math.max(0,n-7),e=Math.min(N,n+7);i<=e;i++){const d=d2(i);if(d<best){best=d;n=i}}
    const i=n<N&&(n===0||d2(n+1)<d2(n-1))?n:n-1,p=S[i],q=S[i+1],d=q[2]-p[2]||1,dx=(q[0]-p[0])/d,dy=(q[1]-p[1])/d;
    uv[0]=p[2]+(x-p[0])*dx+(y-p[1])*dy;uv[1]=-(x-p[0])*dy+(y-p[1])*dx;return true;
  };
  /* where a margin turns over: place along, side, half length */
  const turns=[[.27,-1,.09],[.5,1,.11],[.73,-1,.085]];
  const M=pl.M=new Uint8Array(AW*AH);
  g.fillStyle='#000';g.fillRect(0,0,AW,AH);
  let x0=AW,y0=AH,x1=0,y1=0;for(const p of S){x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1])}
  yield*pixels(g,x0-hw*2,y0-hw*2,x1+hw*2,y1+hw*2,(x,y)=>{
    if(!locate(x,y))return 0;
    const u=uv[0],v=uv[1],t=u/len;if(u<0||t>1)return 0;
    const side=v<0?-1:1,base=u<hw*1.3?.6+.4*Math.sqrt(Math.max(0,1-Math.pow(1-u/(hw*1.3),2))):1;
    const w=hw*width(t)*base;if(w<.4)return 0;
    const q=v/w,au=Math.abs(q),edge=au/(1+ripple(u,side)*Math.min(1,u/20));
    let turn=0;for(const k of turns)if(k[1]===side){const e=(t-k[0])/k[2];if(e>-1&&e<1)turn=Math.cos(e*Math.PI/2)}
    if(edge>1+turn*.24)return 0;
    const n=(y|0)*AW+(x|0);M[n]=1;
    const mid=Math.max(.6,hw*.2*Math.pow(1-t,.7));
    if(u<3.5)return 1;                                  /* the pale collar */
    if(Math.abs(v)<mid)return 1;
    if(Math.abs(v)<mid+1.8)return 0;
    if(turn>.12){                                       /* the margin folded over: darker underside */
      const lip=1+turn*.24-edge;
      if(lip<.16)return 1;
      if(lip<1.05*turn)return eng((u+au*w*1.7)/4.5,.3,4.5);
      if(lip<1.05*turn+.14)return 0;
    }
    const vein=q*hw/4.3+(nz(u/90,q*2)-.5)*.14;
    if(edge>.91)return side<0?1:edge>.955?1:0;
    const l=side<0?.98-.4*Math.pow(au,2.2)-.07*nz(u/60,v/14):.3+.16*au+.1*nz(u/70,v/18);
    return eng(vein,l,4.3);
  });
  /* small auricles clasping the collar */
  for(const d of[-1,1]){const p=at(4,d*hw*.6);disc(g,p[0],p[1],hw*.34+1.5,'#000');disc(g,p[0],p[1],hw*.34,'#fff')}
  const width0=hw*.48,c0=at(0,0);
  const Cx=c0[0],Cy=c0[1];
  /* the cut at the collar: the one gold thing */
  const cw=width0+hw*.3+(NARROW?3:7),a=at(1,-cw),b=at(1,cw);
  g.lineCap='round';line(g,[a[0],a[1],b[0],b[1]],NARROW?5:8,'#000');line(g,[a[0],a[1],b[0],b[1]],NARROW?2.5:3.5,GOLD);
  /* the paper tag, tied round the collar */
  const tw=NARROW?22:27,tg=[Cx+(NARROW?24:46),Cy+(NARROW?19:34)],knot=at(5,width0);
  g.beginPath();g.moveTo(knot[0],knot[1]);g.quadraticCurveTo(knot[0]-4,tg[1]-4,tg[0]-tw,tg[1]);g.lineWidth=3;g.strokeStyle='#000';g.stroke();g.lineWidth=1.2;g.strokeStyle='#fff';g.stroke();
  const shape=[tg[0]-tw-5,tg[1],tg[0]-tw+3,tg[1]-8,tg[0]+tw,tg[1]-8,tg[0]+tw,tg[1]+8,tg[0]-tw+3,tg[1]+8];
  poly(g,shape);g.lineWidth=3;g.strokeStyle='#000';g.stroke();g.fillStyle='#fff';g.fill();
  disc(g,tg[0]-tw+2,tg[1],1.6,'#000');disc(g,knot[0],knot[1],2.2,'#fff');
  /* everything that travels with the leaf, plus a black rim round it */
  const d=g.getImageData(0,0,AW,AH).data;
  for(let n=0;n<M.length;n++)if(d[4*n]>20)M[n]=1;
  yield;
  for(let y=2;y<AH-2;y++)for(let x=2,n=y*AW+2;x<AW-2;x++,n++)if(!M[n]&&(M[n-2]===1||M[n+2]===1||M[n-2*AW]===1||M[n+2*AW]===1))M[n]=2;
  const tip=S[N];
  pl.focus=at(len*.45,0);pl.ear={x:Cx,y:Cy,ang:Math.atan2(tip[1]-Cy,tip[0]-Cx),len:Math.hypot(tip[0]-Cx,tip[1]-Cy),hw};
  const e=at(len*.6,-hw*.7);
  pl.labels.push({t:'WHOLE EAR LEAF',x:e[0]-(NARROW?16:40),y:e[1]-(NARROW?24:40),al:'center',lead:e},
    {t:'SAMPLE ID',x:tg[0]+2,y:tg[1],paper:true});
}

/* ====================================================================
   PLATE 4 · CELL, 40 um. A mesophyll cell and its neighbours.
   ==================================================================== */
function*paint4(g,pl){
  const nz=Site.noise2(4040),nzw=Site.noise2(88),rng=Site.rng(4041);
  const Fx=AW*(NARROW?.5:.66),Fy=AH*(NARROW?.27:.52);
  const R=NARROW?Math.min(AW*.36,AH*.165):Math.min(AH*.37,AW*.25);
  const seeds=[[Fx,Fy]];
  for(let ring=1;ring<=4;ring++){const n=ring*6;
    for(let i=0;i<n;i++){const a=i/n*TAU+ring*.17+.22,d=ring*R*1.93*(ring>1?.97:1);
      seeds.push([Fx+Math.cos(a)*d*1.08+(rng()-.5)*R*.45,Fy+Math.sin(a)*d*.95+(rng()-.5)*R*.45])}}
  const T=R*.12,soft=R*.11;
  const D2=new Float64Array(seeds.length);
  yield*pixels(g,0,0,AW,AH,(x,y)=>{
    const wx=x+(nzw(x/(R*.7),y/(R*.7))-.5)*R*.14,wy=y+(nzw(x/(R*.7)+31,y/(R*.7))-.5)*R*.14;
    let d1=1e12,a=0;
    for(let i=0;i<seeds.length;i++){const dx=wx-seeds[i][0],dy=wy-seeds[i][1],d=dx*dx+dy*dy;D2[i]=d;if(d<d1){d1=d;a=i}}
    /* soft minimum of the distances to every shared face: straight walls, rounded corners */
    const A=seeds[a],far=Math.pow(Math.sqrt(d1)+R*2.3,2);let sum=0,nx=0,ny=0,second=1e12,third=1e12;
    for(let i=0;i<seeds.length;i++){
      if(i===a||D2[i]>far)continue;
      const B=seeds[i],sep=Math.hypot(B[0]-A[0],B[1]-A[1]),e=(D2[i]-d1)/(2*sep),w=Math.exp(-e/soft),d=Math.sqrt(D2[i]);
      sum+=w;nx+=w*(A[0]-B[0])/sep;ny+=w*(A[1]-B[1])/sep;
      if(d<second){third=second;second=d}else if(d<third)third=d;
    }
    const e=-soft*Math.log(sum),gap=third-Math.sqrt(d1);
    if(gap<T*.95)return 0;if(gap<T*1.4)return .85;       /* air space where three cells meet */
    if(e<T){
      if(e>T*.82)return 0;
      const l=(nx*-.55+ny*-.83)/(Math.hypot(nx,ny)||1),mine=a===0;
      return eng(e/3.6,clamp(.8+l*.55,.3,1)*(mine||e<T*.25?1:.7),3.6);
    }
    if(e>T+3&&e<T+4.4)return a===0?.8:.35;              /* plasma membrane */
    return 0;
  });
  g.lineCap='round';
  /* vacuole: most of the cell, a faint carved edge */
  g.save();g.translate(Fx+R*.06,Fy+R*.04);g.rotate(-.3);g.setLineDash([7,5]);g.beginPath();g.ellipse(0,0,R*.43,R*.34,0,0,TAU);g.lineWidth=1.4;g.strokeStyle=grey(.7);g.stroke();g.setLineDash([]);g.restore();
  /* cytoplasm grain */
  for(let i=0;i<520;i++){const a=rng()*TAU,q=R*(.5+rng()*.3);g.fillStyle=grey(.45+rng()*.4);g.fillRect(Fx+Math.cos(a)*q,Fy+Math.sin(a)*q,1,1)}
  /* chloroplasts: solid lit bodies lining the wall, grana stacked inside */
  const ch=[];
  for(let i=0;i<9;i++){const a=i/9*TAU+.3,q=R*(.64+(i%3)*.012);
    const x=Fx+Math.cos(a)*q,y=Fy+Math.sin(a)*q;ch.push([x,y]);
    yield*body(g,x,y,R*.2,R*.108,a+Math.PI/2+(rng()-.5)*.25,{bars:4.2,per:3.6,rim:2.5})}
  const keep=(NARROW?[[.82,-1.13],[-.72,1.17],[.7,1.15]]:[[1.12,-.72],[1.08,.95]]).map(q=>[Fx+q[0]*R,Fy+q[1]*R]);
  for(let s=1;s<=6;s++){const c=seeds[s];for(let i=0;i<7;i++){const a=i/7*TAU+s,q=R*.62,x=c[0]+Math.cos(a)*q,y=c[1]+Math.sin(a)*q;
    if(keep.some(k=>Math.abs(x-k[0])<R*.2+28&&Math.abs(y-k[1])<R*.2+6))continue;
    yield*body(g,x,y,R*.17,R*.09,a+Math.PI/2,{bars:4,per:3.6,k:.4,rim:2})}}
  /* nucleus with its envelope and nucleolus */
  const nx=Fx-R*.13,ny=Fy-R*.1,nr=R*.22;
  disc(g,nx+4,ny+5,nr+5,'#000');
  yield*body(g,nx,ny,nr,nr*.93,.2,{rough:.14,nz,cell:5,per:4,rim:2.5});
  g.beginPath();g.arc(nx,ny,nr+4,0,TAU);g.lineWidth=1.4;g.strokeStyle=grey(.8);g.stroke();
  disc(g,nx+nr*.2,ny+nr*.16,nr*.3,'#000');yield*body(g,nx+nr*.2,ny+nr*.16,nr*.2,nr*.2,0,{per:3});
  pl.focus=[Fx,Fy];pl.cell={x:Fx,y:Fy,R,nx,ny,nr};
  const c1=ch[7],c2=[Fx-R*.62,Fy+R*.78];
  if(NARROW){
    pl.labels.push({t:'NUCLEUS',x:Fx-R*.72,y:Fy+R*1.17,al:'center',lead:[nx-nr*.3,ny+nr*.8]},
      {t:'CHLOROPLAST',x:Fx+R*.82,y:Fy-R*1.13,al:'center',lead:c1},{t:'CELL WALL',x:Fx+R*.7,y:Fy+R*1.15,al:'center',lead:[Fx+R*.38,Fy+R*.9]});
  }else{
    pl.labels.push({t:'NUCLEUS',x:Fx-R*.13,y:Fy+R*.28,al:'center',lead:[nx,ny+nr*.8]},
      {t:'CHLOROPLAST',x:Fx+R*1.12,y:Fy-R*.72,al:'center',lead:c1},{t:'CELL WALL',x:Fx+R*1.08,y:Fy+R*.95,al:'center',lead:[Fx+R*.66,Fy+R*.68]});
  }
  initDots(pl.cell);
}
/* nitrogen: gold points drifting in the cytoplasm */
const ND=46,dots=new Float32Array(ND*4),dyn=Site.rng(777);
function initDots(c){
  for(let i=0;i<ND;i++){const a=dyn()*TAU,r=c.R*(.14+Math.sqrt(dyn())*.6);dots[4*i]=Math.cos(a)*r/c.R;dots[4*i+1]=Math.sin(a)*r/c.R;dots[4*i+2]=dots[4*i+3]=0}
}
function stepDots(dt){
  for(let i=0;i<ND;i++){
    const o=4*i;dots[o+2]+=(dyn()-.5)*.8*dt;dots[o+3]+=(dyn()-.5)*.8*dt;const damp=1-1.4*dt;dots[o+2]*=damp;dots[o+3]*=damp;
    dots[o]+=dots[o+2]*dt;dots[o+1]+=dots[o+3]*dt;
    const d=Math.hypot(dots[o],dots[o+1]);
    if(d>.76){dots[o]*=.76/d;dots[o+1]*=.76/d;dots[o+2]*=-.5;dots[o+3]*=-.5}
  }
}
/* the two labelled points only bob in place, so their names never run into another label */
function placeNamed(){
  const t=tt*.7;
  (NARROW?[[.12,.3],[-.36,.22]]:[[.3,.16],[-.38,.3]]).forEach((h,i)=>{dots[4*i]=h[0]+Math.sin(t+i*2)*.035;dots[4*i+1]=h[1]+Math.cos(t*.8+i*3)*.035});
}
function live4(pl){
  placeNamed();
  const c=pl.cell,r=NARROW?2.6:4;
  ctx.fillStyle=C.gold;ctx.strokeStyle=C.bg;ctx.lineWidth=NARROW?3:4;
  for(let i=0;i<ND;i++){const x=(c.x+dots[4*i]*c.R)*PX,y=(c.y+dots[4*i+1]*c.R)*PX;
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();ctx.fill()}
  tag('NO₃⁻',(c.x+dots[0]*c.R)*PX+9,(c.y+dots[1]*c.R)*PX-10,'left',C.gold);
  tag('NH₄⁺',(c.x+dots[4]*c.R)*PX+9,(c.y+dots[5]*c.R)*PX+12,'left',C.gold);
}

/* ====================================================================
   Plates: painted once per size, in slices, then printed
   ==================================================================== */
const PAINT=[paint0,paint1,paint2,paint3,paint4];
/* the big masses of a plate: two passes of a running box blur. The loop is a plain function because
   V8 runs hot loops many times slower inside a generator. */
function blur(a,b,j0,j1,n,step,row){
  const r=4,d=2*r+1;
  for(let j=j0;j<j1;j++){const o=j*row;let sum=0;
    for(let i=-r;i<=r;i++)sum+=a[o+(i<0?0:i)*step];
    for(let i=0;i<n;i++){b[o+i*step]=sum/d;sum+=a[o+(i+r+1<n?i+r+1:n-1)*step]-a[o+(i>r?i-r:0)*step]}
  }
}
function*masses(t){
  let a=Float32Array.from(t),b=new Float32Array(t.length);
  for(let pass=0;pass<2;pass++)for(const[n,m,step,row]of[[AW,AH,1,AW],[AH,AW,AW,1]]){
    for(let j=0;j<m;j+=32){blur(a,b,j,Math.min(m,j+32),n,step,row);yield}
    [a,b]=[b,a];
  }
  return a;
}
function*build(i){
  const P=Site.ink(PX);P.size(W,H);
  const n=AW*AH,pl={P,labels:[],focus:[AW/2,AH/2]},t=new Float32Array(n);
  pl.g=new Uint8Array(n);
  P.g.save();yield*PAINT[i](P.g,pl);P.g.restore();
  yield;
  const d=P.g.getImageData(0,0,AW,AH).data;pl.T=new Uint8Array(n);
  for(let k=0,j=0;k<n;k++,j+=4){pl.g[k]=d[j+2]<d[j]*.6?1:0;pl.T[k]=d[j];t[k]=d[j]/255}
  yield;
  P.print(t,pl.g);
  yield;
  const m=yield*masses(t);pl.Z=new Uint8Array(n);
  for(let k=0;k<n;k++)pl.Z[k]=clamp((m[k]-.5)*2.6+.5,0,1)*255;
  plates[i]=pl;
}
/* the cloud deck for the first fall: a 512 px tile of carved puffs with a clear shaft in the middle,
   and a fan of radial stripes for their streaks */
function puffs(T,x,y,r,rng){
  for(let p=0;p<5;p++){
    const px=x+(p-2)*r*.8,py=y+(rng()-.5)*r*.5-(p===2?r*.45:0),pr=r*(p===2?1.15:.62+rng()*.35);
    for(let j=Math.floor(py-pr*.74);j<=py+pr*.74;j++)for(let i=Math.floor(px-pr);i<=px+pr;i++){
      const u=(i-px)/pr,v=(j-py)/pr/.74,q=u*u+v*v;if(q>1||j>y+r*.34)continue;   /* flat bases */
      let val=1;
      if(q<(1-1.8/pr)*(1-1.8/pr)){const l=clamp((-.55*u-.62*v+Math.sqrt(1-q)*.56+.25)*1.1,0,1);val=eng(Math.hypot(u+.45,v+.5)*pr/4,l,4)>.5?255:2}
      T[((j&511)<<9)|(i&511)]=val;
    }
  }
}
function*deck(){
  const T=new Uint8Array(512*512),rng=Site.rng(909);
  for(let k=0;k<80;k++){
    const x=rng()*512,y=rng()*512,r=9+rng()*17;
    if(Math.hypot(x-256,y-256)<74+r*2)continue;
    puffs(T,x,y,r,rng);
    yield;
  }
  const fan=new Uint8Array(AW*AH),fx=AW*(NARROW?.5:.66),fy=AH*(NARROW?.265:.5);
  const fanRow=y=>{for(let x=0,n=y*AW;x<AW;x++,n++)fan[n]=Math.floor(Math.atan2(y-fy,x-fx)*130)%3===0?1:0};
  for(let y=0;y<AH;y++){fanRow(y);if((y&31)===31)yield}
  clouds={T,fan};
}
const finish=gen=>{while(!gen.next().done);};
function plate(i){
  if(!plates[i]){finish(gens[i]||(gens[i]=build(i)));gens[i]=null}
  return plates[i];
}
function needClouds(){if(!clouds)finish(cloudGen||(cloudGen=deck()));return clouds}
/* build what is left while the page is idle, nearest stop first, a few milliseconds at a time */
function nextJob(){
  const i=[cur,cur+1,cur-1,cur+2,0,1,2,3,4].find(n=>n>=0&&n<5&&!plates[n]);
  if(i===1&&!clouds)return cloudGen||(cloudGen=deck());
  if(i!==undefined)return gens[i]||(gens[i]=build(i));
  return clouds?null:cloudGen||(cloudGen=deck());
}
function warm(){
  if(idle||!W||(clouds&&plates.filter(Boolean).length===5))return;
  const run=dl=>{
    idle=0;if(!near)return;
    const end=performance.now()+(dl&&dl.timeRemaining?clamp(dl.timeRemaining(),6,14):10);
    let job=nextJob();
    while(job&&performance.now()<end){if(job.next().done){gens=gens.map(g=>g===job?null:g);job=nextJob()}}
    warm();
  };
  idle=window.requestIdleCallback?requestIdleCallback(run,{timeout:200}):setTimeout(run,30);
}
function setup(){
  AW=Math.max(1,Math.ceil(W/PX));AH=Math.max(1,Math.ceil(H/PX));NARROW=W<=760;
  plates=[];gens=[];clouds=cloudGen=null;lastKey='';F=fallBuffers();
  /* dissolve order: a soft clustered noise, spread over 0..255 */
  const nz=Site.noise2(616),r=Site.rng(617);dis=new Uint8Array(AW*AH);
  for(let y=0,n=0;y<AH;y++)for(let x=0;x<AW;x++,n++)dis[n]=clamp((nz(x/19,y/19)*.62+nz(x/5,y/5)*.26+r()*.12-.18)*1.55,0,1)*255;
}

/* ====================================================================
   The falls. Each is one pass straight to 1-bit pixels, a pure function of f, so it reads both ways.
   ==================================================================== */
function fallBuffers(){
  const canvas=document.createElement('canvas');canvas.width=AW;canvas.height=AH;
  const o=canvas.getContext('2d'),img=o.createImageData(AW,AH),thr=new Uint8Array(64),jag=new Float32Array(256);
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){let v=0;for(let b=0;b<3;b++){const X=x>>b&1,Y=y>>b&1;v+=((X^Y)*2+Y)<<(2*(2-b))}thr[y*8+x]=(v+.5)/64*255}
  const c=Site.colors(),pack=h=>{const n=parseInt(h.trim().slice(1),16);return((255<<24)|((n&255)<<16)|(n&65280)|(n>>16&255))>>>0};
  const r=Site.rng(515);for(let i=0;i<256;){const L=18+(r()*26|0),a=8+r()*22;for(let k=0;k<L&&i<256;k++,i++)jag[i]=Math.pow(k/L,1.7)*a}
  return{canvas,o,img,thr,jag,buf:new Uint32Array(img.data.buffer),xa:new Int32Array(AW),xu:new Int32Array(AW),xb:new Int32Array(AW),
    L:new Uint8Array(AW+1),c1:new Int32Array(AW),c2:new Int32Array(AW),c3:new Int32Array(AW),d1:new Int32Array(AW),
    paper:pack(c.bg),ink:pack(c.fg),au:pack(c.gold)};
}
/* plate a enlarged by za about (ax,ay): column tables once, then one vertically blended row at a time */
function zoom(a,za,ax,ay,soft){
  const{xa,xu,L}=F,w=AW,h=AH,T=a.T,Z=a.Z,s=soft*256|0;
  for(let x=0;x<w;x++){const sx=clamp(ax+(x-ax)/za,0,w-1),i=Math.min(w-2,sx|0);xa[x]=i;xu[x]=clamp((sx-i-.5)*za+.5,0,1)*256}
  const lo=xa[0],hi=Math.min(w-1,xa[w-1]+1);
  return(y,from=lo,to=hi)=>{
    const sy=clamp(ay+(y-ay)/za,0,h-1),iy=Math.min(h-2,sy|0),v=clamp((sy-iy-.5)*za+.5,0,1)*256|0,r0=iy*w,r1=r0+w,rg=v>128?r1:r0;
    for(let i=from;i<=to;i++){let t=T[r0+i]+((T[r1+i]-T[r0+i])*v>>8);if(s)t+=(Z[rg+i]-t)*s>>8;L[i]=t}
    return rg;
  };
}
/* the plate we are falling into, a little small and growing: nearest, mirrored past its edge */
function under(b,f){
  const z=Math.pow(1.35,f-1),bx=b.focus[0],by=b.focus[1],{xb}=F;
  const near=(s,max)=>{s=s<0?-s:s>max?2*max-s:s;return s<0?0:s>max?max:s+.5|0};
  for(let x=0;x<AW;x++)xb[x]=near(bx+(x-bx)/z,AW-1);
  return{z,row:y=>near(by+(y-by)/z,AH-1)*AW};
}
/* orbit to field: through a deck of carved clouds that streak out past the edges */
function fallCloud(a,b,f){
  const{buf,thr,xa,xu,L,c1,c2,c3,xb,paper,ink,au}=F,{T,fan}=needClouds();
  const za=Math.pow(3.4,f),row=zoom(a,za,a.focus[0],a.focus[1],smooth(.04,.4,f)),B=under(b,f),bT=b.T,bg=b.g,ag=a.g;
  const q=smooth(0,1,f),cx=a.focus[0]+(b.focus[0]-a.focus[0])*q,cy=a.focus[1]+(b.focus[1]-a.focus[1])*q;
  const s1=.62*Math.pow(7.5,f),s2=.4*Math.pow(6,f),sw=smooth(.3,.72,f)*256,show=smooth(0,.14,f)*(1-smooth(.74,.97,f))*256;
  for(let x=0;x<AW;x++){const d=x-cx;c1[x]=(256+d/s1|0)&511;c2[x]=(256+d*1.09/s1|0)&511;c3[x]=(83+d/s2|0)&511}
  for(let y=0,n=0;y<AH;y++){
    const rg=row(y),rb=B.row(y),tr=(y&7)<<3,dy=y-cy;
    const r1=((256+dy/s1|0)&511)<<9,r2=((256+dy*1.09/s1|0)&511)<<9,r3=((411+dy/s2|0)&511)<<9;
    for(let x=0;x<AW;x++,n++){
      const d=dis[n],th=thr[tr|(x&7)];
      if(d<show){
        let c=T[r1|c1[x]];
        if(c){buf[n]=c>th?ink:paper;continue}
        if(T[r2|c2[x]]){buf[n]=fan[n]?ink:paper;continue}
        c=T[r3|c3[x]];
        if(c){buf[n]=c>th?ink:paper;continue}
      }
      if(d<sw){const i=rb+xb[x];buf[n]=bT[i]>th?(bg[i]?au:ink):paper}
      else{const i=xa[x],t=L[i]+((L[i+1]-L[i])*xu[x]>>8);buf[n]=t>th?(ag[rg+i]?au:ink):paper}
    }
  }
}
/* field to row: the rows rush up and part to either side as you drop between them */
function fallRows(a,b,f){
  const{buf,thr,jag,L,xb,paper,ink,au}=F,w=AW,h=AH;
  const za=Math.pow(3.4,f),ax=a.focus[0],ay=a.focus[1],row=zoom(a,za,ax,ay,smooth(.04,.4,f)),B=under(b,f),bT=b.T,bg=b.g,ag=a.g;
  const stalk=w*(NARROW?.5:.67),cx=ax+(stalk-ax)*smooth(0,.5,f),e=Math.pow(smooth(.06,.97,f),1.5);
  const rush=f*900|0,fr=f>.02?10+w*.11*smooth(0,.6,f):3,J=Math.min(1,f*6);
  let n0=0,tr=0,rg=0,rb=0,zy=1,open=0,y=0;
  const cl=v=>v<0?0:v>w?w:Math.ceil(v);
  /* the outgoing field, slid aside */
  const field=(x0,x1,side)=>{for(let x=x0;x<x1;x++){
    let sx=ax+(x-cx+side*open)/zy;sx=sx<0?0:sx>w-1.001?w-1.001:sx;
    const i=sx|0;let u=(sx-i-.5)*zy+.5;u=u<0?0:u>1?1:u;
    buf[n0+x]=L[i]+(L[i+1]-L[i])*u>thr[tr|(x&7)]?(ag[rg+i]?au:ink):paper}};
  /* blades streaming past: long diagonal leaves, midrib lit; black lip against the gap */
  const blades=(x0,x1,side,gap)=>{for(let x=x0;x<x1;x++){
    const p=(x-cx)*side-gap;if(p<3){buf[n0+x]=paper;continue}
    const ad=(x-cx)*side,m=((y+rush*2+ad*1.3)|0)&31;
    if(p<fr*(.45+.5*(m<16?m:31-m)/16)){buf[n0+x]=m<2||m>29?paper:m>13&&m<17?ink:(m<15?200:60)>thr[tr|(x&7)]?ink:paper}
    else field(x,x+1,-side)}};
  for(;y<h;y++,n0+=w){
    rg=row(y,0,w-1);rb=B.row(y);tr=(y&7)<<3;
    const k=y/h,base=e*w*1.15*(1+.8*k)-22*(1-e),gl=base+jag[(y+rush)&255]*J,gr=base+jag[(y+rush+97)&255]*J;
    zy=Math.max(1,za*(1+.8*f*(k-.45)));open=base>0?base:0;
    if(gl<=0&&gr<=0){open=0;field(0,w,1);continue}
    const lo=cl(cx-gl),hi=Math.max(lo,cl(cx+gr)),lf=cl(cx-gl-fr),rf=Math.max(hi,cl(cx+gr+fr));
    field(0,lf,1);blades(lf,lo,-1,gl);
    for(let x=lo;x<hi;x++){const i=rb+xb[x];buf[n0+x]=bT[i]>thr[tr|(x&7)]?(bg[i]?au:ink):paper}
    blades(hi,rf,1,gr);field(rf,w,-1);
  }
}
/* row to leaf: the ear leaf comes off at its collar, swings free and grows to fill the frame */
function fallLeaf(a,b,f){
  const{buf,thr,xa,xu,L,paper,ink,au}=F,w=AW,h=AH,A=a.ear,E=b.ear;
  const za=Math.pow(1.5,f),row=zoom(a,za,A.x,A.y,0),ag=a.g,am=a.M,bT=b.T,bg=b.g,bm=b.M;
  const e=smooth(.05,.93,f),g=Math.pow(e,1.35),fade=smooth(.3,.9,f)*257,lift=smooth(.02,.1,f)*256;
  let turn=E.ang-A.ang;turn-=TAU*Math.floor(turn/TAU);      /* always over the top */
  const ang=A.ang+turn*e+Math.sin(e*TAU)*.22*(1-e),ca=Math.cos(ang),sa=Math.sin(ang),c=Math.cos(E.ang),s=Math.sin(E.ang);
  const sl=A.len/E.len+(1-A.len/E.len)*g,sc=A.hw/E.hw+(1-A.hw/E.hw)*g;
  const Cx=A.x+(E.x-A.x)*e,Cy=A.y+(E.y-A.y)*e-Math.sin(Math.PI*e)*h*.1;
  /* screen to leaf plate, as one affine map */
  const m1=c*ca/sl+s*sa/sc,m2=c*sa/sl-s*ca/sc,m4=s*ca/sl-c*sa/sc,m5=s*sa/sl+c*ca/sc;
  const m0=E.x-m1*Cx-m2*Cy,m3=E.y-m4*Cx-m5*Cy;
  /* collar as seen on the plant */
  const sn=-Math.sin(A.ang),cs=Math.cos(A.ang),cut=f>.012&&f<.14;
  for(let y=0,n=0;y<h;y++){
    const rg=row(y),tr=(y&7)<<3,sy0=clamp(A.y+(y-A.y)/za,0,h-1)|0;
    let sx=m0+m2*y+.5,sy=m3+m5*y+.5;
    for(let x=0;x<w;x++,n++,sx+=m1,sy+=m4){
      const th=thr[tr|(x&7)],d=dis[n];
      if(sx>=0&&sx<w&&sy>=0&&sy<h&&d<lift){
        const j=(sy|0)*w+(sx|0),k=bm[j];
        if(k){buf[n]=k===1&&bT[j]>th?(bg[j]?au:ink):paper;continue}
      }
      if(cut){const dx=x-A.x,dy=y-A.y,al=dx*cs-dy*sn,ac=dx*sn+dy*cs;if(al>-2&&al<2&&ac>-A.hw*1.6&&ac<A.hw*1.6){buf[n]=au;continue}}
      if(d<fade){buf[n]=paper;continue}
      const i=xa[x];
      if(d<lift&&am[sy0*w+i]){buf[n]=paper;continue}              /* where the leaf was */
      buf[n]=L[i]+((L[i+1]-L[i])*xu[x]>>8)>th?(ag[rg+i]?au:ink):paper;
    }
  }
}
/* leaf to cell: the parallel veins draw apart like a curtain, and the cell is behind them */
function curtain(a,f){
  const E=a.ear;return{c:Math.cos(E.ang),s:Math.sin(E.ang),x:a.focus[0],y:a.focus[1],
    z:Math.pow(3.4,f),g:Math.pow(smooth(.1,.97,f),1.4)*Math.hypot(AW,AH)-4*(1-smooth(.1,.2,f)),open:smooth(.02,.6,f)*.62};
}
function fallCurtain(a,b,f){
  const{buf,thr,xb,paper,ink,au}=F,w=AW,h=AH,B=under(b,f),bT=b.T,bg=b.g,T=a.T,G=a.g;
  const{c,s,x:ax,y:ay,z,g,open}=curtain(a,f),gp=Math.max(0,g),P=NARROW?6:10,edge=open>.015?.16:0;
  for(let y=0,n=0;y<h;y++){
    const rb=B.row(y),tr=(y&7)<<3,dy=y-ay;
    let u=-ax*c+dy*s,v=ax*s+dy*c;
    for(let x=0;x<w;x++,n++,u+=c,v-=s){
      const av=v<0?-v:v,th=thr[tr|(x&7)];
      if(av>=g){
        const q=(av-gp)/z,m=q/P-(q/P|0);
        if(m>=open){
          if(m<open+edge){buf[n]=m<open+edge*.45&&f>.04?ink:paper;continue}
          const uu=u/z,vv=v<0?-q:q;let sx=ax+uu*c-vv*s,sy=ay+uu*s+vv*c;
          sx=sx<0?-sx:sx;sy=sy<0?-sy:sy;
          if(sx>w-1.001)sx=Math.max(0,2*w-2-sx);if(sy>h-1.001)sy=Math.max(0,2*h-2-sy);
          sx=sx>w-1.001?w-1.001:sx;sy=sy>h-1.001?h-1.001:sy;
          const i=sx|0,j=sy|0,k=j*w+i;
          let fx=(sx-i-.5)*z+.5,fy=(sy-j-.5)*z+.5;fx=fx<0?0:fx>1?1:fx;fy=fy<0?0:fy>1?1:fy;
          const t0=T[k]+(T[k+1]-T[k])*fx,t1=T[k+w]+(T[k+w+1]-T[k+w])*fx;
          buf[n]=t0+(t1-t0)*fy>th?(G[k]?au:ink):paper;continue;
        }
      }
      const i=rb+xb[x];buf[n]=bT[i]>th?(bg[i]?au:ink):paper;
    }
  }
  /* the nitrogen keeps moving behind the curtain */
  if(f>.12){
    const cell=b.cell;placeNamed();
    for(let k=0;k<ND;k++){
      const px=Math.round(b.focus[0]+(cell.x+dots[4*k]*cell.R-b.focus[0])*B.z),py=Math.round(b.focus[1]+(cell.y+dots[4*k+1]*cell.R-b.focus[1])*B.z);
      if(px<3||py<3||px>w-4||py>h-4||Math.abs(-(px-ax)*s+(py-ay)*c)>g-4)continue;
      for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const r=i*i+j*j;if(r<=6)buf[(py+j)*w+px+i]=r<=2?au:paper}
    }
  }
}
const FALLS=[fallCloud,fallRows,fallLeaf,fallCurtain];
/* the opening: the globe assembles itself, limb first, then the shores, then the tone */
function assemble(pl,t){
  const{buf,thr,paper,ink,au}=F,{T,g,at,lim}=pl,v=t*262|0;
  for(let y=0,n=0;y<AH;y++){const tr=(y&7)<<3;
    for(let x=0;x<AW;x++,n++){const a=at[n];buf[n]=a>v?paper:lim[n]&&v-a<9&&v<120&&T[n]>40?au:T[n]>thr[tr|(x&7)]?(g[n]?au:ink):paper}}
}
function show(){F.o.putImageData(F.img,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(F.canvas,0,0,AW*PX,AH*PX);ctx.imageSmoothingEnabled=true}

/* ---------- labels: mono on solid ground, kept inside the frame and clear of the HUD ---------- */
function tag(t,x,y,al,col,a){
  ctx.font=FONT;ctx.textAlign='left';ctx.textBaseline='middle';
  const w=ctx.measureText(t).width;let x0=al==='center'?x-w/2:al==='right'?x-w:x;
  x0=clamp(x0,8,W-w-(NARROW?8:104));y=clamp(y,66,H-62);
  ctx.globalAlpha=a==null?1:a;ctx.fillStyle=C.bg;ctx.fillRect(x0-5,y-9,w+10,18);ctx.fillStyle=col;ctx.fillText(t,x0,y+.5);ctx.globalAlpha=1;
  return[x0,y,w];
}
function labels(pl){
  for(const l of pl.labels){
    const x=l.x*PX,y=l.y*PX,col=l.col==='gold'?C.gold:C.fg;
    if(l.paper){ctx.font=FONT;ctx.textAlign='center';ctx.textBaseline='middle';
      const w=ctx.measureText(l.t).width+6;ctx.fillStyle=C.fg;ctx.fillRect(x-w/2,y-7,w,14);ctx.fillStyle=C.bg;ctx.fillText(l.t,x,y+.5);continue}
    if(l.lead){const tx=l.lead[0]*PX,ty=l.lead[1]*PX;
      ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(x,y);ctx.strokeStyle=C.bg;ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle=col;ctx.lineWidth=1.2;ctx.stroke();
      ctx.beginPath();ctx.arc(tx,ty,2.5,0,TAU);ctx.fillStyle=col;ctx.fill()}
    tag(l.t,x,y,l.al,col);
  }
}

/* ---------- HUD ---------- */
function nice(ppm,maxPx){const Lm=maxPx/ppm,e=10**Math.floor(Math.log10(Lm)),m=Lm/e,v=(m>=5?5:m>=2?2:1)*e;return{m:v,px:Math.round(v*ppm)}}
function fmtM(v){const i=v>=1000?0:v>=1?1:v>=.01?2:v>=.001?3:4;return +(v*[.001,1,100,1000,1e6][i]).toPrecision(3)+' '+['km','m','cm','mm','µm'][i]}
function setT(node,v){if(node._v!==v){node._v=v;node.textContent=v}}
function hud(n,ppm){
  const b=nice(ppm,NARROW?70:100),key=n+'|'+b.px+'|'+b.m;
  if(hudEl._k===key)return;hudEl._k=key;
  elBar.parentNode.style.display=n?'':'none';            /* a tilted globe has no single scale */
  setT(elScale,FOV[n]);setT(elBarL,fmtM(b.m));elBar.style.width=b.px+'px';
  rail.forEach((a,i)=>{a.classList.toggle('on',i===n);if(i===n)a.setAttribute('aria-current','step');else a.removeAttribute('aria-current')});
}
/* a card arrives when the picture has all but landed on its stop (or has come to rest nearest it), and
   On phones the cards simply scroll, and pass over the scale at the top (css/words.css) */
function cardsAndHud(rects,rest){
  const vh=innerHeight;
  rects.forEach((r,i)=>cards[i].classList.toggle('d-on',r.top<vh*.84&&r.bottom>vh*.18&&(Math.abs(Pd-i)<.3||i===rest)));
}

/* ====================================================================
   The drone: a spring-flown aircraft on its own canvas
   ==================================================================== */
const D={x:0,y:0,vx:0,vy:0,bank:0,pitch:0,alt:1,sc:1,on:false,spin:0};
const ptr={x:0,y:0,until:0,down:null};
/* on touch screens the drone itself is the handle: the only place in the section where a finger does not scroll the page */
const grip=document.createElement('div');let held=null;
grip.className='d-grip';grip.innerHTML='<span>Drag the drone</span>';grip.setAttribute('aria-hidden','true');fly&&fly.after(grip);
let survey=0,shot=null,flyCtx=null,drew=false;
/* the drone holds over the trial strips and drifts in one slow loop, about 28 s round */
function surveyAt(t){
  const b=block(),p=b.R(Math.cos(t*.224)*b.bw*.13,Math.sin(t*.224)*b.bh*.1);
  return{x:p[0]*PX,y:p[1]*PX};
}
/* where the drone wants to be at progress P */
function plan(P,now,dt){
  const stalk=AW*(NARROW?.5:.67)*PX,mix=(a,b,t)=>a+(b-a)*t;
  if(P<.8){
    const e=smooth(.18,.8,P),s=surveyAt(survey);
    return{x:mix(W+90,s.x,e),y:mix(-40,s.y,e)+Math.sin(e*Math.PI)*H*.12,alt:1,sc:mix(.5,1,e),vis:P>.2};
  }
  if(P<=1.22){
    if(shot&&shot.t<.9)return{x:shot.x,y:shot.y,alt:.55,sc:1,vis:true};
    if(now<ptr.until)return{x:ptr.x,y:ptr.y,alt:.6,sc:1,vis:true};
    survey+=dt;const s=surveyAt(survey);
    return{x:s.x,y:s.y,alt:.85,sc:1,vis:true};
  }
  const hx=stalk+(NARROW?80:230),hy=H*(NARROW?.17:.25);
  if(P<1.9){
    const e=smooth(1.22,1.85,P),s=surveyAt(survey),k=smooth(.55,1,e);
    return{x:mix(mix(s.x,stalk,smooth(0,.6,e)),hx,k),y:mix(mix(s.y,H*(NARROW?.4:.66),smooth(0,.7,e)),hy,k),alt:1-.7*e,sc:1-.42*Math.sin(Math.PI*e),vis:true};
  }
  const e=smooth(2.2,2.8,P);
  return{x:hx+Math.sin(now*.9)*14+e*W*.14,y:hy+Math.sin(now*1.3)*9-e*(hy+110),alt:.3+.7*e,sc:1+.5*e,vis:P<2.82};
}
/* the text card is an obstacle: push a point to the nearest clear side; null when there is no room */
function clearOf(x,y,r,cardsIn){
  for(const c of cardsIn){
    const l=c.l-r,rt=c.r+r,t=c.t-r*.75,b=c.b+r*.75;
    if(x<=l||x>=rt||y<=t||y>=b)continue;
    const opts=[[l,y,x-l],[rt,y,rt-x],[x,t,y-t],[x,b,b-y]].filter(o=>o[0]>r*.6&&o[0]<W-r*.6&&o[1]>54&&o[1]<H-r);
    if(!opts.length)return null;
    opts.sort((p,q)=>p[2]-q[2]);x=opts[0][0];y=opts[0][1];
  }
  return[x,y];
}
/* the airframe in its own units, 108 across. key is the keyline in those units: it is laid under the
   whole silhouette first, so the machine stands clear of any ground. Every colour is solid. */
const ARMS=[[-29,-19],[29,-19],[-34,15],[34,15]],RX=18,RY=12.5;
function strokeOf(g,pts,w,col){g.beginPath();g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.lineWidth=w;g.strokeStyle=col;g.stroke()}
function oval(g,x,y,rx,ry,fill,col,w){g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);if(fill){g.fillStyle=fill;g.fill()}if(col){g.lineWidth=w;g.strokeStyle=col;g.stroke()}}
function hull(g){g.beginPath();g.moveTo(-18,-3);g.quadraticCurveTo(-15,-15,0,-15);g.quadraticCurveTo(15,-15,18,-3);g.quadraticCurveTo(17,10,0,12);g.quadraticCurveTo(-17,10,-18,-3);g.closePath()}
const legs=d=>[[d*8,6,d*15,24],[d*9,24,d*23,24]];
function aircraft(g,spin,still,key){
  g.lineCap='round';g.lineJoin='round';
  /* keyline */
  for(const[x,y]of ARMS){strokeOf(g,[0,0,x,y],9+key*2,C.bg);oval(g,x,y-6,RX,RY,C.bg,C.bg,key*2)}
  for(const d of[-1,1])for(const l of legs(d))strokeOf(g,l,4+key*2,C.bg);
  hull(g);g.lineWidth=key*2;g.strokeStyle=C.bg;g.stroke();
  oval(g,0,15,8,7.5,C.bg,C.bg,key*2);
  const rotor=i=>{
    const[x,y]=ARMS[i],a=still?.5+i:spin*(i===1||i===2?-1:1)+i*1.3,u=Math.cos(a)*(RX-2.5),v=Math.sin(a)*(RY-2);
    oval(g,x,y-6,RX,RY,C.bg,C.fg,1.8);
    strokeOf(g,[x-u,y-6-v,x+u,y-6+v],3.4,C.fg);
    if(!still){const p=Math.cos(a-.55)*(RX-2.5),q=Math.sin(a-.55)*(RY-2);strokeOf(g,[x-p,y-6-q,x+p,y-6+q],1.6,C.fg)}
    oval(g,x,y-6,3,2.6,C.gold);
    strokeOf(g,[x,y-4,x,y+1],7,C.fg);                        /* motor can */
  };
  strokeOf(g,[0,0,ARMS[0][0],ARMS[0][1]],7,C.gold);strokeOf(g,[0,0,ARMS[1][0],ARMS[1][1]],7,C.gold);
  rotor(0);rotor(1);
  for(const d of[-1,1])for(const l of legs(d))strokeOf(g,l,4,C.fg);
  strokeOf(g,[0,0,ARMS[2][0],ARMS[2][1]],9,C.gold);strokeOf(g,[0,0,ARMS[3][0],ARMS[3][1]],9,C.gold);
  hull(g);g.fillStyle=C.gold;g.fill();
  strokeOf(g,[-13,4,0,6.5,13,4],2.4,C.bg);
  oval(g,0,-6,8,4.4,C.fg,C.bg,1.6);
  oval(g,0,15,8,7.5,C.bg,C.fg,2);oval(g,0,15.5,3.8,3.8,C.gold);oval(g,-1.3,14,1.4,1.4,C.fg);
  rotor(2);rotor(3);
}
/* the shadow: the same machine, solid black */
function shadowOf(g){
  g.lineCap='round';g.lineJoin='round';
  for(const[x,y]of ARMS){strokeOf(g,[0,0,x,y],10,'#000');oval(g,x,y-4,RX,RY,'#000')}
  for(const d of[-1,1])for(const l of legs(d))strokeOf(g,l,6,'#000');
  hull(g);g.fillStyle='#000';g.fill();oval(g,0,15,8,7.5,'#000');
}
/* a gold line on a black keyline */
function gilt(g,w,key){g.lineWidth=key;g.strokeStyle=C.bg;g.stroke();g.lineWidth=w;g.strokeStyle=C.gold;g.stroke()}
function flight(dt,now,P,box,rects){
  if(!fly)return;
  grip.style.visibility='hidden';
  const want=P>.2&&P<2.82&&(Site.motion||Math.abs(P-1)<.3);
  if(!want&&!drew){D.on=false;return}
  flyCtx=Site.fitCanvas(fly,1.5).ctx;const g=flyCtx;g.clearRect(0,0,W,H);drew=false;
  const stop=Math.abs(P-1)<.22;
  if(!stop){shot=null;ptr.until=0;held=null}
  if(!want){D.on=false;return}
  const size=NARROW?50:80,s0=size/108;
  const cardsIn=rects.map(r=>({l:r.left-box.left,r:r.right-box.left,t:r.top-box.top,b:r.bottom-box.top})).filter(c=>c.b>0&&c.t<H);
  let t;
  if(Site.motion){t=plan(P,now,dt)}
  else{const b=block(),p=b.R(NARROW?b.bw*.3:b.bw*.5,-b.bh*.5);t={x:p[0]*PX,y:p[1]*PX,alt:0,sc:1,vis:true}}
  if(!t.vis){D.on=false;return}
  const r=size*.55*t.sc,inside=t.x>0&&t.x<W&&t.y>0&&t.y<H;
  if(inside){t.x=clamp(t.x,r,W-r);t.y=clamp(t.y,56+r*.4,H-r)}
  const clear=clearOf(t.x,t.y,r,cardsIn);if(!clear){D.on=false;return}
  t.x=clear[0];t.y=clear[1];
  if(!D.on||!Site.motion){Object.assign(D,{x:t.x,y:t.y,vx:0,vy:0,bank:0,pitch:0,alt:t.alt,sc:t.sc,on:true})}
  else{
    const n=Math.max(1,Math.ceil(dt/.012)),h=dt/n,vx0=D.vx,vy0=D.vy;
    for(let i=0;i<n;i++){D.vx+=((t.x-D.x)*16-D.vx*8)*h;D.vy+=((t.y-D.y)*16-D.vy*8)*h;D.x+=D.vx*h;D.y+=D.vy*h}
    const ax=dt?(D.vx-vx0)/dt:0,ay=dt?(D.vy-vy0)/dt:0,k=1-Math.exp(-dt/.09);
    D.bank+=(clamp(D.vx*.0007+ax*.00016,-.42,.42)-D.bank)*k;
    D.pitch+=(clamp(D.vy*.0004+ay*.00008,-.16,.2)-D.pitch)*k;
    D.alt+=(t.alt-D.alt)*k;D.sc+=(t.sc-D.sc)*k;
    D.spin+=dt*12;
  }
  const at=clearOf(D.x,D.y,r*.9,cardsIn);
  if(at&&(at[0]!==D.x||at[1]!==D.y)){if(at[0]!==D.x)D.vx=0;if(at[1]!==D.y)D.vy=0;D.x=at[0];D.y=at[1]}
  if(shot){
    if(!shot.lit&&(Math.hypot(D.x-shot.x,D.y-shot.y)<34||shot.wait>.8))shot.lit=true;
    if(shot.lit)shot.t+=dt;else shot.wait+=dt;
    if(shot.t>1.25)shot=null;
    else if(shot.lit){
      const k=smooth(0,.13,shot.t),hw=NARROW?28:44,hh=hw*.72,x=shot.x,y=shot.y,o=1+.6*(1-k),L=hw*.42;
      g.lineCap='butt';g.lineJoin='miter';
      g.beginPath();g.rect(x-hw,y-hh,hw*2,hh*2);gilt(g,2,5);
      g.beginPath();
      for(const sx of[-1,1])for(const sy of[-1,1]){const X=x+sx*hw*o,Y=y+sy*hh*o;g.moveTo(X,Y-sy*L);g.lineTo(X,Y);g.lineTo(X-sx*L,Y)}
      gilt(g,3.4,7);
    }
  }
  const bob=Site.motion?Math.sin(now*1.2)*2.4:0,off=(10+D.alt*(NARROW?38:62))*D.sc;
  g.save();g.translate(D.x+off,D.y+off*1.1+10);g.rotate(D.bank*.6);g.scale(s0*D.sc*(1-D.alt*.12),s0*D.sc*(1-D.alt*.12));shadowOf(g);g.restore();
  g.save();g.translate(D.x,D.y+bob);g.rotate(D.bank);g.scale(s0*D.sc,s0*D.sc*(1+D.pitch));aircraft(g,D.spin+.6,!Site.motion,3.5/(s0*D.sc));g.restore();
  drew=true;
  if(stop&&Site.motion){grip.style.visibility='visible';grip.style.transform='translate('+D.x.toFixed(1)+'px,'+D.y.toFixed(1)+'px)'}
}

/* ====================================================================
   The camera: it follows the scroll closely, but has a top speed, so a fling plays every fall in turn
   ==================================================================== */
let speed=0,hurry=false,goal=null,goalEnds=0,lastP=null;
function chase(to,dt){
  const lo=NARROW?.12:.2,hi=NARROW?.78:.85,n=Math.ceil(dt/.004),h=dt/n;
  for(let i=0;i<n;i++){
    const err=to-Pd,d=Math.abs(err);
    if(d>1.5)hurry=true;else if(d<.3)hurry=false;
    if(d<.0012){Pd=to;speed=0;return}
    /* stops per second: a fall stays on screen about 1.7 s, or 1 s when the page has got well ahead.
       On a phone the card is already there when the finger lifts, so the picture keeps up: .75 s, or .4 */
    const fr=Pd-Math.floor(Pd),falling=fr>lo&&fr<hi,fall=(hi-lo)/(NARROW?(hurry?.4:.75):hurry?1:1.7),cap=falling?fall:hurry?(NARROW?4:2.4):NARROW?1.6:.8;
    const want=Math.sign(err)*Math.min(cap,d/.09,Math.sqrt(8*d)),a=(hurry&&!falling?30:NARROW?16:6)*h;
    speed+=clamp(want-speed,-a,a);
    if(falling)speed=clamp(speed,-fall,fall);
    Pd+=speed*h;
    if((to-Pd)*err<0){Pd=to;speed=0}
  }
}
/* a real jump (a link, Home, End) plays only the last fall into where it is going */
function jumpTo(i){goal=i;goalEnds=performance.now()+2500}
addEventListener('click',e=>{
  const a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a||!a.hash)return;
  const i=steps.findIndex(q=>'#'+q.id===a.hash);if(i>=0)return jumpTo(i);
  const to=document.getElementById(a.hash.slice(1));if(!to)return;
  jumpTo(to===sec||(to.compareDocumentPosition(sec)&4)?0:4);
},true);
addEventListener('keydown',e=>{
  if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
  if(e.key==='Home')jumpTo(0);else if(e.key==='End')jumpTo(4);else if(/^(Arrow|Page| )/.test(e.key))goal=null;
});
for(const type of['wheel','touchstart'])addEventListener(type,()=>{goal=null},{passive:true});

/* ====================================================================
   Frame
   ==================================================================== */
function render(t,dt){
  if(!near)return;
  const r=sec.getBoundingClientRect();
  if(r.bottom<0||r.top>innerHeight){Pd=null;lastP=null;open=0;D.on=false;return}
  const box=cv.getBoundingClientRect(),w=Math.round(box.width),h=Math.round(box.height);
  if(w<2||h<2)return;
  if(w!==W||Math.abs(h-H)>(w>760?0:80)){W=w;H=h;setup();Pd=null;lastP=null}
  /* progress from where the step cards sit, so it stays true whatever heights CSS gives them */
  const vc=innerHeight/2,c=steps.map(q=>{const b=q.getBoundingClientRect();return b.top+b.height/2});
  let q=0;while(q<3&&c[q+1]<=vc)q++;
  const P=clamp(q+(vc-c[q])/((c[q+1]-c[q])||1),0,4),mo=Site.motion;
  /* the picture follows the scroll and lands exactly. A leap of more than a stop inside one frame is a
     jump too: no wheel or finger moves that fast. */
  if(goal!==null&&(Math.abs(P-goal)<.05||performance.now()>goalEnds))goal=null;
  const to=goal===null?P:goal,leapt=lastP!==null&&Math.abs(P-lastP)>1.2;lastP=P;
  if(Pd===null||!mo){Pd=mo&&goal!==null?goal:P;speed=0;hurry=false}
  else{
    if((leapt||goal!==null)&&Math.abs(to-Pd)>1){Pd=to-Math.sign(to-Pd);speed=0;hurry=false}
    chase(to,Math.min(dt,.05));
  }
  const k=Math.min(3,Math.floor(Pd)),fr=Pd-k;cur=Math.round(Pd);
  let f=NARROW?smooth(.12,.78,fr):smooth(.2,.85,fr);
  if(!mo)f=f<.5?0:1;                                   /* still: a complete plate, no fall */
  if(f<.002)f=0;else if(f>.998)f=1;
  /* the opening is driven by the scroll into the first stop, and finishes by itself if you stop */
  if(mo&&r.top<innerHeight*.5)open=Math.min(1,Math.max(open+dt/2.2,(-r.top/innerHeight+.2)/.35));
  const T=!mo||Pd>.3?1:open;if(Pd>.3)open=1;
  const falling=f>0&&f<1,still=falling?-1:f?k+1:k;
  const key=k+'|'+f.toFixed(4)+'|'+(still===0?T.toFixed(3):'');
  const changed=key!==lastKey,alive=mo&&(still===4||(falling&&k===3));
  if(alive){tt=t;stepDots(dt)}
  if(changed||alive){
    lastKey=key;hold=still;
    const cw=cv.width,ch=cv.height;
    ctx=Site.fitCanvas(cv,1.5).ctx;C=Site.colors();
    const resized=cv.width!==cw||cv.height!==ch;     /* resizing clears the canvas: repaint all of it */
    if('letterSpacing' in ctx)ctx.letterSpacing='.7px';
    if(falling){FALLS[k](plate(k),plate(k+1),f);show()}
    else{
      const pl=plate(still);
      if(still===0&&T<1){assemble(pl,T);show()}
      else if(!changed&&!resized){                                  /* only the nitrogen moved: repaint its cell */
        const q=pl.cell,x=Math.max(0,Math.floor(q.x-q.R)),y=Math.max(0,Math.floor(q.y-q.R)),s=Math.ceil(2*q.R)+1;
        ctx.save();ctx.beginPath();ctx.rect(x*PX,y*PX,s*PX,s*PX);ctx.clip();pl.P.blit(ctx,0,0);live4(pl);labels(pl);ctx.restore();
      }else{pl.P.blit(ctx,0,0);if(still===4)live4(pl);labels(pl)}
    }
    /* scale from the stated field of view; geometric in between */
    const m=falling?Math.exp(Math.log(SPANM[k])*(1-f)+Math.log(SPANM[k+1])*f):SPANM[still];
    hud(f<.5?k:k+1,Math.max(W,H)/m);
  }
  C=Site.colors();
  const rects=cards.map(q=>q.getBoundingClientRect());
  cardsAndHud(rects,Math.abs(P-Pd)<.01?(f<.5?k:k+1):-1);
  flight(dt,t,Pd,box,rects);
  warm();
}

/* ---------- wiring ---------- */
/* with motion off there is no loop: one still frame per change */
function schedule(){if(pending||!near)return;pending=1;requestAnimationFrame(()=>{pending=0;render(performance.now()/1000,0)})}
const redraw=()=>{lastKey='';schedule()};
Site.loop(sec,render,60);
addEventListener('scroll',()=>{if(!Site.motion)schedule()},{passive:true});
document.addEventListener('visibilitychange',redraw);
Site.on('motion',()=>{shot=null;D.on=false;drew=true;redraw()});Site.on('view',redraw);
Site.onResize(()=>{W=0;redraw()});
if(document.fonts)document.fonts.ready.then(redraw);
/* the pointer flies the drone at the field stop. Passive: page scrolling is never held up. */
function local(e){const b=cv.getBoundingClientRect();return{x:e.clientX-b.left,y:e.clientY-b.top}}
const onField=e=>Site.motion&&Pd!==null&&Math.abs(Pd-1)<.22&&!e.target.closest('.d-card,.d-rail,a,button');
sec.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch')return;
  if(!onField(e)){ptr.until=0;return}
  Object.assign(ptr,local(e));ptr.until=performance.now()/1000+2.5;
},{passive:true});
sec.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')ptr.until=0},{passive:true});
const carry=e=>{const p=local(e);ptr.x=clamp(p.x+held.dx,20,W-20);ptr.y=clamp(p.y+held.dy,70,H-40);ptr.until=1e12};
grip.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse')return;e.stopPropagation();const p=local(e);
  held={id:e.pointerId,dx:D.x-p.x,dy:D.y-p.y,x:e.clientX,y:e.clientY};try{grip.setPointerCapture(e.pointerId)}catch(_){}
  carry(e);
});
grip.addEventListener('pointermove',e=>{
  if(!held||held.id!==e.pointerId)return;e.stopPropagation();carry(e);
  if(Math.hypot(e.clientX-held.x,e.clientY-held.y)>12)grip.classList.add('used');
});
/* let go: it takes its picture there, and stays until the page moves on */
for(const n of['pointerup','pointercancel'])grip.addEventListener(n,e=>{
  if(!held||held.id!==e.pointerId)return;e.stopPropagation();held=null;if(n==='pointerup')shot={x:D.x,y:D.y,t:0,wait:0,lit:false};
});
grip.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
sec.addEventListener('pointerdown',e=>{ptr.down=onField(e)&&!e.button?{x:e.clientX,y:e.clientY,t:e.timeStamp}:null},{passive:true});
sec.addEventListener('pointercancel',()=>{ptr.down=null},{passive:true});
sec.addEventListener('pointerup',e=>{
  const d=ptr.down;ptr.down=null;
  if(!d||!onField(e)||e.timeStamp-d.t>600||Math.hypot(e.clientX-d.x,e.clientY-d.y)>10)return;
  shot={...local(e),t:0,wait:0,lit:false};ptr.until=0;
},{passive:true});
/* ---------- the page settles on each written card, so none is scrolled past by accident ----------
   Wheel and trackpad: one gesture, one stop. A finger is left alone. Keys and the scroll bar: when the page comes to rest
   between two stops it carries on to the next one in the same direction. Past either end it scrolls freely. */
const offs=()=>{const vc=innerHeight/2;return steps.map(q=>{const b=q.getBoundingClientRect();return b.top+b.height/2-vc})};
let glide=0,lockTo=0,lastWheel=0,lastSize=0,lastY=scrollY,dir=0,resting=0,finger=false;
const unglide=()=>{cancelAnimationFrame(glide);glide=0};
function settleOn(i){
  unglide();const from=scrollY,by=offs()[i];
  if(!Site.motion){scrollTo({top:from+by,behavior:'instant'});return}
  const t0=performance.now(),ms=clamp(Math.abs(by)*1.1,350,950);
  (function go(){
    const u=Math.min(1,(performance.now()-t0)/ms),e=u<.5?2*u*u:1-(2-2*u)**2/2;
    scrollTo({top:from+by*e,behavior:'instant'});glide=u<1?requestAnimationFrame(go):0})();
}
/* the stop to go to when moving down (1) or up (-1), or -1 to leave the page alone */
function nextStop(way){
  const c=offs(),n=c.length-1,reach=innerHeight*.6;
  if(way>0){if(c[0]>reach||c[n]<4)return-1;return c.findIndex(v=>v>=4)}
  if(c[0]>-4||c[n]<-reach)return-1;
  for(let i=n;i>=0;i--)if(c[i]<=-4)return i;
  return-1;
}
addEventListener('wheel',e=>{
  if(e.ctrlKey||e.shiftKey||e.defaultPrevented||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY)||Site.view!=='codex')return;
  const now=performance.now(),size=Math.abs(e.deltaY),fresh=now-lastWheel>140||size>lastSize*1.4;
  lastWheel=now;lastSize=size;
  if(now<lockTo){e.preventDefault();if(!fresh||now<lockTo-500)return}
  const i=nextStop(Math.sign(e.deltaY));
  if(i<0){lockTo=0;return}
  e.preventDefault();
  if(size<4)return;                       /* the last breath of a trackpad fling */
  settleOn(i);lockTo=now+1500;
},{passive:false});
/* once a finger has been used the page never moves by itself, until a wheel or a key is */
addEventListener('touchstart',()=>{finger=true;clearTimeout(resting);unglide()},{passive:true});
for(const t of['wheel','keydown'])addEventListener(t,()=>{finger=false},{passive:true});
addEventListener('pointerdown',unglide,{passive:true});
function rest(){
  clearTimeout(resting);
  resting=setTimeout(()=>{
    if(glide||finger||goal!==null||!dir||Site.view!=='codex')return;
    const c=offs();if(c.some(v=>Math.abs(v)<4)||c[0]>0||c[c.length-1]<0)return;
    const i=nextStop(dir);if(i>=0)settleOn(i);
  },180);
}
addEventListener('scroll',()=>{const y=scrollY;if(Math.abs(y-lastY)>1)dir=Math.sign(y-lastY);lastY=y;if(!glide&&!finger)rest()},{passive:true});

/* cards stay readable without this class; it only adds their arrival and leaving */
sec.classList.add('d-armed');
/* coming back into the section starts from where the page is, not from where it was left */
new IntersectionObserver(es=>{if(!es[es.length-1].isIntersecting){Pd=null;lastP=null;goal=null}}).observe(sec);
/* nothing is built until the section is within two screens */
new IntersectionObserver(es=>{near=es[es.length-1].isIntersecting;if(near){if(!W){const b=cv.getBoundingClientRect();W=Math.round(b.width);H=Math.round(b.height);if(W>1)setup();else W=0}warm();schedule()}},{rootMargin:'200% 0px'}).observe(sec);
})();

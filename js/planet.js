/* planet.js: a golden ocean planet, very large and very slow, engraved in one gold ink with lines that run with its weather.
   Gold sea, curling cloud, families of bone islands and a thin rim of air. Clicking it falls in. */
(function(){
'use strict';
const Site=window.Site,cv=document.getElementById('planet');if(!Site||!cv||!Site.ink)return;
const P=Site.ink(2),ctx=cv.getContext('2d'),sm=Site.smooth,clamp=Site.clamp,PI=Math.PI;

/* ---------- the world, painted once on a map that wraps east to west ---------- */
const TW=768,TH=384,tex=new Float32Array(TW*TH),bone=new Uint8Array(TW*TH),flow=new Float32Array(TW*TH);
(function paint(){
  const r=Site.rng(41),V=new Float32Array(256),Q=new Uint8Array(512);
  for(let i=0;i<256;i++){V[i]=r();Q[i]=i}
  for(let i=255;i>0;i--){const j=r()*(i+1)|0,t=Q[i];Q[i]=Q[j];Q[j]=t}
  Q.copyWithin(256,0,256);
  const mix=(a,b,u)=>a+(b-a)*u;
  function noise(x,y,z){
    const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z);let u=x-X,v=y-Y,w=z-Z;u*=u*(3-2*u);v*=v*(3-2*v);w*=w*(3-2*w);
    const a=Q[X&255]+(Y&255),b=Q[(X+1)&255]+(Y&255),c=Q[a]+(Z&255),d=Q[b]+(Z&255),e=Q[a+1]+(Z&255),f=Q[b+1]+(Z&255);
    return mix(mix(mix(V[Q[c]],V[Q[d]],u),mix(V[Q[e]],V[Q[f]],u),v),mix(mix(V[Q[c+1]],V[Q[d+1]],u),mix(V[Q[e+1]],V[Q[f+1]],u),v),w);
  }
  const at=(lon,lat)=>[Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon)];
  /* great curls: longitude, latitude, reach, twist */
  const eyes=[[.3,.22,.46,4.6],[1.1,-.5,.3,-4],[1.7,-.2,.4,-3.6],[2.4,.36,.3,3.6],[2.9,-.4,.36,4],[3.6,.55,.3,-3],[4,-.05,.48,-4.4],[5,.3,.36,4],[5.5,-.3,.3,3],[5.9,.62,.3,-3.4]].map(e=>[...at(e[0],e[1]),e[2],e[3]]);
  /* families of islands: one larger, a scatter of small ones around it */
  const families=[];
  for(let f=0;f<14;f++){
    const lon=f*2*PI/14*3+r()*.4,lat=((f*5)%7-3)*.17+(r()-.5)*.14,own=[[...at(lon,lat),.05+r()*.024]];
    for(let i=0,n=8+r()*7|0;i<n;i++)own.push([...at(lon+(r()-.5)*.42,lat+(r()-.5)*.26),.009+r()*r()*.028]);
    families.push([...at(lon,lat),own]);
  }
  for(let y=0;y<TH;y++){
    const lat=((y+.5)/TH-.5)*PI;
    for(let x=0;x<TW;x++){
      const p=at((x+.5)/TW*2*PI,lat),q=y*TW+x;let X=p[0],Y=p[1],Z=p[2];
      for(const e of eyes){
        const d2=(X-e[0])*(X-e[0])+(Y-e[1])*(Y-e[1])+(Z-e[2])*(Z-e[2]);if(d2>=e[3]*e[3])continue;
        const d=Math.sqrt(d2)/e[3];
        const a=e[4]*(1-d)*(1-d),c=Math.cos(a),s=Math.sin(a),k=(e[0]*X+e[1]*Y+e[2]*Z)*(1-c),
          nx=X*c+(e[1]*Z-e[2]*Y)*s+e[0]*k,ny=Y*c+(e[2]*X-e[0]*Z)*s+e[1]*k;
        Z=Z*c+(e[0]*Y-e[1]*X)*s+e[2]*k;X=nx;Y=ny;
      }
      const w=noise(X*2.3+7,Y*2.3,Z*2.3)*.7+noise(X*5,Y*5+11,Z*5)*.3-.5,fine=noise(X*9,Y*9,Z*9+3)-.5,
        phi=Math.asin(clamp(Y+w*.34+fine*.05,-1,1)),
        big=Math.sin(phi*15+w*4),thin=Math.sin(phi*43+w*12+fine*2.5),
        cloud=sm(.1,.85,big)*(.72+.28*sm(-.8,.6,thin)),streak=sm(.72,.98,thin)*(1-cloud);
      tex[q]=.46-.16*sm(.2,.95,-big)+cloud*.5+streak*.3+fine*.08;
      /* the islands ride above the weather and are not twisted by it */
      flow[q]=(phi+w*.1)*220; /* the engraver's lines: they lie along the currents and wind into every curl */
      let near=0;
      for(const F of families){
        if(p[0]*F[0]+p[1]*F[1]+p[2]*F[2]<.9)continue;
        for(const I of F[3]){
          const d2=2-2*(p[0]*I[0]+p[1]*I[1]+p[2]*I[2]),far=I[3]*2.2;if(d2<far*far)near=Math.max(near,2.2-Math.sqrt(Math.max(0,d2))/I[3]);
        }
      }
      if(near>0){
        const coast=near+(noise(p[0]*34,p[1]*34,p[2]*34)-.5)*.95+(noise(p[0]*80,p[1]*80,p[2]*80)-.5)*.25;
        if(coast>1.2){bone[q]=1;tex[q]=.8+.2*noise(p[0]*60+9,p[1]*60,p[2]*60)}
        else if(coast>.72)tex[q]=0; /* dark water round each shore */
      }
    }
  }
  /* shade: a shaded south-east edge on each island and its shadow on the sea */
  for(let y=TH-1;y>=0;y--)for(let x=0;x<TW;x++){
    const q=y*TW+x,se=Math.min(TH-1,y+2)*TW+(x+2)%TW,nw=Math.max(0,y-3)*TW+(x+TW-3)%TW;
    if(bone[q]){if(!bone[se])tex[q]=.22}else if(bone[nw])tex[q]=.08;
  }
})();

/* ---------- the globe: where each dot of the disc looks on the map, and how it is lit ---------- */
let tone,gold,W=0,n=0,At,Ex,Ey,Lit,Add,Fx,Fy,Row;
function shape(){
  const w=Math.max(80,cv.clientWidth);
  P.size(w,w);W=P.W;cv.width=cv.height=W;tone=new Float32Array(W*W);gold=new Uint8Array(W*W);
  const R=W*.43,N=W*W;At=new Int32Array(N);Ex=new Float32Array(N);Fy=new Float32Array(N);Row=new Float32Array(W*W);Ey=new Int32Array(N);Lit=new Float32Array(N);Add=new Float32Array(N);
  const lx=-.5,ly=-.46,lz=.733,roll=.34,pit=.42,cr=Math.cos(roll),sr=Math.sin(roll),cp=Math.cos(pit),sp=Math.sin(pit);
  n=0;
  for(let y=0;y<W;y++)for(let x=0;x<W;x++){
    const i=y*W+x,u=(x+.5-W/2)/R,v=(y+.5-W/2)/R,q=u*u+v*v,d=Math.sqrt(q);
    if(q>=1){ /* the air: a dark gap, one bright thread, a faint halo */
      const h=d-1,sun=sm(-.55,.6,(u*lx+v*ly)/d);
      tone[i]=h<.012?0:h<.012+2.4/R?.16+.84*sun:h<.11?.5*sun*Math.pow(1-h/.11,2.2):0;
      gold[i]=1;continue;
    }
    const z=Math.sqrt(1-q),X=u*cr+v*sr,y1=v*cr-u*sr,Y=y1*cp-z*sp,Z=y1*sp+z*cp,
      nl=u*lx+v*ly+z*lz,day=sm(-.02,.09,nl),half=clamp((u*lx+v*ly+z*(lz+1))/1.74,0,1);
    At[n]=i;Ex[n]=(Math.atan2(X,Z)/(2*PI)+1)*TW;const yy=clamp((Math.asin(clamp(Y,-1,1))/PI+.5)*TH,0,TH-1.01);Ey[n]=(yy|0)*TW;Fy[n]=yy-(yy|0);
    Lit[n]=.04+day*(.64+.54*Math.max(0,nl));
    Add[n]=day*(Math.pow(half,40)*.16+sm(.86,1,d)*.5);n++;
  }
}
function draw(t){
  if(!W)shape();
  const off=t*4.6;
  /* where each dot falls on the flow, smoothly between the points of the map */
  Row.fill(NaN);
  for(let k=0;k<n;k++){
    const x=Ex[k]+off,a=x|0,u=x-a,v=Fy[k],y=Ey[k],A=a%TW,B=(A+1)%TW;
    Row[At[k]]=(flow[y+A]*(1-u)+flow[y+B]*u)*(1-v)+(flow[y+TW+A]*(1-u)+flow[y+TW+B]*u)*v;
  }
  for(let k=0;k<n;k++){
    const q=Ey[k]+((Ex[k]+off)|0)%TW,i=At[k],land=bone[q];gold[i]=land?0:1;
    if(land){tone[i]=tex[q]>.5&&Lit[k]>.2?1:0;continue}
    const c=Row[i],gx=Row[i+1]-c,gy=Row[i+W]-c,g=Math.sqrt(gx*gx+gy*gy),t0=tex[q]*Lit[k]+Add[k];
    if(!(g<150)){tone[i]=t0;continue}
    /* lines four to seven dots apart; where the flow tightens they join in pairs, as an engraver would join them */
    const P2=Math.pow(2,Math.ceil(Math.log2(Math.max(g,.4)*3.6))),w=clamp(t0*1.12-.06,0,.93),f=c/P2,l=Math.abs(f-Math.floor(f)-.5)*2,thin=1.25*g/P2;
    tone[i]=w<thin?(l<thin?w/thin:0):l<w?1:0;
  }
  P.print(tone,gold,true);ctx.clearRect(0,0,W,W);ctx.drawImage(P.canvas,0,0);
}
let T=30;Site.loop(cv,(t,dt)=>{T+=dt;draw(T)},15);draw(T);
Site.onResize(()=>{W=0;draw(T)});

/* ---------- the dive: the planet swells to fill the screen, its gold sinks into black, then the page changes ---------- */
const root=document.documentElement;let going=0;
document.querySelectorAll('[data-dive]').forEach(a=>a.addEventListener('click',e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button||!Site.motion)return;
  const r=cv.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return;
  e.preventDefault();if(going)return;
  const cx=r.left+r.width/2,cy=r.top+r.height/2,s=Math.hypot(innerWidth,innerHeight)/(r.width*.86)*1.5;
  root.style.setProperty('--dx',innerWidth/2-cx+'px');root.style.setProperty('--dy',innerHeight/2-cy+'px');
  root.style.setProperty('--ds',s.toFixed(2));root.classList.add('diving');
  going=setTimeout(()=>{location.href=a.href},1100);
}));
/* coming back, home is as it was, at once */
addEventListener('pageshow',()=>{
  clearTimeout(going);going=0;if(!root.classList.contains('diving'))return;
  cv.style.transition='none';root.classList.remove('diving');void cv.offsetWidth;cv.style.transition='';
});
/* with motion off, the pages change with no crossfade either */
addEventListener('pageswap',e=>{if(!Site.motion&&e.viewTransition)e.viewTransition.skipTransition()});
})();

/* sea.js: the ocean world behind the demos. A sea of slow mountains under a golden roof of sky, with floating
   islands. One low-resolution WebGL2 picture, printed like the engravings on the home
   page: black paper, bone ink, one gold ink, and line screens that follow the form. Scrolling sails the camera from island to island, and from morning into night and out again.
   Without WebGL2 the page keeps its painted CSS sky. With motion off it redraws only when the page moves. */
(function(){
'use strict';
const Site=window.Site,cv=document.getElementById('sea');
if(!Site||!cv)return;
const clamp=Site.clamp,mixn=(a,b,u)=>a+(b-a)*u,ease=u=>u*u*(3-2*u);
let gl=null; /* begun after the first paint, at the foot of the drawing part: the words come first */

/* ---------- the world ---------- */
/* x, z, radius, kind (0 floats on the swell, 1 is fixed land) */
const ISLES=[[8.5,0,6.6,0],[-8.8,54,7,0],[8.8,108,6.6,0],[-8.6,162,6.8,0],[0,236,19,1]];
/* the sea is mountains: hills of water 20 seconds long, lying down near every island. Same sum as swell() in the shader */
const sstep=(a,b,x)=>ease(clamp((x-a)/(b-a),0,1));
const swell=(x,z,t)=>{let d=1;for(const I of ISLES)d*=sstep(I[2]+5,I[2]+30,Math.hypot(x-I[0],z-I[1]));
  return .2*Math.sin(x*.22+z*.16+t*.4)+.14*Math.sin(-x*.13+z*.31+t*.46+1.3)+d*(3*Math.sin(x*.034+z*.052+t*.28+.6)+1.5*Math.sin(-x*.061+z*.038+t*.31+2.1))};
const bump=(x,z)=>.25*Math.sin(x*.9)*Math.sin(z*1.1)+.22*Math.sin(x*.37+z*.21+1);

/* ---------- light, one row for each stop: gold in the sky, cloud, light on the sea, night ---------- */
const LIGHT=[
  [.46,.45,.85,0], /* dawn */
  [.34,.95,.7,0],  /* storm light */
  [.6,.15,1,0],    /* clear day */
  [.66,.5,.9,0],   /* low sun */
  [0,0,.92,1],     /* night */
  [.74,.3,1,0]     /* daybreak */
];

const VS=`#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
/* Two small programs a frame in place of one great one, which took a first visitor ten seconds to build: the sky,
   cut to the two sights either side of the ship, and then the sea and islands over it. */
const HEAD=`#version 300 es
precision highp float;precision highp int;
uniform vec2 uRes,uBird;uniform float uT,uS;uniform vec3 uRo,uX,uY,uZ;
uniform vec4 uL;uniform vec4 uI[5];uniform float uBase[5];uniform mediump sampler2DArray uArt;uniform vec4 uPl;uniform float uSz[5];uniform vec4 uRip[4];uniform vec2 uPtr;
uniform float uYaw,uEnv;uniform sampler2D uEnvT;
#define ENV vec2(384.,192.)
out vec4 O;
/* three inks, and nothing between them */
const vec3 PAPER=vec3(11.,11.,12.)/255.,BONE=vec3(237.,230.,214.)/255.,GOLD=vec3(201.,162.,75.)/255.;
/* what this pixel is to be printed as: tone, gold or bone, and a line screen (phase, and lines per dot; 0 for plain grain) */
float Tn=0.,Au=0.,Lc=0.,Lw=0.,B=.5,DOT=.004;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float bayer(ivec2 p){int v=0;for(int b=0;b<3;b++){int x=(p.x>>b)&1,y=(p.y>>b)&1;v+=(((x^y)<<1)+y)<<(2*(2-b));}return(float(v)+.5)/64.;}
void put(float t,float au,float f){Tn=mix(Tn,t,f);if(f>.45){Au=au;Lw=0.;}}
/* lines of coordinate c (radians, or anything a dot measures DOT of), n dots apart */
void scr(float c,float n,float f){if(f>.45){Lc=c/(n*DOT);Lw=1./n;}}
float fade(float k){return 1.-smoothstep(.3,.85,abs(uS-k));}
void show(vec2 q,bool tall){
  /* stop 0 keeps the half under the title quiet */
  float hush=tall?.55*smoothstep(-.2,.4,q.y):.88*(1.-smoothstep(-.12,.45,q.x*uRes.y/uRes.x));
  Tn*=1.-hush*fade(0.);
  /* print: a line whose weight follows the tone, broken where it grows thinner than a dot; plain grain where lines would crowd */
  bool ink;
  if(Lw<=0.||Lw>.46)ink=Tn>B;
  else{float dl=abs(fract(Lc)-.5)*2.;ink=Tn<Lw?dl<Lw&&Tn>B*Lw:dl<Tn;}
  O=vec4(ink?(Au>.5?GOLD:BONE):PAPER,1.);
}
`;
const SKY=`/* ---------- the sky, and one great sight for each stop, all drawn from the direction of the ray ----------
   p is (azimuth, height). Each sight fades with its distance from the voyage's number, so none ever pops.
   lo is the cheap telling, for reflections. Gold is kept for the holy things and the roof of the sky. */
#ifdef S0
/* one rim of a wheel: x across it (-1..1), a round it, set with many small lidded eyes */
void rim(float x,float a,float n,float R,float w,float turn,float f,bool lo){
  float ax=abs(x),px=DOT/w;
  if(ax>1.){put(0.,1.,f);return;}                                  /* a black margin, as an engraver leaves */
  if(ax>1.-1.3*px){put(1.,1.,f);return;}
  put(.24,1.,f);scr(x*w,3.,f);
  if(lo)return;
  float c=a*n/6.2832+turn,id=mod(floor(c),n),u=(fract(c)-.5)*6.2832*R/(n*w);
  if(abs(u)>1.05||ax>.8)return;
  float open=1.-smoothstep(.9,.99,sin(uT*.21+hash(vec2(id,n))*6.2832));
  float lid=.5*open*max(0.,1.-u*u/.9);
  if(ax<lid){
    float r=length(vec2(u,x));
    put(r<.27?(r<.12?0.:1.):(ax>lid-1.1*px?1.:0.),1.,f);
  }else if(abs(u)<.95){
    if(ax<lid+1.2*px)put(1.,1.,f);
    else if(x>0.&&x<lid+.28&&fract((u+x*u*.6)*4.2)<.26)put(.9,1.,f);      /* lashes */
    else if(ax<lid+.22)put(0.,1.,f);
  }
}
/* 0: a wheel within a wheel, half risen */
void wheel(vec2 p,bool tall,float f,bool lo){
  vec2 c=tall?vec2(.18,.02):vec2(.59,.01),v=p-c;float R=tall?.28:.46,w=R*.07,Rm=R-w,r=length(v);
  if(r>R+.06||p.y<.008)return;
  float sx=.34+.09*sin(uT*.06);vec2 e=vec2(v.x/sx,v.y);float r2=length(e);
  float inner=(r2-Rm)*r2/(length(vec2(e.x/sx,e.y))*w*.85+1e-5),outer=(r-Rm)/w;
  bool in_=abs(inner)<1.3&&(abs(outer)>1.3||v.x<0.);
  if(in_||abs(outer)<1.3)rim(in_?inner:outer,in_?atan(e.x,e.y):atan(v.x,v.y),in_?28.:34.,Rm,in_?w*.85:w,uT*(in_?-.025:.018),f,lo);
}
#endif
#ifdef S1
/* 1: the waters above, pillars of them falling far off, and mountains of water on the rim of the world */
void waters(vec2 p,bool tall,float f,bool lo){
  float az=p.x,e=p.y;
  float lip=(tall?.36:.47)+.07*noise(vec2(az*4.+uT*.006,1.))+(lo?0.:.02*noise(vec2(az*13.-uT*.008,3.)));
  float over=e-lip;
  if(over>0.){
    if(over<1.8*DOT)put(1.,1.,f);
    else{put(.12+.3*exp(-over*9.),0.,f);scr(e+.014*sin(az*11.+uT*.04)*sin(az*4.3+1.),4.,f);}
  }else for(int i=0;i<3;i++){
    float c=i==0?(tall?.25:.27):i==1?(tall?.53:.66):(tall?.8:1.08),w=(i==1?.07:.032)*(tall?.7:1.);
    float x=az-c-.07*(e-.2),W=w*(1.+1.3*exp(-e*20.)+.5*smoothstep(lip-.14,lip+.03,e)),q=abs(x)/W;
    if(q<1.9){
      put(Tn*.2,Au,f*step(1.,q));                                   /* rain shadow about each fall */
      if(q<1.){float st=lo?.5:noise(vec2(x*150.+float(i)*7.,e*6.+uT*.2));
        if(x<0.&&q>.8)put(1.,1.,f);
        else{put(.08+.8*st*(1.-.5*q*q),0.,f);scr(x,3.,f);}}
    }
    float sp=length(vec2((az-c)/(w*4.),e/(.05+(lo?0.:.02*noise(vec2(az*40.,uT*.1))))));
    if(sp<1.)put(.6*(1.-sp*sp),0.,f);
  }
  for(int i=0;i<2;i++){
    float h=i==0?.025+.06*pow(.5+.5*sin(az*5.6+uT*.03+1.3),2.)+.01*sin(az*14.-uT*.05):.012+.03*pow(.5+.5*sin(az*9.2-uT*.04),2.)+.006*sin(az*23.+uT*.06);
    float d=h-e;
    if(d>0.){if(d<1.5*DOT)put(1.,0.,f);else{put(.07+.4*exp(-d*55.),0.,f);scr(d,3.,f);}}
  }
}
#endif
#ifdef S3
/* 3: a vast low sun, and the pillar of fire and cloud */
void furnace(vec2 p,bool tall,float f,bool lo){
  float az=p.x,e=p.y,R=tall?.17:.27;vec2 c=tall?vec2(.34,.12):vec2(.52,.11);
  float d=length(p-c);
  if(d<R){
    float h=(e-c.y)/R,slit=step(.6+h*.5,sin(h*21.-uT*.22)*.5+.5)*step(h,.1);
    if(d>R-1.6*DOT)put(1.,1.,f);else{put((.4+.5*smoothstep(-.6,.9,h))*(1.-slit),1.,f);scr(e,4.,f);}
  }else if(d<R+3.*DOT)put(0.,1.,f);
  else{
    float ang=atan(p.x-c.x,p.y-c.y),ray=smoothstep(.5,1.,sin(ang*26.+uT*.02))*exp(-(d-R)*5.);
    if(ray*.6>Tn){put(ray*.6,1.,f);if(f>.45){Lc=ang*26./6.2832*4.;Lw=16.5*DOT/d;}}
  }
  float cp=tall?.69:.99,w=(tall?.045:.07)*(1.+.5*e+1.6*smoothstep(.44,.72,e)+.9*exp(-e*22.));
  float x=az-cp-.035*sin(e*7.-uT*.09);if(abs(x)>w*1.7||e<.004)return;
  float n=noise(vec2(az*21.,e*17.-uT*.16)),n2=lo?.5:noise(vec2(az*55.,e*40.-uT*.34));
  float q=abs(x)/(w*(.62+.55*n+.3*n2));
  if(q>1.)return;
  float tongue=(1.-q)*1.3+n*.9-smoothstep(.1,.5,e)*.62;
  if(tongue>.55){put(.95-.5*q*q+.5*(n2-.5),1.,f);scr(x+.02*n,3.,f);}
  else if(tongue>.3){put(.4,1.,f);scr(x+.02*n,3.,f);}
  else if(q>.82&&x<0.)put(.8,1.,f);
  else{put(.06+.3*n*n2,0.,f);scr(e+.035*n,4.,f);}
}
#endif
#ifdef S4
/* 4: the Great Dance: stars, and plaits of hair-thin light over the whole sky */
void dance(vec2 p,bool tall,float f,bool lo){
  float az=p.x,e=p.y;
  if(!lo&&e>.015){vec2 g=vec2(az,e)/(13.*DOT),id=floor(g);float h=hash(id);
    if(h>.93){vec2 d=abs(fract(g)-.25-.5*vec2(hash(id+3.),hash(id+7.)))*13.;
      if(h>.991){if(min(d.x,d.y)<.55&&max(d.x,d.y)<3.)put(1.,1.,f);}
      else if(max(d.x,d.y)<(h>.975?1.:.55))put(1.,0.,f);}}
  for(int i=0;i<4;i++){
    vec3 a=i==0?vec3(0.,.62,1.15):i==1?vec3(-.42,.43,.78):i==2?vec3(.42,.5,.82):vec3(.04,.29,.62);
    float x=(az-(tall?-.5:-.62)-a.x*(tall?.5:1.))/(a.z*(tall?.56:1.));if(abs(x)>1.)continue;
    float fi=float(i),y=a.y*(tall?.72:1.)*(1.-x*x)+.032*sin(x*6.+uT*.11+fi*2.),o=.034*sin(x*8.5-uT*.09+fi*1.7),slope=1./sqrt(1.+pow(2.4*a.y*x/a.z,2.));
    float span=7.5*(1.-.55*x*x);
    for(int j=0;j<2;j++){
      float d=(e-y-(j==0?o:-o))*slope/DOT;
      if(abs(d)<span){
        if(abs(mod(d+1.5,3.)-1.5)<.55&&(abs(d)<4.5||B<.45)&&abs(x)<.55+.45*B)put(1.,1.,f);
        else put(0.,0.,f);
      }
    }
  }
}
#endif
#ifdef S5
/* 5: the mountain of the Fixed Land, and the two presences taller than it */
void summit(vec2 p,bool tall,float f,bool lo){
  float az=p.x,e=p.y,H=tall?.40:.53,W=tall?.5:.78,x=az/W;
  float jag=lo?0.:(noise(vec2(az*15.,7.))-.5)*.06+(noise(vec2(az*47.,2.))-.5)*.022;
  float h=H*pow(max(0.,1.-abs(x)),1.5);
  h=max(h,H*.54*pow(max(0.,1.-abs(x+.5)/.55),1.3));h=max(h,H*.43*pow(max(0.,1.-abs(x-.56)/.6),1.3));
  h+=jag*smoothstep(1.,.6,abs(x));
  if(e<h){
    /* faces and gullies run down from the summit, and the hatching runs with them */
    float down=H*1.12-e+.02,g=az/down,face=noise(vec2(g*5.+3.,e*3.))+(lo?0.:.35*noise(vec2(g*17.,e*9.)));
    float lit=step(.66,face+(az<0.?.16:-.08)),haze=1.-.65*exp(-e*13.);
    float t=.08+.34*lit;
    if(e>H*(.68+.16*noise(vec2(g*9.,1.))))t=lit>.5?.88:.36;          /* the high snows take the dawn */
    if(h-e<1.6*DOT)put(haze,0.,f);
    else{put(t*haze,0.,f);if(f>.45){Lc=g*30.+face*1.5;Lw=30.*DOT*sqrt(1.+g*g)/down;}}
  }else{
    vec2 v=p-vec2(0.,H*.82);float ang=atan(v.x,v.y),l=length(v);
    float ray=(smoothstep(.1,.95,sin(ang*15.+.7*sin(uT*.05)))*.7+smoothstep(.6,1.,sin(ang*31.-uT*.03))*.3)*.62*exp(-l*1.6);
    if(ray>Tn){put(ray,1.,f);if(f>.45){Lc=ang*34.;Lw=34.*DOT/l;}}
  }
  /* the presences: tall slim flames, with faint wide rings about them */
  float c=tall?.235:.45,top=tall?.54:.69,y=e/top;
  float u=abs(az)-c;if(abs(u)>.2||y>1.14||e<.004)return;
  float side=sign(az),a=abs(u),lick=noise(vec2(u*80.+side*9.,e*13.-uT*.22));
  float w=(tall?.028:.04)*(.2+sin(3.1416*clamp(y*.82+.06,0.,1.)))*(1.-.45*y);
  if(y<1.12&&a<w*(.55+.9*lick)*smoothstep(1.12,.85,y)){
    if(a<w*.16)put(1.,1.,f);
    else{put(clamp(.95-.6*a/w,.2,1.),1.,f);scr(u+.005*sin(e*30.-uT*.2),3.,f);}
  }else if(a<w*2.2)put(.3*(1.-a/(w*2.2))+Tn*.3,1.,f);
  for(int i=0;i<3;i++){
    float k=float(i),R=(tall?.085:.14)-.022*k,th=side*(.28*sin(uT*.07+k*2.1)+.12),sq=.14+.22*abs(sin(uT*.055+k*1.3+side));
    vec2 o=vec2(u,e-top*(.3+.21*k));o=mat2(cos(th),sin(th),-sin(th),cos(th))*o;
    vec2 mm=vec2(o.x,o.y/sq);float l=length(mm),d=(l-R)*l/(length(vec2(mm.x,mm.y/sq))+1e-5);
    if(abs(d)<DOT*.7&&(o.y<0.||a>w)&&B<.75)put(1.,1.,f);
  }
}
#endif
/* the golden roof: fine lines, brightest in a band over the sea, gone overhead; long drawn strata across it */
void skyTone(vec3 d,bool lo){
  float e=max(d.y,0.),az=atan(d.x,d.z),f;
  float w=lo?.5:noise(vec2(az*2.2+uT*.005,e*7.));
  float n=lo?.5:noise(vec2(az*1.7+uT*.008+w*1.5,e*25.))*.7+noise(vec2(az*4.5-uT*.01+w,e*60.))*.3;
  float band=uL.x*(.72*exp(-e*4.6)+.25*exp(-pow((e-.12)*7.,2.)));
  Tn=band*(1.-uL.y*smoothstep(.42,.64,n))*(.8+.4*w);Au=1.;
  Lc=(e+.026*w)/(4.*DOT);Lw=.25;
  float streak=smoothstep(.64,.82,n)*uL.y*exp(-e*1.6);
  if(streak>Tn){Tn=streak*.8;Au=0.;}
  if(e<2.5*DOT)Tn=0.;
  vec2 p=vec2(az,e);bool tall=uRes.x<uRes.y*.9;
#ifdef S0
  if((f=fade(0.))>0.)wheel(p,tall,f,lo);
#endif
#ifdef S1
  if((f=fade(1.))>0.)waters(p,tall,f,lo);
#endif
#ifdef S3
  if((f=fade(3.))>0.)furnace(p,tall,f,lo);
#endif
#ifdef S4
  if((f=fade(4.))>0.)dance(p,tall,f,lo);
#endif
#ifdef S5
  if((f=fade(5.))>0.)summit(p,tall,f,lo);
#endif
}
/* a small flock in front of it all, to say how far off it is */
void birds(vec3 d){
  vec2 v=vec2(atan(d.x,d.z),d.y)-uBird;
  if(abs(v.x)>.16||abs(v.y)>.08||abs(uS-4.)<.6)return;
  for(int i=0;i<7;i++){
    float f=float(i),side=mod(f,2.)*2.-1.,rank=floor((f+1.)*.5);
    vec2 w=v-vec2(rank*-.031+.008*sin(f*5.),side*rank*.013+.004*sin(uT*.23+f*2.));
    float flap=.2+.25*sin(uT*.55+f*1.9),ax=abs(w.x),sz=.011-.0007*rank;
    if(ax<sz&&abs(w.y-flap*ax+ax*ax*18.)<DOT*.8){put(0.,0.,1.);return;}
  }
}
void main(){
  B=bayer(ivec2(gl_FragCoord.xy));DOT=2./(1.35*uRes.y);bool tall=uRes.x<uRes.y*.9;
  bool flat_=uEnv>.5; /* the whole sky laid out flat, small, for the water to look up */
  vec2 q=(gl_FragCoord.xy*2.-uRes)/uRes.y;vec3 rd=normalize(q.x*uX+q.y*uY+1.35*uZ);
  if(flat_){vec2 v=gl_FragCoord.xy/ENV;float e=v.y*v.y,a=uYaw+(v.x-.5)*3.2,c=sqrt(max(0.,1.-e*e));rd=vec3(sin(a)*c,e,cos(a)*c);}
  skyTone(rd,flat_); /* called once for both: each call is a full copy to build */
  if(flat_){O=vec4(clamp(Tn,0.,1.),Au,0.,1.);return;}
  birds(rd);show(q,tall);
}`;
const SEA=`float swell(vec2 p){
  float d=1.;for(int i=0;i<5;i++)d*=smoothstep(uI[i].z+5.,uI[i].z+30.,length(p-uI[i].xy));
  return .2*sin(p.x*.22+p.y*.16+uT*.4)+.14*sin(-p.x*.13+p.y*.31+uT*.46+1.3)+d*(3.*sin(p.x*.034+p.y*.052+uT*.28+.6)+1.5*sin(-p.x*.061+p.y*.038+uT*.31+2.1));
}
float chop(vec2 p){return .07*sin(p.x*.55-p.y*.38+uT*.7)+.03*sin(p.x*1.15+p.y*.9-uT*.9);}
/* height of the surface; m = how much of it is land */
float ground(vec2 p,out float m){
  m=0.;float land=0.,s=swell(p);
  for(int i=0;i<5;i++){
    vec2 q=p-uI[i].xy;float r=uI[i].z;if(abs(q.y)>r+2.||abs(q.x)>r+2.)continue;
    float a=atan(q.y,q.x),d=length(q)+.55*sin(a*3.+float(i)*2.)+.3*sin(a*7.+float(i))+.25*sin(a*19.);
    float k=smoothstep(r,r*.74,d);if(k<=0.)continue;m=k;
    land=uI[i].w<.5?s*.95+k*(.62+.25*sin(p.x*.9)*sin(p.y*1.1)+.22*sin(p.x*.37+p.y*.21+1.))+.3*k*(1.-k)*noise(p*2.3):k*.4+2.6*pow(clamp(1.-length(q)/r,0.,1.),1.7)+k*.5*noise(p*.8);
  }
  float w=s+chop(p);
  for(int i=0;i<4;i++){float g=uT-uRip[i].z;if(uRip[i].w<.5||g>5.)continue;
    float d=length(p-uRip[i].xy),e=d-g*2.2;w+=.2*uRip[i].w*exp(-g*.8)*exp(-e*e*1.4)*cos(e*4.);}
  return mix(w,land,smoothstep(0.,.35,m));
}
/* ---------- the islands: plates engraved in isles.js, standing on their rafts and always facing the ship ----------
   where a ray from o meets the plate of island k (0 to 1 each way), and how far along it; -1 if it does not */
float plate(int k,vec3 o,vec3 d,vec2 f2,out vec2 p){
  float al=dot(d.xz,f2);if(al<.05)return -1.;
  float t=dot(uI[k].xy-o.xz,f2)/al;if(t<1.)return -1.;
  vec3 w=o+d*t;p=vec2(dot(w.xz-uI[k].xy,vec2(f2.y,-f2.x)),w.y-uBase[k])/uSz[k];
  p.x+=.0012*p.y*p.y*sin(uT*.3+p.x*.3);                              /* the crowns move a little in the wind */
  p=vec2(p.x/uPl.x*.5+.5,(p.y-uPl.y)/uPl.z);
  return p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.?t:-1.;
}
void main(){
  ivec2 ip=ivec2(gl_FragCoord.xy);vec2 q=(gl_FragCoord.xy*2.-uRes)/uRes.y;
  vec3 rd=normalize(q.x*uX+q.y*uY+1.35*uZ);
  B=bayer(ip);DOT=2./(1.35*uRes.y);
  bool tall=uRes.x<uRes.y*.9;
  float t=0.,m=0.,hit=0.,far=260.,graze=0.,edge=0.,wet=0.;vec3 rr=rd;vec3 p=uRo;
  /* the march, and on land three more turns of the same loop for the slope: one copy of ground() builds twice as fast */
  int k=0;float e0=0.;vec3 hs=vec3(0.);
  if(rd.y<.2){
    if(rd.y<0.)t=max(0.,(uRo.y-5.2)/-rd.y);
    for(int i=0;i<59;i++){
      if(k==0){if(i>55)break;p=uRo+rd*t;}
      float mm,g=ground(k==0?p.xz:p.xz+e0*vec2(k==2,k==3),mm);
      if(k>0){hs+=g*vec3(k==1,k==2,k==3);if(++k>3)break;continue;}
      m=mm;float h=p.y-g,tol=t*DOT;
      if(h<.6*tol){hit=1.;if(m<=.3)break;k=1;e0=.04+.006*t;continue;}
      /* a ray that all but touches a crest and goes on draws that crest's edge of light */
      if(h<2.2*tol)graze=t;else if(graze>0.&&h>5.*tol)edge=graze;
      t+=max(h/(max(-rd.y,0.)+.4),.01*t);
      if(t>260.||(rd.y>0.&&p.y>5.5))break;
    }
    if(hit<.5&&rd.y<-.003&&t<=260.)hit=1.; /* out of steps low on the water: it is water */
  }
  if(hit>.5){
    far=t;vec2 a=p.xz;
    if(m>.3){
      vec3 n=normalize(vec3(hs.x-hs.y,max(e0,.01),hs.x-hs.z));
      float light=max(dot(n,normalize(vec3(-.55,.6,.45))),0.),g=noise(a*vec2(7.,3.));
      float P=exp2(ceil(log2(5.5*t*DOT)));                              /* solid dark ground, a few long strokes where the light falls */
      Au=0.;Tn=light>.5&&g>.34?.24+.3*(light-.5):0.;
      Lc=(p.y*1.6+a.y*.22+.1*noise(a*1.3))/P;Lw=t*DOT/P;Tn=Tn>0.?max(Tn,Lw*1.05):0.;
      if(m<.55&&noise(a*1.6)>.3)put(1.,0.,1.);                          /* one foam line */
    }else{
      float e=.08+.008*t;vec3 w3=vec3(0.);for(int j=0;j<3;j++){vec2 b=a+e*vec2(j==1,j==2);w3+=(swell(b)+chop(b))*vec3(j==0,j==1,j==2);}
      float h0=w3.x;vec3 n=normalize(vec3(h0-w3.y,e,h0-w3.z));
      vec3 r=reflect(rd,n);r.y=abs(r.y);rr=r;wet=t;
      vec2 en=textureLod(uEnvT,vec2((atan(r.x,r.z)-uYaw)/3.2+.5,sqrt(r.y)),0.).rg;
      float shine=en.r,gold=en.g,fr=pow(1.-max(dot(n,-rd),0.),3.);
      float crest=smoothstep(.3,3.8,h0),light=max(dot(n,normalize(vec3(-.35,.5,.8))),0.);
      float tone=uL.z*(.07+.16*light*light+.42*crest+.12*smoothstep(.02,.22,chop(a)/.5+.1)*exp(-t*.02));
      tone*=mix(1.,.62,smoothstep(35.,170.,t));                        /* miles off, paler */
      Au=0.;
      if(gold>.5&&shine>mix(.6,.95,uL.w)){tone=max(tone,shine*(.35+.5*fr));Au=1.;}   /* the holy things lie on the water */
      else tone+=shine*fr*.22;
      tone+=uL.w*.12*smoothstep(.62,.95,noise(a*1.3+vec2(uT*.08,0.)))*exp(-t*.03);
      vec2 dp=a-uPtr;tone+=.2*exp(-dot(dp,dp)*.6);
      /* lines that lie along the swell, halving as they near the eye */
      float zpd=t*DOT/max(-rd.y,.025),lg=log2(max(zpd*4.5,.3)),P=exp2(floor(lg)),fl=fract(lg);
      float c=(a.y+.45*sin(a.x*.19+a.y*.045)+.2*sin(a.x*.61-uT*.3)-h0*1.3*exp(-t*.012))/P;
      tone*=mod(floor(c),2.)>.5?1.-fl:1.+fl;
      Lc=c;Lw=clamp(zpd/P,.05,.45);Tn=tone;
      for(int i=0;i<4;i++){float g=uT-uRip[i].z;if(uRip[i].w<.5||g>5.)continue;float d=length(a-uRip[i].xy)-g*2.2;if(abs(d)<max(.07,t*DOT))put(exp(-g*.6),0.,1.);}
      if(m>.1&&noise(a*2.4+vec2(uT*.06,0.))>.45)put(.85*uL.z,0.,1.);
    }
  }
  bool some=hit>.5;
  if(edge>0.&&edge<far*.82&&edge<150.){some=true;put(uL.z*(edge<60.?.95:.55),0.,1.);}
  /* the islands, and then the islands on their heads in the water. At their stops one dot of plate is one dot of print,
     farther off it falls to grain. Close to, a plate thins out, so the ship can go ashore */
  vec2 f2=normalize(uZ.xz),q2;vec4 I=vec4(0.);
  if(rd.y<.6)for(int i=0;i<5;i++){
    float tt=plate(i,uRo,rd,f2,q2);if(tt<0.||tt>far+1.5||tt>150.||B>smoothstep(9.,18.,tt))continue;
    float l=log2(tt*DOT/(uPl.w*uSz[i]));I=textureLod(uArt,vec3(q2,float(i)),l<.4?0.:l);
    if(I.a>.5){some=true;Tn=I.r>.99?1.:I.r;Au=I.g>I.r*.5&&I.g>0.?1.:0.;Lw=0.;wet=0.;break;}
  }
  if(wet>0.)for(int i=0;i<5;i++){
    float tt=plate(i,p,rr,f2,q2);if(tt<0.||tt>40.||wet+tt<18.)continue;
    I=textureLod(uArt,vec3(q2,float(i)),1.+log2(max(1.,(wet+tt)*DOT/(uPl.w*uSz[i]))));
    if(I.a>.5){bool au=I.g>.25;Tn=au?.8:Tn*.22+I.r*.42;Au=au?1.:0.;break;}
  }
  if(!some)discard;                                                  /* the sky is already printed there */
  show(q,tall);
}`;

let skies=[],sea=null,env=null,envT=null,U={},par=null;
const NAMES=['uRes','uBird','uT','uS','uL','uRo','uX','uY','uZ','uI','uBase','uArt','uPl','uSz','uRip','uPtr','uYaw','uEnv','uEnvT'];
function build(src){
  const p=gl.createProgram();for(const[ty,x]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,src]]){const sh=gl.createShader(ty);gl.shaderSource(sh,x);gl.compileShader(sh);gl.attachShader(p,sh)}
  gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);return{p,U:null,bad:false};
}
/* true once a program can be used. Asked only when the browser says it is done, so building never holds up the page */
function ready(o){
  if(!o||o.bad)return false;if(o.U)return true;
  if(par&&!gl.getProgramParameter(o.p,par.COMPLETION_STATUS_KHR))return false;
  if(!gl.getProgramParameter(o.p,gl.LINK_STATUS)){o.bad=true;console.error(gl.getProgramInfoLog(o.p)||'sea: a program did not link');return false}
  o.U={};NAMES.forEach(n=>o.U[n]=gl.getUniformLocation(o.p,n));
  gl.useProgram(o.p);gl.uniform4fv(o.U.uI,ISLES.flat());gl.uniform1fv(o.U.uSz,SIZE);gl.uniform1i(o.U.uArt,0);gl.uniform1i(o.U.uEnvT,1);
  return true;
}
const sky=i=>skies[i]||(skies[i]=build(HEAD.replace('precision highp float;','#define S'+i+'\n#define S'+(i+1)+'\nprecision highp float;')+SKY));
function compile(){
  par=gl.getExtension('KHR_parallel_shader_compile');skies=[];cutFor=0;
  sea=build(HEAD+SEA);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const t=envT=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,384,192,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  env=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,env);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,gl.createTexture());
}
/* the sky for where the ship is; while that one is being built, the nearest that is done. The rest follow one by one */
function pickSky(){
  const i=clamp(Math.floor(s),0,4);sky(i);let best=null,d=9;
  for(let k=0;k<5;k++)if(skies[k]&&ready(skies[k])&&Math.abs(k-i)<d){d=Math.abs(k-i);best=skies[k]}
  if(best&&d===0){const n=[1,-1,2,-2,3,-3,4,-4].map(v=>i+v).find(k=>k>=0&&k<5&&!skies[k]);if(n!==undefined&&skies.every(o=>!o||o.U||o.bad))sky(n)}
  return best;
}

/* ---------- the voyage: where the page is, as a number. 0 arrival, 1 to 4 the islands, 5 the shore ---------- */
const legs=[...document.querySelectorAll('[data-leg]')].map(el=>({el,k:+el.dataset.leg,demo:el.hasAttribute('data-demo')}));
function whereTo(){
  const vh=innerHeight,A=[];
  for(const l of legs){
    const r=l.el.getBoundingClientRect(),y=r.top-vh/2;
    if(l.demo){const a=r.top-vh*.2;A.push([a,l.k+.22],[Math.max(a+1,r.bottom-vh*.9),l.k+.45])}else A.push([y+r.height/2,l.k]);
  }
  if(A[0][0]>=0)return A[0][1];
  for(let i=1;i<A.length;i++)if(A[i][0]>0){const a=A[i-1],b=A[i];return mixn(a[1],b[1],clamp(-a[0]/((b[0]-a[0])||1),0,1))}
  return 5;
}
/* the plate of the Fixed Land is seen from farther off, so it is made larger */
const SIZE=[1,1,1,1,1.6];
/* how far ahead island k's plate stands at its stop */
function stand(k,tall){const m=mark(k,tall),I=ISLES[k-1];return(I[0]-m[0])*Math.sin(m[2])+(I[1]-m[1])*Math.cos(m[2])}
/* camera at a stop: x, z, yaw, pitch, and how far ashore it is */
function mark(k,tall){
  if(k<=0)return[0,-40,.09,tall?-.02:.13,0];
  if(k>=5)return[0,193,tall?0:-.24,tall?-.02:.16,0];
  /* stand well off, so the island lies small and low under its sky */
  const i=Math.floor(k),I=ISLES[i-1],near=k-i,side=I[0]>0?-1:1,x=I[0]+side*(tall?9:20.6),z=I[1]-(tall?40:25);
  /* ashore while the demo is open: on the near beach, looking inland and a little up */
  if(near>.1&&near<.5)return[I[0],I[1]-I[2]*.92+(near-.22)*4,0,tall?.05:.14,1];
  /* stand off into the channel before sailing on, clear of the trees */
  if(near>=.5)return[side*2,I[1]-9,Math.atan2(I[0]-side*2,9)*(tall?.5:.3),tall?-.08:.1,0];
  return[x,z,tall?Math.atan2(I[0]-x,I[1]-z)*.9:-side*.287,tall?-.13:.1,0];
}
function camera(s,tall){
  const K=[0];for(let i=1;i<5;i++)K.push(i,i+.22,i+.45,i+.58);K.push(5);
  let i=1;while(i<K.length-1&&s>K[i])i++;
  const a=mark(K[i-1],tall),b=mark(K[i],tall),u=clamp((s-K[i-1])/(K[i]-K[i-1]),0,1),e=ease(u);
  return a.map((v,n)=>mixn(v,b[n],n<2?mixn(u,e,.7):e));
}

/* ---------- drawing ---------- */
const BASE=new Float32Array(5),L4=new Float32Array(4),RIP=new Float32Array(16);
let px=2,s=null,vel=0,time=8,last=0,open=false,busy=0,ptrX=0,ptrY=0,lookX=0,lookY=0,ripAt=0,cam=null,seen=false;
/* the plates are cut to the dots of this screen, and cut again if it changes shape */
let cutFor=0,recut=0,PL=[1,0,1,1];
const graver=new Worker('js/isles.js?'+(document.currentScript.src.split('?')[1]||''));
let asked=0,plates=null;
graver.onmessage=e=>{plates=e.data;wake()};
/* true once there are plates to print from. The engraving is done in a worker, while the programs build */
function cutPlates(tall){
  const u=stand(1,tall)*2/(1.35*cv.height);
  if(Math.abs(u/asked-1)>=.02||!asked){
    if(!asked){asked=u;graver.postMessage(u)}
    else if(!recut)recut=setTimeout(()=>{recut=0;asked=0;wake()},400);
  }
  if(!gl||!plates||plates.u===cutFor)return cutFor>0;
  const P=plates,t=gl.TEXTURE_2D_ARRAY;cutFor=P.u;
  gl.texImage3D(t,0,gl.RGBA8,P.w,P.h,5,0,gl.RGBA,gl.UNSIGNED_BYTE,P.out);gl.generateMipmap(t);
  for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.NEAREST_MIPMAP_NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(t,k,v);
  PL=[P.w*P.u/2,P.Y0,P.h*P.u,P.u];return true;
}
function size(){
  px=innerWidth<760?1.3:2; /* a small screen is held closer: finer dots */
  const w=Math.max(2,Math.ceil(innerWidth/px)),h=Math.max(2,Math.ceil(cv.clientHeight/px));
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
}
/* a screen point on the water, in world units */
function onWater(cx,cy){
  if(!cam)return null;const h=cv.clientHeight,x=(cx*2-innerWidth)/h,y=(h-cy*2)/h,d=[0,1,2].map(i=>x*cam.X[i]+y*cam.Y[i]+1.35*cam.Z[i]);
  if(d[1]>-.02)return null;let t=-cam.ro[1]/d[1];
  for(let i=0;i<4;i++)t+=(((swell(cam.ro[0]+d[0]*t,cam.ro[2]+d[2]*t,time)-cam.ro[1])/d[1])-t)*.5;
  return t>0&&t<90?[cam.ro[0]+d[0]*t,cam.ro[2]+d[2]*t]:null;
}
function draw(){
  size();const tall=innerWidth<innerHeight*.9,cut=cutPlates(tall),sk=pickSky();if(!cut||!ready(sea)||!sk)return false;
  const c=camera(s,tall);
  /* at sea the eye rides the swell gently; ashore it stands on the island and moves with it */
  const y=mixn(5.4+swell(c[0],c[1],time)*.6,swell(c[0],c[1],time)*.95+bump(c[0],c[1])+2.2,c[4])+(s>4.4?(s-4.4)*1.6:0);
  const yaw=c[2]+lookX*.05,pit=c[3]-lookY*.025,cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pit),sp=Math.sin(pit);
  cam={ro:[c[0],y,c[1]],X:[cy,0,-sy],Y:[-sy*sp,cp,-cy*sp],Z:[sy*cp,sp,cy*cp]};
  /* light */
  const i=Math.max(0,Math.min(4,Math.floor(s))),u=ease(clamp((s-i-.35)/.65,0,1));
  for(let n=0;n<4;n++)L4[n]=mixn(LIGHT[i][n],LIGHT[i+1][n],u);
  ISLES.forEach((I,k)=>{BASE[k]=I[3]?.2:swell(I[0],I[1],time)*.95});
  const w=onWater((lookX+1)/2*innerWidth,(lookY+1)/2*innerHeight)||[999,999];
  const set=o=>{gl.useProgram(o.p);U=o.U;
    gl.uniform2f(U.uRes,cv.width,cv.height);
    gl.uniform1f(U.uT,time);
    gl.uniform1f(U.uS,s);
    gl.uniform2f(U.uBird,c[2]+(time*.006+1.32)%2.4-1.2,(tall?.2:.23)+.025*Math.sin(time*.07));
    gl.uniform3fv(U.uRo,cam.ro);
    gl.uniform3fv(U.uX,cam.X);
    gl.uniform3fv(U.uY,cam.Y);
    gl.uniform3fv(U.uZ,cam.Z);
    gl.uniform4fv(U.uL,L4);
    gl.uniform1fv(U.uBase,BASE);
    gl.uniform4fv(U.uRip,RIP);
    gl.uniform2f(U.uPtr,w[0],w[1]);
    gl.uniform4fv(U.uPl,PL);gl.uniform1f(U.uYaw,yaw);
  };
  set(sk);
  gl.bindFramebuffer(gl.FRAMEBUFFER,env);gl.viewport(0,0,384,192);gl.uniform1f(U.uEnv,1);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height);gl.uniform1f(U.uEnv,0);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.bindTexture(gl.TEXTURE_2D,envT);gl.activeTexture(gl.TEXTURE0);set(sea);gl.drawArrays(gl.TRIANGLES,0,3);
  if(!seen){seen=true;document.documentElement.classList.add('sea-on')}
  return true;
}
function ripple(x,z,force){RIP.set([x,z,time,force],ripAt*4);ripAt=(ripAt+1)%4}
function step(t){
  busy=0;if(!gl||document.hidden)return;
  const to=whereTo();if(s===null)s=to;
  if(!Site.motion){s=to;if(!draw()||skies.filter(o=>o&&(o.U||o.bad)).length<5)setTimeout(wake,120);return}
  busy=requestAnimationFrame(step);
  /* behind an open demo the sea only idles */
  const covered=(()=>{for(const l of legs)if(l.demo){const r=l.el.getBoundingClientRect();if(r.top<80&&r.bottom>innerHeight*.75)return true}return false})();
  const gap=covered?110:32;if(t-last<gap)return;
  const dt=Math.min(.25,last?(t-last)/1000:.03);last=t;
  /* the ship has weight: it gathers way, and has a top speed */
  const err=to-s,cap=Math.max(.62,Math.abs(err)*1.5),want=clamp(err*2.6,-cap,cap);vel+=(want-vel)*Math.min(1,dt*3.2);s=Math.abs(err)<.0004?to:s+vel*dt;if(covered){s+=(to-s)*.35;vel=0} // hidden behind a demo: just keep up
  if(seen)time+=dt*(covered?.5:1); /* the clock starts with the first frame, which is the one in assets/sea */
  lookX+=(ptrX-lookX)*Math.min(1,dt*2.4);lookY+=(ptrY-lookY)*Math.min(1,dt*2.4);
  draw();
  /* the dots never grow: the fine grain is the drawing. A slow machine simply sails at fewer frames */
}
const wake=()=>{if(!busy)busy=requestAnimationFrame(step)};
/* the plates can be engraved before there is anything to print them with */
size();cutPlates(innerWidth<innerHeight*.9);
function begin(){
  gl=cv.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'low-power'});if(!gl)return;
  try{compile()}catch(e){console.error(e);gl=null;return} /* no sea, but the still picture, the chart and the sailing are there */
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(busy);busy=1});
  cv.addEventListener('webglcontextrestored',()=>{compile();busy=0;wake()});
  addEventListener('scroll',wake,{passive:true});addEventListener('resize',wake);document.addEventListener('visibilitychange',()=>{last=0;wake()});
  Site.on('motion',wake);
  addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;ptrX=e.clientX/innerWidth*2-1;ptrY=e.clientY/innerHeight*2-1},{passive:true});
  /* touch the water */
  document.addEventListener('pointerdown',e=>{
    if(e.target.closest('a,button,input,summary,.shore,.leg-card,.chart,.top')||!Site.motion)return;
    const w=onWater(e.clientX,e.clientY);if(w)ripple(w[0],w[1],1.4);
  },{passive:true});
  wake();
}
/* starting WebGL keeps the graphics card from showing anything else, so wait until the words are on the screen */
{let on=false;const go=()=>{if(!on){on=true;begin()}};
  try{new PerformanceObserver(l=>{if(l.getEntriesByName('first-contentful-paint').length)go()}).observe({type:'paint',buffered:true})}catch(e){go()}
  setTimeout(go,1500)}

/* ---------- the chart: a gold diamond travels along it as the page sails ---------- */
const chart=document.querySelector('.chart'),markEl=chart&&chart.querySelector('.chart-mark'),path=chart&&chart.querySelector('path'),links=chart?[...chart.querySelectorAll('a')]:[];
function plot(){
  if(!chart)return;
  const v=whereTo(),L=path.getTotalLength(),box=path.ownerSVGElement,sx=box.clientWidth/600,sy=box.clientHeight/40;
  /* the stops are evenly spaced across, not along the curve: find the point of the curve above the place */
  const x0=path.getPointAtLength(0).x,x=x0+(path.getPointAtLength(L).x-x0)*v/5;let lo=0,hi=L;for(let i=0;i<11;i++){const m=(lo+hi)/2;if(path.getPointAtLength(m).x<x)lo=m;else hi=m}
  const p=path.getPointAtLength(lo);
  markEl.style.transform='translate('+(p.x*sx).toFixed(1)+'px,'+(p.y*sy).toFixed(1)+'px)';
  const k=Math.floor(v+.3);links.forEach((a,i)=>{if(i===k)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')});
}
let tick=0;const replot=()=>{if(!tick)tick=requestAnimationFrame(()=>{tick=0;plot()})};
addEventListener('scroll',replot,{passive:true});addEventListener('resize',replot);plot();

/* ---------- one gesture, one landfall: the wheel settles on each title and on each demo's edge ---------- */
let glide=0,lockTo=0,lastWheel=0,lastSize=0;
const unglide=()=>{cancelAnimationFrame(glide);glide=0};
function sail(by){
  unglide();const from=scrollY;
  if(!Site.motion){scrollTo({top:from+by,behavior:'instant'});return}
  const t0=performance.now(),ms=clamp(Math.abs(by)*1.2,450,1150);
  (function go(){const u=Math.min(1,(performance.now()-t0)/ms);scrollTo({top:from+by*ease(u),behavior:'instant'});glide=u<1?requestAnimationFrame(go):0})();
}
function nextStop(way){
  const vh=innerHeight,top=52;
  for(const l of way>0?legs:[...legs].reverse()){
    const r=l.el.getBoundingClientRect(),d=l.demo?r.top-top:r.top+r.height/2-vh/2;
    if(way>0&&d>4)return d<vh*1.05?d:0; // off the end of a demo, wait until the next title shows
    if(way<0&&!l.demo&&d<-4)return d>-vh*1.05?d:0;
  }
  return 0;
}
addEventListener('wheel',e=>{
  if(e.ctrlKey||e.shiftKey||e.defaultPrevented||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
  const now=performance.now(),big=Math.abs(e.deltaY),fresh=now-lastWheel>140||big>lastSize*1.4;lastWheel=now;lastSize=big;
  if(now<lockTo){e.preventDefault();if(!fresh||now<lockTo-400)return}
  const by=nextStop(Math.sign(e.deltaY));if(!by){lockTo=0;return}
  e.preventDefault();if(big<4)return;sail(by);lockTo=now+1500;
},{passive:false});
addEventListener('touchstart',unglide,{passive:true});addEventListener('pointerdown',unglide,{passive:true});
/* left and right arrows sail between islands */
addEventListener('keydown',e=>{
  if((e.key!=='ArrowRight'&&e.key!=='ArrowLeft')||e.ctrlKey||e.altKey||e.metaKey||e.target.closest('input,canvas,textarea,[role=tab]'))return;
  const k=clamp(Math.round(whereTo()-.2)+(e.key==='ArrowRight'?1:-1),0,5),l=legs.find(q=>!q.demo&&q.k===k);
  if(l){e.preventDefault();l.el.scrollIntoView({block:'center'})}
});
})();

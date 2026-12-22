/* isles.js: engraves the five islands of the demos page, once, as one-dot-per-dot plates that sea.js prints.
   Bubble trees over falling water, a great tree on cut layers of ground, pines hung with gold, cypresses in a ring of
   cliffs, and the groves of the Fixed Land. Everything is painted back to front, lit from the upper left, with a black
   margin round each thing as an engraver leaves. Units: 24 across, 23 high, the waterline at 0. */
(function(){
'use strict';
const W=12.3,Y0=-.5,Y1=23,sin=Math.sin,cos=Math.cos,abs=Math.abs,max=Math.max,min=Math.min,sqrt=Math.sqrt,floor=Math.floor;
const fr=x=>x-floor(x),cl=(x,a=0,b=1)=>max(a,min(b,x)),ss=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)};
const hash=(x,y)=>fr(sin(x*127.1+y*311.7)*43758.5453);
const noise=(x,y)=>{const i=floor(x),j=floor(y);let f=x-i,g=y-j;f*=f*(3-2*f);g*=g*(3-2*g);
  const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1);return a+(b-a)*f+(c-a)*g+(a-b-c+d)*f*g};
const hump=(x,c,w)=>max(0,1-((x-c)/w)**2);
const BAY=(()=>{const b=[];for(let y=0;y<8;y++)for(let x=0;x<8;x++){let v=0;for(let i=0;i<3;i++){const p=(x>>i)&1,q=(y>>i)&1;v+=(((p^q)<<1)+q)<<(2*(2-i))}b.push((v+.5)/64)}return b})();

/* u: the size of one dot */
function engrave(u){
  const w=Math.ceil(2*W/u),h=Math.ceil((Y1-Y0)/u),out=new Uint8Array(w*h*4*5);
  let o=0,T=0,C=0,N=3,G=0; /* tone, line coordinate, dots between lines (0 for grain), gold */
  const say=(t,c=0,n=3,g=0)=>{T=t;C=c;N=n;G=g};
  /* f gives the distance to a shape (minus is inside) and says how that dot is to be printed */
  const shape=(x0,x1,y0,y1,f,margin=1.7)=>{
    const a=max(0,floor((x0+W)/u)-3),b=min(w-1,Math.ceil((x1+W)/u)+3),c=max(0,floor((y0-Y0)/u)-3),e=min(h-1,Math.ceil((y1-Y0)/u)+3);
    for(let j=c;j<=e;j++)for(let i=a;i<=b;i++){
      const x=(i+.5)*u-W,y=(j+.5)*u+Y0,d=f(x,y);if(!(d<margin*u))continue;
      let on=false,g=0;
      if(d<0){g=G;on=T>=1||(N?abs(fr(C/(N*u))-.5)*2<T:T>BAY[(j&7)*8+(i&7)])}
      const k=o+(j*w+i)*4;out[k]=on?255:0;out[k+1]=g?255:0;out[k+3]=255;
    }
  };
  /* one mass of leaves: scalloped, its leaves in curved rows, black underneath */
  const clump=(cx,cy,sx,sy,id)=>shape(cx-sx*1.15,cx+sx*1.15,cy-sy,cy+sy*1.15,(x,y)=>{
    const X=(x-cx)/sx;let Y=(y-cy)/sy;if(Y<0)Y*=1.7;
    const a=Math.atan2(Y,X),l=sqrt(X*X+Y*Y),scal=abs(sin(a*4.5+id)),R=.84+.12*scal+.1*noise(a*5+id,id),d=(l-R)*min(sx,sy),L=-.5*X+.86*Y;
    if(d>-1.4*u&&L>-.05)say(1);else say(cl(.2+.62*L+.35*(noise(x*2.6+id,y*2.6)-.5),0,.8),(l+.1*scal)*sy*1.15,3.4);
    return d});
  /* a limb or trunk through points [x,y,half width], bark running with it */
  const limb=(pts)=>{for(let i=pts.length-2;i>=0;i--){const[a,b,p]=pts[i],[c,d,q]=pts[i+1],vx=c-a,vy=d-b,L=vx*vx+vy*vy,l=sqrt(L),m=max(p,q);
    shape(min(a,c)-m,max(a,c)+m,min(b,d)-m,max(b,d)+m,(x,y)=>{
      const t=cl(((x-a)*vx+(y-b)*vy)/L),r=max(p+(q-p)*t,.8*u),ex=x-a-vx*t,ey=y-b-vy*t,s=((ex*vy-ey*vx)/l)/r;
      if(s<-.35||r<1.8*u)say(1);else say(s<.35?.45:.1,(s*r)+.05*sin(y*4)+.04*noise(x*4,y*3),3);
      return sqrt(ex*ex+ey*ey)-r},1.5)}};
  const cypress=(bx,by,H,w0)=>shape(bx-w0*1.3,bx+w0*1.3,by,by+H,(x,y)=>{
    const t=(y-by)/H;if(t<0||t>1)return 9;
    const X=x-bx-.02*H*t*t*sin(bx*3),r=max(w0*Math.pow(max(0,sin(Math.PI*Math.pow(t,.6))),.8)*(.78+.42*noise(y*2.6+bx*9,X<0?1:8)),t<.07?w0*.15:0),s=X/(r+1e-6);
    if(s<-.72)say(1);else say(s<-.1?.62:s<.35?.3:.04,X-y*.13+.22*noise(X*2.5+bx,y*.9),3.2);
    return abs(X)-r});
  /* an umbrella pine: a leaning stem that forks, and a flat crown of many small masses */
  const pine=(x,y,H,lean,id)=>{
    const kx=x+lean*.55,ky=y+H*.56,cx=x+lean,cy=y+H*.86;
    const M=[[-.24,.03],[.02,.08],[.23,.04],[-.13,.055],[.13,.06],[-.31,-.015],[.31,-.02],[-.17,-.03],[.17,-.035],[0,-.005]];
    for(const[a,b]of M.slice(0,3))clump(cx+a*H,cy+b*H,.13*H,.075*H,id+a*30);
    limb([[kx,ky,.017*H],[cx-.12*H,cy-.12*H,.012*H],[cx-.24*H,cy-.02*H,.006*H]]);
    limb([[kx,ky,.017*H],[cx+.11*H,cy-.14*H,.012*H],[cx+.25*H,cy-.03*H,.006*H]]);
    limb([[x,y,.034*H],[x+lean*.2,y+H*.25,.024*H],[kx,ky,.02*H],[cx,cy,.011*H]]);
    for(const[a,b]of M.slice(3))clump(cx+a*H,cy+b*H,.125*H,.066*H,id+a*30);
  };
  const globe=(cx,cy,r)=>shape(cx-r,cx+r,cy-r,cy+r,(x,y)=>{
    const X=(x-cx)/r,Y=(y-cy)/r,l=sqrt(X*X+Y*Y),g=-.6*X+.8*Y;
    /* a skin, one long glint, and the light that comes through on the far side */
    if((l-1)*r>-(g>-.2?1.2:.75)*u||(r>3.5*u&&l>.62&&l<.62+1.5*u/r&&g>.5))say(1);
    else if(r>4*u&&g<-.3&&l>.55)say(.5*(l-.3),l*r,2.6);else say(0);
    return(l-1)*r});
  /* a bubble tree: it draws up water and holds it in globes until they burst */
  const bubbles=(x,y,H,id)=>{
    const A=[-1.35,-.9,-.42,.05,.5,.95,1.35];
    limb([[x-.09*H,y-.02*H,.02*H],[x,y+.12*H,.03*H],[x+.02*H,y+.42*H,.02*H]]);limb([[x+.1*H,y-.02*H,.018*H],[x,y+.13*H,.026*H]]);
    A.forEach(a=>limb([[x+.02*H,y+.42*H,.015*H],[x+sin(a)*.17*H,y+(.5+.14*cos(a))*H,.01*H],[x+sin(a)*.34*H,y+(.55+.3*cos(a))*H,.006*H]]));
    A.forEach((a,i)=>globe(x+sin(a)*.4*H,y+(.57+.35*cos(a)+.03*sin(i*4+id))*H,H*(.082+.03*sin(i*2.3+id))));
    [[-.16,.7,.075],[.14,.68,.085],[0,.79,.06]].forEach(b=>globe(x+b[0]*H,y+b[1]*H,b[2]*H))};
  /* a buttress of rock: a broken top, a lit face, a bright edge, a face in shade */
  const crag=(cx,hw,H,id)=>shape(cx-hw*1.3,cx+hw*1.3,Y0,H+.6,(x,y)=>{
    const lean=(H-y)*.06,top=H-.55*abs(x-cx+.3*hw)/hw+.7*(noise(x*2.1+id,id)-.5)+.35*(noise(x*6+id,2)-.5),r=hw+lean+.3*(noise(y*1.3+id,x<cx?3:9)-.5);
    const edge=cx+(.02+.25*(noise(y*.9+id,5)-.5))*hw,d=max(abs(x-cx)-r,y-top),crack=noise(x*1.1+y*.5+id,y*1.5-x*.4),n=noise(x*3+id,y*3);
    if(y-top>-1.5*u||abs(x-edge)<.8*u)say(1);
    else if(x<edge){if(abs(crack-.5)<.035)say(0);else say(cl(.62+.25*(n-.5)-.35*ss(1.6,0,y),0,.8),y*.85+x*.5+.25*n,3.2)}
    else if(abs(crack-.5)<.02)say(1);
    else say(cl(.2+.25*(n-.5)-.12*ss(1.6,0,y)),x+.12*n-y*.06,3.2);
    return d},2);
  /* where rock meets water */
const foam=(half)=>{
    /* cut the plate's foot to the water: ragged, and drawn in at both ends */
    for(let i=0;i<w;i++){const x=(i+.5)*u-W,e=1-Math.pow(min(1,abs(x)/half),6),y=.02+.16*noise(x*1.3,3)+.08*noise(x*5,6)+(1-e)*1.1;
      for(let j=0;j<h&&j*u+Y0<y;j++)out[o+(j*w+i)*4+3]=out[o+(j*w+i)*4]=0}
    for(let n=0;n<3;n++)shape(-half,half,Y0,.7,(x,y)=>{const c=.12-.17*n+.12*noise(x*1.3,3)+.07*sin(x*1.9+n*2);say(1);
      return abs(x)>half*(.97-.06*n)||noise(x*(.8+.3*n),11+n*5)<.3+.12*n?9:abs(y-c)-(n?.6:.9)*u},n?.6:1.6)};

  const ISLES=[
  ()=>{ /* water */
    bubbles(8.3,3.2,5.6,5);bubbles(-7.6,1.3,7,1);
    crag(9.4,1.6,2.6,31);crag(7.6,1.5,4.3,12);crag(-2.6,1.7,3.7,3);crag(-.6,1.5,5.4,7);crag(4.6,1.9,6.1,4);
    bubbles(2.9,5.6,8.6,2);
    /* two streams down the face, and the mist where they land */
    for(const[c,q,H]of[[1.7,1.15,5.9],[6.35,.5,4.9]])shape(c-q,c+q,Y0,H,(x,y)=>{
      const s=(x-c-.08*sin(y*1.6))/(q*(1+.25*ss(2,0,y)));say(cl(.3+.65*noise(x*7+c,y*.5)-.25*s*s,0,.85),x-.05*sin(y*1.3),3);return max((abs(s)-1)*q,y-H+.25*s*s)},2.4);
    crag(3.6,.7,3.1,21);crag(-4.6,1.5,2.1,15);crag(-9.2,1.7,1,17);crag(-7,1.7,1.7,9);
    for(const[c,q]of[[1.7,1.9],[6.35,1]])shape(c-q,c+q,0,1.3,(x,y)=>{const l=sqrt(((x-c)/q)**2+(y/1.25)**2);say(.85*(1-l)+.15,0,0);return l-1+.3*noise(x*4,y*4)},0);
  },
  ()=>{ /* layers */
    /* the great tree. Far leaves first, then its limbs, then the near leaves */
    const top=(L,k)=>L.forEach((c,i)=>clump(...c,i*3+k));
    top([[-6.6,16.4,1.9,1.1],[6.9,16.2,1.9,1.1],[-4.4,18.6,2.1,1.25],[4.7,18.7,2.1,1.25],[-1.8,20.3,2.2,1.3],[2,20.5,2.2,1.3],[.1,21.4,1.9,1.1],[-2.6,17.2,2,1.1],[2.9,17,2,1.1],[.2,18.6,2.3,1.2]],1);
    limb([[.05,9.6,.6],[-1.7,12.2,.42],[-4.6,14.3,.26],[-8,15.2,.08]]);limb([[.1,9.8,.6],[2.1,12.6,.4],[5,14.2,.24],[8.2,14.9,.08]]);
    limb([[0,10,.55],[-1,13.4,.34],[-3.2,16.4,.18],[-4.6,18.4,.07]]);limb([[.1,10,.5],[1.2,13.6,.32],[3.2,16.2,.17],[4.8,18.2,.07]]);
    limb([[.05,10,.5],[.2,14.4,.3],[-.3,17.4,.16],[.1,20.4,.06]]);limb([[-3,13.2,.2],[-5.6,12.6,.13],[-7.4,12.9,.06]]);limb([[3.6,13.5,.18],[6,12.6,.12],[7.6,12.7,.06]]);
    limb([[-3,4.6,.14],[-1.5,5.2,.4],[-.4,7,.62]]);limb([[3.1,4.6,.14],[1.7,5.2,.38],[.6,7,.58]]);limb([[-1.4,4.5,.2],[-.5,5.6,.5],[0,7.4,.7]]);limb([[.05,4.6,1.05],[.02,6.6,.86],[.06,10.2,.66]]);
    top([[-8.9,15.2,1.7,.95],[9,15,1.7,.95],[-7.2,13.4,1.35,.75],[7.5,13.2,1.35,.75],[-6.2,15.1,1.6,.9],[6.4,15,1.6,.9],[-8,16.4,1.3,.75],[8.1,16.2,1.3,.75],[-3.6,15.6,1.5,.85],[3.9,15.4,1.5,.85],[-1.2,16.1,1.5,.8],[1.5,16,1.4,.8],[-5.4,17.1,1.4,.8],[5.6,17.2,1.4,.8],[-.6,19.4,1.6,.9],[2.8,19.1,1.4,.8],[-3.1,19,1.4,.8]],40);
    /* four cut drums of ground, each with its own mark */
    for(let i=3;i>=0;i--){const R=11.4-2.45*i,top=1.25*(i+1)-.1,cx=.25*sin(i*2);
      shape(cx-R-.3,cx+R+.3,i?1.25*i-.5:Y0,top+.3,(x,y)=>{
        const q=(x-cx)/R,lip=top+.09*sin(x*1.7+i*2)-.22*q*q,d=lip-y,A=Math.asin(cl(q,-1,1))*R*.7,lit=cl(.62-.62*q-.25*q*q);
        if(d<1.5*u)say(1);else if(d<.2)say(0);else if(d<.2+1.2*u)say(q<.55?1:0);
        else if(i===0)say(lit*.95,A+y*.35,3.3);else if(i===1)say(lit*.75,0,0);else if(i===2)say(lit,y+.1*sin(A*2.2),3.3);else say(lit*.9,A-y*.8,3.3);
        return max(abs(x-cx)-R-.18*noise(y*3,i+(x<0?0:9)),y-lip)});
      if(i<3)for(let n=0;n<3+i%2;n++){const s=n%2?1:-1,x=cx+s*(R-1-.75*floor(n/2)-.4*hash(n,i));
        if(n<2&&i<2)cypress(x-s*.5,top-.2,(i?2.3:3.2)+hash(n,i+4)*.8,.36);clump(x,top+.12,.62,.42,n*3+i)}
    }
  },
  ()=>{ /* fruit */
    const fruit=(x,y,q=.2)=>shape(x-q,x+q,y-q*1.3,y+q*1.3,(X,Y)=>{say(1,0,3,1);return sqrt((X-x)**2+((Y-y)*.8)**2)-q},1.3);
    pine(-7.6,1.3,6.4,-.7,9);pine(8.2,1.1,5.6,.6,3);
    pine(3.9,2,8.6,.9,5);pine(-2.4,2.1,11.6,-1.1,1);
    /* gold hangs in among the lowest leaves, in twos and threes */
    for(const[x,y,H,L]of[[-2.4,2.1,11.6,-1.1],[3.9,2,8.6,.9],[-7.6,1.3,6.4,-.7],[8.2,1.1,5.6,.6]])for(let i=0;i<9;i++){
      const a=(i/8-.5)*.68+.03*sin(i*5+x);fruit(x+L+a*H,y+H*(.8+.012*sin(i*3.7+x)+.06*abs(a)),(i%3?.17:.21)*(.6+H/22))}
    /* the planted hill: rows that meet far behind it */
    shape(-11.6,11.6,Y0,3,(x,y)=>{const top=2.5*Math.pow(hump(x,0,11.6),.75)+.12*sin(x*2.3),d=top-y,g=x/(4.6-y);
      if(d<1.5*u)say(1);else if(d<.16)say(0);else{const n=noise(x*2,y*4);say(cl((x>3?.22:.6)+.4*(n-.5),.05,.8),g*3.1,3.6)}
      return max(y-top,abs(x)-11.5)},2);
    [[-10.2,.7],[10,.7],[-4.9,2.1],[6.1,1.9],[.9,2.6]].forEach((c,i)=>clump(c[0],c[1],.8,.5,i*2));
  },
  ()=>{ /* night */
    crag(-6.6,1.7,8.6,3);crag(7.2,1.8,9.3,8);crag(-8.6,1.6,6.6,5);crag(9.2,1.5,6.5,2);
    cypress(-2.7,1,8.6,.85);cypress(3,1,8,.85);cypress(1.8,1,10,.95);cypress(-1.5,1,10.8,.95);cypress(.2,1,12.6,1.05);
    cypress(-3.6,.8,5.8,.7);cypress(3.9,.8,5.4,.7);cypress(-.7,.8,7,.8);cypress(1.1,.8,6.2,.75);
    crag(-5.3,1.2,6,12);crag(5.7,1.25,6.7,14);crag(-10,1.3,3.7,6);crag(10.3,1.2,3.9,9);crag(-7.3,1.3,4.2,16);crag(7.7,1.4,4.6,18);
    /* two narrow doors in the rock, lit from inside */
    for(const[x,y]of[[-5.7,2.3],[7.4,2.5]])shape(x-.3,x+.3,y-.5,y+.8,(X,Y)=>{say(1,0,3,1);return Y<y+.3?max(abs(X-x)-.15,y-.5-Y):sqrt((X-x)**2+(Y-y-.3)**2)-.15},2.6);
    /* the low landing between them */
    shape(-5,5,Y0,1.3,(x,y)=>{const top=.95+.12*sin(x*3)-.03*x*x;if(top-y<1.5*u)say(1);else say(x<1?.4:.15,y+.2*x+.1*noise(x*2,y*4),3.2);return max(y-top,abs(x)-5)});
  },
  ()=>{ /* the Fixed Land */
    cypress(-7.8,1.1,6.6,.72);cypress(-6.4,1,5,.6);pine(-8.9,1.3,7,-.2,8);
    pine(6.6,1.2,8,.7,2);cypress(8.5,1.2,6.2,.7);cypress(9.6,1.2,4.6,.58);pine(9.9,1.2,4.6,.1,6);
    for(const[x,q,H]of[[-10.6,1.4,1.9],[10.6,1.4,2],[-8.6,1.6,1.7],[8.6,1.6,1.8],[-6.4,1.5,1.3],[6.4,1.5,1.4],[-4,1.6,.8],[4,1.6,.9],[-1.3,1.8,.5],[1.5,1.7,.55]])crag(x,q,H,x*3);
    [[-7.2,1.6],[-9.9,2],[7.6,1.8],[9.6,2],[5.2,1.4],[-5.2,1.1]].forEach((c,i)=>clump(c[0],c[1],.75,.48,i*3));
  }];
  ISLES.forEach((f,k)=>{o=k*w*h*4;f();foam(11.7)});
  return{w,h,out,Y0,u};
}
onmessage=e=>{const P=engrave(e.data);postMessage(P,[P.out.buffer])}; /* sea.js runs this file as a worker */
})();

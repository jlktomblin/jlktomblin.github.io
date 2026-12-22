/* ink.js: the angel's printing press, shared by every scene.
   Paint tone in greys, get back 1-bit Bayer ink on paper, plus one gold ink.
     const P=Site.ink(2);            // 2 CSS px per art dot, the same grain as the hero
     P.size(w,h);                    // CSS px; true when the size changed (rebuild static tone then)
     P.g                             // 2D context in ART pixels (P.W x P.H); #000 paper, #fff ink, #ff0 gold
     P.print();                      // dither P.g
     P.print(tone,gold);             // or a Float32Array of 0..1 tone, with an optional Uint8Array gold mask
     P.blit(ctx,x,y);                // stamp it, crisp, on a canvas already scaled to CSS px
   Printing costs one readback, so cache static plates and only print what moved. */
(function(){
'use strict';
const Site=window.Site;if(!Site)return;
const THR=new Float32Array(64),CUT=new Uint8Array(64); // CUT: the same threshold in whole 0..255 steps
for(let y=0;y<8;y++)for(let x=0;x<8;x++){let v=0;for(let b=0;b<3;b++){const X=x>>b&1,Y=y>>b&1;v+=((X^Y)*2+Y)<<(2*(2-b))}THR[y*8+x]=(v+.5)/64;CUT[y*8+x]=THR[y*8+x]*255}
const pack=hex=>{const n=parseInt(hex.trim().slice(1),16);return((255<<24)|((n&255)<<16)|(n>>8&255)<<8|(n>>16&255))>>>0};
Site.ink=function(px=2,el){ // el: the section whose colour variables set paper and ink (default: body)
  const G=document.createElement('canvas'),O=document.createElement('canvas');
  const g=G.getContext('2d',{willReadFrequently:true}),o=O.getContext('2d');
  let img=null,buf=null;
  const P={px,g,canvas:O,W:0,H:0,
    size(w,h){
      const W=Math.max(1,Math.ceil(w/px)),H=Math.max(1,Math.ceil(h/px));
      if(W===P.W&&H===P.H)return false;
      P.W=G.width=O.width=W;P.H=G.height=O.height=H;
      img=o.createImageData(W,H);buf=new Uint32Array(img.data.buffer);return true;
    },
    /* clear=true leaves paper transparent, so a plate can sit over other drawing */
    print(tone,gold,clear){
      const W=P.W,H=P.H,k=Site.colors(el),pap=clear?0:pack(k.bg),ink=pack(k.fg),au=pack(k.gold);
      if(tone){for(let y=0,n=0;y<H;y++){const r=(y&7)<<3;for(let x=0;x<W;x++,n++)buf[n]=tone[n]>THR[r|(x&7)]?(gold&&gold[n]?au:ink):pap}}
      else{const d=new Uint32Array(g.getImageData(0,0,W,H).data.buffer); // one word per pixel: red low, blue third
        for(let y=0,n=0;y<H;y++){const r=(y&7)<<3;for(let x=0;x<W;x++,n++){const p=d[n],v=p&255;buf[n]=v>CUT[r|(x&7)]?((p>>>16&255)<v*.6?au:ink):pap}}}
      o.putImageData(img,0,0);return P;
    },
    blit(ctx,x=0,y=0){const s=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;ctx.drawImage(O,x,y,P.W*px,P.H*px);ctx.imageSmoothingEnabled=s}
  };
  return P;
};
})();

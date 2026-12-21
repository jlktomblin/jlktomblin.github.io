/* plates: my photos as saturated pixel art. tools/make_plates.mjs grades and dithers each into a small PNG
   (one PNG pixel = one art pixel); this draws it crisply, one art pixel to a whole number of device pixels.
   <figure class="plate-photo" data-src data-src-narrow (phones) data-src-short (low laptop screens)
   data-anchor / data-anchor-x (0..1, which part survives a vertical / horizontal crop)
   data-fit="name:WxH ..." (wider screens: assets/plates/g-name-WxH.png sizes; art stays 2 CSS px) data-caption data-coord data-alt> */
(function(){
'use strict';
if(typeof Site==='undefined')return;
const narrow=matchMedia('(max-width:760px)'),short=matchMedia('(max-height:830px)');
/* the long lists in #ground fold away on phones only; open everywhere else (and without JS) */
const more=[...document.querySelectorAll('#ground details.gt-more')];
const fold=()=>more.forEach(d=>d.open=!narrow.matches);
fold();narrow.addEventListener('change',fold);
addEventListener('beforeprint',()=>more.forEach(d=>d.open=true));addEventListener('afterprint',fold);
const figs=[...document.querySelectorAll('figure.plate-photo')];
if(!figs.length)return;

const LEVELS=[12,8,5,3,2,1],STEP=70;   /* reveal: coarse -> fine, ~420 ms */

const states=new Map();
const io=new IntersectionObserver(es=>es.forEach(e=>{
  if(e.isIntersecting){io.unobserve(e.target);load(states.get(e.target))}}),{rootMargin:'100% 0px'});

const dprNow=()=>Math.min(window.devicePixelRatio||1,3);
const fixedScale=()=>Math.ceil(2*dprNow()-.002);   /* device px per art px for data-fit plates */
/* data-fit: the smallest plate that covers the cell at that scale, else the one that comes closest */
function fit(fig){
  const c=fig.querySelector('canvas'),r=c&&c.getBoundingClientRect();
  if(!r||r.width<2||r.height<2)return '';
  const k=dprNow()/fixedScale(),w=r.width*k-1,h=r.height*k-1;
  const all=fig.dataset.fit.split(' ').map(t=>{const[n,size]=t.split(':'),[a,b]=size.split('x');
    return{src:'assets/plates/g-'+n+'-'+size+'.png',area:a*b,cover:Math.min(a/w,b/h)}});
  all.sort((p,q)=>(q.cover>=1)-(p.cover>=1)||(p.cover>=1?p.area-q.area:q.cover-p.cover));
  return all[0].src}
const srcOf=fig=>{const d=fig.dataset;
  return (narrow.matches&&d.srcNarrow)||(short.matches&&d.srcShort)||(d.fit&&fit(fig))||d.src};
figs.forEach(init);

function init(fig){
  const src=srcOf(fig);
  if(!src){fig.hidden=true;return}
  const alt=fig.dataset.alt||fig.dataset.caption||'';
  fig.textContent='';                       /* drop <noscript> fallback now that JS runs */
  const frame=document.createElement('div');frame.className='plate-frame';
  const well=document.createElement('div');well.className='plate-well';
  const cv=document.createElement('canvas');cv.setAttribute('role','img');cv.setAttribute('aria-label',alt);
  well.appendChild(cv);frame.appendChild(well);
  ['tl','tr','bl','br'].forEach(k=>{const i=document.createElement('i');i.className='tk '+k;i.setAttribute('aria-hidden','true');frame.appendChild(i)});
  fig.appendChild(frame);
  if(fig.dataset.caption||fig.dataset.coord){
    const cap=document.createElement('figcaption');cap.className='plate-cap mono';
    if(fig.dataset.caption){const a=document.createElement('span');a.className='plate-title';a.textContent=fig.dataset.caption;cap.appendChild(a)}
    if(fig.dataset.coord){const b=document.createElement('span');b.className='plate-coord';b.textContent=fig.dataset.coord;cap.appendChild(b)}
    fig.appendChild(cap)}
  const st={fig,frame,cv,img:null,key:'',art:null,gw:0,gh:0,scale:1,dw:0,dh:0,timer:0,src,loading:false,shown:false};
  states.set(fig,st);
  frame.tabIndex=0;frame.setAttribute('aria-label','Develop plate: '+alt);
  frame.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')develop(st)});
  frame.addEventListener('click',()=>develop(st));
  frame.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();develop(st)}});
  io.observe(fig);
  /* row height follows the text beside it (late fonts, resize), so watch the cell itself */
  if(fig.dataset.fit&&window.ResizeObserver)new ResizeObserver(()=>{if(st.art)render(st,false)}).observe(well);
}

function load(st){
  if(!st||st.loading||st.img)return;st.loading=true;
  st.src=srcOf(st.fig);
  const img=new Image();img.decoding='async';
  img.onload=()=>{if(img.getAttribute('src')!==st.src)return;st.img=img;render(st,true)};
  img.onerror=()=>{st.fig.hidden=true;states.delete(st.fig)};
  img.src=st.src;
}

/* ---------- drawing ---------- */
function blit(st,f){                        /* f = coarse factor, 1 = full art */
  const cx=st.cv.getContext('2d');cx.imageSmoothingEnabled=false;
  const gw=st.gw,gh=st.gh,s=st.scale;
  if(f<=1){cx.drawImage(st.art,0,0,gw*s,gh*s);return}
  const sw=Math.max(1,Math.ceil(gw/f)),sh=Math.max(1,Math.ceil(gh/f));
  if(!st.tmp)st.tmp=document.createElement('canvas');
  st.tmp.width=sw;st.tmp.height=sh;
  const tx=st.tmp.getContext('2d');tx.imageSmoothingEnabled=true;tx.imageSmoothingQuality='medium';
  tx.drawImage(st.art,0,0,gw,gh,0,0,sw,sh);
  cx.drawImage(st.tmp,0,0,sw,sh,0,0,sw*f*s,sh*f*s)}

function reveal(st){
  clearTimeout(st.timer);
  if(!Site.motion){blit(st,1);return}
  let i=0;(function tick(){blit(st,LEVELS[i]);if(++i<LEVELS.length)st.timer=setTimeout(tick,STEP)})()}

function render(st,force){
  const f=st.fig;if(f.hidden||!st.img)return;
  const r=st.cv.getBoundingClientRect();if(r.width<2||r.height<2)return;
  if(f.dataset.fit&&srcOf(f)!==st.src){          /* the cell changed enough to need another plate */
    clearTimeout(st.timer);st.img=null;st.art=null;st.key='';st.loading=false;load(st);return}
  const dpr=dprNow();
  const dw=Math.round(r.width*dpr),dh=Math.round(r.height*dpr);
  const key=dw+'x'+dh;
  if(!force&&key===st.key&&st.art)return;
  clearTimeout(st.timer);
  const iw=st.img.naturalWidth,ih=st.img.naturalHeight;
  /* smallest whole-number scale that fills the frame (.002 forgives layout rounding), then crop */
  let scale=Math.max(1,Math.ceil(Math.max(dw/iw,dh/ih)-.002));
  if(f.dataset.fit&&!narrow.matches)scale=Math.max(scale,fixedScale());
  const gw=Math.min(iw,Math.ceil(dw/scale)),gh=Math.min(ih,Math.ceil(dh/scale));
  const ay=f.dataset.anchor===undefined?.5:+f.dataset.anchor;
  const fx=f.dataset.anchorX===undefined?.5:+f.dataset.anchorX;
  const art=document.createElement('canvas');art.width=gw;art.height=gh;
  const ax=art.getContext('2d');ax.imageSmoothingEnabled=false;
  ax.drawImage(st.img,Math.floor((iw-gw)*fx),Math.floor((ih-gh)*ay),gw,gh,0,0,gw,gh);
  st.art=art;st.gw=gw;st.gh=gh;st.scale=scale;st.dw=dw;st.dh=dh;st.key=key;
  st.cv.width=dw;st.cv.height=dh;
  f.classList.add('is-ready');
  if(!st.shown){st.shown=true;reveal(st)}else blit(st,1)}

function develop(st){if(st.art&&Site.motion)reveal(st)}

function redrawAll(){states.forEach(st=>render(st,false))}
Site.onResize(redrawAll);
[narrow,short].forEach(q=>q.addEventListener('change',()=>requestAnimationFrame(()=>states.forEach(st=>{
  const src=srcOf(st.fig);if(src===st.src)return;
  const was=st.img||st.loading;st.src=src;st.img=null;st.loading=false;st.art=null;st.key='';if(was)load(st)}))));
Site.on('view',v=>{if(v==='codex')requestAnimationFrame(redrawAll)});
})();

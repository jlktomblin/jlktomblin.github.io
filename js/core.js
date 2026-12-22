/* core.js: shared runtime for every scene.
   One rAF dispatcher; scene scripts load lazily (bottom). A scene only animates while it is on screen, motion is on,
   the codex view is showing and the tab is visible. Nothing here ever scrolls the
   page except an explicit view switch. */
(function(){
'use strict';
const root=document.documentElement;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const listeners={};
const Site={
  reduce,
  motion:!reduce,
  on(evt,fn){(listeners[evt]||(listeners[evt]=[])).push(fn)},
  emit(evt,arg){(listeners[evt]||[]).forEach(f=>{try{f(arg)}catch(e){console.error(e)}})},
  get view(){return root.dataset.view==='ledger'?'ledger':'codex'},
};
window.Site=Site;

/* ---------- colours ---------- */
let colorCache=new Map(); // per element: a demo section reads its own colour variables
Site.colors=function(el){
  const key=el||document.body;
  if(colorCache.has(key))return colorCache.get(key);
  const cs=getComputedStyle(key),g=k=>cs.getPropertyValue(k).trim();
  const out={bg:g('--bg'),fg:g('--fg'),mute:g('--mute'),line:g('--line'),line2:g('--line2'),gold:g('--gold'),cy:g('--cy'),red:g('--red')};
  colorCache.set(key,out);
  return out;
};
/* rgba() from a hex colour with alpha */
Site.alpha=function(hex,a){
  if(hex.startsWith('rgb'))return hex.replace(/rgba?\(([^)]+)\)/,(m,v)=>{const p=v.split(',').slice(0,3);return`rgba(${p.join(',')},${a})`});
  let h=hex.replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');
  const n=parseInt(h,16);return`rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;
};

/* ---------- seeded random ---------- */
Site.rng=function(seed){let s=(seed>>>0)||1;return()=>(s=Math.imul(s^(s>>>15),2246822507)^Math.imul(s^(s>>>13),3266489909),(s>>>0)/4294967296)};
/* smooth value noise in 2D, seeded */
Site.noise2=function(seed){
  const r=Site.rng(seed),P=new Float32Array(512);for(let i=0;i<512;i++)P[i]=r();
  const h=(x,y)=>P[((x*73856093)^(y*19349663))&511];
  const sm=t=>t*t*(3-2*t);
  return(x,y)=>{const X=Math.floor(x),Y=Math.floor(y),u=sm(x-X),v=sm(y-Y);
    return (h(X,Y)*(1-u)+h(X+1,Y)*u)*(1-v)+(h(X,Y+1)*(1-u)+h(X+1,Y+1)*u)*v};
};
Site.clamp=(v,a,b)=>v<a?a:v>b?b:v;
Site.smooth=(a,b,v)=>{const t=Site.clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};

/* ---------- canvas sizing ---------- */
Site.fitCanvas=function(cv,maxDpr=1.5){
  const r=cv.getBoundingClientRect(),dpr=Math.min(maxDpr,window.devicePixelRatio||1);
  const w=Math.max(1,Math.round(r.width)),h=Math.max(1,Math.round(r.height));
  const W=Math.round(w*dpr),H=Math.round(h*dpr);
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
  const ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
  return{ctx,w,h,dpr};
};
let rzT;const rzFns=[];
Site.onResize=fn=>rzFns.push(fn);
let lastW=innerWidth,lastH=innerHeight;
addEventListener('resize',()=>{clearTimeout(rzT);rzT=setTimeout(()=>{
  // ignore mobile URL-bar height jitter: only width changes or big height changes
  if(innerWidth===lastW&&Math.abs(innerHeight-lastH)<120)return;
  lastW=innerWidth;lastH=innerHeight;colorCache.clear();rzFns.forEach(f=>{try{f()}catch(e){console.error(e)}});},140)});

/* ---------- visibility + the one animation loop ---------- */
const loops=[];
const io=new IntersectionObserver(es=>es.forEach(e=>{loops.forEach(l=>{if(l.el===e.target&&!l.dead)l.vis=e.isIntersecting});if(e.isIntersecting)kick()}),{rootMargin:'40px 0px'});
/* Site.loop(el, fn(time, dt), fps): fn runs only while el is near the viewport.
   Returns handle {active()} */
Site.loop=function(el,fn,fps=30){
  const l={el,fn,step:1000/fps,last:0,vis:false,dead:false};loops.push(l);io.observe(el);kick();
  return{get running(){return l.vis&&Site.motion&&Site.view==='codex'&&!document.hidden},
    stop(){l.dead=true;l.vis=false;const i=loops.indexOf(l);if(i>=0)loops.splice(i,1)}};
};
let raf=0;
function frame(t){
  raf=0;let any=false;
  if(!document.hidden&&Site.motion&&Site.view==='codex'){
    for(const l of loops){if(!l.vis)continue;any=true;
      if(t-l.last>=l.step-1){const dt=Math.min(.1,l.last?(t-l.last)/1000:0);l.last=t;try{l.fn(t/1000,dt)}catch(e){console.error(e);l.vis=false}}}
  }
  if(any)raf=requestAnimationFrame(frame);
}
function kick(){if(!raf)raf=requestAnimationFrame(frame)}
document.addEventListener('visibilitychange',kick);

/* ---------- motion toggle (WCAG pause/stop/hide) ---------- */
const mBtn=document.querySelector('.btn-motion');
function setMotion(on){
  Site.motion=on;root.classList.toggle('still',!on);
  if(mBtn){mBtn.setAttribute('aria-pressed',on);mBtn.textContent=on?'Motion':'Still'}
  Site.emit('motion',on);kick();
}
mBtn?.addEventListener('click',()=>setMotion(!Site.motion));
setMotion(Site.motion);

/* ---------- phones: the section menu closes on a choice, a tap outside or Escape ---------- */
const jumpEl=document.querySelector('.jump');
if(jumpEl){
  document.addEventListener('click',e=>{if(jumpEl.open&&(!jumpEl.contains(e.target)||e.target.closest('a')))jumpEl.open=false});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&jumpEl.open){jumpEl.open=false;jumpEl.querySelector('summary').focus()}});
}

/* ---------- view: codex / ledger via hash ---------- */
let codexScroll=0;
function applyView(){
  const want=location.hash==='#ledger'?'ledger':'codex',prev=Site.view;
  if(want==='ledger'&&prev!=='ledger')codexScroll=scrollY;
  root.dataset.view=want;colorCache.clear(); // the resume view has its own colours
  document.querySelectorAll('[data-view-link]').forEach(a=>{if(a.dataset.viewLink===want)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  if(want==='ledger'&&prev!=='ledger'){window.scrollTo({top:0,behavior:'instant'});document.getElementById('ledger')?.focus({preventScroll:true})}
  if(want==='codex'&&prev==='ledger'){
    const id=location.hash.slice(1),t=id&&document.getElementById(id);
    if(t&&id!=='signal'&&id!=='codex')requestAnimationFrame(()=>t.scrollIntoView({behavior:'instant'}));
    else window.scrollTo({top:id==='signal'?0:codexScroll,behavior:'instant'});
    rzFns.forEach(f=>f());
  }
  Site.emit('view',want);kick();
}
addEventListener('hashchange',applyView);
applyView();

/* ---------- print ---------- */
document.querySelectorAll('[data-print]').forEach(b=>b.addEventListener('click',()=>window.print()));

/* ---------- toast ---------- */
const toastEl=document.getElementById('toast');let toastT;
/* long enough to read twice, unless told otherwise */
Site.toast=function(msg,ms=Math.max(4500,msg.length*110)){if(!toastEl)return;toastEl.textContent=msg;toastEl.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>toastEl.classList.remove('on'),ms)};

/* ---------- reveal on scroll ---------- */
const rio=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');rio.unobserve(e.target)}}),{rootMargin:'0px 0px -24% 0px'});
document.querySelectorAll('.reveal').forEach(el=>rio.observe(el));

/* ---------- dock + chapter tracking ---------- */
const dock=document.getElementById('dock'),hero=document.getElementById('signal');
const chapters=[...document.querySelectorAll('.dock-chapters a')];
const secs=chapters.map(a=>document.getElementById(a.dataset.ch)).filter(Boolean);
let ticking=false;
/* off screen means out of the tab order too */
function showDock(on){if(dock){dock.classList.toggle('show',on);dock.inert=!on}}
function onScroll(){
  ticking=false;
  const past=Site.view==='ledger'||scrollY>(hero?hero.offsetHeight*.55:300);
  showDock(past);
  if(Site.view==='ledger')return;
  const mid=scrollY+innerHeight*.4;let cur=secs[0];
  for(const s of secs){if(s.offsetTop<=mid)cur=s}
  chapters.forEach(a=>a.classList.toggle('on',cur&&a.dataset.ch===cur.id));
}
addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(onScroll)}},{passive:true});
Site.on('view',onScroll);onScroll();

/* ---------- copy plain-text bio / email ---------- */
const BIO='Jonathan Tomblin. Third-year Environmental Management co-op student at the University of Guelph, graduating in 2028. Three agronomy co-op terms at Upside Robotics (2025/2026): about 40 fields, 200+ drone flights, thousands of soil and tissue samples, and a soil health trial designed and led. Python, SQL and GIS tools built to turn field data into decisions, with findings presented to executives. Next: Excess Soil Coordinator (Co-op) at Amrize (2027). Open to full-time roles from 2028. linkedin.com/in/jonathan-tomblin \u00b7 jlktomblin.github.io';
async function copyText(txt,ok){
  try{await navigator.clipboard.writeText(txt);Site.toast(ok)}
  catch(e){const t=document.createElement('textarea');t.value=txt;t.setAttribute('readonly','');t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();try{document.execCommand('copy');Site.toast(ok)}catch(_){Site.toast('Copy failed: '+txt)}t.remove()}
}
document.getElementById('copy-bio')?.addEventListener('click',()=>copyText(BIO,'Bio copied to clipboard.'));
document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',()=>copyText(b.dataset.copy,'Copied: '+b.dataset.copy)));

/* ---------- easter eggs: deitsch · ski · flags · ink ---------- */
let buf='';
addEventListener('keydown',e=>{
  const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable))return;
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key.length!==1)return;
  buf=(buf+e.key.toLowerCase()).slice(-12);
  if(buf.endsWith('deitsch'))deitsch();
  else if(buf.endsWith('ski'))ski();
  else if(buf.endsWith('flags'))flags();
  else if(buf.endsWith('ink'))toggleInk();
});
let deitschOn=false;
const DMAP=[['.whisper','Wie bischt? Wilkumm.'],['#descent-title','Vun owwe bis in es Blatt.']];
const DORIG=DMAP.map(([s])=>{const el=document.querySelector(s);return el?[el,el.innerHTML]:null}).filter(Boolean); // original markup, snapshotted once at load
function deitsch(){
  if(deitschOn)return;deitschOn=true;
  const old=DORIG;
  DMAP.forEach(([s,v])=>{const el=document.querySelector(s);if(el)el.textContent=v});
  Site.toast('Wilkumm. That\u2019s the only word on offer.');
  setTimeout(()=>{old.forEach(([el,v])=>el.innerHTML=v);deitschOn=false},10000);
}
function ski(){const s=document.querySelector('.skier');if(!s)return;showDock(true);s.classList.remove('go');void s.offsetWidth;s.classList.add('go');Site.toast('Through the glades.')}
const FLAGS=['Bhutan','Kiribati','Mozambique','Nepal','Eswatini','Sri Lanka','Belize','Dominica','Kyrgyzstan','Papua New Guinea','Brunei','Moldova'];
function flags(){const c=FLAGS[Math.floor(Math.random()*FLAGS.length)];Site.toast(`Most countries can be named here by flag or outline. Try asking about ${c} at the interview.`,11000)}

/* pen-nib ink trail, off by default (type "ink") */
const inkCv=document.getElementById('ink');let inkOn=false,inkPts=[],inkLoop=null;
function toggleInk(){
  inkOn=!inkOn;inkCv.style.display=inkOn?'block':'none';Site.toast(inkOn?'Ink trail on. Type "ink" again to stop.':'Ink trail off.');
  if(inkOn&&!inkLoop){inkLoop=Site.loop(inkCv,drawInk,60)}
  if(!inkOn&&inkLoop){inkLoop.stop();inkLoop=null;inkPts=[]}
}
addEventListener('pointermove',e=>{if(inkOn&&e.pointerType!=='touch'){inkPts.push({x:e.clientX,y:e.clientY,t:performance.now()});if(inkPts.length>80)inkPts.shift()}},{passive:true});
function drawInk(){
  if(!inkOn)return;const{ctx,w,h}=Site.fitCanvas(inkCv,1.5);ctx.clearRect(0,0,w,h);
  const now=performance.now();inkPts=inkPts.filter(p=>now-p.t<700);if(inkPts.length<2)return;
  const c=Site.colors();ctx.lineCap='round';
  for(let i=1;i<inkPts.length;i++){const a=inkPts[i-1],b=inkPts[i],age=1-(now-b.t)/700,sp=Math.hypot(b.x-a.x,b.y-a.y);
    ctx.strokeStyle=Site.alpha(c.gold,age*.9);ctx.lineWidth=Math.max(.6,3.2-sp*.08)*age;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}
}

/* ---------- pointer drag helper for rotatable canvases ----------
   Site.drag(canvas,{onDrag(dx,dy,e), onTap(x,y,e), onHover(x,y,e), onLeave(), onDown(x,y,e), onUp(e)})
   onDown returning true claims a touch drag in both directions (the caller must stop the page scroll).
   Horizontal drags rotate; vertical drags on touch fall through to page scroll
   because canvases use touch-action:pan-y. */
Site.drag=function(cv,h){
  let down=null,moved=false;
  const end=e=>{if(down){down=null;h.onUp&&h.onUp(e)}},mine=e=>down&&down.id===e.pointerId;
  cv.addEventListener('pointerdown',e=>{
    if(down)return;
    if(e.pointerType==='mouse'&&e.button!==0)return;
    down={x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,id:e.pointerId,touch:e.pointerType!=='mouse'};moved=false;
    if(h.onDown){const r=cv.getBoundingClientRect();if(h.onDown(e.clientX-r.left,e.clientY-r.top,e)===true)down.touch=false}
    if(!down.touch){try{cv.setPointerCapture(e.pointerId)}catch(_){}}});
  cv.addEventListener('pointermove',e=>{
    const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    if(mine(e)&&e.pointerType==='mouse'&&(e.buttons&1)===0)end(e); // released where we could not see it
    if(mine(e)){const dx=e.clientX-down.x,dy=e.clientY-down.y;
      if(down.touch&&!moved){const tx=e.clientX-down.x0,ty=e.clientY-down.y0;
        if(Math.abs(ty)>8&&Math.abs(ty)>Math.abs(tx)){end(e);return} // vertical swipe: let the page scroll
        if(Math.abs(tx)<=6)return;try{cv.setPointerCapture(e.pointerId)}catch(_){}}
      if(moved||Math.abs(dx)+Math.abs(dy)>4){moved=true;down.x=e.clientX;down.y=e.clientY;h.onDrag&&h.onDrag(dx,dy,e)}}
    else if(!down)h.onHover&&h.onHover(x,y,e);
  });
  cv.addEventListener('pointerup',e=>{if(!mine(e))return;if(!moved&&h.onTap){const r=cv.getBoundingClientRect();h.onTap(e.clientX-r.left,e.clientY-r.top,e)}end(e)});
  const lost=e=>{if(mine(e))end(e)};
  cv.addEventListener('pointercancel',lost);
  cv.addEventListener('lostpointercapture',lost); // after a normal pointerup this finds nothing to do
  cv.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!down&&h.onLeave)h.onLeave(e)}); // a lifted finger also "leaves": what it tapped stays
};
/* ---------- lazy scenes ----------
   Each scene's script runs when its section is within 1.5 screens. Scripts run in insertion order (async=false),
   so geo lands first. After the hero has settled the rest are prefetched, so arrival costs no network. */
const SCENES={tally:['tally'],descent:['geo','descent'],voyage:['planet'],lidar:['lidar'],layers:['layers'],
  systems:['soil','systems','orch'],instruments:['sky'],ground:['plates'],contact:[],finale:['geo','finale']};
const IDS=Object.keys(SCENES).filter(id=>document.getElementById(id)),ver=(document.currentScript.src.split('?')[1]||''),url=n=>'js/'+n+'.js'+(ver&&'?'+ver),added={};
function load(id){let last;(SCENES[id]||[]).forEach(n=>{if(added[n])return;added[n]=1;
  last=document.createElement('script');last.src=url(n);last.async=false;document.body.appendChild(last)});return last}
/* A jump (dock, link, #hash) loads everything above the target too. Some scenes add height as they arrive,
   so the target is aimed at again once the last one has run. */
/* the sections below the first screen are laid out when the browser is idle, never in the middle of a swipe */
const full=()=>root.classList.remove('first');
addEventListener('load',()=>window.requestIdleCallback?requestIdleCallback(full,{timeout:1200}):setTimeout(full,600));addEventListener('keydown',full,{once:true});
function jump(hash){
  full();
  const id=hash.slice(1),i=IDS.indexOf(id.replace(/^stop-.*/,'descent').replace(/-demo$/,'').replace(/^(nitrogen|checks|shore)$/,'systems'));if(i<0)return;
  let last;IDS.slice(0,i+2).forEach(k=>last=load(k)||last);
  last&&last.addEventListener('load',()=>{
    const t=document.getElementById(id),ro=new ResizeObserver(()=>t.scrollIntoView()),stop=()=>ro.disconnect();
    ro.observe(document.getElementById('codex'));setTimeout(stop,2500);
    ['wheel','touchstart','pointerdown','keydown'].forEach(e=>addEventListener(e,stop,{once:true,passive:true}));
  });
}
addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href^="#"]');if(a)jump(a.hash)},true);
addEventListener('hashchange',()=>jump(location.hash));
let settled=false;
function settle(){
  if(settled)return;settled=true;
  const near=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){near.unobserve(e.target);load(e.target.id)}}),{rootMargin:'150% 0px'});
  IDS.forEach(id=>{const el=document.getElementById(id);if(el)near.observe(el)});
  (window.requestIdleCallback||setTimeout)(()=>{
    const early=h=>{const l=document.createElement('link');l.rel='prefetch';l.href=h;document.head.appendChild(l)};
    new Set(IDS.flatMap(id=>SCENES[id])).forEach(n=>{if(!added[n])early(url(n))});
    /* from the home page, the demos are the likely next stop */
    if(document.getElementById('voyage')){early('demos.html');['sea','isles'].forEach(n=>early(url(n)));early('css/sea.css'+(ver&&'?'+ver))}
  });
}
['scroll','wheel','touchstart','pointerdown','keydown'].forEach(t=>addEventListener(t,settle,{once:true,passive:true}));
addEventListener('DOMContentLoaded',()=>{jump(location.hash);setTimeout(settle,1800)}); // after ink and angel have run
})();

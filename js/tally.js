/* tally.js: "by the numbers" as field-book tally marks.
   The numbers are real text in the markup and count up once, when the band first scrolls into view.
   Under each one, hand-ruled five-bar gates (four strokes and a diagonal) fill as the count runs.
   Big numbers scale: each mark stands for 1, 2, 5, 10 or 100 of the thing, named in a tiny legend.
   The last gate is gold. Marks are decoration (aria-hidden); with motion off they are drawn complete. */
(function(){
'use strict';
const sec=document.getElementById('tally');
if(!sec||!window.Site)return;
const Site=window.Site,els=[...sec.querySelectorAll('.tn')];
const NS='http://www.w3.org/2000/svg';
const fmt=e=>{const n=Math.round(+e.dataset.cur),s=e.dataset.suf||'';return n+(s==='s'&&n<+e.dataset.to?'':s)};
const UNITS=[1,2,5,10,100],CAP=24;
const svg=(n,a)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);return e};

/* one tally per number: gates of up to five strokes, jittered by a seeded hand */
function build(e,i){
  const to=+e.dataset.to,unit=UNITS.find(u=>Math.ceil(to/u)<=CAP)||100,marks=Math.max(1,Math.round(to/unit));
  const dd=e.closest('dd');if(!dd)return null;
  const wrap=document.createElement('span');wrap.className='tally-m';wrap.setAttribute('aria-hidden','true');
  const gates=document.createElement('span');gates.className='tally-g';wrap.appendChild(gates);
  const rng=Site.rng(9100+i*37),lines=[],nG=Math.ceil(marks/5),j=(a)=>(rng()-.5)*a;
  for(let g=0;g<nG;g++){
    const k=Math.min(5,marks-g*5),w=k<5?4+k*5.5:25,s=svg('svg',{width:w,height:30,viewBox:'0 0 '+w+' 30',focusable:'false'});
    if(g===nG-1)s.setAttribute('class','fin');
    for(let q=0;q<Math.min(k,4);q++){
      const x=3+q*5.5+j(.8);
      lines.push(s.appendChild(svg('line',{x1:(x+j(1.2)).toFixed(2),y1:(3+j(1.4)).toFixed(2),x2:(x+j(1.2)).toFixed(2),y2:(27+j(1.4)).toFixed(2),pathLength:1})));
    }
    if(k===5)lines.push(s.appendChild(svg('line',{x1:(0+j(1)).toFixed(2),y1:(23+j(1.4)).toFixed(2),x2:(25+j(1)).toFixed(2),y2:(7+j(1.4)).toFixed(2),pathLength:1})));
    gates.appendChild(s);
  }
  {const noun=e.dataset.noun||'',l=document.createElement('span');l.className='tally-l';l.textContent=unit>1?'each mark = '+unit+(noun?' '+noun:''):'\u00a0';wrap.appendChild(l)}
  dd.appendChild(wrap);
  return{lines,unit};
}
const T=els.map(build);
/* draw k strokes' worth: cur is the running count, one stroke per `unit` */
function paint(i,cur){
  const t=T[i];if(!t)return;const n=cur/t.unit;
  for(let q=0;q<t.lines.length;q++){const p=Math.max(0,Math.min(1,n-q));t.lines[q].style.strokeDashoffset=(1-p).toFixed(3)}
}
function final(){els.forEach((e,i)=>{e.dataset.cur=e.dataset.to;e.textContent=fmt(e);paint(i,+e.dataset.to)})}
els.forEach((e,i)=>paint(i,Site.motion?0:+e.dataset.to));
if(!Site.motion||!('IntersectionObserver' in window)){final();Site.on('motion',on=>{if(!on)final()});return}
let started=false;
function run(){
  if(started)return;started=true;
  if(!Site.motion){final();return}
  const t0=performance.now(),D=2600;
  els.forEach((e,i)=>{e.dataset.cur=0;e.textContent=fmt(e);paint(i,0)});
  (function step(now){
    const k=Math.min(1,(now-t0)/D),ease=1-Math.pow(1-k,3);
    els.forEach((e,i)=>{const v=(+e.dataset.to)*ease;e.dataset.cur=v;e.textContent=fmt(e);paint(i,v)});
    if(!Site.motion)return final();
    if(k<1)requestAnimationFrame(step);else final();
  })(t0);
}
/* the real numbers stay in the page until the count starts, so anyone who jumps past still reads them */
new IntersectionObserver((es,o)=>{if(es.some(x=>x.isIntersecting)){o.disconnect();run()}},{threshold:.6}).observe(sec);
Site.on('motion',on=>{if(!on)final()});
})();

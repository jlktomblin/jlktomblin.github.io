/* systems.js: Build II, the reconciliation ledger. A field sheet and a system output are checked row
   by row; a mismatch is flagged, held long enough to read, then fixed with the old value left struck
   through. Plays when the list is mostly on screen, holds the result, fades and replays. All data is
   synthetic. Still: the finished result, no timers. */
(function(){
'use strict';
const Site=window.Site,sec=document.getElementById('systems');
if(!Site||!sec)return;
const $=id=>document.getElementById(id);
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};

/* ---------- the ledger ---------- */
function ledger(){
  const box=$('sy-c3'),replay=$('sy-replay'),skip=$('sy-skip');
  /* sheet row, then for a mismatch: wrong side, wrong column, wrong value, note */
  const ROWS=[
    ['ES-0408','0-15','06-02'],
    ['ES-0409','15-30','06-02'],
    ['ES-0410','15-30','06-02','b',1,'0-15','ES-0410 depth: core tag photo = 15-30'],
    ['ES-0411','0-15','06-03'],
    ['ES-0412','15-30','06-03','a',2,'06-30','ES-0412 date: truck log = 06-03'],
    ['ES-0413','30-45','06-03'],
    ['ES-0414','0-15','06-03','b',0,'ES-0141','ES-0414 id: digits swapped; re-keyed'],
    ['ES-0415','15-30','06-04']
  ];
  const list=box.querySelector('ol'),notes=box.querySelector('ul'),stamp=box.querySelector('.sy-stamp');
  const steps=[]; /* [row, state, ms before it] */
  const rows=ROWS.map((r,i)=>{
    const li=make('li'),row={li,side:r[3],col:r[4],bad:r[5],val:r.slice(0,3)};
    ['a','b'].forEach(s=>{const half=make('span',s);row[s]=row.val.map((v,c)=>half.appendChild(make('b','',s===row.side&&c===row.col?row.bad:v)));li.appendChild(half)});
    list.appendChild(li);
    if(row.side){row.note=notes.appendChild(make('li','',r[6]));row[row.side][row.col].className='wrong';steps.push([i,'bad',600],[i,'ok',2200])}
    else steps.push([i,'ok',600]);
    return row;
  });

  /* at: steps taken; END adds the stamp. pinned: the reader asked for the result, so no more looping */
  const END=steps.length+1,HOLD=9000,FADE=900;
  let at=0,timer=0,live=false,pinned=false;
  function show(n){
    at=n;
    const state=rows.map(()=>'');
    steps.slice(0,n).forEach(s=>state[s[0]]=s[1]);
    rows.forEach((r,i)=>{
      r.li.className=state[i]+(r.side?' off-'+r.side:'');
      if(!r.side)return;
      const cell=r[r.side][r.col],fixed=state[i]==='ok';
      cell.className=fixed?'fixed':'wrong';
      /* the fixed cell keeps its evidence: the old value struck through above the new one */
      if(fixed)cell.replaceChildren(make('s','',r.bad),make('span','',r.val[r.col]));else cell.textContent=r.bad;
      r.note.classList.toggle('on',fixed);
    });
    stamp.classList.toggle('on',n>=END);
    skip.disabled=n>=END&&(pinned||!Site.motion);replay.disabled=!Site.motion;
  }
  function stop(){clearTimeout(timer);timer=0;box.classList.remove('sy-fade')}
  function run(){
    stop();
    if(!live||pinned||!Site.motion)return;
    if(at<END)timer=setTimeout(()=>{show(at+1);run()},at<steps.length?steps[at][2]:900);
    else timer=setTimeout(()=>{box.classList.add('sy-fade');timer=setTimeout(()=>{show(0);run()},FADE)},HOLD);
  }
  replay.addEventListener('click',()=>{pinned=false;live=true;show(0);run()});
  skip.addEventListener('click',()=>{pinned=true;stop();show(END)});
  Site.on('motion',on=>{if(!on){stop();show(END)}else{show(at);run()}});
  show(Site.motion?0:END);
  new IntersectionObserver(es=>{
    const e=es[es.length-1];
    if(e.intersectionRatio>=.6){if(!live){live=true;run()}}
    else if(!e.isIntersecting){live=false;stop();if(!pinned&&Site.motion)show(0)}
  },{threshold:[0,.6]}).observe(list);
}

const near=new IntersectionObserver(es=>{
  if(!es.some(e=>e.isIntersecting))return;
  near.disconnect();ledger();
},{rootMargin:'100% 0px'});
near.observe(sec);
})();

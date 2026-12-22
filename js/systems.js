/* systems.js: Build II, the records check. Four stations: SQL joins the two sets of rows, Python marks
   what differs, an AI agent suggests a cause and asks for a photo check, and a person looks at the drawn
   photo and decides. Plays by itself until the first touch, holds the result and loops. All records and
   photos are synthetic. Still: the finished result, no timers, and every button still works. */
(function(){
'use strict';
const Site=window.Site,sec=document.getElementById('systems');
if(!Site||!sec)return;
const $=id=>document.getElementById(id);
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};

/* ---------- the records ---------- */
function ledger(){
  const card=sec.querySelector('.sy-check'),box=$('sy-c3'),replay=$('sy-replay'),skip=$('sy-skip'),all=$('ck-all'),
    line=$('ck-line'),pair=$('ck-pair'),go=$('ck-go'),cv=$('ck-photo');
  if(!card||!box||!cv)return;
  /* sheet row, then for a mismatch: wrong side, wrong column, wrong value */
  const ROWS=[
    ['ES-0408','0-15','06-02'],
    ['ES-0409','15-30','06-02'],
    ['ES-0410','15-30','06-02','b',1,'0-15'],
    ['ES-0411','0-15','06-03'],
    ['ES-0412','15-30','06-03','a',2,'06-30'],
    ['ES-0413','30-45','06-03'],
    ['ES-0414','0-15','06-03','b',0,'ES-0141'],
    ['ES-0415','15-30','06-04']
  ];
  /* the three mismatches, in the order above. answer: which source the tag supports.
     The id on the last tag is smudged, so only a flag is honest there. */
  const CASES=[
    {row:2,answer:'sheet',
     agent:'Agent: the depth differs. Likely an entry slip. Check the photo.',
     note:'ES-0410 depth: core tag photo = 15-30',
     done:'ES-0410 resolved. The field sheet is right.',
     wrong:{system:'The tag reads 15-30. The system has 0-15.',flag:'The tag is readable. Look at the depth line.'}},
    {row:4,answer:'system',
     agent:'Agent: 06-30 is out of step with this run. Likely a typing slip. Check the photo.',
     note:'ES-0412 date: truck log = 06-03',
     done:'ES-0412 resolved. The system is right.',
     wrong:{sheet:'The tag reads 06-03. The field sheet has 06-30.',flag:'The tag is readable. Look at the date line.'}},
    {row:6,answer:'flag',smudged:true,
     agent:'Agent: ES-0141 has the digits of ES-0414. Likely swapped. Check the photo.',
     note:'ES-0414 id: photo unclear, sent back to the field',
     done:'ES-0414 flagged: photo unclear, sent back to the field.',
     wrong:{sheet:'The id on the tag is smudged, so this photo cannot settle it.',system:'The id on the tag is smudged, so this photo cannot settle it.'}}
  ];
  const WHAT=[
    'SQL joins the field sheet rows and the system rows on sample id.',
    'Python compares each pair and marks what differs.',
    'The agent suggests a likely cause and asks for a photo check. It never changes a record.',
    'A person looks at the photo and decides.'
  ];
  const list=box.querySelector('ol'),notes=$('ck-notes'),stamp=box.querySelector('.sy-stamp'),
    flow=card.querySelector('.ck-flow'),stations=[...flow.querySelectorAll('[data-st]')],
    recs=[...card.querySelectorAll('[data-case]')],choices=[...card.querySelectorAll('[data-choice]')];
  const rows=ROWS.map(r=>{
    const li=make('li'),row={li,side:r[3],col:r[4],bad:r[5],val:r.slice(0,3)};
    ['a','b'].forEach(s=>{const half=make('span',s);row[s]=row.val.map((v,c)=>half.appendChild(make('b','',s===row.side&&c===row.col?row.bad:v)));li.appendChild(half)});
    list.appendChild(li);
    return row;
  });
  const noteEls=CASES.map(k=>notes.appendChild(make('li','',k.note)));

  /* state: station, rows compared so far, chosen record, and which records are settled */
  const HOLD=10000,FADE=900,N=rows.length;
  let st=1,n=0,cur=0,res=[false,false,false],said='',timer=0,later=0,live=false,auto=true;
  const finished=()=>res.every(Boolean),COUNT='2 resolved, 1 flagged.';
  const verdict=c=>c.done+(finished()?' '+COUNT:'');
  const nextOpen=()=>{for(let q=1;q<=3;q++){const i=(cur+q)%3;if(!res[i])return i}return -1};

  function render(){
    card.dataset.st=st;
    rows.forEach((r,i)=>{
      const k=CASES.findIndex(c=>c.row===i),seen=i<n,settled=k>=0&&res[k],flag=settled&&CASES[k].answer==='flag';
      const state=!seen?'':k<0?'ok':settled&&!flag?'ok':'bad';
      r.li.className=state+(r.side?' off-'+r.side:'')+(flag?' flag':'')+(seen&&k===cur&&st>2?' cur':'');
      if(!r.side)return;
      const cell=r[r.side][r.col];
      cell.className=seen?(settled&&!flag?'fixed':'wrong'):'';
      /* the fixed cell keeps its evidence: the old value struck through beside the new one */
      if(settled&&!flag)cell.replaceChildren(make('s','',r.bad),make('span','',r.val[r.col]));else cell.textContent=r.bad;
    });
    noteEls.forEach((e,i)=>e.classList.toggle('on',res[i]));
    const done=finished(),flagged=CASES.filter((c,i)=>res[i]&&c.answer==='flag').length,fixed=res.filter(Boolean).length-flagged;
    stamp.classList.toggle('on',done);
    stamp.querySelector('span').textContent=done?fixed+' resolved, '+flagged+' flagged':'';
    stations.forEach(b=>b.setAttribute('aria-pressed',+b.dataset.st===st));
    recs.forEach((b,i)=>b.setAttribute('aria-pressed',i===cur));
    /* the pair in view on a narrow screen: the record in hand, or the row being compared */
    const i=st>2?CASES[cur].row:Math.max(0,n-1),r=rows[i];
    pair.replaceChildren(...['a','b'].map(s=>{const p=make('p');p.appendChild(make('span','',s==='a'?'Sheet':'System'));
      r.val.forEach((v,c)=>p.appendChild(make('b',n>i&&s===r.side&&c===r.col?'wrong':'',s===r.side&&c===r.col?r.bad:v)));return p}));
    go.hidden=st===4;
    $('ck-agent').textContent=CASES[cur].agent;
    const t=said||(st===4?CASES[cur].agent:WHAT[st-1]);
    if(line.textContent!==t)line.textContent=t;
    if(st===4)photo();
  }

  /* ---------- the photo: a soil core beside its tag, one-bit in the page's inks ---------- */
  const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  let small=null,drawn='';
  function photo(){
    const f=Site.fitCanvas(cv,2),ctx=f.ctx,w=f.w,h=f.h,C=Site.colors(sec);
    if(w<60||h<40)return;
    const c=CASES[cur],r=rows[c.row],key=[cur,w,h,f.dpr,document.fonts?document.fonts.status:''].join('|');
    cv.setAttribute('aria-label','Drawn photo of a soil core and its handwritten tag. '+
      (c.smudged?'The sample id on the tag is smudged and cannot be read. ':'The tag reads sample '+r.val[0]+'. ')+
      'Depth '+r.val[1]+' centimetres, date '+r.val[2]+'.');
    if(key===drawn&&cv.width)return;drawn=key;
    ctx.fillStyle=C.bg;ctx.fillRect(0,0,w,h);
    /* a short frame puts the tag beside the core, a tall one puts it above */
    const side=w/h>2.2;
    const tag=side?{x:w*.04,y:h*.1,w:Math.min(w*.46,260),h:h*.8}:{x:(w-Math.min(w*.8,320))/2,y:h*.06,w:Math.min(w*.8,320),h:Math.min(h*.6,170)};
    const core=side?{x:tag.x+tag.w+w*.05,y:h*.28,w:w-tag.x-tag.w-w*.09,h:h*.46}:{x:w*.06,y:h*.7,w:w*.88,h:h*.24};
    /* soil, drawn small in grey and thresholded to one bit */
    const s=2,sw=Math.max(1,Math.ceil(w/s)),sh=Math.max(1,Math.ceil(h/s));
    if(!small)small=document.createElement('canvas');
    small.width=sw;small.height=sh;
    const g=small.getContext('2d'),im=g.createImageData(sw,sh),d=im.data,rnd=Site.rng(41+cur),
      ink=hex=>{const v=parseInt(hex.slice(1),16);return[v>>16&255,v>>8&255,v&255]},gold=ink(C.gold),dark=ink(C.bg),bone=ink(C.fg);
    for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
      const px=x*s,py=y*s,u=(px-core.x)/core.w,v=(py-core.y-(u-.5)*core.w*.03)/core.h,o=(y*sw+x)*4;
      let lum=.07+.05*rnd(),col=bone; /* the bench */
      if(u>=0&&u<=1&&v>=0&&v<=1){const round=Math.sin(Math.PI*Math.min(.98,Math.max(.02,v)));
        lum=round*(u<.45?.62:u<.72?.45:.34)+(rnd()-.5)*.55;col=gold}
      const on=lum>(BAYER[(y&3)*4+(x&3)]+.5)/16,p=on?col:dark;
      d[o]=p[0];d[o+1]=p[1];d[o+2]=p[2];d[o+3]=255;
    }
    g.putImageData(im,0,0);
    ctx.imageSmoothingEnabled=false;ctx.drawImage(small,0,0,sw*s,sh*s);
    /* the tag, slightly tilted */
    ctx.save();ctx.translate(tag.x+tag.w/2,tag.y+tag.h/2);ctx.rotate(-.045);
    const tw=tag.w,th=tag.h;
    ctx.fillStyle=C.fg;ctx.fillRect(-tw/2,-th/2,tw,th);
    ctx.strokeStyle=C.bg;ctx.lineWidth=1;ctx.strokeRect(-tw/2+4,-th/2+4,tw-8,th-8);
    ctx.beginPath();ctx.arc(-tw/2+13,0,4,0,7);ctx.stroke();
    const fs=Math.max(12,Math.min(34,th/4.1,tw/8.5,(tw-34)/7.4));
    ctx.fillStyle=C.bg;ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.font='italic 500 '+fs*.84+'px "IBM Plex Mono",ui-monospace,monospace'; /* its figures all stand on one line */
    const x=-tw/2+26,gap=Math.min(th/3.4,fs*1.35),text=['ID    '+r.val[0],'Depth '+r.val[1]+' cm','Date  '+r.val[2]];
    text.forEach((t,i)=>ctx.fillText(t,x+(i===1?2:0),(i-1)*gap));
    if(c.smudged){ /* a wet thumb across the digits of the id */
      const x0=x+ctx.measureText('ID    ES-').width-2,bw=ctx.measureText(r.val[0].slice(3)).width+10,mud=Site.rng(7);
      for(let q=0;q<bw*fs*.5;q++){const a=mud(),b=mud()-.5,edge=Math.abs(b)*2;
        if(mud()<edge*.7)continue;
        ctx.fillStyle=mud()<.72?C.bg:C.gold;ctx.fillRect(x0+a*bw,-gap+b*fs*1.15+(a-.5)*5,2.4,2.4)}
    }
    ctx.restore();
  }

  /* ---------- playing by itself ---------- */
  function stop(){clearTimeout(timer);clearTimeout(later);timer=later=0;box.classList.remove('sy-fade')}
  function reset(){st=1;n=0;cur=0;res=[false,false,false];said=''}
  function wait(){
    if(finished())return HOLD;
    if(st===1)return 3600;
    if(st===2)return n<N?380:2400;
    return st===3?4200:res[cur]?2600:4200;
  }
  function step(){
    if(finished()){box.classList.add('sy-fade');timer=setTimeout(()=>{box.classList.remove('sy-fade');reset();render();run()},FADE);return}
    said='';
    if(st===1)st=2;
    else if(st===2){if(n<N)n++;else{st=3;cur=0}}
    else if(st===3)st=4;
    else if(!res[cur]){res[cur]=true;said=verdict(CASES[cur])}
    else{cur=nextOpen();st=3}
    render();run();
  }
  function run(){clearTimeout(timer);timer=0;if(live&&auto&&Site.motion)timer=setTimeout(step,wait())}
  function result(){stop();st=4;n=N;cur=2;res=[true,true,true];said=COUNT;render()}

  /* ---------- the visitor ---------- */
  function take(){auto=false;stop();line.setAttribute('aria-live','polite')}
  function inHand(i){cur=i;st=4;n=N;said='';render()}
  stations.forEach(b=>b.addEventListener('click',()=>{
    take();st=+b.dataset.st;said=WHAT[st-1];
    if(st>1)n=N;
    render();
  }));
  go.addEventListener('click',()=>{take();const i=res[cur]?nextOpen():cur;inHand(i<0?cur:i);choices[0].focus()});
  recs.forEach((b,i)=>b.addEventListener('click',()=>{take();inHand(i)}));
  choices.forEach(b=>b.addEventListener('click',()=>{
    take();st=4;n=N;
    const c=CASES[cur],pick=b.dataset.choice;
    if(pick!==c.answer){said=c.wrong[pick];render();return}
    res[cur]=true;said=verdict(c);render();
    if(!finished())later=setTimeout(()=>{const i=nextOpen();if(i>=0)inHand(i)},2200);
  }));
  /* Replay starts over. With motion off there is nothing to play, so the photos wait to be checked by hand */
  replay.addEventListener('click',()=>{
    stop();reset();
    if(Site.motion){auto=true;live=true;line.setAttribute('aria-live','off');render();run()}
    else{take();inHand(0)}
  });
  skip.addEventListener('click',()=>{take();result()});
  all.addEventListener('click',()=>{const on=all.getAttribute('aria-pressed')!=='true';all.setAttribute('aria-pressed',on);card.classList.toggle('ck-ledger',on);if(on)take()});

  Site.on('motion',on=>{if(!on){stop();if(auto)result()}else if(auto){reset();render();run()}});
  Site.onResize(render);
  if(window.ResizeObserver)new ResizeObserver(()=>{if(st===4)photo()}).observe(cv);
  if(document.fonts)document.fonts.ready.then(()=>{drawn='';if(st===4)photo()});
  if(Site.motion)render();else result();
  new IntersectionObserver(es=>{
    const e=es[es.length-1];
    if(e.intersectionRatio>=.6){if(!live){live=true;run()}}
    else if(!e.isIntersecting){live=false;stop();if(auto&&Site.motion){reset();render()}}
  },{threshold:[0,.6]}).observe(card);
}

/* records or AI tools: one fills the sheet, the other waits. The sheet's CSS reads aria-pressed */
const flips=[...document.querySelectorAll('#checks-demo [data-flip]')];
flips.forEach(b=>b.addEventListener('click',()=>flips.forEach(o=>o.setAttribute('aria-pressed',o===b))));

const near=new IntersectionObserver(es=>{
  if(!es.some(e=>e.isIntersecting))return;
  near.disconnect();ledger();
},{rootMargin:'100% 0px'});
near.observe(sec);
})();

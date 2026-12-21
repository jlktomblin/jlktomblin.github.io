/* Pre-renders the six photo plates to small indexed PNGs (assets/plates/<name>.png).
   Runs the original grade / median-cut / Bayer-dither pipeline (tools/plates_core.js) inside ONE
   headless Edge, driven over the DevTools protocol, then packs the art grid with Pillow.
   Usage: node tools/make_plates.mjs   (needs Edge, python with Pillow; no npm packages)
   One art pixel = one PNG pixel; the site scales it up with nearest-neighbour. */
import {spawn,spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const EDGE=process.env.EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
export const PHOTOS=['night-ski','cape-town-lions-head','ireland-trinity','lake-sunset','ireland-martello-tower','ireland-howth-abbey'];
const GRID=380;   /* square art grid, the desktop plate size; narrower plates crop-to-fill from it */
/* the #ground spread: [plate name, photo, art width, art height, source crop x,y,w,h] (art is shown at 2 CSS px per pixel) */
const SPREAD=[
  ['night-ski-wide','night-ski',432,396,0,455,1200,1100],
  ['night-ski-short','night-ski',360,330,0,455,1200,1100],
  ['night-ski-tall','night-ski',220,320,195,420,810,1178],
  /* phone strip cards: shown at 1 CSS px per art pixel, so every device ratio is a whole number */
  ['trinity-card','ireland-trinity',260,340,110,60,1030,1347],
  ['lions-head-card','cape-town-lions-head',260,340,60,0,918,1200],
  ['lake-card','lake-sunset',260,340,460,0,918,1200],
  ['martello-card','ireland-martello-tower',260,340,0,20,1200,1569],
  ['abbey-card','ireland-howth-abbey',260,340,0,20,1200,1569],
  ['trinity-tall','ireland-trinity',220,300,150,60,982,1340],
  ['lions-head-wide','cape-town-lions-head',200,134,0,100,1600,1067],
  ['lake-wide','lake-sunset',300,200,0,80,1600,1067],
  ['martello-port','ireland-martello-tower',180,240,0,0,1200,1600],
  ['abbey-port','ireland-howth-abbey',180,240,0,0,1200,1600]];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

function killTree(p){if(p&&p.pid){try{spawnSync('taskkill',['/PID',String(p.pid),'/T','/F'],{stdio:'ignore'})}catch(e){}}}

/* starts server + browser, runs fn({send,on,base}), always kills both by PID */
export async function withBrowser(fn,{httpPort=8731,cdpPort=9341}={}){
  const udd=mkdtempSync(join(tmpdir(),'plates-edge-'));
  let srv=null,br=null,ws=null;
  try{
    srv=spawn('python',['-m','http.server',String(httpPort),'--bind','127.0.0.1'],{cwd:ROOT,stdio:'ignore'});
    br=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port='+cdpPort,'--user-data-dir='+udd,'about:blank'],{stdio:'ignore'});
    let target=null;
    for(let i=0;i<80&&!target;i++){await sleep(250);
      try{const l=await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();target=l.find(t=>t.type==='page')}catch(e){}}
    if(!target)throw new Error('browser did not start');
    ws=new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no});
    let id=0;const pend=new Map(),hand=new Map();
    ws.onmessage=m=>{const d=JSON.parse(m.data);
      if(d.id&&pend.has(d.id)){const p=pend.get(d.id);pend.delete(d.id);d.error?p.no(new Error(d.error.message)):p.ok(d.result)}
      else if(d.method&&hand.has(d.method))hand.get(d.method).forEach(h=>h(d.params))};
    const send=(method,params={})=>new Promise((ok,no)=>{const i=++id;pend.set(i,{ok,no});ws.send(JSON.stringify({id:i,method,params}))});
    const on=(ev,h)=>{if(!hand.has(ev))hand.set(ev,[]);hand.get(ev).push(h)};
    return await fn({send,on,base:`http://127.0.0.1:${httpPort}`,sleep});
  }finally{
    try{ws&&ws.close()}catch(e){}
    killTree(br);killTree(srv);
    await sleep(500);
    try{rmSync(udd,{recursive:true,force:true})}catch(e){}
  }}

const PACK=`
import sys,json
from PIL import Image
w,h,src,dst=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3],sys.argv[4]
raw=open(src,'rb').read()
cols={};pix=[]
for i in range(0,len(raw),4):
    c=raw[i:i+3]
    if c not in cols:cols[c]=len(cols)
    pix.append(cols[c])
im=Image.new('P',(w,h))
pal=[]
for c in cols:pal+=list(c)
im.putpalette(pal+[0]*(768-len(pal)))
im.putdata(pix)
im.save(dst,'PNG',optimize=True,bits=8 if len(cols)>16 else 4)
print(len(cols))
`;

export async function buildAll(s){
  const out=join(ROOT,'assets','plates');mkdirSync(out,{recursive:true});
  const core=readFileSync(join(ROOT,'tools','plates_core.js'),'utf8');
  await s.send('Page.enable');
  await s.send('Page.navigate',{url:s.base+'/css/plates.css'});   /* same-origin blank doc: canvas stays untainted */
  await s.sleep(500);
  /* optional source crop: window.__crop=[x,y,w,h] overrides the centred crop-to-fill */
  await s.send('Runtime.evaluate',{expression:core.replace('x1.drawImage(img,sx,sy,sw,sh,','x1.drawImage(img,...(window.__crop||[sx,sy,sw,sh]),')});
  const tmp=mkdtempSync(join(tmpdir(),'plates-raw-'));
  const res=[];
  try{
    for(const [n,photo,aw,ah,...crop] of [...PHOTOS.map(p=>[p,p,GRID,GRID]),...SPREAD]){
      const r=await s.send('Runtime.evaluate',{expression:`window.__crop=${crop.length?JSON.stringify(crop):'null'};renderPlate('/assets/photos/${photo}.jpg',${aw},${ah})`,awaitPromise:true,returnByValue:true});
      if(r.exceptionDetails)throw new Error(n+': '+JSON.stringify(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||r.exceptionDetails));
      const {w,h,data}=r.result.value;
      const buf=Buffer.from(Uint8Array.from(data.split(',').map(Number)));
      const raw=join(tmp,n+'.rgba');writeFileSync(raw,buf);
      const dst=join(out,n+'.png');
      const p=spawnSync('python',['-c',PACK,String(w),String(h),raw,dst],{encoding:'utf8',cwd:tmp});
      if(p.status)throw new Error(n+': '+p.stderr);
      res.push({name:n,colours:+p.stdout.trim(),png:statSync(dst).size,jpg:statSync(join(ROOT,'assets','photos',photo+'.jpg')).size});
    }
  }finally{rmSync(tmp,{recursive:true,force:true})}
  return res}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const res=await withBrowser(buildAll);
  for(const r of res)console.log(r.name.padEnd(26),r.colours+' colours',String(r.png).padStart(7),'B png',String(r.jpg).padStart(7),'B jpg');
}

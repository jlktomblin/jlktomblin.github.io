/* words.js: two headlines act out what they say (styles in css/words.css); every other heading stays quiet.
   Spaces stay as text nodes, so headings wrap, copy and read normally. */
(function(){
'use strict';
document.querySelectorAll('#lidar-title,#sy-snap').forEach(h=>{
  const words=h.textContent.split(' ');h.textContent='';
  words.forEach((t,i)=>{
    const w=document.createElement('span');w.className='w';w.style.setProperty('--i',i);w.textContent=t;
    if(i)h.appendChild(document.createTextNode(' '));
    h.appendChild(w);
  });
});
})();

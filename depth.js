// 3D depth: pointer/touch tilt with glare on cards, plus a floating genie orb on the home screen.
// Pure decoration. Never touches data, keyboard or controller handling, and does nothing under reduced motion.
(()=>{
 const reduced=()=>document.body.classList.contains('reduced')||matchMedia('(prefers-reduced-motion:reduce)').matches;
 const TILT='.mode,.person';
 let el=null, raf=0, px=0, py=0;
 const reset=c=>{c.style.setProperty('--rx','0deg');c.style.setProperty('--ry','0deg');c.style.setProperty('--lift','0px');};
 function aim(c,e){
  const r=c.getBoundingClientRect(); if(!r.width) return;
  const x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height, max=c.classList.contains('mode')?9:5;
  c.style.setProperty('--ry',((x-.5)*2*max).toFixed(2)+'deg');
  c.style.setProperty('--rx',((.5-y)*2*max).toFixed(2)+'deg');
  c.style.setProperty('--mx',(x*100).toFixed(1)+'%');
  c.style.setProperty('--my',(y*100).toFixed(1)+'%');
  c.style.setProperty('--lift',c.classList.contains('mode')?'-6px':'-3px');
 }
 document.addEventListener('pointermove',e=>{
  if(!e.isTrusted||reduced()) return;
  if(e.pointerType==='touch'&&e.buttons===0) return;
  const c=e.target.closest?.(TILT);
  if(el&&el!==c) reset(el);
  el=c||null;
  if(c) aim(c,e);
  if(document.body.classList.contains('on-home')&&e.pointerType==='mouse'&&!raf){
   px=e.clientX/innerWidth-.5; py=e.clientY/innerHeight-.5;
   raf=requestAnimationFrame(()=>{raf=0;const s=document.getElementById('stage3d');if(s){s.style.setProperty('--px',px.toFixed(3));s.style.setProperty('--py',py.toFixed(3));}});
  }
 },{passive:true});
 document.addEventListener('pointerdown',e=>{ if(e.pointerType==='touch'&&!reduced()){const c=e.target.closest?.(TILT);if(c){el=c;aim(c,e);}} },{passive:true});
 const release=()=>{ if(el){reset(el);el=null;} };
 document.addEventListener('pointerup',e=>{ if(e.pointerType==='touch') release(); },{passive:true});
 document.addEventListener('pointercancel',release,{passive:true});
 document.addEventListener('pointerleave',release,{passive:true});
 window.addEventListener('blur',release);

 // Orb: logo on layered planes inside spinning rings, with a few tumbling gold cubes.
 function buildStage(){
  if(document.getElementById('stage3d')) return;
  const logo=document.querySelector('header .logo')?.getAttribute('src');
  if(!logo) return; // the header has no logo any more, so there is no orb to build
  const cube=n=>`<div class="orbit o${n}"><div class="cube">${['f','b','l','r','t','u'].map(k=>`<i class="${k}"></i>`).join('')}</div></div>`;
  const s=document.createElement('div');
  s.id='stage3d'; s.setAttribute('aria-hidden','true');
  s.innerHTML=`<div class="float"><div class="scene"><div class="floor"></div><div class="glow"></div><div class="ring r1"></div><div class="ring r2"></div><div class="ring r3"></div><img class="plane back" src="${logo}" alt=""><img class="plane mid" src="${logo}" alt=""><img class="plane front" src="${logo}" alt="">${cube(1)}${cube(2)}${cube(3)}</div></div>`;
  document.body.prepend(s);
 }
 function sync(){ const home=!!document.querySelector('#app .hero'); if(home) buildStage(); document.body.classList.toggle('on-home',home); }
 const app=document.getElementById('app');
 if(app) new MutationObserver(sync).observe(app,{childList:true});
 sync();
})();

(() => {
 const nav = document.getElementById('component-navigation');
 const stage = document.getElementById('component-orbit');
 const mode = document.getElementById('orbit-toggle');
 const playback = document.getElementById('orbit-playback');
 const motion = document.getElementById('orbit-motion');
 const speed = document.getElementById('orbit-speed');
 const brand = document.getElementById('orbit-brand');
 const brandReset = document.getElementById('orbit-brand-reset');
 const nodes = Array.from(stage.querySelectorAll('.orbit-node'));
 const cards = Array.from(nav.querySelectorAll('.component-card'));
 const eligible = matchMedia('(min-width:841px) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
 const glyphs = {"orbit":"<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" aria-hidden=\"true\"><ellipse cx=\"12\" cy=\"12\" rx=\"10\" ry=\"4.7\" transform=\"rotate(-35 12 12)\"/><circle cx=\"12\" cy=\"12\" r=\"2.7\"/><circle cx=\"20.2\" cy=\"6.1\" r=\"1.9\" fill=\"currentColor\" stroke=\"none\"/></svg>","grid":"<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" aria-hidden=\"true\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"2\"/></svg>","pause":"<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><rect x=\"7\" y=\"5\" width=\"4\" height=\"14\" rx=\"1\"/><rect x=\"14\" y=\"5\" width=\"4\" height=\"14\" rx=\"1\"/></svg>","play":"<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M8 5.5a1 1 0 0 0-1 1v11a1 1 0 0 0 1.5.9l9-5.5a1 1 0 0 0 0-1.8l-9-5.5Z\"/></svg>"};
 let brandCentered=true, preferred=true, enabled=false, paused=false, hovering=false, focused=false, frame=0, phase=-Math.PI/2, last=0;
 const spots=new Map();
 const arabic=()=>document.documentElement.lang==='ar';
 const label=(el,en,ar)=>{const name=arabic()?ar:en;el.setAttribute('aria-label',name);el.title=name;};
 function labels(){
  mode.innerHTML=enabled?glyphs.grid:glyphs.orbit;
  label(mode,enabled?'Show component grid':'Show orbital navigation',enabled?'عرض شبكة المكونات':'عرض التنقل المداري');
  mode.setAttribute('aria-expanded',String(enabled));
  mode.dataset.active=String(enabled);
  label(brand,'M7 AI.G on Instagram','M7 AI.G \u0639\u0644\u0649 \u0625\u0646\u0633\u062a\u063a\u0631\u0627\u0645');
  label(brandReset,'Center M7 AI.G','\u0625\u0639\u0627\u062f\u0629 M7 AI.G \u0644\u0644\u0645\u0631\u0643\u0632');
  motion.innerHTML=paused?glyphs.play:glyphs.pause;
  label(motion,paused?'Play orbit':'Pause orbit',paused?'تشغيل المدار':'إيقاف المدار مؤقتاً');
  motion.dataset.active=String(paused);
  label(speed,'Orbit speed','سرعة المدار');
 }
 function showBrand(next){
  brandCentered=next;brand.hidden=!next;stage.dataset.center=next?'brand':'component';brandReset.dataset.active=String(next);start();
 }
 function stop(){if(frame) cancelAnimationFrame(frame);frame=0;last=0;}
 function draw(now){
  frame=0;
  if(enabled && !eligible.matches){setMode(false);return;}
  if(!enabled || document.hidden){last=0;return;}
  const delta=last?Math.min((now-last)/1000,.05):0;
  last=now;
  if(!paused && !focused) phase=(phase+delta*.22*Number(speed.value)*(hovering ? .18 : 1))%(Math.PI*2);
  const selected=brandCentered?null:(nodes.find(node=>node.getAttribute('aria-pressed')==='true')||nodes[1]);
  // Each component retains its own orbital slot. Selecting one moves only it and
  // the old center, so the other nodes do not jump or cross each other.
  const targets=new Map(nodes.map((node,index)=>{
   const a=phase+index*Math.PI*2/nodes.length;
   return [node,node===selected?[0,0]:[Math.cos(a)*89,Math.sin(a)*89]];
  }));
  let settling=false;
  for(const node of nodes){
   const target=targets.get(node);
   const old=spots.get(node)||target;
   const ease=delta?1-Math.exp(-delta*9):1;
   const current=[old[0]+(target[0]-old[0])*ease,old[1]+(target[1]-old[1])*ease];
   if(Math.hypot(target[0]-current[0],target[1]-current[1])>.15) settling=true;
   spots.set(node,current);
   node.style.setProperty('--orbit-x',current[0].toFixed(2)+'px');
   node.style.setProperty('--orbit-y',current[1].toFixed(2)+'px');
  }
  if((!paused && !focused)||settling) frame=requestAnimationFrame(draw);
  else last=0;
 }
 function start(){
  if(!frame && enabled && eligible.matches && !document.hidden){last=performance.now();frame=requestAnimationFrame(draw);}
 }
 function setMode(next){
  const hadFocus=stage.contains(document.activeElement);
  enabled=Boolean(next && eligible.matches);
  nav.classList.toggle('orbit-mode',enabled);
  stage.hidden=!enabled;playback.hidden=!enabled;
  hovering=false;focused=false;spots.clear();
  if(enabled) start();else {
   stop();
   if(hadFocus) cards.find(card=>card.getAttribute('aria-pressed')==='true')?.focus({preventScroll:true});
  }
  labels();
 }
 mode.addEventListener('click',()=>{preferred=!enabled;setMode(preferred);});
 brandReset.addEventListener('click',()=>showBrand(true));
 const selectCenter=event=>{if(event.target.closest?.('[data-node]'))showBrand(false);};
 document.addEventListener('click',selectCenter);
 document.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')selectCenter(event);});
 motion.addEventListener('click',()=>{paused=!paused;labels();start();});
 stage.addEventListener('pointerenter',()=>{hovering=true;});
 stage.addEventListener('pointerleave',()=>{hovering=false;});
 stage.addEventListener('focusin',event=>{focused=event.target.matches(':focus-visible');});
 stage.addEventListener('pointerdown',()=>{focused=false;start();});
 stage.addEventListener('focusout',e=>{if(!stage.contains(e.relatedTarget)){focused=false;start();}});
 new MutationObserver(start).observe(stage,{attributes:true,attributeFilter:['aria-pressed'],subtree:true});
 eligible.addEventListener('change',()=>setMode(preferred));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else start();});
 new MutationObserver(labels).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 showBrand(true);
 setMode(preferred);
})();
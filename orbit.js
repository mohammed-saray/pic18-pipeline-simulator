(() => {
 const nav = document.getElementById('component-navigation');
 const stage = document.getElementById('component-orbit');
 const mode = document.getElementById('orbit-toggle');
 const playback = document.getElementById('orbit-playback');
 const motion = document.getElementById('orbit-motion');
 const speed = document.getElementById('orbit-speed');
 const nodes = Array.from(stage.querySelectorAll('.orbit-node'));
 const cards = Array.from(nav.querySelectorAll('.component-card'));
 const eligible = matchMedia('(min-width:841px) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
 const glyphs = {"orbit":"<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" aria-hidden=\"true\"><ellipse cx=\"12\" cy=\"12\" rx=\"10\" ry=\"4.7\" transform=\"rotate(-35 12 12)\"/><circle cx=\"12\" cy=\"12\" r=\"2.7\"/><circle cx=\"20.2\" cy=\"6.1\" r=\"1.9\" fill=\"currentColor\" stroke=\"none\"/></svg>","grid":"<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" aria-hidden=\"true\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"2\"/></svg>","pause":"<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><rect x=\"7\" y=\"5\" width=\"4\" height=\"14\" rx=\"1\"/><rect x=\"14\" y=\"5\" width=\"4\" height=\"14\" rx=\"1\"/></svg>","play":"<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M8 5.5a1 1 0 0 0-1 1v11a1 1 0 0 0 1.5.9l9-5.5a1 1 0 0 0 0-1.8l-9-5.5Z\"/></svg>"};
 let enabled=false, paused=false, hovering=false, focused=false, frame=0, phase=-Math.PI/2, last=0;
 const spots=new Map();
 const arabic=()=>document.documentElement.lang==='ar';
 const label=(el,en,ar)=>{const name=arabic()?ar:en;el.setAttribute('aria-label',name);el.title=name;};
 function labels(){
  mode.innerHTML=enabled?glyphs.grid:glyphs.orbit;
  label(mode,enabled?'Show component grid':'Show orbital navigation',enabled?'عرض شبكة المكونات':'عرض التنقل المداري');
  mode.setAttribute('aria-pressed',String(enabled));
  motion.innerHTML=paused?glyphs.play:glyphs.pause;
  label(motion,paused?'Play orbit':'Pause orbit',paused?'تشغيل المدار':'إيقاف المدار مؤقتاً');
  motion.setAttribute('aria-pressed',String(paused));
  label(speed,'Orbit speed','سرعة المدار');
 }
 function stop(){if(frame) cancelAnimationFrame(frame);frame=0;last=0;}
 function draw(now){
  frame=0;
  if(enabled && !eligible.matches){setMode(false);return;}
  if(!enabled || document.hidden){last=0;return;}
  const delta=last?Math.min((now-last)/1000,.05):0;
  last=now;
  if(!paused && !focused) phase=(phase+delta*.22*Number(speed.value)*(hovering ? .18 : 1))%(Math.PI*2);
  const selected=nodes.find(node=>node.getAttribute('aria-pressed')==='true')||nodes[1];
  const others=nodes.filter(node=>node!==selected);
  const targets=new Map([[selected,[0,0]]]);
  others.forEach((node,index)=>{
   const a=phase+index*Math.PI*2/others.length;
   targets.set(node,[Math.cos(a)*78,Math.sin(a)*78]);
  });
  for(const node of nodes){
   const target=targets.get(node);
   const old=spots.get(node)||target;
   const ease=delta?1-Math.exp(-delta*9):1;
   const current=[old[0]+(target[0]-old[0])*ease,old[1]+(target[1]-old[1])*ease];
   spots.set(node,current);
   node.style.setProperty('--orbit-x',current[0].toFixed(2)+'px');
   node.style.setProperty('--orbit-y',current[1].toFixed(2)+'px');
  }
  frame=requestAnimationFrame(draw);
 }
 function start(){if(!frame && enabled && eligible.matches && !document.hidden) frame=requestAnimationFrame(draw);}
 function setMode(next){
  enabled=Boolean(next && eligible.matches);
  nav.classList.toggle('orbit-mode',enabled);
  stage.hidden=!enabled;playback.hidden=!enabled;
  hovering=false;focused=false;spots.clear();
  if(enabled) start();else stop();
  labels();
 }
 mode.addEventListener('click',()=>setMode(!enabled));
 motion.addEventListener('click',()=>{paused=!paused;labels();});
 stage.addEventListener('pointerenter',()=>{hovering=true;});
 stage.addEventListener('pointerleave',()=>{hovering=false;});
 stage.addEventListener('focusin',event=>{focused=event.target.matches(':focus-visible');});
 stage.addEventListener('pointerdown',()=>{focused=false;});
 stage.addEventListener('focusout',e=>{if(!stage.contains(e.relatedTarget))focused=false;});
 eligible.addEventListener('change',()=>{if(!eligible.matches)setMode(false);});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else start();});
 new MutationObserver(labels).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 labels();
})();
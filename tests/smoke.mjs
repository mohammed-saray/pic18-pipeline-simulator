import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
const chrome = process.env.CHROME_EXE || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'pic18-test-'));
const child = spawn(chrome, ['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-default-apps','--window-size=1400,950','about:blank'], {stdio:'ignore',windowsHide:true});
const wait = ms => new Promise(r=>setTimeout(r,ms));
let socket, seq = 0;
const pending = new Map(), errors=[];
let passed=0;
async function rpc(method,params={}) {
 const id=++seq;
 return new Promise((resolve,reject)=>{
  pending.set(id,{resolve,reject});
  socket.send(JSON.stringify({id,method,params}));
 });
}
async function evaluate(expression) {
 const reply=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(reply.exceptionDetails) throw new Error(JSON.stringify(reply.exceptionDetails));
 return reply.result.value;
}
function check(name,value,expected){assert.deepEqual(value,expected,name);console.log('PASS',name);passed++;}
const page=pathToFileURL(resolve('index.html')).href;
try {
 let port;
 for(let n=0;n<80;n++){try{port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);if(port)break;}catch{}await wait(150);}
 assert(port,'Chrome debug port ready');
 const targets=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
 const target=targets.find(x=>x.type==='page');
 socket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
 socket.addEventListener('message',e=>{
  const msg=JSON.parse(e.data);
  if(msg.id){const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}
  else if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
 });
 await rpc('Runtime.enable');
 await rpc('Page.enable');
 await rpc('Emulation.setDeviceMetricsOverride',{width:1400,height:950,deviceScaleFactor:1,mobile:false});
 await rpc('Page.navigate',{url:page});
 for(let n=0;n<40;n++){if(await evaluate("document.readyState==='complete' && !!document.querySelector('.component-card')"))break;await wait(100);}
 check('original project logo is separate from M7 and matches favicon',await evaluate("(()=>{const header=document.querySelector('.brand .project-logo'),tab=document.querySelector('link[rel=icon]'),m7=document.querySelector('#orbit-brand img');return header.complete&&header.naturalWidth>0&&tab.type==='image/svg+xml'&&tab.href===header.src&&header.src.endsWith('/pic18-logo.svg')&&m7.src!==header.src})()"),true);
 check('first paint opens desktop orbit',await evaluate("!document.querySelector('#component-orbit').hidden && document.querySelector('#component-navigation').classList.contains('orbit-mode')"),true);
 await wait(250);
 check('default original M7 logo center and safe Instagram link',await evaluate("(()=>{const a=document.querySelector('#orbit-brand'),i=a.querySelector('img');return !a.hidden&&a.href==='https://www.instagram.com/m7.ai.g/'&&a.target==='_blank'&&a.rel.includes('noopener')&&a.rel.includes('noreferrer')&&i.naturalWidth>0&&i.getAttribute('src')==='m7-liquid-glass.png'})()"),true);
 check('five components orbit around original logo initially',await evaluate("document.querySelector('#component-orbit').dataset.center==='brand'&&[...document.querySelectorAll('.orbit-node')].every(el=>Math.hypot(parseFloat(el.style.getPropertyValue('--orbit-x')),parseFloat(el.style.getPropertyValue('--orbit-y')))>85)"),true);
 const snapshot=()=>evaluate("['cycle-count','tile-flash','tile-cpu','tile-ram','tile-pc','tile-wreg'].map(id=>document.getElementById(id).textContent)");
 check('initial values',await snapshot(),['00 / 04','—','Idle','0x00','0x0000','0x00']);
 const frames=[['01 / 04','MOVLW','Idle','0x00','0x0002','0x00'],['02 / 04','MOVWF','MOVLW','0x00','0x0004','0x25'],['03 / 04','INCF','MOVWF','0x25','0x0006','0x25'],['04 / 04','—','INCF','0x26','0x0006','0x25']];
 for(let i=0;i<frames.length;i++){await evaluate("document.querySelector('#next').click()");check('cycle '+(i+1),await snapshot(),frames[i]);}
 check('next disabled after final',await evaluate("document.querySelector('#next').disabled"),true);
 for (const key of ['flash','cpu','ram','pc','wreg']){
  await evaluate("document.querySelector('.component-card[data-node="+key+"]').click()");
  check(key+' selected and board synchronized',await evaluate("[...document.querySelectorAll('[data-node="+key+"]')].every(e=>e.getAttribute('aria-pressed')==='true')"),true);
 }
 check('WREG inspector',await evaluate("document.querySelector('#node-value').textContent"),'0x25');
 await evaluate("document.querySelector('.node[data-node=ram]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
 check('SVG keyboard selection',await evaluate("document.querySelector('.component-card[data-node=ram]').getAttribute('aria-pressed')"),'true');
 check('RAM inspector',await evaluate("document.querySelector('#node-value').textContent"),'RAM[0x40] = 0x26');
 await evaluate("document.querySelector('#previous').click()");
 check('previous',await snapshot(),frames[2]);
 await evaluate("document.querySelector('[data-cycle=\"1\"]').click()");
 check('timeline jump',await snapshot(),frames[0]);
 await evaluate("document.querySelector('#reset').click()");
 check('reset',await snapshot(),['00 / 04','—','Idle','0x00','0x0000','0x00']);
 await evaluate("document.querySelector('#play').click()");
 check('play advances immediately',await snapshot(),frames[0]);
 await evaluate("document.querySelector('#play').click()");
 check('pause',await evaluate("document.querySelector('#play').textContent"),'Play');
 const coords=await evaluate("(()=>{const r=document.querySelector('.intro-copy > p:last-child').getBoundingClientRect();return {x:r.left+25,y:r.top+8};})()");
 await rpc('Input.dispatchMouseEvent',{type:'mouseMoved',...coords});
 await wait(220);
 check('reading guide real pointer',await evaluate("document.querySelector('.intro-copy > p:last-child').classList.contains('is-reading') && parseFloat(document.querySelector('.intro-copy > p:last-child').style.getPropertyValue('--reading-w'))>100"),true);
 await rpc('Input.dispatchMouseEvent',{type:'mouseMoved',x:5,y:5});
 await wait(120);
 check('reading guide clears',await evaluate("!document.querySelector('.intro-copy > p:last-child').classList.contains('is-reading')"),true);
 check('exact logo loaded',await evaluate("document.querySelector('.creator-signature img').naturalWidth>0"),true);
 check('desktop no overflow',await evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1"),true);
 check('desktop enlarged board',await evaluate("document.querySelector('.graph').getBoundingClientRect().height>=360"),true);
 const shot=(await rpc('Page.captureScreenshot',{format:'png'})).data;
 if(process.env.PIC18_SCREENSHOT) await writeFile(process.env.PIC18_SCREENSHOT,Buffer.from(shot,'base64'));
 check('orbit is desktop default',await evaluate("!document.querySelector('#component-orbit').hidden && !document.querySelector('#orbit-playback').hidden"),true);
 check('orbit toggle icon only',await evaluate("document.querySelector('#orbit-toggle').textContent.trim()==='' && !!document.querySelector('#orbit-toggle svg')"),true);
 await evaluate("document.querySelector('#orbit-toggle').click()");
 check('grid remains available when desired',await evaluate("document.querySelector('#component-orbit').hidden"),true);
 await evaluate("document.querySelector('#orbit-toggle').click()");
 await wait(300);
 check('orbit and controls open',await evaluate("!document.querySelector('#component-orbit').hidden && !document.querySelector('#orbit-playback').hidden"),true);
 check('five fixed cards and five orbital nodes',await evaluate("[document.querySelectorAll('.component-card').length,document.querySelectorAll('.orbit-node').length]"),[5,5]);
 check('selected RAM is central',await evaluate("(()=>{const el=document.querySelector('.orbit-node[data-node=ram]');return el.getAttribute('aria-pressed')==='true' && Math.abs(parseFloat(el.style.getPropertyValue('--orbit-x')))<1 && Math.abs(parseFloat(el.style.getPropertyValue('--orbit-y')))<1;})()"),true);
 const fixedBefore=await evaluate("(()=>{const r=document.querySelector('.component-card').getBoundingClientRect();return [r.left,r.top,document.querySelector('#cycle-count').textContent]})()");
 const orbitPosition=()=>evaluate("(()=>{const n=document.querySelector('.orbit-node[data-node=flash]');return [parseFloat(n.style.getPropertyValue('--orbit-x')),parseFloat(n.style.getPropertyValue('--orbit-y'))]})()");
 let initial=await orbitPosition();
 await wait(450);
 const oneXDistance=await orbitPosition().then(p=>Math.hypot(p[0]-initial[0],p[1]-initial[1]));
 check('orbit gently moves',oneXDistance>2,true);
 check('fixed register card and cycle remain still',await evaluate("(()=>{const r=document.querySelector('.component-card').getBoundingClientRect();return [r.left,r.top,document.querySelector('#cycle-count').textContent]})()"),fixedBefore);
 check('numeric speeds available',await evaluate("[...document.querySelector('#orbit-speed').options].map(o=>o.value)"),['1','2','3']);
 await evaluate("document.querySelector('#orbit-speed').value='3'");
 check('3x selected',await evaluate("document.querySelector('#orbit-speed').value"),'3');
 await evaluate("document.querySelector('#orbit-motion').click()");
 await wait(650);initial=await orbitPosition();await wait(320);
 check('manual pause stops orbit',await orbitPosition().then(p=>Math.hypot(p[0]-initial[0],p[1]-initial[1])<.5),true);
 check('pause/play icon only',await evaluate("document.querySelector('#orbit-motion').textContent.trim()==='' && document.querySelector('#orbit-motion').getAttribute('aria-label')==='Play orbit'"),true);
 await evaluate("document.querySelector('#orbit-motion').click()");
 await wait(300);initial=await orbitPosition();await wait(450);
 const normalDistance=await orbitPosition().then(p=>Math.hypot(p[0]-initial[0],p[1]-initial[1]));
 check('3x actually faster than 1x',normalDistance>oneXDistance*1.6,true);
 const pc=await evaluate("(()=>{const r=document.querySelector('.orbit-node[data-node=pc]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
 await rpc('Input.dispatchMouseEvent',{type:'mouseMoved',...pc});
 await wait(500);initial=await orbitPosition();await wait(450);
 const slowDistance=await orbitPosition().then(p=>Math.hypot(p[0]-initial[0],p[1]-initial[1]));
 check('pointer interaction slows orbit without stopping',slowDistance>0.5 && slowDistance<normalDistance*.45,true);
 const pcNow=await evaluate("(()=>{const r=document.querySelector('.orbit-node[data-node=pc]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
 await rpc('Input.dispatchMouseEvent',{type:'mouseMoved',...pcNow});
 await rpc('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...pcNow});
 await rpc('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...pcNow});
 await wait(750);
 check('orbit mouse click selects PC everywhere',await evaluate("[...document.querySelectorAll('[data-node=pc]')].every(el=>el.getAttribute('aria-pressed')==='true') && document.querySelector('#node-value').textContent==='0x0002'"),true);
 check('new selected orbit node smoothly reaches center',await evaluate("(()=>{const el=document.querySelector('.orbit-node[data-node=pc]');return Math.abs(parseFloat(el.style.getPropertyValue('--orbit-x')))<1 && Math.abs(parseFloat(el.style.getPropertyValue('--orbit-y')))<1})()"),true);
 check('orbit selection does not advance simulation',await snapshot(),frames[0]);
 check('component selection hides brand center',await evaluate("document.querySelector('#orbit-brand').hidden && document.querySelector('#component-orbit').dataset.center==='component'"),true);
 await evaluate("document.querySelector('#orbit-brand-reset').click()");
 await wait(700);
 check('logo restore keeps PC inspector and cycle fixed',await evaluate("!document.querySelector('#orbit-brand').hidden && document.querySelector('#component-orbit').dataset.center==='brand' && document.querySelector('#node-value').textContent==='0x0002' && document.querySelector('#cycle-count').textContent==='01 / 04'"),true);
 await evaluate("document.querySelector('.orbit-node[data-node=pc]').click()");
 await wait(700);
 check('select again returns PC to center',await evaluate("document.querySelector('#orbit-brand').hidden && Math.abs(parseFloat(document.querySelector('.orbit-node[data-node=pc]').style.getPropertyValue('--orbit-x')))<1"),true);
 await rpc('Input.dispatchMouseEvent',{type:'mouseMoved',x:5,y:5});
 await rpc('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 await rpc('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 await wait(600);
 check('keyboard focus is visible on orbit node',await evaluate("document.activeElement.classList.contains('orbit-node') && document.activeElement.matches(':focus-visible')"),true);
 initial=await orbitPosition();await wait(300);
 check('keyboard focus pauses orbit for accessible selection',await orbitPosition().then(p=>Math.hypot(p[0]-initial[0],p[1]-initial[1])<.5),true);
 const orbitShot=(await rpc('Page.captureScreenshot',{format:'png'})).data;
 if(process.env.PIC18_ORBIT_SCREENSHOT) await writeFile(process.env.PIC18_ORBIT_SCREENSHOT,Buffer.from(orbitShot,'base64'));
 check('orbit desktop no overflow',await evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1"),true);
 await evaluate("document.querySelector('#orbit-toggle').click()");
 check('grid restored',await evaluate("document.querySelector('#component-orbit').hidden && !document.querySelector('#component-navigation').classList.contains('orbit-mode')"),true);
 check('focus restored to selected static card when orbit closes',await evaluate("document.activeElement.classList.contains('component-card') && document.activeElement.getAttribute('data-node')==='pc'"),true);
 await evaluate("document.querySelector('#orbit-toggle').click()");
 await rpc('Emulation.setTouchEmulationEnabled',{enabled:true});
 await wait(250);
 check('desktop touch forces static mode',await evaluate("document.querySelector('#component-orbit').hidden && getComputedStyle(document.querySelector('.component-mode')).display==='none'"),true);
 await rpc('Emulation.setTouchEmulationEnabled',{enabled:false});
 await wait(100);
 check('desktop eligibility restores preferred orbit',await evaluate("!document.querySelector('#component-orbit').hidden"),true);
 await rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await wait(350);
 console.log('Reduced diagnostics',await evaluate("({reduced:matchMedia('(prefers-reduced-motion:reduce)').matches,eligible:matchMedia('(min-width:841px) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches,hidden:document.querySelector('#component-orbit').hidden,display:getComputedStyle(document.querySelector('.component-mode')).display})"));
 check('reduced-motion desktop fallback',await evaluate("document.querySelector('#component-orbit').hidden && getComputedStyle(document.querySelector('.component-mode')).display==='none'"),true);
 await rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 await wait(100);
 check('desktop eligibility restores preferred orbit',await evaluate("!document.querySelector('#component-orbit').hidden"),true);
 await evaluate("document.querySelector('#language').click()");
 check('Arabic RTL enabled',await evaluate("[document.documentElement.lang,document.documentElement.dir]"),['ar','rtl']);
 check('orbit control label is Arabic',await evaluate("(/[\u0600-\u06ff]/).test(document.querySelector('#orbit-toggle').getAttribute('aria-label'))"),true);
 check('Arabic M7 AI.G orbit identity',await evaluate("document.querySelector('#component-orbit').getAttribute('aria-label').includes('M7 AI.G')"),true);
 check('Arabic text displayed',await evaluate("(/[\\u0600-\\u06ff]/).test(document.querySelector('h1').textContent)"),true);
 check('section navigator has four genuine icon-only links',await evaluate("(()=>{const links=[...document.querySelectorAll('.section-jumps a')];return links.length===4&&links.every(a=>a.textContent.trim()===''&&!!a.querySelector('svg')&&!!document.querySelector(a.hash)&&a.getAttribute('aria-label').length>0&&a.title===a.getAttribute('aria-label'))})()"),true);
 const beforeJump=await snapshot();
 for(const id of ['lab-map','lab-inspector','lab-timeline','lab-reference']){
  await evaluate("document.querySelector('.section-jumps a[href=\"#"+id+"\"]').click()");
  await wait(120);
  check('native section jump '+id,await evaluate("[location.hash,document.activeElement.id]"),['#'+id,id]);
 }
 check('navigation never changes simulation',await snapshot(),beforeJump);
 await evaluate("history.replaceState(null,'',location.pathname);window.scrollTo(0,0)");
 await rpc('Emulation.setDeviceMetricsOverride',{width:375,height:812,deviceScaleFactor:1,mobile:true});
 await rpc('Emulation.setTouchEmulationEnabled',{enabled:true});
 await wait(250);
 check('mobile fallback grid and no orbital controls',await evaluate("document.querySelector('#component-orbit').hidden && getComputedStyle(document.querySelector('.component-mode')).display==='none' && getComputedStyle(document.querySelector('.component-strip')).display==='grid'"),true);
 check('mobile section navigation visible with 44px icons',await evaluate("getComputedStyle(document.querySelector('.section-jumps')).display==='flex'&&[...document.querySelectorAll('.section-jumps a')].every(a=>a.getBoundingClientRect().width>=44&&a.getBoundingClientRect().height>=44)"),true);
 check('mobile RTL no horizontal overflow',await evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1"),true);
 check('mobile targets >=44px',await evaluate("[...document.querySelectorAll('button.component-card,.controls button')].filter(e=>!e.disabled).every(e=>e.getBoundingClientRect().height>=44)"),true);
 await evaluate("document.querySelector('#next').click()");
 check('mobile cycle value',await evaluate("document.querySelector('#tile-pc').textContent"),'0x0004');
 const mobileShot=(await rpc('Page.captureScreenshot',{format:'png'})).data;
 if(process.env.PIC18_MOBILE_SCREENSHOT) await writeFile(process.env.PIC18_MOBILE_SCREENSHOT,Buffer.from(mobileShot,'base64'));
 await rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 check('reduced motion hides particles',await evaluate("getComputedStyle(document.querySelector('.packet')).display"),'none');
 await evaluate("document.querySelector('#language').click()");
 await wait(250);
 console.log('Mobile EN dimensions',await evaluate("({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>document.documentElement.clientWidth+1&&e.getBoundingClientRect().width>0).slice(0,12).map(e=>[e.tagName,e.id,e.className?.baseVal??e.className,e.getBoundingClientRect().right])})"));
 check('English LTR mobile',await evaluate("[document.documentElement.lang,document.documentElement.dir,document.documentElement.scrollWidth<=document.documentElement.clientWidth+1]"),['en','ltr',true]);
 check('no browser JS errors',errors,[]);
 console.log('All passed:',passed);
}finally{
 try{socket?.close()}catch{}
 child.kill();
 await wait(250);
 const root=await realpath(tmpdir()), target=await realpath(profile).catch(()=>null);
 if(target && dirname(target).toLowerCase()===root.toLowerCase() && basename(target).startsWith('pic18-test-')) await rm(target,{recursive:true,force:true,maxRetries:3,retryDelay:150}).catch(()=>{});
}

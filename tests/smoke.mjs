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
 await evaluate("document.querySelector('#language').click()");
 check('Arabic RTL enabled',await evaluate("[document.documentElement.lang,document.documentElement.dir]"),['ar','rtl']);
 check('Arabic text displayed',await evaluate("(/[\\u0600-\\u06ff]/).test(document.querySelector('h1').textContent)"),true);
 await rpc('Emulation.setDeviceMetricsOverride',{width:375,height:812,deviceScaleFactor:1,mobile:true});
 await rpc('Emulation.setTouchEmulationEnabled',{enabled:true});
 await wait(250);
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

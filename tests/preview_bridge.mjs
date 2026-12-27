// Execute the shipped bridge with a controlled DOM/preference/clipboard host.
// This is not a claim to real assistive-technology or browser preference coverage.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

async function host({reduce=false,search='',copyReject=false}={}) {
 let document;
 class Element {
  constructor(){this.dataset={};this.hidden=false;this.disabled=false;this.attrs={};this.listeners={};this.nodes={};this.textContent='';this.className='';this.classList={toggle(){}};this.scrollHeight=0;this.scrollTop=0;this.clientHeight=0;this.isConnected=true;this.open=false;}
  querySelector(k){return this.nodes[k] || null;}
  querySelectorAll(k){return this.groups?.[k] || [];}
  setAttribute(k,v){this.attrs[k]=v;}
  getAttribute(k){return this.attrs[k] ?? null;}
  removeAttribute(k){delete this.attrs[k];}
  addEventListener(k,fn){this.listeners[k]=fn;}
  focus(){document.activeElement=this;}
  showModal(){this.open=true;}
  close(){this.open=false;this.listeners.close?.();}
  closest(){return this;}
 }
 const el=()=>new Element();const root=el();const meter=el(),stop=el(),boot=el(),play=el(),step=el(),motion=el(),report=el(),toggle=el(),error=el();
 for(const item of [meter,stop,boot])item.nodes={'.badge':el(),small:el()};
 play.nodes.span=el();report.setAttribute('href','/sample-report');const steps=Array.from({length:6},el);
 const controls=[play,step,...steps,toggle,meter,stop,boot];controls.forEach(e=>e.disabled=true);
 root.nodes={'[data-play]':play,'[data-step]':step,'[data-demo-error]':error,'[data-motion-note]':motion,'.demo-explanation a':report,'.finding[data-open-frame="stop-result"]':stop,'.finding[data-open-frame="boot-result"]':boot,'[data-meter-finding]':meter};
 for(const k of ['messages','status','power','energy','time','count','session','description','announcement'])root.nodes['[data-demo-'+k+']']=el();
 root.groups={'.step-button':steps,'[data-frame-stage]':[],'.energy-bars i':[],'[data-demo-action], [data-failure-toggle], .finding':controls};
 const dialog=el(),close=el(),body=el(),title=el(),copy=el(),example=el(),copyStatus=el();dialog.nodes['[data-close-dialog]']=close;example.textContent='original example';copy.dataset.copyExample='example';copy.parentElement=el();copy.parentElement.nodes['[data-example-status]']=copyStatus;
 const callbacks={};document={hidden:false,activeElement:null,documentElement:{dataset:{}},head:{append(e){document.engine=e;}},createElement:el,createComment:el,getElementById(id){return id==='example'?example:null;},addEventListener(k,fn){callbacks[k]=fn;},querySelector(k){return {'[data-demo-root]':root,'#frame-dialog':dialog,'#frame-dialog-body':body,'#frame-dialog-title':title}[k] || null;},querySelectorAll(k){return {'[data-copy-example]':[copy],'[data-theme-toggle]':[],'[data-meter-finding]':[meter],'[data-sample-report]':[report],'[data-failure-toggle]':[toggle]}[k] || [];}};
 const preference={matches:reduce,addEventListener(k,fn){this.change=fn;}};const timers=[];let transports=0;
 const denied=()=>{transports++;throw new Error('Public preview transport denied');};
 const sandbox={document,console,URLSearchParams,Error,Date,location:{search},localStorage:{getItem(){return null;},setItem(){}},matchMedia:q=>q.includes('reduced-motion')?preference:{matches:false,addEventListener(){}},navigator:{clipboard:{async writeText(){if(copyReject)throw new Error('owned denial');}}},setTimeout:(fn,ms)=>{timers.push({fn,ms});},fetch:denied,WebSocket:denied,XMLHttpRequest:denied};sandbox.window=sandbox;
 const context=vm.createContext(sandbox);
 const fixture=new vm.SourceTextModule(fs.readFileSync('dist/assets/packages/test-fixtures/charging.js','utf8'),{context});
 const bridge=new vm.SourceTextModule(fs.readFileSync('dist/assets/apps/website/src/bridge.js','utf8'),{context});
 await bridge.link(spec=>{assert.ok(spec.endsWith('/packages/test-fixtures/charging.js'));return fixture;});await bridge.evaluate();
 return {document,root,meter,stop,boot,play,step,motion,report,toggle,error,copy,copyStatus,dialog,close,body,title,preference,timers,callbacks,bridge,ffi:sandbox.__ffiImports,transports:()=>transports,action:value=>callbacks.click({target:{dataset:{demoAction:String(value)},closest(){return this;},hasAttribute(){return false;}}})};
}
const checks=[];
async function check(name,fn){await fn();checks.push(name);}
await check('reduced-motion static entry and manual controls',async()=>{const h=await host({reduce:true});assert.equal(h.ffi.labInitialStage(),5);h.ffi.labRender(5,0,0);assert.equal(h.play.disabled,true);assert.equal(h.step.disabled,true);assert.equal(h.motion.hidden,false);assert.equal(h.meter.disabled,false);h.ffi.labRender(2,0,0);assert.equal(h.step.disabled,false);assert.equal(h.meter.disabled,true);assert.equal(h.stop.disabled,true);assert.equal(h.transports(),0);});
await check('timeout and late initialization recovery',async()=>{const h=await host();assert.equal(h.play.disabled,true);h.timers.find(t=>t.ms===5000).fn();assert.equal(h.error.hidden,false);assert.equal(h.toggle.disabled,true);h.ffi.labRender(0,0,0);assert.equal(h.error.hidden,true);assert.equal(h.play.disabled,false);assert.equal(h.boot.disabled,false);assert.equal(h.meter.disabled,true);h.document.engine.listeners.error();assert.equal(h.error.hidden,true);});
await check('immediate missing-engine failure',async()=>{const h=await host();h.document.engine.listeners.error();assert.equal(h.error.hidden,false);assert.equal(h.play.disabled,true);assert.equal(h.meter.disabled,true);assert.equal(h.transports(),0);});
await check('preference and visibility pause clear queued playback',async()=>{const h=await host();h.ffi.labRender(2,0,0);await h.action(1);h.preference.matches=true;h.preference.change();assert.equal(h.ffi.labAction(),2);assert.equal(h.ffi.labAction(),0);h.ffi.labRender(2,0,0);assert.equal(h.play.disabled,true);h.preference.matches=false;h.preference.change();assert.equal(h.ffi.labAction(),2);h.ffi.labRender(2,0,0);assert.equal(h.play.disabled,false);await h.action(1);h.document.hidden=true;h.callbacks.visibilitychange();assert.equal(h.ffi.labAction(),2);assert.equal(h.ffi.labAction(),0);});
await check('synthetic failure/report/reset agreement',async()=>{const h=await host({search:'?failure=1'});assert.equal(h.ffi.labAction(),5);h.ffi.labRender(5,0,1);assert.ok(h.meter.innerHTML.includes('150'));assert.equal(h.report.href,'/sample-report?failure=1');assert.equal(h.toggle.checked,true);h.ffi.labRender(0,0,0);assert.equal(h.report.href,'/sample-report');assert.equal(h.toggle.checked,false);assert.equal(h.meter.disabled,true);});
await check('message inspection pauses and restores trigger focus',async()=>{const h=await host();h.ffi.labRender(5,0,1);await h.action(1);h.bridge.namespace.openFrame('meter',h.meter);assert.equal(h.ffi.labAction(),2);assert.equal(h.ffi.labAction(),0);assert.equal(h.dialog.open,true);assert.equal(h.document.activeElement,h.close);assert.ok(h.body.innerHTML.includes('sample-meter'));assert.ok(h.body.innerHTML.includes('Expected 150 Wh'));h.dialog.close();assert.equal(h.document.activeElement,h.meter);});
await check('bounded action queue',async()=>{const h=await host();for(let i=0;i<64;i++)await h.action(3);let n=0;while(h.ffi.labAction())n++;assert.equal(n,32);assert.equal(h.transports(),0);});
await check('copy rejection offers manual recovery without success',async()=>{const h=await host({copyReject:true});assert.equal(h.copy.hidden,false);await h.copy.listeners.click();assert.match(h.copyStatus.textContent,/Copy is unavailable/);assert.doesNotMatch(h.copyStatus.textContent,/Example copied/);assert.equal(h.copy.disabled,false);});
await check('copy success follows clipboard completion',async()=>{const h=await host();await h.copy.listeners.click();assert.equal(h.copyStatus.textContent,'Example copied.');assert.equal(h.copy.disabled,false);assert.equal(h.transports(),0);});
console.log(JSON.stringify({checks:checks.length,names:checks}));

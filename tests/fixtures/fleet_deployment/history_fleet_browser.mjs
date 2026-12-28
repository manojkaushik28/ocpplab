import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';

const [origin,debug,output] = process.argv.slice(2);
const root = path.resolve('.local/qualification');
assert(output.startsWith(root+'/dev091-http-'));
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
assert(/^\d+$/.test(debug));
const checks = [];
const pending = new Map();
const failures=[];
const testSessions=process.env.EVLAB_SESSION_FILTER_BROWSER==='root-slot-approved';
const testModel=process.env.EVLAB_MODEL_RECOVERY_BROWSER==='root-slot-approved';
let failedRead='',interruptedReads=0;
const modelThemes=[];
const testEnergy=process.env.EVLAB_LOCAL_ENERGY_BROWSER==='root-slot-approved';
let simulating=false, simulationRequests=0;
let ws, session, sequence = 0, stage='connect', error = false, outside = 0, exceptions = 0;
function send(method, params={}, sid=session) {
  return new Promise((resolve,reject)=>{
    const id=++sequence;
    const timeout=setTimeout(()=>reject(Error('BROWSER_TIMEOUT')),10000);
    pending.set(id, data => { clearTimeout(timeout); data.error ? reject(Error('CDP_ERROR')) : resolve(data.result); });
    ws.send(JSON.stringify({id,method,params,...sid?{sessionId:sid}:{}}));
  });
}
async function evaluate(expression) {
  const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if (response.exceptionDetails) throw Error('BROWSER_SCRIPT');
  return response.result.value;
}
async function wait(label, expression) {
  stage=label;
  const end=Date.now()+12000;
  while (Date.now()<end) {
    if (await evaluate(expression)) { checks.push(label); return; }
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  if(label==='saved virtual connectors') {
    const state=await evaluate("(()=>{const text=document.querySelector('#energy-source-status')?.textContent||'';return ['saved virtual model','site changed','complete virtual inventory','Assign virtual stations','Operator access','saved configuration','Checking site access'].find(t=>text.includes(t))||'unclassified';})()");
    checks.push('snapshot state '+state);
  }
  if(label==='session detail') {
    const proof=await evaluate("({detail:!!document.querySelector('#session-detail'),correctURL:location.pathname.includes('/sessions/'),returnQuery:new URLSearchParams(location.search).has('sessionReturn'),returnLink:!!document.querySelector('a[href*=runState]'),heading:document.querySelector('h1')?.textContent?.slice(0,48)})");
    checks.push(proof);
  }
  throw Error('WAIT_FAILED');
}
async function click(selector) {
  await wait('available '+selector, '!!document.querySelector('+JSON.stringify(selector)+')&&!document.querySelector('+JSON.stringify(selector)+').disabled');
  const rect=await evaluate('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');el.scrollIntoView({block:"center"});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  for (const type of ['mousePressed','mouseReleased']) await send('Input.dispatchMouseEvent',{type,...rect,button:'left',clickCount:1});
}
async function visit(path) { await send('Page.navigate',{url:origin+path}); }
async function input(selector,text) {
  await click(selector);
  await send('Input.insertText',{text});
}
const checkWidth=async name=>{
  await send('Emulation.setDeviceMetricsOverride',{width:375,height:850,deviceScaleFactor:1,mobile:false});
  await wait(name,'document.documentElement.scrollWidth<=window.innerWidth');
};
try {
  const target=await (await fetch('http://127.0.0.1:'+debug+'/json/version',{redirect:'error'})).json();
  const url=new URL(target.webSocketDebuggerUrl);
  assert.equal(url.origin,'ws://127.0.0.1:'+debug);
  ws=new WebSocket(url);
  await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  ws.on('message',raw=>{
    const data=JSON.parse(raw);
    if(data.id) {pending.get(data.id)?.(data);pending.delete(data.id);return;}
    if(data.method==='Network.responseReceived' && data.params.response.status>=400) failures.push(data.params.response.status);
    if(data.method==='Runtime.exceptionThrown')exceptions++;
    if(data.method==='Fetch.requestPaused') {
      const request=data.params.request;
      if(simulating) simulationRequests++;
      if(testModel && failedRead && request.method==='GET' && request.url===origin+failedRead) {
        failedRead='';
        interruptedReads++;
        send('Fetch.failRequest',{requestId:data.params.requestId,errorReason:'Failed'}).catch(()=>{error=true;});
        return;
      }
      const allow=request.url.startsWith(origin+'/')||request.url==='about:blank'||request.url.startsWith('data:');
      if(!allow) outside++;
      send(allow?'Fetch.continueRequest':'Fetch.failRequest',{requestId:data.params.requestId,...allow?{}:{errorReason:'BlockedByClient'}}).catch(()=>{error=true;});
    }
  });
  const page=await send('Target.createTarget',{url:'about:blank'},null);
  session=(await send('Target.attachToTarget',{targetId:page.targetId,flatten:true},null)).sessionId;
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await visit('/dev-login');
  await click('#local-login-form button[type=submit]');
  await wait('operator session',"location.pathname.endsWith('/overview')&&document.querySelector('#current-identity')?.textContent.includes('Operator')");
  if(testModel) await modelWorkflow();
  await visit('/w/pilot/e/local/stations');
  await click('#deployment-panel summary');
  await wait('loaded fleet options',"[...document.querySelectorAll('#deployment-form select')].length===3&&[...document.querySelectorAll('#deployment-form select')].every(s=>s.options.length>1)");
  await evaluate("(()=>{for(const s of document.querySelectorAll('#deployment-form select')){s.selectedIndex=1;s.dispatchEvent(new Event('input',{bubbles:true}));}return true})()");
  if(testEnergy) {
    await evaluate("(()=>{const model=document.querySelector('#deployment-form [name=model]');model.selectedIndex=[...model.options].findIndex(o=>o.textContent.startsWith('Browser energy AC'));model.dispatchEvent(new Event('input',{bubbles:true}));return true;})()");
  }
  await input('#deployment-form [name=prefix]','BrowserFleet');
  if(testEnergy) await evaluate("(()=>{const count=document.querySelector('#deployment-form [name=count]');count.value='2';count.dispatchEvent(new Event('input',{bubbles:true}));return true;})()");
  await click('#deployment-form button[type=submit]');
  await wait('preview available',"document.querySelector('#deployment-result')?.textContent.includes('BrowserFleet-01')&&!document.querySelector('#deployment-start').disabled");
  await click('#deployment-start');
  await wait('created station link',"document.querySelector('#deployment-status')?.textContent.endsWith('Complete')&&!!document.querySelector('#deployment-result a')");
  if(testEnergy) await energyWorkflow();
  await checkWidth('fleet mobile');
  if(testSessions) await sessionWorkflow();
  if(!testSessions) await historyWorkflow();
  assert.equal(outside,0);assert.equal(exceptions,0);assert.equal(error,false);assert.deepEqual(failures,[]);
  stage='Complete';
} catch {error=true;}
finally {
  ws?.close();
  const report={stage,checks,failures,...testEnergy?{simulationRequests}: {},...testModel?{interruptedReads,modelThemes}: {},passed:!error&&stage==='Complete',outside,exceptions};
  fs.writeFileSync(path.join(output,'browser-report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
  process.exit(report.passed?0:1);
}

async function energyWorkflow() {
  await click('#fleet-energy summary');
  await wait('available site snapshot',"document.querySelector('#energy-site')?.options.length===2");
  await evaluate("(()=>{const site=document.querySelector('#energy-site');site.selectedIndex=1;site.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await wait('saved virtual connectors', "document.querySelector('#energy-workspace [data-energy=form]') && document.querySelector('#energy-source-status').textContent.includes('saved configuration')");
  for (const [key,value] of Object.entries({siteLimitW:1000,seed:7,durationSeconds:120,stepSeconds:60})) {
    await input('[data-energy="'+key+'"]',String(value));
  }
  for(let row=0;row<2;row++) {
    await click('[data-energy=add]');
    const prefix='[data-energy=vehicles] tr:nth-child('+(row+1)+') ';
    const vehicle={arrivalSeconds:0,arrivalSpreadSeconds:0,departureSeconds:120,capacityWh:50000,initialWh:0,targetWh:40000,maxPowerW:1000,curve:'0:1000'};
    for (const [key,value] of Object.entries(vehicle)) {
      await input(prefix+'[data-ev="'+key+'"]',String(value));
    }
    await evaluate("(()=>{const s=document.querySelector("+JSON.stringify(prefix+'select')+");s.selectedIndex="+row+";s.dispatchEvent(new Event('input',{bubbles:true}));return true;})()");
  }
  simulating=true;
  await click('[data-energy=form] button[type=submit]');
  await wait('two EVs share a 1000 W site limit',"document.querySelector('[data-energy=sample]')?.textContent.includes('Requested 2000 W · allocated 1000 W · simulated delivery 60000 watt-seconds')");
  await click('[data-energy=next]');
  await wait('logical timeline advances',"document.querySelector('[data-energy=position]')?.textContent.includes('[60, 120)')");
  await checkWidth('energy mobile');
  await input('[data-energy=siteLimitW]','0');
  await wait('editing clears the old timeline',"!document.querySelector('[data-energy=sample]')");
  simulating=false;
  assert.equal(simulationRequests,0);
  await click('#fleet-energy summary');
  await wait('closing removes the plan',"!document.querySelector('#energy-workspace form')");
}

async function modelWorkflow() {
  const api='/v1/workspaces/pilot/environments/local';
  failedRead=api+'/models';
  await visit('/w/pilot/e/local/models');
  await wait('unavailable saved models', "document.querySelector('#model-retry')?.hidden===false");
  await checkWidth('model mobile');
  await input('#model-name','Recovered browser model');
  await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  await wait('visible keyboard focus', "document.activeElement?.id==='model-kind'&&document.activeElement.matches(':focus-visible')&&getComputedStyle(document.activeElement).outlineStyle!=='none'");
  for(const theme of ['light','dark']) {
    await evaluate("document.documentElement.dataset.theme="+JSON.stringify(theme));
    const contrast = await evaluate(`(()=>{
      const luminance=color=>{
        const rgb=color.match(/[0-9.]+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
        return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
      };
      return ['#model-name','#model-save','#model-inventory-status','label[for=model-name]'].map(selector=>{
        const target=document.querySelector(selector);
        const fg=luminance(getComputedStyle(target).color);
        let current=target,bg='rgba(0, 0, 0, 0)';
        while(current&&bg==='rgba(0, 0, 0, 0)'){ bg=getComputedStyle(current).backgroundColor;current=current.parentElement; }
        const value=luminance(bg);
        return Math.round((Math.max(fg,value)+0.05)/(Math.min(fg,value)+0.05)*100)/100;
      });
    })()`);
    modelThemes.push({theme,contrast});
    assert(contrast.every(ratio=>ratio>=4.5));
  }
  await evaluate("document.documentElement.dataset.theme='light'");
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await click('#model-retry');
  await wait('retried inventory retains draft', "document.querySelector('#model-retry')?.hidden===true&&document.querySelector('#model-name')?.value==='Recovered browser model'");
  await click('#model-save');
  await wait('immutable model receipt',"!!document.querySelector('#model-receipt a')");
  const link=await evaluate("document.querySelector('#model-receipt a').getAttribute('href')");
  assert(link.startsWith('/w/pilot/e/local/stations/new?modelRevisionId='));
  const revision=new URL(origin+link).searchParams.get('modelRevisionId');
  failedRead=api+'/models';
  await visit(link);
  await wait('station revision retry', "document.querySelector('#retry-station-revisions')?.hidden===false&&document.querySelector('#station-form button[type=submit]')?.disabled");
  await input('#station-name','RecoveredStation');
  failedRead=api+'/models/'+encodeURIComponent(revision);
  await click('#retry-station-revisions');
  await wait('exact prefill lookup failed', "document.querySelector('#model-revision-hint')?.textContent.includes('Model revision unavailable')&&document.querySelector('#retry-station-revisions')?.hidden===false");
  await click('#retry-station-revisions');
  await wait('same revision and station draft', "document.querySelector('#station-name')?.value==='RecoveredStation'&&document.querySelector('#station-model')?.value==="+JSON.stringify(revision)+"&&!document.querySelector('#station-form button[type=submit]').disabled");
  await click('#station-form button[type=submit]');
  await wait('created station for confirmed revision',"location.pathname.includes('/stations/')&&!location.pathname.endsWith('/new')&&document.body.textContent.includes('RecoveredStation')");
  assert.equal(interruptedReads,3);
}

async function historyWorkflow() {
  await visit('/w/pilot/e/local/assistant');
  await click('#history-new');
  await wait('private conversation',"document.querySelectorAll('#history-recent button').length===1&&!document.querySelector('#history-delete').disabled");
  await input('#history-question','Summarize this empty fleet');
  await click('#history-draft button[type=submit]');
  await wait('draft persisted',"document.querySelector('#history-turns')?.textContent.includes('Summarize this empty fleet')");
  await click('#history-submit');
  await wait('admitted quota',"document.querySelector('#history-budget')?.textContent.startsWith('1 / 50 admitted jobs')&&document.querySelector('#history-turns')?.textContent.includes('No model was called')");
  await checkWidth('history mobile');
  await click('#history-delete');
  await wait('history removed',"!document.querySelector('#history-recent button')&&!document.querySelector('#history-turns')?.textContent.includes('Summarize this empty fleet')");
}

async function sessionWorkflow() {
  await visit('/w/pilot/e/local/sessions');
  await wait('retained session loaded',"document.querySelector('#history-results a[href*=\"sessionReturn\"]') && document.querySelector('#history-runState')");
  async function select(state) {
    await evaluate("(()=>{const input=document.querySelector('#history-runState');input.value="+JSON.stringify(state)+";input.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
    await click('#history-query button[type=submit]');
  }
  await select('Failed');
  await wait('zero failed runs',"location.search.includes('runState=Failed')&&document.querySelector('#history-denominator').textContent.includes('0 matching')");
  await select('Passed');
  await wait('one passed owning run',"location.search.includes('runState=Passed')&&document.querySelector('#history-denominator').textContent.includes('1 matching')&&document.querySelector('#history-results').textContent.includes('10 Wh')");
  const detailPath=await evaluate("document.querySelector('#history-results a[href*=sessionReturn]').getAttribute('href')");
  const detailURL=new URL(detailPath,origin);
  assert.equal(detailURL.origin,origin);
  assert.equal(new URL(detailURL.searchParams.get('sessionReturn'),origin).searchParams.get('runState'),'Passed');
  await evaluate("document.querySelector('#history-results a[href*=sessionReturn]').focus()");
  for (const type of ['rawKeyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await wait('session detail',"document.querySelector('#session-detail')&&document.querySelector('a[href*=\"runState=Passed\"]')");
  await click('a[href*="runState=Passed"]');
  await wait('restored run-state filter',"document.querySelector('#history-runState')?.value==='Passed'&&document.querySelector('#history-denominator')?.textContent.includes('1 matching')");
  await checkWidth('session mobile');
}

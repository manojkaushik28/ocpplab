import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/onboarding-zoom-'));
const origin='http://127.0.0.1:'+preview;
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const workspaceId='00000000-0000-4000-8000-000000000001';
const organizationId='00000000-0000-4000-8000-000000000002';
const invitePath='/v1/workspaces/'+workspaceId+'/environments/local/invitations';
const overview='/w/'+workspaceId+'/e/local/overview';
const accounts={first:'00000000-0000-4000-8000-000000000003',second:'00000000-0000-4000-8000-000000000004'};
const item={id:workspaceId,organizationId,name:'Charging Lab',organizationName:'Test Organization',
 role:'Administrator',environmentId:'local',environmentName:'Local lab'};
const inputBody={organizationName:item.organizationName,workspaceName:item.name,entityType:'company',country:'IN'};
const invitation={id:'00000000-0000-4000-8000-000000000005',email:'viewer@example.invalid',
 role:'Viewer',token:'0'.repeat(64),delivery:'link-only',expiresAt:'2099-01-01T00:00:00.000Z'};
const created=new Set(),attempts=new Map();
let account='first',inviteCount=0,verified=false;
const checks=[],samples=[],pending=new Map(),requests=[];
let socket,session,sequence=0,stage='Connect',passed=false,problem=null;
let unauthorized=0,exceptions=0,protocolFailures=0,writes=0;
const delay=ms=>new Promise(done=>setTimeout(done,ms));
function send(method,params={},sid=session){
 return new Promise((resolve,reject)=>{
  const n=++sequence;
  const timer=setTimeout(()=>{pending.delete(n);reject(Error('CDP_TIMEOUT'));},4000);
  pending.set(n,m=>{clearTimeout(timer);m.error?reject(Error('CDP_ERROR')):resolve(m.result);});
  socket.send(JSON.stringify({id:n,method,params,...sid?{sessionId:sid}:{}}));
 });
}
async function evaluate(expression){
 const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(result.exceptionDetails)throw Error('EVALUATION_FAILED');
 return result.result.value;
}
async function wait(label,expression){
 stage=label;
 for(let n=0;n<70;n++){
  if(protocolFailures)throw Error('CONTROLLED_RESPONSE_FAILED');
  if(await evaluate(expression)){checks.push(label);return;}
  await delay(60);
 }
 throw Error('WAIT_FAILED');
}
async function key(key,code,virtual){
 const data={key,code,windowsVirtualKeyCode:virtual};
 await send('Input.dispatchKeyEvent',{type:'keyDown',...data});
 if(code==='Enter')await send('Input.dispatchKeyEvent',{type:'char',...data,text:'\r',unmodifiedText:'\r'});
 await send('Input.dispatchKeyEvent',{type:'keyUp',...data});
}
const tab=()=>key('Tab','Tab',9);
const enter=()=>key('Enter','Enter',13);
const selector=query=>'document.querySelector('+JSON.stringify(query)+')';
async function focus(element){
 await evaluate('(()=>{const node='+element+';node.scrollIntoView({block:"center"});node.focus();})()');
}
async function layout(label,width=640){
 stage=label;
 const sample=await evaluate(`(()=>{
  const doc=document.documentElement;
  const controls=[...document.querySelectorAll('#platform-access button, #platform-access input, #platform-access select, #platform-access a')]
   .filter(el=>el.checkVisibility()&&!el.disabled&&!el.closest('.table-scroll'));
  const overflow=controls.filter(el=>{const rect=el.getBoundingClientRect();return rect.left<0 || rect.right>innerWidth+1;});
  return {width:innerWidth,outer:outerWidth,dpr:devicePixelRatio,scale:visualViewport.scale,document:doc.scrollWidth,
   theme:document.documentElement.dataset.theme??'light',motion:matchMedia('(prefers-reduced-motion: reduce)').matches,controls:controls.length,overflow:overflow.length};
 })()`);
 samples.push({label,...sample});
 if(width===640)assert.equal(sample.outer,1280);
 assert.equal(sample.width,width);
 if(width===640)assert.equal(sample.dpr,2);
 assert.equal(sample.scale,1);
 assert.equal(sample.motion,true);
 assert(sample.document<=sample.width);
 assert.equal(sample.overflow,0);
 assert(sample.controls>0);
 checks.push(label);
}
async function focusCheck(label,element){
 stage=label;
 const value=await evaluate(`(()=>{
  const node=${element},css=getComputedStyle(node),rect=node.getBoundingClientRect();
  return {focused:node===document.activeElement,keyboard:node.matches(':focus-visible'),
   outline:css.outlineStyle,outlineWidth:css.outlineWidth,shadow:css.boxShadow,inside:rect.bottom>0&&rect.top<innerHeight};
 })()`);
 samples.push({label,...value});
 assert(value.focused&&value.keyboard&&value.inside);
 assert((value.outline!=='none'&&parseFloat(value.outlineWidth)>0)||value.shadow!=='none');
 checks.push(label);
}
async function intercept({requestId,request}){
 const url=new URL(request.url);
 assert(url.origin===origin);
 if(paths.includes(url.pathname)){
  assert(request.method==='GET' && !url.search);
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 assert(!url.search);
 let value,status=200;
 const method=request.method;
 const header=name=>Object.entries(request.headers).find(([key])=>key.toLowerCase()===name)?.[1];
 assert(!header('authorization') && !header('cookie'));
 if(url.pathname==='/api/auth/session'){
  assert.equal(method,'GET');
  verified=header('x-fixture-mfa')==='verified';
  value={identity:accounts[account],name:'Fixture user',email:'owner@example.invalid',mode:'keycloak',acr:verified?'2':'1'};
 }else if(url.pathname==='/v1/workspaces'){
  assert.equal(method,'GET');
  value={items:created.has(account)?[item]:[],nextCursor:null};
 }else if(url.pathname==='/v1/organizations'){
  assert.equal(method,'POST');
  assert(verified);
  assert.deepEqual(JSON.parse(request.postData),inputBody);
  const key=header('idempotency-key');
  assert(/^[a-f0-9-]{36}$/.test(key));
  const original=attempts.get(account);
  if(original){
   assert.equal(original.key,key);
   assert.equal(original.body,request.postData);
  }else attempts.set(account,{key,body:request.postData});
  created.add(account);
  if(account==='first' && !original){
   status=503;
   value={error:{code:'UNAVAILABLE',message:'Controlled organization response unavailable'}};
  }else{
   status=201;
   value={organizationId,workspaceId,environmentId:'local',role:'Administrator'};
  }
 }else if(url.pathname===invitePath){
  assert.equal(method,'POST');
  assert(verified && created.has(account) && account==='first');
  assert.deepEqual(JSON.parse(request.postData),{email:invitation.email,role:'Viewer'});
  assert.equal(++inviteCount,1);
  status=201;
  value=invitation;
 }else throw Error('FIXTURE_REQUEST_NOT_ALLOWED');
 requests.push({account,method,path:url.pathname,status});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});


}
const id=name=>selector('#'+name);
const current=selector('[aria-current="step"]'),name=id('organization-name'),country=id('country'),workspace=id('workspace-name');
const next=id('setup-next'),back=id('setup-back'),create=id('setup-create'),add=id('setup-add'),skip=id('setup-skip');
const invite=id('setup-invite'),copy=selector('#setup-copy,[id^="setup-copy-"],[data-copy]'),finish=id('setup-finish'),open=id('setup-open');
const email=selector('[name="email"]'),role=selector('[name="role"]'),status=id('onboarding-status');
const step=label=>'location.pathname==="/onboarding" && !!'+current+' && '+current+'.textContent.includes('+JSON.stringify(label)+')';
const visible=node=>node+'?.checkVisibility()';
const writesTo=path=>requests.filter(row=>row.path===path && row.method==='POST').length;
async function activate(node){
 await focus(node);
 await enter();
}
async function input(node,text){
 await focus(node);
 await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4,commands:['selectAll']});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4});
 await send('Input.insertText',{text});
}
async function showStep(label,condition='true'){
 await wait(label+' step',step(label)+' && '+condition);
}
async function reload(label,condition){
 const before=writesTo('/v1/organizations')+writesTo(invitePath);
 await send('Page.reload',{ignoreCache:true});
 await showStep(label,condition);
 assert.equal(writesTo('/v1/organizations')+writesTo(invitePath),before);
 checks.push('No repeated creation on '+label+' reload');
}
async function fillOrganization(){
 await input(name,inputBody.organizationName);
 await input(country,'in');
 await activate(next);
 await showStep('Workspace',visible(workspace));
}
async function switchTheme(theme){
 await activate(selector('[data-theme-toggle]'));
 await wait('Switch to '+theme,'document.documentElement.dataset.theme==='+JSON.stringify(theme));
}
try{
 let version;
 for(let i=0;i<100;i++){
  try{version=await (await fetch('http://127.0.0.1:'+debug+'/json/version')).json();break;}catch{await delay(80);}
 }
 assert(version?.webSocketDebuggerUrl.startsWith('ws://127.0.0.1:'+debug+'/devtools/browser/'));
 socket=new WebSocket(version.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
 socket.on('message',data=>{
  const m=JSON.parse(data);
  if(m.id){const fn=pending.get(m.id);if(fn){pending.delete(m.id);fn(m);}return;}
  if(m.method==='Fetch.requestPaused'){
   void intercept(m.params).catch(()=>{protocolFailures++;void send('Fetch.failRequest',{requestId:m.params.requestId,errorReason:'BlockedByClient'}).catch(()=>{});});
  }
  if(m.method==='Network.requestWillBeSent'){
   const request=m.params.request;
   if(!request.url.startsWith(origin+'/'))unauthorized++;
   if(request.method!=='GET' && !(request.method==='POST' && [origin+'/v1/organizations',origin+invitePath].includes(request.url)))writes++;
  }
  if(m.method==='Runtime.exceptionThrown')exceptions++;

 });
 const targets=(await send('Target.getTargets',{},null)).targetInfos.filter(v=>v.type==='page'&&v.url==='about:blank');
 assert.equal(targets.length,1);
 const target=targets[0];
 session=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true},null)).sessionId;
 for(const domain of ['Page','Runtime','Network'])await send(domain+'.enable');
 await send('Page.bringToFront');
 await send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
   if(!text.startsWith(location.origin+'/invite#'))throw Error('UNEXPECTED_CLIPBOARD_TEXT');
   window.fixtureCopied=text;
  }}});
 `});
 await send('Page.navigate',{url:origin+'/platform'});
 await showStep('Organization',visible(name)+' && !!'+id('organization-form')+' && !!'+id('entity-type')+' && !!'+id('setup-signout'));
 await wait('Four ordered setup steps','[...document.querySelectorAll(".setup-steps li")].map(row=>row.lastChild.textContent.trim()).join("|")==="Organization|Workspace|Team|Finish"');
 await layout('Organization at browser zoom');
 await activate(next);
 await wait('Required organization name is inline',name+'.getAttribute("aria-invalid")==="true" && '+id('organization-name-error')+'.textContent.trim().length>0');
 await focusCheck('Invalid organization focus',name);
 await input(name,inputBody.organizationName);
 await input(country,'1');
 await activate(next);
 await wait('Invalid country remains on organization step',step('Organization')+' && '+country+'.getAttribute("aria-invalid")==="true" && '+id('country-error')+'.textContent.trim().length>0');
 await focusCheck('Invalid country focus',country);
 await fillOrganization();
 await activate(create);
 await wait('Workspace name is required',workspace+'.getAttribute("aria-invalid")==="true" && '+id('workspace-name-error')+'.textContent.trim().length>0');
 await focusCheck('Invalid workspace focus',workspace);
 await input(workspace,inputBody.workspaceName);
 await activate(back);
 await showStep('Organization',name+'.value==='+JSON.stringify(inputBody.organizationName));
 await activate(next);
 await showStep('Workspace',workspace+'.value==='+JSON.stringify(inputBody.workspaceName));
 await layout('Workspace at browser zoom');
 await activate(create);
 await wait('Controlled MFA return preserves original workspace','sessionStorage.getItem("fixture-mfa")==="verified" && '+step('Workspace')+' && '+workspace+'.value==='+JSON.stringify(inputBody.workspaceName)+' && !'+create+'.disabled');
 assert.equal(writesTo('/v1/organizations'),0);
 await activate(create);
 await wait('Ambiguous organization response is retryable',step('Workspace')+' && '+status+'.textContent.trim().length>0 && !'+create+'.disabled && '+workspace+'.disabled && '+back+'.disabled');
 assert.equal(writesTo('/v1/organizations'),1);
 await activate(create);
 await showStep('Team',visible(add)+' && '+visible(skip));
 assert.equal(writesTo('/v1/organizations'),2);
 assert.equal(created.size,1);
 await reload('Team',visible(add)+' && '+visible(skip));
 await layout('Team at browser zoom');
 await activate(add);
 await wait('Adding a second recipient focuses the next email','document.querySelectorAll("[name=email]").length===2 && document.activeElement===document.querySelectorAll("[name=email]")[1]');
 await activate(selector('.setup-invite-row:last-child .setup-remove'));
 await wait('Removing an extra recipient preserves the first row','document.querySelectorAll("[name=email]").length===1');
 await wait('Team role defaults to Viewer',visible(email)+' && '+role+'.value==="Viewer"');
 await input(email,'invalid');
 const submitInvite='('+invite+'?.tagName==="FORM"?'+invite+'.querySelector("button[type=submit]"):'+invite+')';
 await activate(submitInvite);
 await wait('Invalid team email blocks link creation',email+'.getAttribute("aria-invalid")==="true"');
 assert.equal(inviteCount,0);
 await input(email,invitation.email);
 await activate(submitInvite);
 await wait('Private link available',visible(copy)+' && '+visible(finish));
 await activate(copy);
 await wait('Copy uses only the private link in the controlled clipboard','window.fixtureCopied==='+JSON.stringify(origin+'/invite#'+invitation.token));
 assert.equal(inviteCount,1);
 assert(await evaluate('!Object.values(sessionStorage).some(value=>value.includes('+JSON.stringify(invitation.token)+'))'));
 checks.push('No invitation token persisted in tab storage');
 await activate(finish);
 await showStep('Finish',visible(open)+' && '+open+'.getAttribute("href")==='+JSON.stringify(overview));
 await layout('Finish at browser zoom');
 await reload('Finish',visible(open)+' && '+open+'.getAttribute("href")==='+JSON.stringify(overview));
 assert.equal(inviteCount,1);
 await switchTheme('dark');
 await layout('Finish dark at browser zoom');
 const {windowId}=await send('Browser.getWindowForTarget',{targetId:target.targetId},null);
 await send('Browser.setWindowBounds',{windowId,bounds:{width:640,height:900}},null);
 await wait('Measured 320 CSS pixels','innerWidth===320 && devicePixelRatio===2 && visualViewport.scale===1');
 await layout('Finish at 320 pixels in dark theme',320);
 await switchTheme('light');
 await layout('Finish at 320 pixels in light theme',320);
 await activate(id('setup-signout'));
 await wait('Controlled sign-out clears the account draft','sessionStorage.getItem("fixture-signout")==="complete" && !Object.keys(sessionStorage).some(key=>key.startsWith("evlab-onboarding-draft:"))');
 await send('Page.navigate',{url:origin+'/platform'});
 await wait('Returning account gets a workspace list','location.pathname==="/platform" && !!'+selector('#platform-access a[href="'+overview+'"]'));
 await layout('Returning account at 320 pixels',320);
 account='second';
 await send('Page.reload',{ignoreCache:true});
 await showStep('Organization',visible(name)+' && '+name+'.value===""');
 await layout('New account at 320 pixels',320);
 await fillOrganization();
 await input(workspace,inputBody.workspaceName);
 await activate(create);
 await showStep('Team',visible(skip));
 await layout('Optional team step at 320 pixels',320);
 await activate(skip);
 await showStep('Finish',visible(open));
 assert.equal(writesTo('/v1/organizations'),3);
 assert.equal(writesTo(invitePath),1);
 assert.equal(created.size,2);
 assert.deepEqual([unauthorized,writes,exceptions,protocolFailures],[0,0,0,0]);
 stage='Complete';
 passed=true;
}catch(error){
 problem=error?.code==='ERR_ASSERTION'?'CHECK_FAILED':/^[A-Z_]{1,45}$/.test(error?.message||'')?error.message:'BROWSER_FAILURE';
}finally{
 if(socket?.readyState===WebSocket.OPEN){
  try{await send('Browser.close',{},null);}catch{}
  socket.close();
 }
 fs.writeFileSync(out+'/browser.json',JSON.stringify({passed,stage,problem,checks,samples,requests,invitationCount:inviteCount,organizationCount:created.size,unauthorized,writes,exceptions,protocolFailures},null,2)+'\n');
 if(!passed)process.exitCode=1;
}

import test from'node:test';import assert from'node:assert/strict';import {mkdtempSync,writeFileSync,rmSync}from'node:fs';import path from'node:path';
import {getConversation,createConversation,saveConversationDraft}from'../../../apps/api/assistant_history/service';
import {conversationPolicyCompatible}from'../../../apps/api/assistant_history/config';
import {bindHistory}from'../../../apps/console/assistant_history';
import {events}from'./correction-ports';import {clocks}from'./clock';
const root=mkdtempSync(path.join(process.cwd(),'.local/history-corrections-')),file=root+'/policy.json',prior=process.env.LAB_ASSISTANT_HISTORY_POLICY;process.env.LAB_ASSISTANT_HISTORY_POLICY=file;
const approved=(start:string)=>({revision:'history-30d-'+start.replace(/[-:]/g,'').replace('.',''),retentionSeconds:2592000,periodStart:start,periodEnd:new Date(Date.parse(start)+2592000000).toISOString(),callLimit:50,unit:'admittedAssistantJobs' as const});
const old=approved('2026-12-01T00:00:00.000Z'),next=approved(old.periodEnd),scope={principal:'engineer',workspaceId:'pilot',environmentId:'local',role:'Operator' as const};
function policy(){writeFileSync(file,JSON.stringify(next),{mode:0o600});}
class Client{
 calls:{sql:string;p:any[]}[]=[];delay=0;remaining:unknown='10';live=true;revision=1;withTurn=true;
 async query(sql:string,p:any[]=[]):Promise<any>{
  this.calls.push({sql,p});if(sql.startsWith('SELECT id FROM evlab.workspaces')){events.push('workspace');return{rows:[{id:'pilot'}]};}
  if(['BEGIN','COMMIT','ROLLBACK'].includes(sql))return{rows:[]};
  if(sql.startsWith('SELECT a.state,evlab.assistant_evidence_live')){await Promise.resolve();clocks(1000+this.delay,1000+this.delay);return{rows:[{state:'Succeeded',fresh:true,remaining:this.remaining}]};}
  if(sql.startsWith('SELECT EXISTS(SELECT 1 FROM evlab.assistant_conversations'))return{rows:[{live:this.live}]};
  if(sql.startsWith('SELECT id,revision,')||sql.startsWith('INSERT INTO evlab.assistant_conversations'))return{rows:this.live?[{id:'conversation',revision:this.revision,createdAt:'2026-12-29T00:00:00.000Z',updatedAt:'2026-12-29T00:00:00.000Z',expiresAt:'2027-01-28T00:00:00.000Z',_remaining:'100000',_policy:old.revision}]:[]};
  if(sql.startsWith('SELECT id,ordinal,state'))return{rows:this.withTurn?[{id:'turn',ordinal:1,state:'Queued',question:'saved',job_id:'job',budget_state:'Spent',reason:null}]:[]};
  if(sql.startsWith('SELECT fingerprint,resource_id,turn_id'))return{rows:[]};
  if(sql.startsWith('SELECT policy_revision'))return{rows:[{policy_revision:old.revision}]};
  if(sql.startsWith('SELECT coalesce(j.state'))return{rows:[]};
  if(sql.startsWith('UPDATE evlab.assistant_conversations SET revision=')){this.revision++;return{rows:[]};}
  if(sql.startsWith('INSERT INTO evlab.assistant_history_requests')||sql.startsWith('INSERT INTO evlab.assistant_conversation_turns'))return{rows:[]};
  throw Error('UNREVIEWED_CONTROLLED_SQL');
 }
}
test('final source result held across expiry denies copied answer despite live conversation',async()=>{clocks(1000,1000);const c=new Client();c.delay=11;await assert.rejects(getConversation(c as any,scope,'conversation'),{code:'AI_CONTEXT_UNAVAILABLE'});assert.ok(c.live);});
test('live final source receipt still permits the original answer',async()=>{clocks(1000,1000);const c=new Client();c.delay=2;const r=await getConversation(c as any,scope,'conversation');assert.equal(r.turns[0].answer.answer,'Controlled existing answer');});
test('deadline query binds every original source and minimum remaining, not a new allowance',async()=>{clocks(1000,1000);const c=new Client();await getConversation(c as any,scope,'conversation');const q=c.calls.find(v=>v.sql.startsWith('SELECT a.state'))!;assert.deepEqual(q.p,['pilot','local','engineer','job']);assert.match(q.sql,/least\(a\.expires_at/);assert.match(q.sql,/min\(r\.finished_at\+INTERVAL '7 days'\)/);assert.match(q.sql,/SELECT a.run_id AS id/);assert.match(q.sql,/jsonb_array_elements\(a.evidence\)/);assert.match(q.sql,/clock_timestamp\(\)/);});
test('missing or invalid remaining deadline never becomes an answer grant',async()=>{for(const v of [undefined,null,'',0,'-1','NaN']){clocks(1000,1000);const c=new Client();c.remaining=v;await assert.rejects(getConversation(c as any,scope,'conversation'),{code:'AI_CONTEXT_UNAVAILABLE'});}});
test('history writer takes workspace before current membership shares',async()=>{policy();clocks(1000,1000);events.length=0;const c=new Client();await createConversation(c as any,scope,{},'key','request');assert.ok(events.indexOf('workspace')<events.indexOf('scope'));assert.equal(events.filter(v=>v==='workspace').length,1);assert.equal(events.filter(v=>v==='scope').length,3);});
test('approved contiguous successor keeps retained conversation writable without renewing expiry',async()=>{policy();clocks(1000,1000);const c=new Client();c.withTurn=false;const r=await saveConversationDraft(c as any,scope,'conversation',{question:'New current evidence?',intent:'fleet-summary',revision:1},'draft-key','request');assert.equal(r.conversation.expiresAt,'2027-01-28T00:00:00.000Z');assert.ok(c.calls.some(v=>v.sql.startsWith('INSERT INTO evlab.assistant_conversation_turns')));assert.ok(!c.calls.some(v=>/UPDATE.*SET expires_at/.test(v.sql)));});
test('successor does not revive expired conversation',async()=>{policy();clocks(1000,1000);const c=new Client();c.live=false;await assert.rejects(saveConversationDraft(c as any,scope,'conversation',{question:'new',intent:'fleet-summary',revision:1},'k','r'),{code:'NOT_FOUND'});assert.ok(!c.calls.some(v=>v.sql.startsWith('INSERT INTO evlab.assistant_conversation_turns')));});
test('rollover recognition denies rewind gaps and changed policy values',()=>{assert.ok(conversationPolicyCompatible(old.revision,next));assert.ok(!conversationPolicyCompatible(next.revision,old));assert.ok(!conversationPolicyCompatible(old.revision,{...next,retentionSeconds:2592001}));assert.ok(!conversationPolicyCompatible(old.revision,{...next,callLimit:51}));assert.ok(!conversationPolicyCompatible(old.revision,{...next,periodEnd:'2027-02-01T00:00:00.000Z'}));assert.ok(!conversationPolicyCompatible('arbitrary-policy',next));});
function deferred(){let resolve!:(v:any)=>void,reject!:(e:unknown)=>void;const promise=new Promise<any>((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};}
const flush=()=>new Promise<void>(r=>setImmediate(r));
async function uiRace(kind:'create'|'delete'|'draft'|'submit',reject=false){
 const saved=Object.getOwnPropertyDescriptor(globalThis,'document'),pending=deferred();let resets=0;const fields:any={'#history-question':{value:''},'#history-intent':{value:'fleet-summary'}};
 const elements:any={};for(const id of ['#history-status','#history-recent','#history-turns','#history-budget','#history-new','#history-delete','#history-submit'])elements[id]={textContent:'',innerHTML:'',isConnected:true,disabled:false};
 const nav=elements['#history-recent'];let buttons:any[]=[];nav.querySelectorAll=()=>buttons;
 Object.defineProperty(nav,'innerHTML',{set(_v){buttons=['A','B'].map(id=>({dataset:{conversation:id},onclick:null}));},get(){return'';}});
 const form:any={isConnected:true,querySelector:(id:string)=>fields[id],reset:()=>{resets++;fields['#history-question'].value='';}};elements['#history-draft']=form;
 const doc={querySelector:(id:string)=>elements[id],querySelectorAll:()=>[]};Object.defineProperty(globalThis,'document',{configurable:true,value:doc});
 const calls:any[]=[];const request=async(url:string,options?:RequestInit)=>{calls.push({url,options});if(options?.method==='POST')return pending.promise;if(url.endsWith('/budget'))return{spent:0,limit:50};if(url.endsWith('/conversations'))return{items:[{id:'A',updatedAt:'A'},{id:'B',updatedAt:'B'}]};return{id:url.endsWith('/A')?'A':'B',revision:1,turns:kind==='submit'?[{id:'turn',ordinal:1,state:'Draft',question:'draft',evidenceAvailable:false,reason:null}]:[]};};
 const dispose=bindHistory(request,'/api','scope');
 try{
  await flush();buttons[0].onclick();await flush();
  if(kind==='create')elements['#history-new'].onclick();else if(kind==='delete')elements['#history-delete'].onclick();else if(kind==='draft'){fields['#history-question'].value='draft A';form.onsubmit({preventDefault(){}});}else elements['#history-submit'].onclick();
  buttons[1].onclick();await flush();fields['#history-question'].value='UNSAVED B';const before=resets;elements['#history-status'].textContent='B STATUS';
  if(reject)pending.reject(Error('OLD FAILURE'));else pending.resolve({id:'new',turnId:'turn'});await flush();
  assert.equal(fields['#history-question'].value,'UNSAVED B');assert.equal(resets,before);assert.equal(elements['#history-status'].textContent,'B STATUS');assert.equal(calls.filter(v=>v.options?.method==='POST').length,1);
 }finally{dispose();if(saved)Object.defineProperty(globalThis,'document',saved);else Reflect.deleteProperty(globalThis,'document');}
}
for(const kind of ['create','delete','draft','submit']as const)test('late '+kind+' cannot erase another selection draft',()=>uiRace(kind));
test('late mutation rejection cannot replace current selection status',()=>uiRace('delete',true));
test.after(()=>{if(prior===undefined)delete process.env.LAB_ASSISTANT_HISTORY_POLICY;else process.env.LAB_ASSISTANT_HISTORY_POLICY=prior;rmSync(root,{recursive:true});});

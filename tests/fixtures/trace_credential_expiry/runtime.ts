import assert from 'node:assert/strict';import {test} from 'node:test';
import type {Client} from 'pg';import type {Scope} from '../../../apps/api/store';
import {ControlError} from '../../../packages/contracts/local';
import * as authority from '../../../apps/api/offline_trace/authority';
import {traceImportStorage} from '../../../apps/api/offline_trace/service';
import {setMono} from './clock';
const helpers=authority as unknown as {__fixtureCredentialExpiry:(wall:number,mono:number,remaining:unknown)=>unknown;__fixtureCheckCredentialExpiry:(receipt:unknown,wall:number,mono:number)=>void};
const make=helpers.__fixtureCredentialExpiry,check=helpers.__fixtureCheckCredentialExpiry;
function denied(fn:()=>unknown){assert.throws(fn,e=>e instanceof ControlError&&e.status===403&&e.code==='ACCESS_DENIED');}
function deferred(){let resolve!:()=>void;const promise=new Promise<void>(r=>resolve=r);return{promise,resolve};}
test('exact expiry boundary denies and remains sticky after clock restoration',()=>{const r=make(1000,100,'10');check(r,1009,109);denied(()=>check(r,1010,110));denied(()=>check(r,1009,109));});
test('both monotonic and wall elapsed independently enforce the same fixed receipt',()=>{denied(()=>check(make(1000,100,10),1000,110));denied(()=>check(make(1000,100,10),1010,100));});
test('invalid missing zero negative fractional nonfinite duration never grants a receipt',()=>{for(const raw of [undefined,null,0,-1,0.1,NaN,Infinity,'0','-1','NaN','10\n','',{},[],Number.MAX_SAFE_INTEGER+1])denied(()=>make(1000,100,raw));});
test('unknown duration objects are not coerced or inspected',()=>{let touched=0;const raw={valueOf(){touched++;return 10;},toString(){touched++;return'10';}};denied(()=>make(1000,100,raw));assert.equal(touched,0);});
test('nonfinite and regressing sample clocks deny without reviving receipt',()=>{for(const [wall,mono]of [[NaN,100],[1000,Infinity],[-1,100],[1000,-1]])denied(()=>make(wall,mono,100));for(const [wall,mono]of [[NaN,101],[1001,Infinity],[999,101],[1001,99]])denied(()=>check(make(1000,100,100),wall,mono));const r=make(1000,100,100);check(r,1005,105);denied(()=>check(r,1004,106));denied(()=>check(r,1006,107));});
const scope={workspaceId:'w',environmentId:'e',principal:'owner',role:'Operator',acr:'machine',authority:'credential:controlled:1',membershipRevision:1}as Scope;
const GRANT='SELECT floor(extract(epoch FROM(expires_at-clock_timestamp()))*1000)::bigint AS remaining FROM evlab.developer_credentials WHERE id=$1 AND generation=$2 AND owner_id=$3 AND workspace_id=$4 AND environment_id=$5 AND revoked_at IS NULL AND expires_at>clock_timestamp() AND scopes ? $6 AND allowed_operations ? $7 FOR SHARE';
class ControlledClient{
 grants=0;commits=0;rollbacks=0;bodyCalls=0;remaining:unknown='10000';held:'None'|'FirstGrant'|'Content'|'Commit'|'SecondGrant'='None';entered=deferred();release=deferred();queries:string[]=[];
 async query(sql:string,params?:unknown[]){this.queries.push(sql);
  if(sql===GRANT){this.grants++;assert.deepEqual(params,['controlled',1,'owner','w','e','read','traceImports.projection']);if(this.held==='FirstGrant'&&this.grants===1){this.entered.resolve();await this.release.promise;}if(this.held==='SecondGrant'&&this.grants===2){setMono(11000);return{rows:[{remaining:'100000'}]};}return{rows:[{remaining:this.remaining}]};}
  if(sql.startsWith('SELECT floor(extract(epoch FROM(expires_at-clock_timestamp()))*1000)::bigint AS remaining FROM evlab.offline_trace_imports')){if(this.held==='Content'){this.entered.resolve();await this.release.promise;}return{rows:[{remaining:'1000000'}]};}
  if(sql==='COMMIT'){this.commits++;if(this.held==='Commit'){this.entered.resolve();await this.release.promise;}return{rows:[]};}
  if(sql==='ROLLBACK'){this.rollbacks++;return{rows:[]};}
  if(sql==='BEGIN'||sql==='SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE'||sql==='SELECT id FROM evlab.users WHERE id=$1 FOR SHARE'||sql.startsWith('UPDATE evlab.offline_trace_imports SET expired_at=')||sql.startsWith('DELETE FROM evlab.offline_trace_import_payloads p USING'))return{rows:[],rowCount:0};
  throw Error('UNREVIEWED_CONTROLLED_SQL');
 }
 run(){return traceImportStorage.transaction(this as unknown as Client,scope,'traceImports.projection',async()=>{this.bodyCalls++;return{value:'CONTROLLED_CONTENT',contentId:'controlled-content'};});}
}
async function rejection(work:Promise<unknown>){await assert.rejects(work,e=>e instanceof ControlError&&e.status===403&&e.code==='ACCESS_DENIED');}
test('actual service transaction succeeds with four exact original grant reads',async()=>{setMono(1000);const c=new ControlledClient();assert.equal(await c.run(),'CONTROLLED_CONTENT');assert.equal(c.grants,4);assert.equal(c.commits,1);assert.equal(c.rollbacks,0);});
test('actual grant query wait counts from before the await',async()=>{setMono(1000);const c=new ControlledClient();c.held='FirstGrant';const work=c.run();await c.entered.promise;setMono(11000);c.release.resolve();await rejection(work);assert.equal(c.grants,1);assert.equal(c.bodyCalls,0);assert.equal(c.commits,0);assert.equal(c.rollbacks,1);});
test('second fresh-looking grant cannot revive the expired first receipt',async()=>{setMono(1000);const c=new ControlledClient();c.held='SecondGrant';await rejection(c.run());assert.equal(c.grants,2);assert.equal(c.bodyCalls,0);assert.equal(c.commits,0);assert.equal(c.rollbacks,1);});
test('held actual liveContent await expires final authority before COMMIT',async()=>{setMono(1000);const c=new ControlledClient();c.held='Content';const work=c.run();await c.entered.promise;assert.equal(c.grants,4);setMono(11000);c.release.resolve();await rejection(work);assert.equal(c.bodyCalls,1);assert.equal(c.commits,0);assert.equal(c.rollbacks,1);});
test('held acknowledged COMMIT withholds content after expiry without fake rollback',async()=>{setMono(1000);const c=new ControlledClient();c.held='Commit';const work=c.run();await c.entered.promise;assert.equal(c.grants,4);setMono(11000);c.release.resolve();await rejection(work);assert.equal(c.commits,1);assert.equal(c.rollbacks,0);});
test('missing duration from an old SELECT1 mock is denied before product work',async()=>{setMono(1000);const c=new ControlledClient();c.remaining=undefined;await rejection(c.run());assert.equal(c.bodyCalls,0);assert.equal(c.commits,0);assert.equal(c.rollbacks,1);});

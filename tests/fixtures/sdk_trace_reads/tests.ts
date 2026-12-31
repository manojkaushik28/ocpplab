import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {Client,type TraceImportRecord} from '../../../packages/clients/typescript/src/index';
import {inspectTraceWindow,inspectTrace,exportSelectedTrace} from '../../../packages/clients/examples/retained_traces';
import {decodeTraceEnvelopes,canonicalTraceEnvelopes} from '../../../packages/contracts/imported_trace';
const BUNDLE=fs.readFileSync('tests/fixtures/sdk_trace_reads/sanitized.json','utf8').trimEnd();
const ID='00000000-0000-4000-8000-000000000001';
const config={baseUrl:'http://127.0.0.1:1',workspaceId:'owned',environmentId:'local',token:'synthetic-only'};
const record=(id=ID):TraceImportRecord=>({format:'local-offline-trace-record@1',id,workspaceId:'owned',environmentId:'local',revision:2,state:'Reviewed',evidenceState:'Available',protocol:'OCPP1.6J',createdBy:'fixture-owner',createdAt:'2026-12-28T00:00:00.000Z',expiresAt:'2027-01-04T00:00:00.000Z',reviewedBy:'fixture-owner',reviewedAt:'2026-12-28T00:01:00.000Z',deletedAt:null,expiredAt:null,digest:createHash('sha256').update(BUNDLE).digest('hex'),byteLength:Buffer.byteLength(BUNDLE),eventCount:2,connections:1,rpcAliases:1,timestampRegressions:0,coverage:'EnvelopeAndCorrelationOnly',payloadPolicy:'AllBodiesOmitted',validation:'WireSchemaNotValidated',clock:'DeclaredUnverifiedUTC',deviceEffect:'NotEvaluated',testAcceptance:'NotEvaluated'});
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});
async function transport(fn:typeof fetch,action:()=>Promise<void>){const original=fetch;globalThis.fetch=fn;try{await action();}finally{globalThis.fetch=original;}}

test('list is one200-record window preserving tombstones/truncation, never cursor paging',async()=>{
 const items=Array.from({length:200},(_,index)=>record('00000000-0000-4000-8000-'+index.toString(16).padStart(12,'0')))as any[];items[0].evidenceState='Expired';items[1].evidenceState='Deleted';let calls=0;
 await transport(async(_url,init)=>{calls++;assert.equal(init?.method,'GET');return json({items,limit:200,truncated:true});},async()=>{
  const client=new Client(config);const value=await inspectTraceWindow(client);assert.equal(value.truncated,true);assert.equal(value.items[0].evidenceState,'Expired');assert.equal(value.items[1].evidenceState,'Deleted');await assert.rejects(client.pages('traceImports.list').next(),{code:'VALIDATION_FAILED'});assert.equal('pages'in client.traceImports,false);
 });assert.equal(calls,1);
});

test('list refuses wrong scope, duplicate identity, invented cursor or unsupported truncation',async()=>{
 for(const value of [{items:[record(),record()],limit:200,truncated:false},{items:[],limit:200,truncated:true},{items:[],limit:200,truncated:false,nextCursor:'invented'},{items:[{...record(),workspaceId:'foreign'}],limit:200,truncated:false}]){
  await transport(async()=>json(value),async()=>{await assert.rejects(inspectTraceWindow(new Client(config)),{code:'INVALID_RESPONSE'});});
 }
});

test('actual existing server sanitized decoder agrees; scoped detail keeps exact checked bundle',async()=>{
 let calls=0;
 for(const protocol of ['OCPP1.6J','OCPP2.0.1']as const)for(const state of ['Reviewed','Quarantined']as const){
  const value=JSON.parse(BUNDLE);value.protocol=protocol;const bundle=JSON.stringify(value);assert.equal(canonicalTraceEnvelopes(decodeTraceEnvelopes(bundle)),bundle);
  const metadata={...record(),protocol,state,reviewedBy:state==='Quarantined'?null:'fixture-owner',reviewedAt:state==='Quarantined'?null:'2026-12-28T00:01:00.000Z',byteLength:Buffer.byteLength(bundle),digest:createHash('sha256').update(bundle).digest('hex')};
  await transport(async(url,init)=>{calls++;assert.equal(new URL(String(url)).pathname,'/v1/workspaces/owned/environments/local/trace-imports/'+ID);assert.equal(init?.method,'GET');assert.equal(init?.redirect,'error');return json({record:metadata,bundle});},async()=>{
   const detail=await inspectTrace(new Client(config),ID);assert.equal(detail.bundle,bundle);assert.equal(detail.record.validation,'WireSchemaNotValidated');assert.equal(detail.record.deviceEffect,'NotEvaluated');
  });
 }assert.equal(calls,4);
});

test('detail identity/scope/hash/byte/counter and fixed-policy mismatch refuse',async()=>{
 for(const changed of [{id:'00000000-0000-4000-8000-000000000002'},{environmentId:'foreign'},{digest:'0'.repeat(64)},{byteLength:1},{eventCount:1},{payloadPolicy:'Unknown'},{evidenceState:'Expired'},{protocol:{}}]){
  await transport(async()=>json({record:{...record(),...changed},bundle:BUNDLE}),async()=>{await assert.rejects(inspectTrace(new Client(config),ID),{code:'INVALID_RESPONSE'});});
 }
});

test('unknown or body-bearing fields and noncanonical stored text never become checked detail',async()=>{
 for(const mutate of [(v:any)=>v.unexpected=true,(v:any)=>v.events[0].unexpected=true,(v:any)=>v.events[0].payload={}]){const value=JSON.parse(BUNDLE);mutate(value);const bundle=JSON.stringify(value);const metadata={...record(),digest:createHash('sha256').update(bundle).digest('hex'),byteLength:Buffer.byteLength(bundle)};
  await transport(async()=>json({record:metadata,bundle}),async()=>{await assert.rejects(inspectTrace(new Client(config),ID),{code:'INVALID_RESPONSE'});});
 }
 const bundle=' '+BUNDLE,metadata={...record(),digest:createHash('sha256').update(bundle).digest('hex'),byteLength:Buffer.byteLength(bundle)};
 await transport(async()=>json({record:metadata,bundle}),async()=>{await assert.rejects(inspectTrace(new Client(config),ID),{code:'INVALID_RESPONSE'});});
});

test('export uses only separate exact export request and snapshots selected metadata, not current revision',async()=>{
 const selected={...record()};let calls=0;
 await transport(async(url,init)=>{calls++;assert.equal(new URL(String(url)).pathname,'/v1/workspaces/owned/environments/local/trace-imports/'+ID+'/export');assert.equal(init?.method,'GET');return json(JSON.parse(BUNDLE));},async()=>{
  const client=new Client({...config,token:async()=>{selected.revision=99;selected.digest='0'.repeat(64);return config.token;}});const file=await exportSelectedTrace(client,selected);
  assert.equal(file.importId,ID);assert.equal(file.selectedRevision,2);assert.equal(file.digest,record().digest);assert.equal(new TextDecoder().decode(file.data),BUNDLE);assert.equal(file.fileName,'sanitized-trace-'+ID+'.json');assert(Object.isFrozen(file));
 });assert.equal(calls,1);
});

test('current refusal, source expiry/delete and review guard preserve API errors without fallback',async()=>{
 for(const[status,code]of[[401,'UNAUTHENTICATED'],[403,'ACCESS_DENIED'],[410,'EVIDENCE_EXPIRED'],[410,'TRACE_IMPORT_DELETED'],[409,'TRACE_REVIEW_REQUIRED']]as const){let calls=0;
  await transport(async()=>{calls++;return json({error:{code,requestId:'original'}},status);},async()=>{await assert.rejects(exportSelectedTrace(new Client(config),record()),{status,code,requestId:'original'});});assert.equal(calls,1);
 }
});

test('ineligible selection/invalid ID and pre-abort stop before token or fetch',async()=>{
 let calls=0;const client=new Client({...config,token:()=>{calls++;return config.token;}});
 await transport(async()=>{calls++;return json({});},async()=>{
  for(const changed of [{state:'Quarantined'},{evidenceState:'Expired'},{evidenceState:'Deleted'}])await assert.rejects(exportSelectedTrace(client,{...record(),...changed}as any),{code:'VALIDATION_FAILED'});
  await assert.rejects(inspectTrace(client,'bad/id'),{code:'VALIDATION_FAILED'});const abort=new AbortController();abort.abort();await assert.rejects(exportSelectedTrace(client,record(),abort.signal),{code:'ABORTED'});
 });assert.equal(calls,0);
});

test('changed scope and transport uncertainty never adopt selected metadata as permission',async()=>{
 const mutable={...config};await transport(async()=>{mutable.environmentId='foreign';return json({record:record(),bundle:BUNDLE});},async()=>{await assert.rejects(inspectTrace(new Client(mutable),ID),{code:'CLIENT_CONTEXT_CHANGED'});});
 const failure=Error('Controlled transport uncertainty');let calls=0;
 await transport(async()=>{calls++;throw failure;},async()=>{await assert.rejects(exportSelectedTrace(new Client(config),record()),error=>error===failure);});assert.equal(calls,1);
});

test('export object matching shape but not selected digest cannot be downloaded',async()=>{
 const value=JSON.parse(BUNDLE);for(const event of value.events)event.action='Authorize';let calls=0;
 await transport(async()=>{calls++;return json(value);},async()=>{await assert.rejects(exportSelectedTrace(new Client(config),record()),{code:'INVALID_RESPONSE'});});assert.equal(calls,1);
});

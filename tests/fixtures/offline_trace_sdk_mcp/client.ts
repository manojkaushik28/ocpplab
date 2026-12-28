/** Actual Node TypeScript SDK consumer. Backend remains the frozen native Main. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {Client,LabError} from '../../../packages/clients/typescript/src/index';
import {importTraceEnvelopes,canonicalTraceEnvelopes,decodeTraceEnvelopes} from '../../../packages/contracts/imported_trace';
const raw=[JSON.stringify({format:'evlab-ocpp-trace@1',protocol:'OCPP1.6J',clock:'DeclaredUnverifiedUTC'}),JSON.stringify({connection:'sdk-private-source',direction:'StationToCSMS',observedAt:null,frame:[2,'sdk-private-rpc','Heartbeat',{password:'SYNTHETIC_SDK_RAW_SENTINEL'}]}),JSON.stringify({connection:'sdk-private-source',direction:'CSMSToStation',observedAt:null,frame:[3,'sdk-private-rpc',{}]})].join('\n');
const bundle=canonicalTraceEnvelopes(importTraceEnvelopes(raw));let stage='Gate';
function privateFile(filename:string):string{const p=path.resolve(filename),root=path.resolve(process.cwd(),'.local');if(!p.startsWith(root+path.sep)||fs.realpathSync(p)!==p||!fs.statSync(p).isFile()||(fs.statSync(p).mode&0o777)!==0o600)throw Error('OWNED_PRIVATE_SDK_INPUT_REQUIRED');return fs.readFileSync(p,'utf8');}
async function main(){
 if(process.argv[2]==='--bundle-only'){console.log(bundle);return;}
 if(process.env.EVLAB_OFFLINE_SDK_MCP!=='root-slot-approved'||process.argv[2]!=='--run'||!process.argv[3])throw Error('EXPLICIT_OWNED_SDK_PARITY_REQUIRED');
 const input=JSON.parse(privateFile(process.argv[3]));if(input.format!=='offline-sdk-ts-input@1')throw Error('OWNED_SDK_INPUT_FORMAT');
 const u=new URL(input.apiOrigin);if(u.origin!==input.apiOrigin||u.protocol!=='http:'||u.hostname!=='127.0.0.1'||[8787,8792,55439].includes(Number(u.port)))throw Error('OWNED_LOOPBACK_API_REQUIRED');
 const token=privateFile(input.credentialTokenPath).trim();if(!/^evlab_[a-f0-9]{64}$/.test(token))throw Error('ACTUAL_MANUAL_CREDENTIAL_REQUIRED');
 const c=new Client({baseUrl:input.apiOrigin,token,workspaceId:input.workspaceId,environmentId:input.environmentId});let checks=0;
 const call=(operation:Parameters<Client['call']>[0],options:Parameters<Client['call']>[1]={})=>c.call(operation,{...options,signal:AbortSignal.timeout(5000)});
 stage='Create';const created=await call('traceImports.create',{body:{bundle},idempotencyKey:input.originalKey});assert.equal(created.state,'Quarantined');assert.equal(created.evidenceState,'Available');checks++;
 stage='OriginalKey';const same=await call('traceImports.create',{body:{bundle},idempotencyKey:input.originalKey});assert.equal(same.id,created.id);checks++;
 stage='List';assert((await call('traceImports.list')).items.some((r:any)=>r.id===created.id));checks++;
 stage='Get';const detail=await call('traceImports.get',{id:created.id});assert.equal(canonicalTraceEnvelopes(decodeTraceEnvelopes(detail.bundle)),bundle);checks++;
 await assert.rejects(call('traceImports.review',{id:created.id,body:{acknowledge:'EnvelopeAndCorrelationOnly'}}),e=>e instanceof LabError&&e.code==='VALIDATION_FAILED'&&e.status===0);checks++;
 stage='Review';const reviewed=await call('traceImports.review',{id:created.id,body:{acknowledge:'EnvelopeAndCorrelationOnly'},headers:{'If-Match':'"1"'}});assert.equal(reviewed.state,'Reviewed');assert.equal(reviewed.revision,2);checks++;
 stage='Export';const exported=await call('traceImports.export',{id:created.id});assert.equal(canonicalTraceEnvelopes(decodeTraceEnvelopes(JSON.stringify(exported))),bundle);assert(!JSON.stringify(exported).includes('sdk-private'));checks++;
 await assert.rejects(call('traceImports.delete',{id:created.id,headers:{'If-Match':'"1"'}}),e=>e instanceof LabError&&e.status===409&&e.code==='REVISION_CONFLICT');checks++;
 stage='Delete';const deleted=await call('traceImports.delete',{id:created.id,headers:{'If-Match':'"2"'}});assert.equal(deleted.evidenceState,'Deleted');assert.equal(deleted.revision,3);checks++;
 await assert.rejects(call('traceImports.get',{id:created.id}),e=>e instanceof LabError&&e.status===410&&e.code==='TRACE_IMPORT_DELETED');checks++;
 stage='TombstoneOriginalKey';const tombstone=await call('traceImports.create',{body:{bundle},idempotencyKey:input.originalKey});assert.equal(tombstone.id,created.id);assert.equal(tombstone.evidenceState,'Deleted');checks++;
 console.log(JSON.stringify({format:'offline-typescript-sdk-http@1',status:'Passed',checks,timeoutMs:5000,scope:'Actual SDK HTTP; native backend and manual credential supplied by owner fixture',nativeClient:false,realIAMAssertedByOwner:true}));
}
void main().catch(error=>{console.log(JSON.stringify({format:'offline-typescript-sdk-http@1',status:'Failed',stage,code:error instanceof LabError&&/^[A-Z0-9_]+$/.test(error.code)?error.code:'SDK_PARITY_STAGE_FAILED',statusCode:error instanceof LabError?error.status:0}));process.exitCode=1;});

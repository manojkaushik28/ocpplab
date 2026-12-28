/** Actual released TypeScript client; backend is the separately owned native Main. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {Client,LabError} from '../../../packages/clients/typescript/src/index';
let stage='Gate';
function privateFile(filename:string):string {
 const p=path.resolve(filename),root=path.resolve(process.cwd(),'.local');
 if(!p.startsWith(root+path.sep)||fs.realpathSync(p)!==p||!fs.statSync(p).isFile()||(fs.statSync(p).mode&0o777)!==0o600)throw Error('OWNED_PRIVATE_CLIENT_INPUT_REQUIRED');
 return fs.readFileSync(p,'utf8');
}
async function main(){
 if(process.argv[2]==='--no-service'){console.log(JSON.stringify({format:'validated-typescript-client@1',status:'NoService'}));return;}
 if(process.env.EVLAB_VALIDATED_TRACE_CLIENTS!=='root-slot-approved'||process.argv[2]!=='--run'||!process.argv[3])throw Error('EXPLICIT_VALIDATED_CLIENT_RELEASE_REQUIRED');
 const input=JSON.parse(privateFile(process.argv[3]));assert.equal(input.format,'validated-typescript-input@1');
 const u=new URL(input.apiOrigin);assert.equal(u.origin,input.apiOrigin);assert.equal(u.protocol,'http:');assert.equal(u.hostname,'127.0.0.1');assert(![8787,8792,55439].includes(Number(u.port)));
 const token=privateFile(input.credentialTokenPath).trim();assert(/^evlab_[a-f0-9]{64}$/.test(token));
 const c=new Client({baseUrl:input.apiOrigin,token,workspaceId:input.workspaceId,environmentId:'local'});
 const call=(op:Parameters<Client['call']>[0],options:Parameters<Client['call']>[1]={})=>c.call(op,{...options,signal:AbortSignal.timeout(5000)});let checks=0;
 function detail(v:any){assert.deepEqual(Object.keys(v).sort(),['projection','projectionReview','record','report']);assert.equal(v.record.protocol,'OCPP2.0.1');const r=JSON.parse(v.report);assert.equal(r.coverage,'LocalSelectedPayloadSchemaOnly');assert.equal(r.deviceEffect,'NotEvaluated');assert.equal(r.testAcceptance,'NotEvaluated');assert.equal(r.sourceAuthenticity,'NotProven');assert.deepEqual(r.events.map((e:any)=>e.status),['Valid','Valid']);assert(!JSON.stringify(v).includes('CLIENT_PRIVATE_'));}
 stage='Create';const created=await call('traceImports.validateCreate',{body:input.body,idempotencyKey:input.originalKey});detail(created);assert.equal(created.record.state,'Quarantined');checks++;
 stage='Replay';assert.equal((await call('traceImports.validateCreate',{body:input.body,idempotencyKey:input.originalKey})).record.id,created.record.id);checks++;
 stage='List';assert((await call('traceImports.list')).items.some((r:any)=>r.id===created.record.id));checks++;
 stage='OldGet';const old=await call('traceImports.get',{id:created.record.id});assert.deepEqual(Object.keys(old).sort(),['bundle','record']);checks++;
 stage='Projection';detail(await call('traceImports.projection',{id:created.record.id}));checks++;
 stage='MissingIfMatch';await assert.rejects(call('traceImports.reviewProjection',{id:created.record.id,body:{acknowledge:'SelectedAllowlistedFieldsAndLocalPayloadSchemaOnly'}}),e=>e instanceof LabError&&e.code==='VALIDATION_FAILED'&&e.status===0);checks++;
 stage='Review';const reviewed=await call('traceImports.reviewProjection',{id:created.record.id,body:{acknowledge:'SelectedAllowlistedFieldsAndLocalPayloadSchemaOnly'},headers:{'If-Match':'"1"'}});detail(reviewed);assert.equal(reviewed.record.revision,2);assert.equal(reviewed.record.state,'Reviewed');assert.equal(reviewed.projectionReview.state,'Reviewed');checks++;
 stage='Export';assert.deepEqual(await call('traceImports.exportProjection',{id:created.record.id}),reviewed);checks++;
 stage='StaleDelete';await assert.rejects(call('traceImports.delete',{id:created.record.id,headers:{'If-Match':'"1"'}}),e=>e instanceof LabError&&e.code==='REVISION_CONFLICT'&&e.status===409);checks++;
 stage='Delete';const deleted=await call('traceImports.delete',{id:created.record.id,headers:{'If-Match':'"2"'}});assert.equal(deleted.revision,3);assert.equal(deleted.evidenceState,'Deleted');checks++;
 stage='DeletedProjection';await assert.rejects(call('traceImports.projection',{id:created.record.id}),e=>e instanceof LabError&&e.code==='TRACE_IMPORT_DELETED'&&e.status===410);checks++;
 stage='Tombstone';const tomb=await call('traceImports.validateCreate',{body:input.body,idempotencyKey:input.originalKey});assert.equal(tomb.record.id,created.record.id);assert.equal(tomb.record.evidenceState,'Deleted');assert.equal(tomb.projection,null);assert.equal(tomb.report,null);checks++;
 console.log(JSON.stringify({format:'validated-typescript-client@1',status:'Passed',checks,timeoutMs:5000}));
}
void main().catch(error=>{console.log(JSON.stringify({format:'validated-typescript-client@1',status:'Failed',stage,code:error instanceof LabError&&/^[A-Z0-9_]+$/.test(error.code)?error.code:'CLIENT_STAGE_FAILED',statusCode:error instanceof LabError?error.status:0}));process.exitCode=1;});

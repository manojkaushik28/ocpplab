/** Independent queue admission; no route/catalog registration. */
import type {Client} from 'pg';
import {captureIdentityTail,type SessionAuthorityHook,type AdmissionTail} from './authority/capture';
import {loadAssessmentPlan} from './authority/assessment_source';
import {compiledCatalog} from './authority/authority';
import type {CatalogPort} from './authority/ports';
import {writeWithAuthorityTail} from './authority/transaction';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {ControlError} from '../../../packages/contracts/local';
import {device201SessionInput,device201AssessedSessionInput,sessionDefinition,sessionOperation,type Device201SessionRequest,DEVICE201_PROFILE} from '../../../packages/contracts/ocpp201_device';
import {verifyScope,type Scope} from '../store';
import {write,idempotent,audit} from '../run_store';
import {loadModel201,loadTarget201,loadSuite201,type Resource201Gate} from '../ocpp201_resources';
import {Device201Validation,DEVICE_BASELINE,DEVICE_PROTOCOL,DEVICE_RECEIPT_SHA,CONTROL_ACTIONS,STATION_ACTIONS} from './profile';
import {TERMINATION_POLICY} from '../run_termination';
import {hash,canonical,admissionSealRows} from './source/policy';
import type {SourceSeal,ValidatorSeal,AdmissionRows} from './source/types';
export const ENGINE='local-native-device201@1';
export const EXTENSION_REVISION='local-device201-extension@1';
export const EXTENSION={format:'local-device201-extension@1',profile:DEVICE201_PROFILE,baselineId:DEVICE_BASELINE,receiptSha256:DEVICE_RECEIPT_SHA,actions:['Reset','ChangeAvailability','GetVariables','SetVariables'],initialSettings:{IndicatorEnabled:'false',OutputLimit:'25',StartupMode:'Eco',ImmutableLabel:'EV Charging Lab virtual station',GetItemLimit:'16',SetItemLimit:'16',GetByteLimit:'16384',SetByteLimit:'16384'}} as const;
function fail(code:string,status=403):never{throw new ControlError(status,code,'The separately selected local device-session source is unavailable.');}
function schemaSeal(validation:Device201Validation):ValidatorSeal{
 if(!(validation instanceof Device201Validation))fail('DEVICE_VALIDATOR_REQUIRED');validation.recheck();const p=validation.provenance;
 if(!p.sourceVerified||p.profile!==DEVICE201_PROFILE||p.deviceReceiptSha256!==DEVICE_RECEIPT_SHA)fail('DEVICE_VALIDATOR_CONTEXT');
 const schemas:ValidatorSeal['schemas']={};
 for(const action of [...STATION_ACTIONS,...CONTROL_ACTIONS])for(const direction of ['Request','Response'] as const){
  const verdict=validation.validateAction({protocol:DEVICE_PROTOCOL,baselineId:DEVICE_BASELINE,profile:DEVICE201_PROFILE,action,direction},{});
  if(verdict.buildId!==p.original.buildId||verdict.baselineId!==DEVICE_BASELINE)fail('DEVICE_VALIDATOR_CONTEXT');const name=action+direction+'.json';schemas[name]={schemaId:verdict.schemaId,schemaPath:'schemas/'+name,schemaSha256:verdict.schemaSha256};
 }
 return {buildId:p.original.buildId,manifestSha256:p.original.manifestSha256,schemas};
}
async function current(client:Client,scope:Scope,gate:Resource201Gate,operation:string):Promise<Scope>{const value=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);await gate(client,value,operation);return value;}
/** Explicit human/machine write to install this fixed original extension source.
 * GET profile discovery never creates rows. No old model/target/profile changes. */
export async function initializeDeviceProfile(client:Client,scope:Scope,key:string,requestId:string,validation:Device201Validation,gate:Resource201Gate):Promise<any>{
 return write(client,scope,async admitted=>{
  const op='deviceProfile201.initialize';await current(client,admitted,gate,op);const validator=schemaSeal(validation);
  const result=await idempotent(client,admitted,op,key,canonical({profile:DEVICE201_PROFILE,extensionRevisionId:EXTENSION_REVISION}),async()=>{
   const args=[admitted.workspaceId,admitted.environmentId,EXTENSION_REVISION];const existing=(await client.query('SELECT fingerprint,payload FROM evlab.device201_extension_payloads WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3',args)).rows[0];
   if(existing){if(existing.fingerprint!==hash(EXTENSION)||canonical(existing.payload)!==canonical(EXTENSION))fail('DEVICE_EXTENSION_SOURCE_CHANGED');}
   else await client.query('INSERT INTO evlab.device201_extension_payloads(workspace_id,environment_id,revision_id,fingerprint,payload) VALUES($1,$2,$3,$4,$5::jsonb)',[...args,hash(EXTENSION),canonical(EXTENSION)]);
   await current(client,admitted,gate,op);await audit(client,admitted,'device201.profile.initialized',EXTENSION_REVISION,requestId);return {format:'local-device201-profile-initialization@1',profile:DEVICE201_PROFILE,extensionRevisionId:EXTENSION_REVISION,physicalCapability:'Unverified'};
  });await current(client,admitted,gate,op);if(canonical(schemaSeal(validation))!==canonical(validator))fail('DEVICE_VALIDATOR_CHANGED');
  // Idempotent receipts do not reconstruct a purged/deleted extension payload.
  const row=(await client.query('SELECT fingerprint,payload FROM evlab.device201_extension_payloads WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3',[admitted.workspaceId,admitted.environmentId,EXTENSION_REVISION])).rows[0];if(!row||row.fingerprint!==hash(EXTENSION)||canonical(row.payload)!==canonical(EXTENSION))fail('DEVICE_EXTENSION_SOURCE_MISSING',503);return result;
 });
}
export async function createDeviceSession(client:Client,scope:Scope,input:unknown,key:string,requestId:string,validation:Device201Validation,gate:Resource201Gate,authority:SessionAuthorityHook):Promise<any>{
 return createSession(client,scope,device201SessionInput(input),key,requestId,validation,gate,authority);
}
export async function createAssessedDeviceSession(client:Client,scope:Scope,input:unknown,key:string,requestId:string,validation:Device201Validation,gate:Resource201Gate,authority:SessionAuthorityHook,catalog:CatalogPort=compiledCatalog):Promise<any>{
 return createSession(client,scope,device201AssessedSessionInput(input),key,requestId,validation,gate,authority,catalog);
}
async function createSession(client:Client,scope:Scope,request:Device201SessionRequest,key:string,requestId:string,validation:Device201Validation,gate:Resource201Gate,authority:SessionAuthorityHook,catalog:CatalogPort=compiledCatalog):Promise<any>{
 const definition=sessionDefinition(request),assessed=request.format==='local-device201-assessed-session-input@1';let finalTail:AdmissionTail|null=null,freshlyCreated=false;
 return writeWithAuthorityTail(client,scope,async admitted=>{
  const op=sessionOperation(request);await current(client,admitted,gate,op);
  const result=await idempotent(client,admitted,op,key,canonical(request),async()=>{
   freshlyCreated=true;const args=[admitted.workspaceId,admitted.environmentId];
   const station=(await client.query(`SELECT s.id,s.revision,s.identity,s.model_revision_id,s.target_revision_id FROM evlab.stations s JOIN evlab.models m ON(m.workspace_id,m.environment_id,m.revision_id)=(s.workspace_id,s.environment_id,s.model_revision_id)
    WHERE s.workspace_id=$1 AND s.environment_id=$2 AND s.id=$3 AND s.archived_at IS NULL AND s.source='Simulated' AND m.protocol=$4 FOR SHARE OF s`,[...args,definition.stationId,DEVICE_PROTOCOL])).rows[0];if(!station)fail('NOT_FOUND',404);
   const model=await loadModel201(client,admitted,station.model_revision_id),target=await loadTarget201(client,admitted,station.target_revision_id),sourceSuite=await loadSuite201(client,admitted,definition.sourceSuiteRevisionId);
   const extension=(await client.query('SELECT revision_id,fingerprint,payload FROM evlab.device201_extension_payloads WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3',[...args,definition.extensionRevisionId])).rows[0];
   if(!extension)fail('NOT_FOUND',404);if(extension.revision_id!==EXTENSION_REVISION||extension.fingerprint!==hash(EXTENSION)||canonical(extension.payload)!==canonical(EXTENSION))fail('DEVICE_EXTENSION_SOURCE_CHANGED');
   const id=randomUUID(),identitySeed=randomBytes(32).toString('hex'),validator=schemaSeal(validation),identitySeedFingerprint=createHash('sha256').update(identitySeed).digest('hex');
   const source:SourceSeal={format:'local-device201-source@1',context:{workspaceId:admitted.workspaceId,environmentId:admitted.environmentId,runId:id,stationId:station.id},profile:DEVICE201_PROFILE,baseline:DEVICE_BASELINE,receiptSha256:DEVICE_RECEIPT_SHA,
    modelRevisionId:model.revisionId,targetRevisionId:target.revisionId,extensionRevisionId:extension.revision_id,sourceSuiteRevisionId:sourceSuite.revisionId,sourceSuiteFingerprint:hash(sourceSuite.definition),sourceSuiteUse:'FixtureOnlyNotAuthoredSteps',sourceFixture:sourceSuite.definition.fixture,
    stationRevision:station.revision,modelFingerprint:hash(model.definition),targetFingerprint:hash(target.definition),extensionFingerprint:hash(extension.payload),validator,
    chargingStation:{model:model.definition.wireModel,vendorName:model.definition.vendorName,...(model.definition.firmwareVersion===null?{}:{firmwareVersion:model.definition.firmwareVersion})},identityAliases:sourceSuite.definition.fixture.identities.map((item:any)=>item.alias),seed:definition.seed,identitySeedFingerprint};
   const fingerprint=hash(source),bindings={modelRevisionId:source.modelRevisionId,targetRevisionId:source.targetRevisionId,extensionRevisionId:source.extensionRevisionId,sourceSuiteRevisionId:source.sourceSuiteRevisionId,sourceSuiteFingerprint:source.sourceSuiteFingerprint,stationRevision:source.stationRevision,seed:definition.seed,identitySeedFingerprint};
   const identityTail=assessed?await captureIdentityTail(client,admitted,{kind:'Session',context:source.context,resourceId:id,operation:op,sourceFingerprint:fingerprint,requestFingerprint:hash(request)},catalog):null;
   const plan=assessed?await loadAssessmentPlan(client,admitted,request.comparisonPlanRevisionId):null;identityTail?.checkFresh();await current(client,admitted,gate,op);identityTail?.checkFresh();
   const deviceAssessment=plan?{format:'local-device201-assessment-binding@1',planRevisionId:plan.id,planFingerprint:plan.fingerprint,requestFingerprint:hash(request)}:null;
   const snapshot={...(deviceAssessment?{deviceAssessment}:{}),version:1,protocol:DEVICE_PROTOCOL,baseline:DEVICE_BASELINE,profile:DEVICE201_PROFILE,terminationPolicy:TERMINATION_POLICY,engineRevision:ENGINE,transportRevision:'local-device201-transport@1',persistenceRevision:'local-pg-device201@1',
    model,target,sourceSuite,sourceSuiteUse:'FixtureOnlyNotAuthoredSteps',seed:definition.seed,station:{id:station.id,identity:station.identity,revision:station.revision,modelRevisionId:model.revisionId,targetRevisionId:target.revisionId},
    device:{...bindings,identitySeedFingerprint,sourceFingerprint:fingerprint,receiptSha256:DEVICE_RECEIPT_SHA},authority:admitted.authority??'',admittedAcr:admitted.acr??null,membershipRevision:admitted.membershipRevision,
    limits:{runMs:300000,stepMs:30000,rpcMs:3000,queueMs:120000,cleanupMs:30000,expandedTextBytes:65536,outstandingRequests:8}};
   // Validate the complete queued source before any run/source/secret inserts.
   const check:AdmissionRows={context:source.context,runSeed:definition.seed,identitySeed,metadataIdentitySeedFingerprint:identitySeedFingerprint,cleanupStartedAt:null,cleanupDeadline:null,fence:null,state:'Queued',sharedPhase:null,cancelRequested:false,leaseUntil:null,startedAt:null,sourceExpiredAt:null,sourceFaultCode:null,sourceFaultFence:null,now:new Date().toISOString(),admissionFingerprint:fingerprint,metadataFingerprint:fingerprint,payloadFingerprint:fingerprint,snapshotBindings:bindings,metadataBindings:bindings,execution:null,runtime:null,modelDefinition:model.definition,targetDefinition:target.definition,extensionDefinition:extension.payload,sourceSuiteDefinition:sourceSuite.definition,payload:source};
   admissionSealRows(check,source.context);await current(client,admitted,gate,op);
   const row=(await client.query(`INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate)
    VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,'Queued','Pending','Pending') RETURNING created_at AS "createdAt"`,[...args,id,station.id,sourceSuite.revisionId,admitted.principal,canonical(snapshot)])).rows[0];
   await client.query(`INSERT INTO evlab.device201_run_metadata(workspace_id,environment_id,run_id,source_fingerprint,receipt_sha256,station_revision,model_revision_id,target_revision_id,extension_revision_id,source_suite_revision_id,source_suite_fingerprint,seed,identity_seed_fingerprint)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,[...args,id,fingerprint,DEVICE_RECEIPT_SHA,station.revision,model.revisionId,target.revisionId,extension.revision_id,sourceSuite.revisionId,source.sourceSuiteFingerprint,definition.seed,identitySeedFingerprint]);
   await client.query('INSERT INTO evlab.device201_run_payloads(workspace_id,environment_id,run_id,fingerprint,payload) VALUES($1,$2,$3,$4,$5::jsonb)',[...args,id,fingerprint,canonical(source)]);
   await client.query('INSERT INTO evlab.device201_run_secrets(workspace_id,environment_id,run_id,identity_seed) VALUES($1,$2,$3,$4)',[...args,id,identitySeed]);
   if(plan)await client.query(`INSERT INTO evlab.device201_run_plan_bindings(workspace_id,environment_id,run_id,plan_revision_id,plan_fingerprint,source_fingerprint,assessed_request_fingerprint,policy) VALUES($1,$2,$3,$4,$5,$6,$7,'local-device201-assessment@1')`,[...args,id,plan.id,plan.fingerprint,fingerprint,hash(request)]);
   identityTail?.checkFresh();await authority.capture(client,admitted,request,source);await current(client,admitted,gate,op);if(canonical(schemaSeal(validation))!==canonical(validator))fail('DEVICE_VALIDATOR_CHANGED');await audit(client,admitted,'device201.session.created',id,requestId);await current(client,admitted,gate,op);
   return {...(deviceAssessment?{assessment:deviceAssessment}:{}),format:'local-device201-session-admission@1',profile:DEVICE201_PROFILE,protocol:DEVICE_PROTOCOL,baselineId:DEVICE_BASELINE,id,stationId:station.id,sourceSuiteRevisionId:sourceSuite.revisionId,sourceSuiteUse:'FixtureOnlyNotAuthoredSteps',admissionState:'Queued',ready:false,acceptedAt:new Date(row.createdAt).toISOString()};
  });
  await current(client,admitted,gate,op);const original=(await client.query("SELECT id FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND snapshot->>'profile'=$4",[admitted.workspaceId,admitted.environmentId,result.id,DEVICE201_PROFILE])).rows[0];if(!original)fail('NOT_FOUND',404);finalTail=await authority.requireOriginal(client,admitted,request,result.id,freshlyCreated);return result;
 },()=>finalTail);
}

/** Proposed atomic private resources/claims. Not routes or observed outcomes. */
import {randomUUID} from 'node:crypto';
import type {Scope} from '../../store';
import {idempotent,audit} from '../../run_store';
import {device201CommandInput,device201StepInput} from '../../../../packages/contracts/ocpp201_device';
import {hash,canonical,sealRows} from '../source/policy';
import {AuthorityFault,OriginalAuthority,record,resourceFingerprint,compiledCatalog} from './authority';
import {EstablishedAuthority} from './established_ports';
import {captureCurrentIdentity,insertOriginalAuthority,assertCapturedCurrent,requireCompiledWrite} from './capture';
import {PgAuthorityRepository} from './postgres';
import type {ResourceRef,Ticket,Operation,CatalogPort,AuthoritySnapshot} from './ports';
function sameSql(client:unknown,source:any,tx:any){if(source?.authority?.kind!=='PostgreSQL'||source.authority.client!==client||tx?.classification!=='PostgreSQL')throw new AuthorityFault('SAME_TRANSACTION_REQUIRED');}
const key=(t:Ticket)=>[t.context.workspaceId,t.context.environmentId,t.context.runId];
const ops={Reset:'deviceControls201.reset',Availability:'deviceControls201.availability',ReadSettings:'deviceControls201.getVariables',WriteSettings:'deviceControls201.setVariables'} as const;
export interface OriginalAssessmentCaseBirth {
 readonly classification:'OriginalAssessmentCase';
 created(client:import('pg').Client,ticket:Ticket,resource:Readonly<{kind:'Command'|'ManualStep';reference:ResourceRef;authorityFingerprint:string;requestFingerprint:string}>):Promise<void>;
 requireOriginal(client:import('pg').Client,ticket:Ticket,resource:Readonly<{kind:'Command'|'ManualStep';reference:ResourceRef;authorityFingerprint:string;requestFingerprint:string}>):Promise<void>;
}
async function requireAssessmentCase(client:import('pg').Client,ticket:Ticket,birth?:OriginalAssessmentCaseBirth){
 const rows=(await client.query("SELECT snapshot->'deviceAssessment' AS assessment FROM evlab.runs WHERE(workspace_id,environment_id,id)=($1,$2,$3) FOR SHARE",key(ticket))).rows;if(rows.length!==1)throw new AuthorityFault('ORIGINAL_RUN_SOURCE_MISSING');const assessed=rows[0].assessment;if(assessed!==null&&assessed!==undefined){if(!birth||birth.classification!=='OriginalAssessmentCase'||typeof birth.created!=='function'||typeof birth.requireOriginal!=='function')throw new AuthorityFault('ASSESSED_CASE_BOUNDARY_REQUIRED');}else if(birth)throw new AuthorityFault('ORIGINAL_ASSESSED_SESSION_REQUIRED');
}
export class DeviceAuthorityResources{
 constructor(private repository:PgAuthorityRepository,private catalog:CatalogPort=compiledCatalog){}
 async admitCommand(ticket:Ticket,scope:Scope,input:unknown,idempotencyKey:string,requestId:string,ownedWireEpoch:number,birth?:OriginalAssessmentCaseBirth):Promise<ResourceRef>{
  let captured:AuthoritySnapshot|null=null;const request=device201CommandInput(input),operation=ops[request.command.kind];requireCompiledWrite(operation,this.catalog);
  return this.repository.active(ticket,'Session',null,'Admit',ownedWireEpoch,async(client,source,tx)=>{
   sameSql(client,source,tx);await requireAssessmentCase(client,ticket,birth);
   const seal=sealRows(await source.loadAdmission(),ticket.context,ticket.executionFence),prospectiveId=randomUUID();
   if(hash(seal)!==ticket.sourceFingerprint)throw new AuthorityFault('ORIGINAL_RUN_SOURCE_MISMATCH');
   const caller=await captureCurrentIdentity(client,scope,{kind:'Command',context:ticket.context,resourceId:prospectiveId,operation,sourceFingerprint:ticket.sourceFingerprint,requestFingerprint:hash(request)},this.catalog);captured=caller;
   const result=await idempotent(client,scope,operation,idempotencyKey,canonical(request),async()=>{
    const count=Number((await client.query('SELECT count(*) AS n FROM evlab.device201_command_metadata WHERE(workspace_id,environment_id,run_id)=($1,$2,$3)',key(ticket))).rows[0].n);
    if(count>=32)throw new AuthorityFault('CONTROL_LIMIT');
    await client.query(`INSERT INTO evlab.device201_command_metadata(workspace_id,environment_id,run_id,id,operation,owner_principal,source_fingerprint,command_fingerprint)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[...key(ticket),prospectiveId,operation,caller.principal,ticket.sourceFingerprint,hash(request.command)]);
    await client.query(`INSERT INTO evlab.device201_command_payloads(workspace_id,environment_id,run_id,id,command,authority_reference)
     VALUES($1,$2,$3,$4,$5::jsonb,$6)`,[...key(ticket),prospectiveId,canonical(request.command),caller.authorityRef]);
    const authority=await insertOriginalAuthority(client,caller,request,this.catalog),reference={id:prospectiveId,fingerprint:resourceFingerprint({kind:'Command',context:ticket.context,id:prospectiveId,requestFingerprint:caller.requestFingerprint,sourceFingerprint:ticket.sourceFingerprint,authorityFingerprint:authority.fingerprint,admissionOrdinal:null})};
    if(birth)await birth.created(client,ticket,{kind:'Command',reference,authorityFingerprint:authority.fingerprint,requestFingerprint:caller.requestFingerprint});await audit(client,scope,'device201.command.admitted',prospectiveId,requestId);await assertCapturedCurrent(client,caller,this.catalog);return reference;
   }) as ResourceRef;
   // Receipt replay checks original private rows and current caller separately;
   // it never rewrites the original owner/context with this prospective capture.
   const original=await tx.resource(ticket.context,'Command',result);if(!original||original.reference.fingerprint!==result.fingerprint||original.requestFingerprint!==hash(request))throw new AuthorityFault('ORIGINAL_REQUEST_PAYLOAD_MISSING');
   const authority=record(await tx.authority(ticket.context,'Command',result.id),'Command',ticket,result.id);await tx.assertResource(ticket,original,authority,'BeforeCommit');
   if(birth)await birth.requireOriginal(client,ticket,{kind:'Command',reference:result,authorityFingerprint:authority.fingerprint,requestFingerprint:caller.requestFingerprint});
   await assertCapturedCurrent(client,caller,this.catalog);return result;
  },()=>captured);
 }
 async admitStep(ticket:Ticket,scope:Scope,input:unknown,idempotencyKey:string,requestId:string,ownedWireEpoch:number,birth?:OriginalAssessmentCaseBirth):Promise<ResourceRef>{
  let captured:AuthoritySnapshot|null=null;const request=device201StepInput(input),operation='deviceRuns201.step' as const;requireCompiledWrite(operation,this.catalog);
  return this.repository.active(ticket,'Session',null,'Admit',ownedWireEpoch,async(client,source,tx)=>{
   sameSql(client,source,tx);await requireAssessmentCase(client,ticket,birth);
   const seal=sealRows(await source.loadAdmission(),ticket.context,ticket.executionFence);if(hash(seal)!==ticket.sourceFingerprint)throw new AuthorityFault('ORIGINAL_RUN_SOURCE_MISMATCH');
   if(['Authorize','Stop'].includes(request.step.kind)&&!seal.identityAliases.includes((request.step as any).alias))throw new AuthorityFault('ORIGINAL_FIXTURE_ALIAS_MISSING');
   const id=randomUUID(),caller=await captureCurrentIdentity(client,scope,{kind:'ManualStep',context:ticket.context,resourceId:id,operation,sourceFingerprint:ticket.sourceFingerprint,requestFingerprint:hash(request)},this.catalog);captured=caller;
   const result=await idempotent(client,scope,operation,idempotencyKey,canonical(request),async()=>{
    const count=Number((await client.query('SELECT count(*) AS n FROM evlab.device201_step_metadata WHERE(workspace_id,environment_id,run_id)=($1,$2,$3)',key(ticket))).rows[0].n);
    if(count>=32)throw new AuthorityFault('STEP_LIMIT');const ordinal=count+1,authority=await insertOriginalAuthority(client,caller,request,this.catalog),fingerprint=resourceFingerprint({kind:'ManualStep',context:ticket.context,id,requestFingerprint:caller.requestFingerprint,sourceFingerprint:ticket.sourceFingerprint,authorityFingerprint:authority.fingerprint,admissionOrdinal:ordinal});
    await client.query(`INSERT INTO evlab.device201_step_metadata(workspace_id,environment_id,run_id,id,admission_ordinal,step_kind,source_fingerprint,request_fingerprint,authority_fingerprint,resource_fingerprint)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[...key(ticket),id,ordinal,request.step.kind,ticket.sourceFingerprint,caller.requestFingerprint,authority.fingerprint,fingerprint]);
    if(birth)await birth.created(client,ticket,{kind:'ManualStep',reference:{id,fingerprint},authorityFingerprint:authority.fingerprint,requestFingerprint:caller.requestFingerprint});await audit(client,scope,'device201.step.admitted',id,requestId);await assertCapturedCurrent(client,caller,this.catalog);return {id,fingerprint};
   }) as ResourceRef;
   const original=await tx.resource(ticket.context,'ManualStep',result);if(!original||original.reference.fingerprint!==result.fingerprint||original.requestFingerprint!==hash(request))throw new AuthorityFault('ORIGINAL_REQUEST_PAYLOAD_MISSING');
   const authority=record(await tx.authority(ticket.context,'ManualStep',result.id),'ManualStep',ticket,result.id);await tx.assertResource(ticket,original,authority,'BeforeCommit');
   if(birth)await birth.requireOriginal(client,ticket,{kind:'ManualStep',reference:result,authorityFingerprint:authority.fingerprint,requestFingerprint:caller.requestFingerprint});
   await assertCapturedCurrent(client,caller,this.catalog);return result;
  },()=>captured);
 }
 async reserveCommand(ticket:Ticket,reference:ResourceRef,alias:string,ownedWireEpoch:number){
  return this.repository.active(ticket,'Session',null,'Admit',ownedWireEpoch,async(client,source,tx)=>{
   sameSql(client,source,tx);
   const guard=new OriginalAuthority(new EstablishedAuthority(client),this.catalog);await guard.assertResourceForClaim(tx,ticket,'Command',reference,ownedWireEpoch);
   const old=(await client.query('SELECT 1 FROM evlab.device201_command_aliases WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND command_id::text=$4',[...key(ticket),reference.id])).rows;
   if(old.length)throw new AuthorityFault('COMMAND_ALREADY_RESERVED');const count=Number((await client.query('SELECT count(*) AS n FROM evlab.device201_command_aliases WHERE(workspace_id,environment_id,run_id)=($1,$2,$3)',key(ticket))).rows[0].n);
   if(count>=32||alias!=='control-'+(count+1))throw new AuthorityFault('CONTROL_LIMIT');
   await client.query(`INSERT INTO evlab.device201_command_aliases(workspace_id,environment_id,run_id,command_id,control_alias,origin_epoch) VALUES($1,$2,$3,$4,$5,$6)`,[...key(ticket),reference.id,alias,ownedWireEpoch]);
   await guard.assertCommand(tx,ticket,{coreId:alias,epoch:ownedWireEpoch},'BeforeCommit',ownedWireEpoch);
   const resource=await tx.resource(ticket.context,'Command',reference);if(!resource)throw new AuthorityFault('ORIGINAL_RESOURCE_MISSING');
   return {resourceRef:reference,resourceId:reference.id,command:(resource.request as any).command,alias,originEpoch:ownedWireEpoch,commandFingerprint:hash((resource.request as any).command),source:{kind:'CommandResource',id:reference.id,fingerprint:reference.fingerprint,classification:'RetainedPort' as const}};
  },undefined,{kind:'Command',origin:{coreId:alias,epoch:ownedWireEpoch}});
 }
 async claimStep(ticket:Ticket,reference:ResourceRef,ownedWireEpoch:number){
  return this.repository.active(ticket,'Session',null,'Admit',ownedWireEpoch,async(client,source,tx)=>{
   sameSql(client,source,tx);
   const guard=new OriginalAuthority(new EstablishedAuthority(client),this.catalog);await guard.assertResourceForClaim(tx,ticket,'ManualStep',reference,ownedWireEpoch);
   const original=record(await tx.authority(ticket.context,'ManualStep',reference.id),'ManualStep',ticket,reference.id),resource=await tx.resource(ticket.context,'ManualStep',reference);
   if(!resource||!resource.admissionOrdinal||resource.admissionOrdinal>32)throw new AuthorityFault('ORIGINAL_RESOURCE_MISSING');
   if(await tx.stepOrigin(ticket,reference))throw new AuthorityFault('STEP_ALREADY_CLAIMED');
   await client.query(`INSERT INTO evlab.device201_step_claims(workspace_id,environment_id,run_id,step_id,execution_fence,origin_epoch,resource_fingerprint,authority_fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[...key(ticket),reference.id,ticket.executionFence,ownedWireEpoch,reference.fingerprint,original.fingerprint]);
   await guard.assertStep(tx,ticket,reference,'BeforeCommit',ownedWireEpoch);
   return {original:reference,step:(resource.request as any).step,source:{kind:'ManualStepResource',id:reference.id,fingerprint:reference.fingerprint,classification:'RetainedPort' as const}};
  },undefined,{kind:'ManualStep',origin:reference});
 }
}

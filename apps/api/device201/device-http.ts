import {audit} from '../run_store';
import {AuthorityFault} from './authority/authority';
import {DeviceFault} from './types';
/** Candidate local device workflow. One original owner/supervisor, no fallback
 * actor or legacy runner dispatch. Public receipts never claim observed effects. */
import type {Client} from 'pg';
import type {Operation} from '../../../packages/contracts/catalog';
import {ControlError} from '../../../packages/contracts/local';
import {device201AssessedSessionInput} from '../../../packages/contracts/ocpp201_device';
import {parsePlan} from './results/plan';
import {createDevicePlan,getDevicePlan,listDevicePlans} from './results/plan-service';
import {readOriginalPlanDefinition} from './results/plan-reader';
import {initializeDeviceProfile,createAssessedDeviceSession} from './admission';
import {EstablishedSessionAuthority} from './authority/capture';
import {requireCurrentDeviceResourceAccess,type DeviceResourceOperation} from './results/resource-access';
import {requireDeviceJournalSchema} from './journal-schema';
import type {Device201Validation} from './profile';
import type {OriginalDeviceCommandHost} from './command-http';
import type {Scope} from '../store';
const profile='local-ocpp201-device-controls@1',baseline='ocpp201-ed4-errata-2026-11-app15';
const writeGate=async(client:Client,scope:Scope,operation:string)=>{const access=await requireCurrentDeviceResourceAccess(client,scope,operation as DeviceResourceOperation);access.checkFresh();};
async function commandOnlyPlan(client:Client,scope:Scope,revisionId:string){
 await client.query('BEGIN');let committing=false;
 try{const first=await requireCurrentDeviceResourceAccess(client,scope,'deviceTests201.create'),plan=await readOriginalPlanDefinition(client,first.scope,revisionId,first.checkFresh);
  if(plan.definition.cases.some(c=>c.action.kind!=='Command'))throw new ControlError(400,'DEVICE_PLAN_NOT_SUPPORTED','This local command workspace executes command-only authored plans. Manual-step histories remain separately readable.');
  const last=await requireCurrentDeviceResourceAccess(client,first.scope,'deviceTests201.create');first.checkFresh();last.checkFresh();committing=true;await client.query('COMMIT');
 }catch(error){if(!committing)await client.query('ROLLBACK');throw error;}
}
async function dispatchDeviceWorkflowBody(client:Client,scope:Scope,operation:Operation,suffix:string,input:unknown,key:string,requestId:string,validation:Device201Validation|undefined,host:OriginalDeviceCommandHost|undefined){
 if(!operation.path.startsWith('ocpp201-device/'))throw new ControlError(404,'NOT_FOUND','Device resource not found.');
 if(!validation)throw new ControlError(503,'DEVICE_JOURNAL_SOURCE_UNAVAILABLE','Selected local device source is unavailable.');
 validation.recheck();await requireDeviceJournalSchema(client,()=>validation.recheck());
 switch(operation.id){
 case 'deviceProfile201.initialize':return {status:201,value:await initializeDeviceProfile(client,scope,key,requestId,validation,writeGate)};
 case 'devicePlans201.create':{let plan;try{plan=parsePlan(input);}catch{throw new ControlError(400,'VALIDATION_FAILED','Review the complete closed comparison plan.');}return {status:201,value:await createDevicePlan(client,scope,plan,key,requestId)};}
 case 'devicePlans201.list':return {status:200,value:await listDevicePlans(client,scope)};
 case 'devicePlans201.get':return {status:200,value:await getDevicePlan(client,scope,suffix.split('/')[2])};
 case 'deviceTests201.create':{
  if(!host)throw new ControlError(503,'ORIGINAL_DEVICE_OWNER_UNAVAILABLE','Original local device ownership is unavailable.');
  const request=device201AssessedSessionInput(input);await commandOnlyPlan(client,scope,request.comparisonPlanRevisionId);
  const value=await createAssessedDeviceSession(client,scope,request,key,requestId,validation,writeGate,new EstablishedSessionAuthority());
  // The immutable response remains original Queued/ready:false. Startup is the
  // SAME existing owner/supervisor after actual admission commit; no retry.
  void host.startAdmitted(scope,value.id,requestId).catch(()=>{});return {status:202,value};
 }
 case 'deviceRuns201.get':{
  const id=suffix.split('/')[2];if(!/^[A-Za-z0-9_.-]{1,128}$/.exec(id)?.[0]||/^[A-Za-z0-9_.-]{1,128}$/.exec(id)?.[0]!==id)throw new ControlError(400,'VALIDATION_FAILED','Use an exact device run identifier.');
  await client.query('BEGIN');let committing=false;
  try{const first=await requireCurrentDeviceResourceAccess(client,scope,'deviceRuns201.get'),rows=(await client.query("SELECT id,station_id,state,execution_phase,cleanup,gate,created_at,finished_at,evidence_expired_at,clock_timestamp() AS observed FROM evlab.runs WHERE(workspace_id,environment_id,id)=($1,$2,$3) AND snapshot->>'profile'=$4 AND snapshot->>'baseline'=$5 FOR SHARE",[first.scope.workspaceId,first.scope.environmentId,id,profile,baseline])).rows;
   if(rows.length!==1)throw new ControlError(404,'NOT_FOUND','Device session not found.');const r=rows[0],finished=r.finished_at===null?null:new Date(r.finished_at).getTime(),observed=new Date(r.observed).getTime();
   if(!Number.isFinite(observed)||finished!==null&&!Number.isFinite(finished))throw new ControlError(503,'DEVICE_RESULT_CLOCK_UNAVAILABLE','Device metadata is unavailable.');
   const checkpoints=(await client.query('SELECT case_key FROM evlab.device201_case_checkpoint_metadata WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) ORDER BY case_key FOR SHARE',[first.scope.workspaceId,first.scope.environmentId,id])).rows;
   if(checkpoints.length>64||checkpoints.some(row=>typeof row.case_key!=='string'||/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.exec(row.case_key)?.[0]!==row.case_key))throw new ControlError(503,'DEVICE_SOURCE_UNAVAILABLE','Checkpoint metadata is unavailable.');
   const value={format:'local-device201-session-metadata@1',id:r.id,stationId:r.station_id,profile,state:r.state,executionPhase:r.execution_phase,cleanup:r.cleanup,recordedGate:r.gate,createdAt:new Date(r.created_at).toISOString(),finishedAt:finished===null?null:new Date(finished).toISOString(),checkpointMetadataKeys:checkpoints.map(row=>row.case_key),sourceState:r.evidence_expired_at!==null||finished!==null&&observed>=finished+7*86400000?'Expired':'NotInspected',ownerPhase:host?.view(first.scope.workspaceId,first.scope.environmentId,id)?.phase??'NotAttached',physicalCapability:'Unverified'};
   const last=await requireCurrentDeviceResourceAccess(client,first.scope,'deviceRuns201.get');first.checkFresh();last.checkFresh();committing=true;await client.query('COMMIT');return {status:200,value};
  }catch(error){if(!committing)await client.query('ROLLBACK');throw error;}
 }
 case 'deviceRuns201.finish':{
  if(!host)throw new ControlError(503,'ORIGINAL_DEVICE_OWNER_UNAVAILABLE','Original local device ownership is unavailable.');const id=suffix.split('/')[2];
  await client.query('BEGIN');let access;try{access=await requireCurrentDeviceResourceAccess(client,scope,'deviceRuns201.finish');access.checkFresh();await audit(client,access.scope,'device201.session.finish-requested',id,requestId);access.checkFresh();await client.query('COMMIT');}catch(error){await client.query('ROLLBACK');throw error;}
  await host.finish(access.scope,id,requestId);
  // Current finish authorization after the close wait remains independent of
  // the original session/command authority used by retained finalization.
  await client.query('BEGIN');try{const final=await requireCurrentDeviceResourceAccess(client,scope,'deviceRuns201.finish');final.checkFresh();await client.query('COMMIT');}catch(error){await client.query('ROLLBACK');throw error;}
  return {status:200,value:{format:'local-device201-finish-receipt@1',id,requested:'FinishAndEvaluate',assessment:'ReadRetainedResultSeparately'}};
 }
 case 'deviceControls201.reset':case 'deviceControls201.availability':case 'deviceControls201.getVariables':case 'deviceControls201.setVariables':
  if(!host)throw new ControlError(503,'ORIGINAL_DEVICE_OWNER_UNAVAILABLE','Original local device ownership is unavailable.');return host.dispatch(scope,operation,suffix,input,key,requestId);
 default:throw new ControlError(404,'NOT_FOUND','Device resource not found.');
 }
}

export async function dispatchDeviceWorkflow(...args:Parameters<typeof dispatchDeviceWorkflowBody>){
 try{return await dispatchDeviceWorkflowBody(...args);}catch(error){
  // Inspect only known locally constructed error classes; unknown/proxy failures
  // remain a static unavailable response, never private messages or success.
  try{if(error instanceof ControlError)throw error;
   if(error instanceof AuthorityFault&&['ORIGINAL_CREDENTIAL_REVOKED','ORIGINAL_HUMAN_AUTHORITY_REVOKED','ORIGINAL_MEMBERSHIP_REVOKED'].includes(error.code))throw new ControlError(403,'DEVICE_AUTHORITY_REVOKED','Current exact local device authority is unavailable.');
   if(error instanceof AuthorityFault&&error.code==='CONTROL_LIMIT'||error instanceof DeviceFault&&['COMMAND_CASE_MUTATION_BUSY','COMMAND_ALREADY_USED_OR_LIMIT','RUNTIME_FINISH_BUSY'].includes(error.code))throw new ControlError(409,'DEVICE_COMMAND_BUSY','Review the original command or session before another mutation.');
  }catch(mapped){if(mapped instanceof ControlError)throw mapped;}
  throw new ControlError(503,'DEVICE_SOURCE_UNAVAILABLE','The original local device source or owner is unavailable. No successful effect is reported.');
 }
}

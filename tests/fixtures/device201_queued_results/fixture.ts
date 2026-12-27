/** Controlled SQL/private rows + opaque registry only; actual closed original readers and access policy execute. */
import {QueueFixture} from '../device201_queue_maintenance/fixture';
import {clone} from '../device201_source/fixture';
import {controlledPreparedClient} from '../device201_prepared_select/controlled';
import {reset,state} from '../device201_plan_resources/registry';
import {resetReader} from '../device201_plan_resources/result_reader_fixture';
import {hash} from '../../../apps/api/device201/source/policy';
import {anchorOf} from '../../../apps/api/device201/authority/authority';
import {getDeviceResult,reportDeviceResult} from '../../../apps/api/device201/results/service';
import {QUEUED_RESULT_HEADER_SQL,QUEUED_RESULT_LEDGER_SQL} from '../../../apps/api/device201/results/queued-original';
import {QUEUED_RESULT_NAMESPACE_SQL,QUEUED_RESULT_NAMESPACE_BODY_SHA256} from '../../../apps/api/device201/results/queued-namespace';
export class Fixture extends QueueFixture{
 viewRow:any;plan:any;raw:{sql:string,args:any[]}[]=[];faults:any[]=[];exportAllowed=true;role='Operator';policyRevision=1;missingHeader=false;headers=0;onHeader:((n:number)=>void)|null=null;onQuery:((sql:string)=>void)|null=null;closed=false;getterFinished=false;
 namespaceInstalled=true;namespaceExtraRow=false;ledgerMissing=false;namespaceRow:any={tgenabled:'O',trigger_type:23,trigger_args:0,trigger_columns:'',unconditional:true,nonconstraint:true,trigger_return:true,function_args:0,provolatile:'v',prosecdef:false,proisstrict:false,prokind:'f',no_config:true,lanname:'plpgsql',body_sha256:QUEUED_RESULT_NAMESPACE_BODY_SHA256,replication_role:'origin'};ledgerRow:any;
 catalogResult:any={classification:'ControlledFixture',find:(id:string)=>({id,method:'GET',path:'ocpp201-device/results',capability:id.endsWith('.report')?'export':'read'})};
 constructor(cause='Failed'){
  super();reset();resetReader();const session=this.request,request={format:'local-device201-assessed-session-input@1',session,comparisonPlanRevisionId:'plan@1'};
  const definition={format:'local-device201-comparison-plan@1',profile:'local-ocpp201-device-controls@1',title:'Plug confirmation',description:'Check an original authored local Plug outcome.',cases:[{key:'plug',action:{kind:'ManualStep',request:{title:'Plug',description:'Connect the local cable.',step:{kind:'Plug'}}},comparisons:[{key:'applied',title:'Plug applied',description:'Verify the retained original outcome.',at:{kind:'AfterCase',caseKey:'plug'},predicate:{kind:'StepLocal',expected:'Applied'}}]}]},fp=hash(definition),a={...this.original.snapshot,operation:'deviceTests201.create',requestFingerprint:hash(request)};
  (this as any).request=request;(this as any).original={...this.original,snapshot:a,anchor:anchorOf(a as any),fingerprint:hash(a)};
  this.h={...this.h,state:cause,phase:'Finished',finished:new Date(this.serverNow).toISOString(),termination_state:cause,termination_reason:'ORIGINAL_QUEUED_CAUSE',termination_recorded:this.h.created,reservation_state:'Released',execution_released:new Date(this.serverNow+1).toISOString()};
  this.h.snapshot.deviceAssessment={format:'local-device201-assessment-binding@1',planRevisionId:'plan@1',planFingerprint:fp,requestFingerprint:hash(request)};
  this.plan={workspace_id:this.key.workspaceId,environment_id:this.key.environmentId,revision_id:'plan@1',fingerprint:fp,title:definition.title,description:definition.description,case_count:1,comparison_count:1,request_fingerprint:fp,created_by:'former-author',recorded:this.h.created,payload:definition};
  this.planBindings=[{workspace_id:this.key.workspaceId,environment_id:this.key.environmentId,run_id:this.key.runId,plan_revision_id:'plan@1',plan_fingerprint:fp,source_fingerprint:this.ticket.sourceFingerprint,assessed_request_fingerprint:hash(request),policy:'local-device201-assessment@1'}];
  this.repository.rows.state=cause;this.repository.rows.sharedPhase='Finished';
  this.viewRow={id:this.key.runId,station_id:this.h.station_id,state:cause,cleanup:'Pending',gate:'Blocked',execution_phase:'Finished',fence:null,assessment:clone(this.h.snapshot.deviceAssessment),source_fingerprint:this.ticket.sourceFingerprint,expired:null,finished:new Date(this.h.finished!),observed_ms:this.serverNow+100};
  this.ledgerRow={workspace_id:this.key.workspaceId,environment_id:this.key.environmentId,run_id:this.key.runId,source_fingerprint:this.ticket.sourceFingerprint,original_source_fingerprint:this.ticket.sourceFingerprint,budget_limit:'16777216',spent_bytes:'12000',charged_rows:'7',original_birth:true};
  const inherited=this.client.query.bind(this.client);
  this.client.query=async(sql:string,args:any[]=[])=>{this.raw.push({sql,args:clone(args)});this.onQuery?.(sql);
   if(sql==='BEGIN ISOLATION LEVEL REPEATABLE READ')return{rows:[]};
   if(sql==='ROLLBACK'){this.rolledBack++;return{rows:[]};}
   if(sql==='COMMIT'){this.commits++;this.closed=true;return{rows:[]};}
   if(sql.startsWith('SELECT r.id,r.station_id,r.state'))return{rows:[clone(this.viewRow)]};
   if(sql.startsWith('SELECT execution_fence,code'))return{rows:clone(this.faults)};
   if(sql===QUEUED_RESULT_NAMESPACE_SQL)return{rows:this.namespaceInstalled?[clone(this.namespaceRow),...(this.namespaceExtraRow?[clone(this.namespaceRow)]:[])]:[]};
   if(sql===QUEUED_RESULT_LEDGER_SQL)return{rows:this.ledgerMissing?[]:[clone(this.ledgerRow)]};
   if(sql===QUEUED_RESULT_HEADER_SQL){this.headers++;const rows=this.missingHeader?[]:[{...clone(this.h),recorded_gate:this.viewRow.gate}];this.onHeader?.(this.headers);return{rows};}
   if(sql.includes('FROM evlab.device201_comparison_plan_metadata'))return{rows:this.plan?[clone(this.plan)]:[]};
   if(sql.startsWith('SELECT m.role,m.revision'))return{rows:this.role?[{role:this.role,revision:1}]:[]};
   if(sql.startsWith('SELECT security_revision'))return{rows:[{security_revision:this.policyRevision,mfa_required:false}]};
   if(sql.startsWith('SELECT 1 FROM evlab.export_grants'))return{rows:this.exportAllowed?[{}]:[]};
   if(sql.startsWith('INSERT INTO evlab.audit')){this.audit++;return{rows:[]};}
   return inherited(sql,args);
  };
 }
 get(){return controlledPreparedClient(this.client,()=>getDeviceResult(this.client,this.server,this.key.runId,null as any,this.catalogResult,()=>this.serverNow+100));}
 report(){return controlledPreparedClient(this.client,()=>reportDeviceResult(this.client,this.server,this.key.runId,'original-request',null as any,this.catalogResult,()=>this.serverNow+100));}
 revoke(){state.alive=false;}
}

export {Fixture as QueuedResultFixture};

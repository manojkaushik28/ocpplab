/** Owned native/PG/socket bridge. No route, queue, restart or terminal-gate activation. */
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {model201Input,suite201Input,type Step201,type Suite201Input,type Model201Input} from '../../packages/contracts/ocpp201_resources';
import {OCPP201_INTERNAL_ACTIONS,OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE,OCPP201_INTERNAL_PROTOCOL,type Ocpp201OwnedContext,type Ocpp201WireObservation,type Ocpp201CaptureReceipt} from '../../packages/contracts/ocpp201_runtime';
import {withDatabase} from './store';
import {fencedTransaction} from './run_fence';
import {canonical201,fingerprint201,loadModel201,loadSuite201,loadTarget201} from './ocpp201_resources';
import {Ocpp201Validation} from './ocpp201_validation';
import {NativeOcpp201Clock} from './ocpp201_clock';
import {LocalOcpp201Identities} from './identity201';
import {Evidence201Redactor} from './evidence201';
import {Ocpp201Capture} from './evidence_capture201';
import {DurableOcpp201Journal,fingerprintJournal201} from './ocpp201_journal';
import {LocalOcpp201Lifecycle,type LocalOcpp201Snapshot} from './runner201';
import {openReference201} from './reference_csms201';

type Args201=readonly [string,string,string,string];
export type Execution201Options={args:Args201;validation:Ocpp201Validation;guard:(client:Client)=>Promise<void>};
export type Step201Receipt={format:'local-ocpp201-step-receipt@1';stepIndex:number;stepId:string;snapshot:LocalOcpp201Snapshot;frameSequences:readonly string[];coreIds:readonly string[];attemptRecordIds:readonly string[]};
type Source201={snapshot:any;stationId:string;stationIdentity:string;model:Model201Input;suite:Suite201Input;seed:number;privateSeed:string;deadlineMs:number};
type Reference201=Awaited<ReturnType<typeof openReference201>>;
const pattern=/^[A-Za-z0-9_.-]{1,128}$/;
function fail(code:string):never{throw new ControlError(409,code,'The owned OCPP 2.0.1 execution source is unavailable or no longer current.');}
function equal(a:unknown,b:unknown):boolean{return canonical201(a)===canonical201(b);}

/** This object is single-use. Private fields must never be serialized or exported. */
export class OwnedOcpp201Execution {
 private readonly args:string[];
 private readonly options:Execution201Options;
 private readonly source:Source201;
 private readonly clock:NativeOcpp201Clock;
 private readonly identities:LocalOcpp201Identities;
 private readonly capture:Ocpp201Capture;
 private readonly executionDeadline:number;
 private stepDeadline=Infinity;
 private controller:LocalOcpp201Lifecycle|null=null;
 private reference:Reference201|null=null;
 private epoch=0;
 private nextStep=0;
 private busy=false;
 private closed=false;
 private closing:Promise<void>|null=null;
 private cleanupDeadline=Infinity;
 private failed=false;
 private frameSequences:string[]=[];
 private constructor(options:Execution201Options,source:Source201){
  this.options=options;this.args=options.args.slice();this.source=source;
  this.clock=new NativeOcpp201Clock(source.suite.fixture.logicalEpoch);
  this.executionDeadline=this.clock.monotonicNowMs()+Math.max(0,source.deadlineMs-Date.now());
  this.identities=new LocalOcpp201Identities(source.privateSeed,source.suite.fixture.identities.map(row=>row.alias));
  const metadata:any={model:source.model.wireModel,vendorName:source.model.vendorName};if(source.model.firmwareVersion!==null)metadata.firmwareVersion=source.model.firmwareVersion;
  this.capture=new Ocpp201Capture({args:options.args,stationId:source.stationId,redactor:new Evidence201Redactor({fixture:source.suite.fixture,identities:this.identities,chargingStation:metadata}),guard:client=>this.guardSource(client)});
 }
 static async open(options:Execution201Options):Promise<OwnedOcpp201Execution>{
  if(!options || !Array.isArray(options.args) || options.args.length!==4 || options.args.some(value=>typeof value!=='string'||!pattern.test(value)) || typeof options.guard!=='function' || !(options.validation instanceof Ocpp201Validation))fail('OCPP201_EXECUTION_AUTHORITY_REQUIRED');
  options.validation.recheck();
  const args=options.args.slice();
  const source=await withDatabase(client=>fencedTransaction(client,args,async()=>{
   await options.guard(client);const source=await OwnedOcpp201Execution.readSource(client,args,options.validation);
   const used=(await client.query(`SELECT EXISTS(SELECT 1 FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3)
    OR EXISTS(SELECT 1 FROM evlab.ocpp201_event_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3)
    OR EXISTS(SELECT 1 FROM evlab.ocpp201_attempt_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS used`,args.slice(0,3))).rows[0];
   if(used?.used!==false)fail('OCPP201_EXECUTION_RESUME_REFUSED');
   const claimed=await client.query(`INSERT INTO evlab.ocpp201_execution_metadata(workspace_id,environment_id,run_id,source_fingerprint)
    VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,[...args.slice(0,3),fingerprint201(source.snapshot)]);
   if(claimed.rowCount!==1)fail('OCPP201_EXECUTION_RESUME_REFUSED');
   await options.guard(client);const finalSource=await OwnedOcpp201Execution.readSource(client,args,options.validation);
   if(!equal(source.snapshot,finalSource.snapshot)||source.privateSeed!==finalSource.privateSeed||source.deadlineMs!==finalSource.deadlineMs)fail('OCPP201_EXECUTION_SOURCE_CHANGED');
   return source;
  }));
  return new OwnedOcpp201Execution(options,source);
 }
 private static async readSource(client:Client,args:string[],validation:Ocpp201Validation):Promise<Source201>{
  const row=(await client.query(`SELECT r.snapshot,r.station_id,r.suite_revision_id,r.execution_phase,r.cancel_requested,
   extract(epoch FROM (r.started_at+INTERVAL '5 minutes'))*1000 AS deadline_ms,
   r.started_at IS NOT NULL AND r.started_at+INTERVAL '5 minutes'>clock_timestamp() AS current,
   r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days' AS expired,
   s.identity,s.model_revision_id,s.target_revision_id,s.archived_at,k.identity_seed
   FROM evlab.runs r JOIN evlab.stations s ON (s.workspace_id,s.environment_id,s.id)=(r.workspace_id,r.environment_id,r.station_id)
   LEFT JOIN evlab.ocpp201_run_secrets k ON (k.workspace_id,k.environment_id,k.run_id)=(r.workspace_id,r.environment_id,r.id)
   WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3`,args.slice(0,3))).rows[0];
  if(!row || row.expired===true || row.current!==true || row.archived_at!==null || row.execution_phase!=='Executing' || row.cancel_requested===true)fail('OCPP201_EXECUTION_RUN_UNAVAILABLE');
  const snapshot=row.snapshot;
  if(!snapshot || snapshot.protocol!==OCPP201_INTERNAL_PROTOCOL || snapshot.baseline!==OCPP201_INTERNAL_BASELINE || snapshot.profile!==OCPP201_INTERNAL_PROFILE || snapshot.transportRevision!=='local-ocpp201-transport@1' ||
   snapshot.station?.id!==row.station_id || snapshot.station?.identity!==row.identity || snapshot.model?.revisionId!==row.model_revision_id || snapshot.target?.revisionId!==row.target_revision_id || snapshot.suite?.revisionId!==row.suite_revision_id ||
   typeof row.identity!=='string'||!/^[A-Za-z0-9_.-]{1,64}$/.test(row.identity)||typeof row.identity_seed!=='string'||!/^[a-f0-9]{64}$/.test(row.identity_seed)||!Number.isSafeInteger(snapshot.seed)||snapshot.seed<0||snapshot.seed>2147483647)fail('OCPP201_EXECUTION_SOURCE_CONTEXT');
  const scope={workspaceId:args[0],environmentId:args[1]};
  const model=await loadModel201(client,scope,row.model_revision_id),suite=await loadSuite201(client,scope,row.suite_revision_id),target=await loadTarget201(client,scope,row.target_revision_id);
  if(!equal(snapshot.model,model)||!equal(snapshot.suite,suite)||!equal(snapshot.target,target)||!equal(snapshot.fixture,suite.definition.fixture))fail('OCPP201_EXECUTION_SOURCE_CHANGED');
  const provenance=validation.provenance,validator=snapshot.validator;
  if(!provenance.sourceVerified || validator?.buildId!==provenance.buildId || validator?.manifestSha256!==provenance.manifestSha256 || !validator.schemas || Object.keys(validator.schemas).length!==10)fail('OCPP201_EXECUTION_VALIDATOR_CONTEXT');
  for(const action of OCPP201_INTERNAL_ACTIONS)for(const direction of ['Request','Response'] as const){
   const name=action+direction+'.json',seal=validator.schemas[name];
   // Validation of an empty probe is not execution; its immutable schema identity
   // must match admission regardless of whether this probe is a valid payload.
   const verdict=validation.validateApprovedAction({protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,action,direction},{});
   if(!seal || Object.keys(seal).sort().join(',')!=='schemaId,schemaPath,schemaSha256' || seal.schemaId!==verdict.schemaId || seal.schemaSha256!==verdict.schemaSha256 || seal.schemaPath!=='schemas/'+name)fail('OCPP201_EXECUTION_VALIDATOR_CONTEXT');
  }
  const deadlineMs=Number(row.deadline_ms);if(!Number.isFinite(deadlineMs)||deadlineMs<=Date.now())fail('RUN_TIMEOUT');
  return {snapshot,stationId:row.station_id,stationIdentity:row.identity,model:model201Input(model.definition),suite:suite201Input(suite.definition),seed:snapshot.seed,privateSeed:row.identity_seed,deadlineMs};
 }
 private async guardSource(client:Client):Promise<void>{
  if(this.clock.monotonicNowMs()>=this.cleanupDeadline)fail('CLEANUP_TIMEOUT');
  await this.options.guard(client);const source=await OwnedOcpp201Execution.readSource(client,this.args,this.options.validation);
  if(!equal(source.snapshot,this.source.snapshot)||source.privateSeed!==this.source.privateSeed||source.deadlineMs!==this.source.deadlineMs)fail('OCPP201_EXECUTION_SOURCE_CHANGED');
  if(this.clock.monotonicNowMs()>=this.cleanupDeadline)fail('CLEANUP_TIMEOUT');
 }
 private async current():Promise<void>{
  if(this.closed||this.failed)fail('OCPP201_EXECUTION_CLOSED');
  this.checkTime();
  this.options.validation.recheck();
  await withDatabase(client=>fencedTransaction(client,this.args,async()=>{await this.guardSource(client);await this.options.guard(client);}));
  this.checkTime();
 }
 private checkTime():void{const now=this.clock.monotonicNowMs();if(now>=this.executionDeadline)fail('RUN_TIMEOUT');if(now>=this.stepDeadline)fail('STEP_TIMEOUT');}
 private async observe(entry:Ocpp201WireObservation):Promise<void|Ocpp201CaptureReceipt>{
  const receipt=await this.capture.observe(entry);if(receipt)this.frameSequences.push(receipt.frameSequence);return receipt;
 }
 private async connect():Promise<Reference201>{
  await this.current();const context:Ocpp201OwnedContext={workspaceId:this.args[0],environmentId:this.args[1],runId:this.args[2],stationId:this.source.stationId};
  const next=await openReference201({protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,stationIdentity:this.source.stationIdentity,epoch:++this.epoch,context,
   validation:this.options.validation,clock:this.clock,fixture:this.source.suite.fixture,identities:this.identities,state:this.reference?.state,
   hooks:{beforeDispatch:()=>this.current(),observe:entry=>this.observe(entry)}});
  try{await this.current();}catch(error){await next.close();throw error;}
  this.reference=next;return next;
 }
 async step(index:number):Promise<Step201Receipt>{
  if(this.busy||!Number.isSafeInteger(index)||index!==this.nextStep||index>=this.source.suite.steps.length)fail('OCPP201_EXECUTION_STEP_ORDER');
  this.busy=true;this.stepDeadline=Math.min(this.executionDeadline,this.clock.monotonicNowMs()+30000);
  try{
   await this.current();const step:Step201=this.source.suite.steps[index];
   if(step.kind==='connect'){
    if(this.controller)fail('OCPP201_EXECUTION_ALREADY_CONNECTED');const reference=await this.connect();
    const metadata:any={model:this.source.model.wireModel,vendorName:this.source.model.vendorName};if(this.source.model.firmwareVersion!==null)metadata.firmwareVersion=this.source.model.firmwareVersion;
    this.controller=new LocalOcpp201Lifecycle({peer:reference.station,clock:this.clock,identities:this.identities,fixture:this.source.suite.fixture,seed:this.source.seed,chargingStation:metadata,
     journal:new DurableOcpp201Journal({args:this.options.args,guard:client=>this.guardSource(client)}),hooks:{beforeDispatch:()=>this.current()},deadlineMonotonicMs:this.executionDeadline});
   }else{
    const controller=this.controller;if(!controller)fail('OCPP201_EXECUTION_CONNECTION_REQUIRED');
    if(step.kind==='boot')await controller.boot();
    else if(step.kind==='plug')await controller.plug();
    else if(step.kind==='unplug')await controller.unplug();
    else if(step.kind==='authorize')await controller.authorize(step.alias!);
    else if(step.kind==='begin-charging')await controller.beginCharging();
    else if(step.kind==='suspend')await controller.suspend();
    else if(step.kind==='resume')await controller.resume();
    else if(step.kind==='meter')await controller.sample(step.value!);
    else if(step.kind==='advance')await controller.advanceLogical(step.value!);
    else if(step.kind==='heartbeat')await controller.heartbeatIfDue();
    else if(step.kind==='stop')await controller.stop(step.alias!);
    else if(step.kind==='disconnect'){await this.reference!.close();await controller.disconnected();}
    else if(step.kind==='reconnect')await controller.reconnect(async()=>{await this.reference!.close();return (await this.connect()).station;});
    else fail('OCPP201_EXECUTION_STEP_UNSUPPORTED');
   }
   await this.capture.drain();await this.current();
   const receipt=await withDatabase(client=>fencedTransaction(client,this.args,async()=>{
    await this.guardSource(client);
    const reservation=(await client.query('SELECT source_fingerprint FROM evlab.ocpp201_execution_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',this.args.slice(0,3))).rows[0];
    if(reservation?.source_fingerprint!==fingerprint201(this.source.snapshot))fail('OCPP201_EXECUTION_RESERVATION_MISSING');
    const recorded=(await client.query('SELECT count(*)::integer AS count,coalesce(max(step_index),-1)::integer AS last FROM evlab.ocpp201_step_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',this.args.slice(0,3))).rows[0];
    if(recorded?.count!==index || recorded?.last!==index-1)fail('OCPP201_EXECUTION_CHECKPOINT_ORDER');
    const frames=(await client.query('SELECT frames.sequence::text AS sequence FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY frames.sequence',this.args.slice(0,3))).rows;
    const cores=(await client.query('SELECT core_id FROM evlab.ocpp201_event_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY created_at,core_id',this.args.slice(0,3))).rows;
    const attempts=(await client.query('SELECT record_id FROM evlab.ocpp201_attempt_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY created_at,record_id',this.args.slice(0,3))).rows;
    const frameSequences=frames.map(row=>row.sequence as string);
    // Promise continuations for opposite wire directions may finish in a
    // different order. The committed database sequence is the ordering source;
    // require exact unique callback membership, never continuation order.
    const received=this.frameSequences.slice().sort((a,b)=>a.length-b.length||(a<b?-1:a>b?1:0));
    if(new Set(received).size!==received.length||!equal(frameSequences,received))fail('OCPP201_EXECUTION_CAPTURE_RANGE');
    const receipt={format:'local-ocpp201-step-receipt@1' as const,stepIndex:index,stepId:step.id,snapshot:this.controller!.snapshot(),frameSequences,coreIds:cores.map(row=>row.core_id as string),attemptRecordIds:attempts.map(row=>row.record_id as string)};
    await client.query(`INSERT INTO evlab.ocpp201_step_metadata(workspace_id,environment_id,run_id,step_index,step_id,fingerprint,frame_count,core_count,attempt_count)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[...this.args.slice(0,3),index,step.id,fingerprintJournal201(receipt),frameSequences.length,cores.length,attempts.length]);
    await client.query('INSERT INTO evlab.ocpp201_step_payloads(workspace_id,environment_id,run_id,step_index,payload) VALUES($1,$2,$3,$4,$5::jsonb)',[...this.args.slice(0,3),index,JSON.stringify(receipt)]);
    await this.guardSource(client);this.checkTime();
    return receipt;
   }));
   this.nextStep++;return receipt;
  }catch(error){this.failed=true;throw error;}finally{this.busy=false;}
 }
 snapshot():LocalOcpp201Snapshot|null{return this.controller?.snapshot()??null;}
 captureStatus(){return this.capture.status();}
 async interrupt():Promise<void>{
  this.failed=true;this.reference?.interrupt();if(this.controller)await this.controller.interrupt();
 }
 close(deadlineMonotonicMs?:number):Promise<void>{
  if(this.closing)return this.closing;if(this.busy)fail('OCPP201_EXECUTION_STEP_PENDING');
  const now=this.clock.monotonicNowMs(),deadline=deadlineMonotonicMs??now+30000;
  if(!Number.isFinite(deadline)||deadline>now+30000)fail('OCPP201_CLEANUP_DEADLINE_INVALID');
  this.closed=true;this.cleanupDeadline=deadline;
  this.closing=new Promise<void>((resolve,reject)=>{
   const timer=setTimeout(()=>{this.reference?.interrupt();reject(new ControlError(409,'CLEANUP_TIMEOUT','Owned OCPP 2.0.1 cleanup exceeded its shared deadline.'));},Math.max(1,deadline-now));
   const cleanup=async()=>{
    let error:unknown;try{if(this.controller)await this.controller.close();}catch(value){error=value;}
    try{if(this.reference)await this.reference.close();await this.capture.drain();}catch(value){error=error??value;}
    if(error)throw error;if(this.clock.monotonicNowMs()>=deadline)fail('CLEANUP_TIMEOUT');
   };
   cleanup().then(()=>{clearTimeout(timer);resolve();},error=>{clearTimeout(timer);reject(error);});
  });
  return this.closing;
 }
}

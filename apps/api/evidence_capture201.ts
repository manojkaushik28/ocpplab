/** Station-only original-wire evidence. Callbacks carry raw values ephemerally. */
import type {Client} from 'pg';
import {createHash} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {OCPP201_INTERNAL_ACTIONS,OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROTOCOL,OCPP201_INTERNAL_PROFILE,
 type Ocpp201WireObservation,type Ocpp201CaptureReceipt,type Ocpp201Fixture} from '../../packages/contracts/ocpp201_runtime';
import {Evidence201Redactor,Evidence201Fault,REDACTION201_REVISION,EVIDENCE201_RPC_CODES} from './evidence201';
import {OCPP201_KNOWN_ACTION_NAMES} from './ocpp201_transport';
import {withDatabase} from './store';
import {fencedTransaction} from './run_fence';
import {LocalOcpp201Identities} from './identity201';
export const VALIDATION201_REVISION='local-ocpp201-validation@1';
type ObjectValue=Record<string,any>;
type Source={snapshot:ObjectValue;validator:ObjectValue;fixture:Ocpp201Fixture};
export type Ocpp201ValidationReference={revision:string;baseline:string;kind:'payload-schema'|'rpc-error-envelope'|'unsupported-action';schemaId:string|null;schemaPath:string|null;schemaSha256:string|null;buildId:string;manifestSha256:string};
export type Ocpp201CaptureOptions={args:readonly [string,string,string,string];stationId:string;redactor:Evidence201Redactor;guard:(client:Client)=>Promise<void>};
const object=(value:any):value is ObjectValue=>value!==null && typeof value==='object' && !Array.isArray(value);
const hash=(value:any):boolean=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const iso=(value:any):boolean=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString()===value;
const same=(left:any,right:any):boolean=>JSON.stringify(left)===JSON.stringify(right);
const selected=(value:any):boolean=>typeof value==='string' && (OCPP201_INTERNAL_ACTIONS as readonly string[]).includes(value);
const faultCodes=['ProtocolError','FormatViolation','PropertyConstraintViolation','OccurrenceConstraintViolation','TypeConstraintViolation','NotImplemented','NotSupported'];
function fail(code:string,status=409):never{throw new ControlError(status,code,'The original OCPP 2.0.1 capture is incomplete or unavailable.');}
function exactKeys(value:any,keys:string[]):boolean{return object(value) && Object.keys(value).sort().join(',')===keys.slice().sort().join(',');}
export function reference201(snapshot:any,entry:Ocpp201WireObservation):{reference:Ocpp201ValidationReference;valid:boolean;fault:string|null;action:string}{
 const validator=snapshot?.validator;
 if(!object(validator) || !hash(validator.buildId) || !hash(validator.manifestSha256))fail('OCPP201_CAPTURE_SOURCE_CONTEXT');
 const base={revision:VALIDATION201_REVISION,baseline:OCPP201_INTERNAL_BASELINE,buildId:validator.buildId,manifestSha256:validator.manifestSha256};
 const frame=entry.frame;
 if(!Array.isArray(frame) || ![2,3,4].includes(frame[0]) || typeof frame[1]!=='string' || frame[1].length<1 || frame[1].length>36 || entry.messageId!==frame[1])fail('OCPP201_CAPTURE_FRAME_INVALID');
 const action=selected(entry.action)?entry.action!:'Unsupported';
 if(frame[0]===4){
  if(frame.length!==5 || !EVIDENCE201_RPC_CODES.includes(frame[2]) || typeof frame[3]!=='string' || frame[3].length>512 || !object(frame[4]))fail('OCPP201_CAPTURE_FRAME_INVALID');
  return {reference:{...base,kind:'rpc-error-envelope',schemaId:null,schemaPath:null,schemaSha256:null},valid:true,fault:null,action};
 }
 if(frame.length!==(frame[0]===2?4:3) || !object(frame[frame[0]===2?3:2]) || frame[0]===2 && frame[2]!==entry.action)fail('OCPP201_CAPTURE_FRAME_INVALID');
 const ordinary=selected(entry.action) && (entry.direction==='Outbound' && frame[0]===2 || entry.direction==='Inbound' && frame[0]===3);
 if(!ordinary){
  const known=typeof entry.action==='string' && (OCPP201_KNOWN_ACTION_NAMES as readonly string[]).includes(entry.action);
  return {reference:{...base,kind:'unsupported-action',schemaId:null,schemaPath:null,schemaSha256:null},valid:false,fault:known?'NotSupported':'NotImplemented',action:'Unsupported'};
 }
 const direction=frame[0]===2?'Request':'Response',identity=validator.schemas?.[entry.action+direction+'.json'],verdict=entry.validation;
 if(!exactKeys(identity,['schemaId','schemaPath','schemaSha256']) || identity.schemaPath!=='schemas/'+entry.action+direction+'.json' || !hash(identity.schemaSha256) ||
  !verdict || typeof verdict.valid!=='boolean' || verdict.baselineId!==OCPP201_INTERNAL_BASELINE || verdict.buildId!==validator.buildId || verdict.schemaId!==identity.schemaId || verdict.schemaSha256!==identity.schemaSha256 ||
  verdict.phase!=='validator-only' || verdict.protocolActionsEnabled!==false || verdict.valid!==(verdict.code===null) || verdict.code!==null && !faultCodes.includes(verdict.code))fail('OCPP201_CAPTURE_VALIDATION_REFERENCE');
 return {reference:{...base,kind:'payload-schema',...identity},valid:verdict.valid,fault:verdict.code,action};
}

/** A single instance owns a run's FIFO and must not be reconstructed to resume
 * an interrupted source. Recording failure latches closed and is propagated. */
export class Ocpp201Capture {
 private readonly args:string[];private readonly stationId:string;private readonly redactor:Evidence201Redactor;
 private readonly guard:(client:Client)=>Promise<void>;private tail:Promise<void>=Promise.resolve();
 private ordinals=new Map<number,number>();private lastEpoch=0;private failedCode:string|null=null;private accepted=0;
 private privateSourceFingerprint:string|null=null;
 constructor(options:Ocpp201CaptureOptions){
  if(!options || !Array.isArray(options.args) || options.args.length!==4 || [0,1,2,3].some(index=>typeof options.args[index]!=='string' || !/^[A-Za-z0-9_.-]{1,128}$/.test(options.args[index])) ||
   typeof options.stationId!=='string' || !/^[A-Za-z0-9_.-]{1,128}$/.test(options.stationId) || !(options.redactor instanceof Evidence201Redactor) || typeof options.guard!=='function')fail('OCPP201_CAPTURE_AUTHORITY_REQUIRED',400);
  this.args=options.args.slice();this.stationId=options.stationId;this.redactor=options.redactor;this.guard=options.guard;
 }
 status():{failed:boolean;reason:string|null;storedFrames:number}{return {failed:this.failedCode!==null,reason:this.failedCode,storedFrames:this.accepted};}
 private context(entry:Ocpp201WireObservation):void{
  const context=entry?.context;
  if(entry.format!=='local-ocpp201-wire-observation@1' || !exactKeys(context,['workspaceId','environmentId','runId','stationId']) || context.workspaceId!==this.args[0] || context.environmentId!==this.args[1] || context.runId!==this.args[2] || context.stationId!==this.stationId ||
   !Number.isSafeInteger(entry.epoch) || entry.epoch<1 || entry.epoch>1000000 || !iso(entry.wallTimestamp) || !iso(entry.logicalTimestamp) || !Number.isFinite(entry.monotonicMs) || entry.monotonicMs<0 || !['Outbound','Inbound'].includes(entry.direction) || !['Written','Received','Rejected','Ignored'].includes(entry.stage))fail('OCPP201_CAPTURE_CONTEXT_MISMATCH');
 }
 private async source(client:Client,entry:Ocpp201WireObservation):Promise<Source>{
  const row=(await client.query(`SELECT snapshot,station_id,execution_phase,cancel_requested,
   evidence_expired_at IS NOT NULL OR finished_at<=clock_timestamp()-INTERVAL '7 days' AS expired,
   started_at IS NOT NULL AND started_at+INTERVAL '5 minutes'>clock_timestamp() AS current,
   cleanup_deadline>clock_timestamp() AS cleanup_current
   FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,this.args.slice(0,3))).rows[0];
  if(!row)fail('OCPP201_CAPTURE_RUN_MISSING',404);if(row.expired===true)fail('EVIDENCE_EXPIRED',410);if(row.current!==true)fail('RUN_TIMEOUT');
  if(row.execution_phase==='Cleanup' && row.cleanup_current!==true)fail('CLEANUP_TIMEOUT');
  if(entry.stage==='Written' && row.cancel_requested===true && row.execution_phase!=='Cleanup')fail('RUN_CANCELLED');
  const snapshot=row.snapshot,validator=snapshot?.validator,fixture=snapshot?.fixture,model=snapshot?.model?.definition;
  if(!object(snapshot) || snapshot.protocol!==OCPP201_INTERNAL_PROTOCOL || snapshot.baseline!==OCPP201_INTERNAL_BASELINE || snapshot.profile!==OCPP201_INTERNAL_PROFILE || snapshot.transportRevision!=='local-ocpp201-transport@1' ||
   row.station_id!==this.stationId || snapshot.station?.id!==this.stationId || !object(validator) || !hash(validator.buildId) || !hash(validator.manifestSha256) || !object(validator.schemas) || Object.keys(validator.schemas).length!==10 || !object(fixture) || !object(model) ||
   fixture.format!=='local-ocpp201-reference@1' || fixture.profile!==OCPP201_INTERNAL_PROFILE || !Array.isArray(fixture.identities) || fixture.identities.length>64 || !same(fixture,snapshot.suite?.definition?.fixture))fail('OCPP201_CAPTURE_SOURCE_CONTEXT');
  const aliases=new Set<string>();for(const row of fixture.identities){
   if(!object(row) || typeof row.alias!=='string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(row.alias) || aliases.has(row.alias))fail('OCPP201_CAPTURE_SOURCE_CONTEXT');aliases.add(row.alias);
  }
  for(const action of OCPP201_INTERNAL_ACTIONS)for(const direction of ['Request','Response']){
   const name=action+direction+'.json',identity=validator.schemas[name];
   if(!exactKeys(identity,['schemaId','schemaPath','schemaSha256']) || typeof identity.schemaId!=='string' || identity.schemaId.length<1 || identity.schemaId.length>200 || identity.schemaPath!=='schemas/'+name || !hash(identity.schemaSha256))fail('OCPP201_CAPTURE_SOURCE_CONTEXT');
  }
  const metadata:any={model:model.wireModel,vendorName:model.vendorName};if(model.firmwareVersion!==null)metadata.firmwareVersion=model.firmwareVersion;
  if(!this.redactor.matches(fixture as Ocpp201Fixture,metadata))fail('OCPP201_CAPTURE_REDACTION_BINDING');
  // Private reconstruction material is read only after current scope/expiry
  // checks. It is never a result/error/DTO field or observation payload.
  const secret=(await client.query(`SELECT identity_seed FROM evlab.ocpp201_run_secrets WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3`,this.args.slice(0,3))).rows[0];
  if(!secret || typeof secret.identity_seed!=='string' || !/^[a-f0-9]{64}$/.test(secret.identity_seed))fail('OCPP201_CAPTURE_IDENTITY_SOURCE_UNAVAILABLE');
  const fingerprint=createHash('sha256').update(secret.identity_seed).digest('hex');
  if(this.privateSourceFingerprint!==null && this.privateSourceFingerprint!==fingerprint)fail('OCPP201_CAPTURE_IDENTITY_SOURCE_MISMATCH');
  if(this.privateSourceFingerprint===null){
   const identities=new LocalOcpp201Identities(secret.identity_seed,fixture.identities.map((row:any)=>row.alias));
   if(!this.redactor.matchesPrivate(identities))fail('OCPP201_CAPTURE_IDENTITY_SOURCE_MISMATCH');
   this.privateSourceFingerprint=fingerprint;
  }
  return {snapshot,validator,fixture:fixture as Ocpp201Fixture};
 }
 async observe(entry:Ocpp201WireObservation):Promise<void|Ocpp201CaptureReceipt>{
  if(entry?.role==='CSMS')return;
  const job=this.tail.then(async()=>{
   if(this.failedCode!==null)fail('OCPP201_CAPTURE_UNAVAILABLE',503);
   if(entry?.role!=='Station')fail('OCPP201_CAPTURE_CONTEXT_MISMATCH');this.context(entry);
   if(entry.epoch<this.lastEpoch || !this.ordinals.has(entry.epoch) && this.ordinals.size>=64)fail('OCPP201_CAPTURE_EPOCH_CONTEXT');
   const recording=entry.stage==='Written' && entry.direction==='Outbound' || entry.stage==='Received' && entry.direction==='Inbound';
   if(!recording && !['Rejected','Ignored'].includes(entry.stage))fail('OCPP201_CAPTURE_STAGE_CONTEXT');
   return withDatabase(client=>fencedTransaction(client,this.args,async()=>{
    await this.guard(client);const source=await this.source(client,entry);
    if(!recording){
     if(entry.validation!==null)reference201(source.snapshot,entry);
     await this.diagnostic(client,entry);await this.guard(client);const finalSource=await this.source(client,entry);
     if(!same(source.validator,finalSource.validator))fail('OCPP201_CAPTURE_SOURCE_CHANGED');return undefined;
    }
    const proof=reference201(source.snapshot,entry),ordinal=(this.ordinals.get(entry.epoch) || 0)+1;
    const existing=(await client.query(`SELECT count(*)::integer AS total,count(*) FILTER(WHERE epoch=$4)::integer AS epoch_count,
     coalesce(max(capture_ordinal) FILTER(WHERE epoch=$4),0)::text AS epoch_max FROM evlab.frames
     WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3`,[...this.args.slice(0,3),'ocpp201:'+entry.epoch])).rows[0];
    if(existing.total>=4096)fail('OCPP201_CAPTURE_FRAME_LIMIT');
    if(existing.epoch_count!==ordinal-1 || existing.epoch_max!==String(ordinal-1))fail('OCPP201_CAPTURE_ORDINAL_CONTEXT');
    const wire=this.redactor.redact(entry);
    const inserted=(await client.query(`INSERT INTO evlab.frames(workspace_id,environment_id,run_id,epoch,direction,action,wire,schema_valid,captured_at,
     redaction_revision,capture_ordinal,validation_reference,schema_fault_code,capture_role,capture_stage)
     VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9::timestamptz,$10,$11::bigint,$12::jsonb,$13,'Station',$14) RETURNING sequence::text AS sequence`,
     [...this.args.slice(0,3),'ocpp201:'+entry.epoch,entry.direction==='Outbound'?'out':'in',proof.action,JSON.stringify(wire),proof.valid,entry.wallTimestamp,REDACTION201_REVISION,ordinal,JSON.stringify(proof.reference),proof.fault,entry.stage])).rows[0];
    if(!inserted || typeof inserted.sequence!=='string' || !/^[1-9][0-9]{0,18}$/.test(inserted.sequence))fail('OCPP201_CAPTURE_SEQUENCE_UNAVAILABLE',503);
    await this.guard(client);const finalSource=await this.source(client,entry);
    if(!same(proof,reference201(finalSource.snapshot,entry)))fail('OCPP201_CAPTURE_SOURCE_CHANGED');
    return {frameSequence:inserted.sequence};
   },true)).then(receipt=>{
    this.lastEpoch=entry.epoch;
    if(receipt){this.ordinals.set(entry.epoch,(this.ordinals.get(entry.epoch) || 0)+1);this.accepted++;}
    return receipt;
   });
  }).catch(error=>{
   this.failedCode=error instanceof ControlError?error.code:error instanceof Evidence201Fault?error.code:'OCPP201_CAPTURE_STORAGE_UNCONFIRMED';
   if(error instanceof ControlError)throw error;fail(this.failedCode,503);
  });
  this.tail=job.then(()=>undefined,()=>undefined);return job;
 }
 private async diagnostic(client:Client,entry:Ocpp201WireObservation):Promise<void>{
  const informational=entry.stage==='Ignored' && ['UNKNOWN_MESSAGE_TYPE','UNMATCHED_OR_LATE_REPLY','LATE_REPLY'].includes(entry.reason || '');
  const code=informational?(entry.reason==='UNKNOWN_MESSAGE_TYPE'?'OCPP201_UNKNOWN_TYPE_IGNORED':'OCPP201_UNMATCHED_REPLY_IGNORED'):'OCPP201_SOURCE_REJECTED';
  const verdict=entry.validation?.valid===true?'Valid':entry.validation?.valid===false?'Invalid':'Unavailable';
  await client.query(`INSERT INTO evlab.capture_diagnostics(workspace_id,environment_id,run_id,epoch,code,severity,occurrences,schema_verdict)
   VALUES($1,$2,$3,$4,$5,$6,1,$7) ON CONFLICT(workspace_id,environment_id,run_id,epoch,code) DO UPDATE
   SET occurrences=least(2147483647,evlab.capture_diagnostics.occurrences::bigint+1)::integer,last_at=clock_timestamp(),
    schema_verdict=CASE WHEN evlab.capture_diagnostics.schema_verdict=EXCLUDED.schema_verdict THEN EXCLUDED.schema_verdict ELSE 'Mixed' END`,
   [...this.args.slice(0,3),'ocpp201:'+entry.epoch,code,informational?'Info':'Blocking',verdict]);
 }
 async drain():Promise<void>{await this.tail;if(this.failedCode!==null)fail('OCPP201_CAPTURE_UNAVAILABLE',503);}
}

import type {Client} from 'pg';
import {LOCAL_ACTIONS,type Capture} from './ocpp16';
import {EvidenceRedactor,REDACTION_REVISION} from './evidence';
import {fencedTransaction} from './run_fence';
import {ControlError} from '../../packages/contracts/local';
const codes=new Set(['REDACTION_CAPACITY_EXCEEDED','REDACTION_FAILED','MALFORMED_FRAME','RECEIVE_CAPACITY_EXCEEDED','EVIDENCE_OR_HANDLER_FAILURE','BINARY_FRAME_REJECTED','CONNECTION_ERROR','SUBPROTOCOL_REQUIRED','CLOSE_TIMEOUT','UNMATCHED_OR_DUPLICATE_RESPONSE','LATE_RESPONSE','DUPLICATE_CALL','LEGACY_REDACTION_APPLIED','CAPTURE_SEQUENCE_EXHAUSTED','CAPTURE_DRAIN_TIMEOUT','CLOSED_TRAFFIC_IGNORED']);
const info=new Set(['LEGACY_REDACTION_APPLIED','CLOSE_TIMEOUT','UNMATCHED_OR_DUPLICATE_RESPONSE','LATE_RESPONSE','DUPLICATE_CALL','LEGACY_REDACTION_APPLIED']);
export const diagnosticCode=(raw:string)=>codes.has(raw)?raw:'REDACTION_FAILED';
export async function captureDiagnostic(client:Client,args:string[],epoch:string|undefined,rawCode:string,occurrences=1,schemaVerdict?:boolean):Promise<void>{
 const code=diagnosticCode(rawCode);
 await fencedTransaction(client,args,async()=>{
  await client.query(`INSERT INTO evlab.capture_diagnostics(workspace_id,environment_id,run_id,epoch,code,severity,occurrences,schema_verdict)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(workspace_id,environment_id,run_id,epoch,code)
   DO UPDATE SET occurrences=least(2147483647,evlab.capture_diagnostics.occurrences::bigint+EXCLUDED.occurrences)::int,last_at=clock_timestamp(),schema_verdict=CASE WHEN evlab.capture_diagnostics.schema_verdict=EXCLUDED.schema_verdict THEN EXCLUDED.schema_verdict ELSE 'Mixed' END`,
   [...args.slice(0,3),epoch || '',code,info.has(code)?'Info':'Blocking',occurrences,schemaVerdict===true?'Valid':schemaVerdict===false?'Invalid':'Unavailable']);
  if(!info.has(code))await client.query(`INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
   SELECT workspace_id,environment_id,created_by,'capture.gap',id,$4 FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,args);
 },true);
}
export async function persistCapture(client:Client,args:string[],entry:Capture,redactor:EvidenceRedactor,cleanup:boolean,
 after?:(sequence:string|number)=>Promise<void>):Promise<string|number>{
 let wire:any;
 try{
  redactor.identifier(entry.frame[1],cleanup);
  if(!LOCAL_ACTIONS.includes(entry.action))redactor.identifier(entry.action,cleanup);
  // Unknown/invalid payloads and arbitrary free-text CALLERROR material have
  // no safe schema-owned meaning. Preserve the envelope/verdict, omit content.
  wire=redactor.clean(entry.frame,cleanup);
  if(!entry.schemaValid)wire[wire[0]===2?3:2]={redacted:true,reason:'Invalid payload omitted'};
  if(wire[0]===4){wire[3]='[REDACTED ERROR DESCRIPTION]';wire[4]={redacted:true};}
 }catch(error){
  const code=error instanceof ControlError?error.code:'REDACTION_FAILED';
  await captureDiagnostic(client,args,entry.epoch,code,1,entry.schemaValid);
  throw new ControlError(503,code,'Evidence could not be safely redacted; no payload was stored.');
 }
 return fencedTransaction(client,args,async()=>{
  const cleanupCurrent=async()=>{
   const row=(await client.query(`SELECT execution_phase,cleanup_deadline>clock_timestamp() AS current
    FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,args.slice(0,3))).rows[0];
   if(row?.execution_phase==='Cleanup' && row.current!==true)throw new ControlError(409,'CLEANUP_TIMEOUT','Cleanup capture deadline expired.');
  };
  await cleanupCurrent();
  const result=await client.query(`INSERT INTO evlab.frames(workspace_id,environment_id,run_id,epoch,direction,action,wire,schema_valid,captured_at,redaction_revision,capture_ordinal,validation_reference,schema_fault_code)
   VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9::timestamptz,$10,$11::bigint,$12::jsonb,$13) RETURNING sequence`,
   [...args.slice(0,3),entry.epoch,entry.direction,LOCAL_ACTIONS.includes(entry.action)?entry.action:'Unsupported',JSON.stringify(wire),entry.schemaValid,entry.capturedAt,REDACTION_REVISION,entry.captureOrdinal,JSON.stringify(entry.validationReference),entry.schemaFaultCode]);
  const sequence=result.rows[0].sequence;
  if(after)await after(sequence);
  await cleanupCurrent();
  return sequence;
 },cleanup || entry.direction==='in');
}

/** Fenced original201 comparison storage. Product readers/gates remain separate. */
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {suite201Input} from '../../packages/contracts/ocpp201_resources';
import {OCPP201_INTERNAL_PROTOCOL,OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE} from '../../packages/contracts/ocpp201_runtime';
import {withDatabase} from './store';
import {fencedTransaction} from './run_fence';
import {canonical201,fingerprint201,loadModel201,loadSuite201,loadTarget201} from './ocpp201_resources';
import {evaluateOcpp201Assertion,fingerprintAssertion201,type Assertion201Dataset,type Assertion201Result,type Assertion201Scope} from './ocpp201_assertions';

type Args=readonly [string,string,string,string];
const hash=(value:any):boolean=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
function fail(code:string,status=409):never{throw new ControlError(status,code,'The original OCPP 2.0.1 assertion source is unavailable or conflicts with its sealed plan.');}
/** Caller must hold the active run fence and current evidence authority. */
export async function assertionDataset201(client:Client,args:Args,assertionId:string):Promise<Assertion201Dataset>{
 const key=args.slice(0,3),scope:Assertion201Scope={workspaceId:args[0],environmentId:args[1],runId:args[2]};
 const row=(await client.query(`SELECT snapshot,evidence_expired_at IS NOT NULL OR finished_at<=clock_timestamp()-INTERVAL '7 days' AS expired
  FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,key)).rows[0];
 if(!row)fail('NOT_FOUND',404);if(row.expired===true)fail('EVIDENCE_EXPIRED',410);
 const snapshot=row.snapshot;
 if(snapshot?.protocol!==OCPP201_INTERNAL_PROTOCOL||snapshot?.baseline!==OCPP201_INTERNAL_BASELINE||snapshot?.profile!==OCPP201_INTERNAL_PROFILE||snapshot.assertionPolicy!=='local-ocpp201-assertions@1'||snapshot.assertionManifest?.format!=='local-ocpp201-assertion-manifest@1'||snapshot.assertionManifest?.policy!==snapshot.assertionPolicy||!hash(snapshot.suite?.fingerprint))fail('OCPP201_ASSERTION_POLICY_MISSING');
 const suite=suite201Input(snapshot.suite.definition);
 const reservation=(await client.query('SELECT source_fingerprint FROM evlab.ocpp201_execution_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',key)).rows[0];
 if(reservation?.source_fingerprint!==fingerprint201(snapshot))fail('OCPP201_ASSERTION_EXECUTION_SOURCE_CHANGED');
 const sourceScope={workspaceId:args[0],environmentId:args[1]},model=await loadModel201(client,sourceScope,snapshot.model?.revisionId),savedSuite=await loadSuite201(client,sourceScope,snapshot.suite?.revisionId),target=await loadTarget201(client,sourceScope,snapshot.target?.revisionId);
 if(canonical201(model)!==canonical201(snapshot.model)||canonical201(savedSuite)!==canonical201(snapshot.suite)||canonical201(target)!==canonical201(snapshot.target)||canonical201(snapshot.fixture)!==canonical201(suite.fixture))fail('OCPP201_ASSERTION_BOUND_SOURCE_CHANGED');
 const station=(await client.query(`SELECT s.identity,s.model_revision_id,s.target_revision_id,EXISTS(SELECT 1 FROM evlab.ocpp201_run_secrets k WHERE k.workspace_id=$1 AND k.environment_id=$2 AND k.run_id=$3) AS private_source
  FROM evlab.stations s JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.station_id)=(s.workspace_id,s.environment_id,s.id)
  WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND s.archived_at IS NULL`,key)).rows[0];
 if(!station||snapshot.station?.identity!==station.identity||snapshot.model?.revisionId!==station.model_revision_id||snapshot.target?.revisionId!==station.target_revision_id)fail('OCPP201_ASSERTION_STATION_CHANGED');
 if(canonical201(suite.assertions)!==canonical201(snapshot.assertionManifest.checks))fail('OCPP201_ASSERTION_PLAN_CHANGED');
 const plan=suite.assertions.find(item=>item.id===assertionId);if(!plan)fail('OCPP201_ASSERTION_NOT_PLANNED');
 const checkpoint=(await client.query(`SELECT m.*,p.payload FROM evlab.ocpp201_step_metadata m LEFT JOIN evlab.ocpp201_step_payloads p USING(workspace_id,environment_id,run_id,step_index)
  WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 AND m.step_index=$4`,[...key,plan.afterStep])).rows[0];
 if(!checkpoint||!checkpoint.payload)fail('OCPP201_ASSERTION_CHECKPOINT_UNAVAILABLE');
 const receipt=checkpoint.payload;
 if(receipt?.format!=='local-ocpp201-step-receipt@1'||receipt.stepIndex!==plan.afterStep||receipt.stepId!==checkpoint.step_id||!hash(checkpoint.fingerprint)||fingerprintAssertion201(receipt)!==checkpoint.fingerprint||
  !Array.isArray(receipt.frameSequences)||receipt.frameSequences.length>4096||receipt.frameSequences.some((value:any)=>typeof value!=='string'||!/^[1-9][0-9]{0,18}$/.test(value))||!Array.isArray(receipt.coreIds)||receipt.coreIds.length>256||receipt.coreIds.some((value:any)=>typeof value!=='string'||!/^event-[1-9][0-9]{0,5}$/.test(value))||!Array.isArray(receipt.attemptRecordIds)||receipt.attemptRecordIds.length>2304||receipt.attemptRecordIds.some((value:any)=>typeof value!=='string'||value.length>100)||
  checkpoint.frame_count!==receipt.frameSequences.length||checkpoint.core_count!==receipt.coreIds.length||checkpoint.attempt_count!==receipt.attemptRecordIds.length)fail('OCPP201_ASSERTION_CHECKPOINT_INTEGRITY');
 const frames=(await client.query(`SELECT f.sequence::text AS sequence,f.epoch,f.capture_ordinal::text AS "captureOrdinal",f.direction,f.capture_role AS "captureRole",f.capture_stage AS "captureStage",
  f.action,f.wire,f.schema_valid AS "schemaValid",f.schema_fault_code AS "schemaFaultCode",f.validation_reference AS "validationReference",
  to_char(f.captured_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "capturedAt"
  FROM evlab.frames f WHERE f.workspace_id=$1 AND f.environment_id=$2 AND f.run_id=$3 AND f.sequence=ANY($4::bigint[]) ORDER BY f.sequence`,[...key,receipt.frameSequences])).rows.map(frame=>({scope,...frame}));
 const cores=(await client.query(`SELECT m.core_id AS "coreId",m.fingerprint,p.payload FROM evlab.ocpp201_event_metadata m
  LEFT JOIN evlab.ocpp201_event_payloads p USING(workspace_id,environment_id,run_id,core_id)
  WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 AND m.core_id=ANY($4::text[]) ORDER BY m.created_at,m.core_id`,[...key,receipt.coreIds])).rows.map(core=>({scope,...core}));
 const attempts=(await client.query(`SELECT m.record_id AS "recordId",m.fingerprint,p.payload FROM evlab.ocpp201_attempt_metadata m
  LEFT JOIN evlab.ocpp201_attempt_payloads p USING(workspace_id,environment_id,run_id,record_id)
  WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 AND m.record_id=ANY($4::text[]) ORDER BY m.created_at,m.record_id`,[...key,receipt.attemptRecordIds])).rows.map(attempt=>({scope,...attempt}));
 const complete=station.private_source===true&&frames.length===receipt.frameSequences.length&&cores.length===receipt.coreIds.length&&attempts.length===receipt.attemptRecordIds.length&&cores.every(core=>core.payload!==null)&&attempts.every(attempt=>attempt.payload!==null);
 return {format:'local-ocpp201-assertion-input@1',scope,protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,profile:OCPP201_INTERNAL_PROFILE,suite,suiteFingerprint:snapshot.suite.fingerprint,validator:snapshot.validator,
  checkpoint:{scope,id:'step-'+plan.afterStep,fingerprint:checkpoint.fingerprint,receipt},source:{state:complete?'Available':'Unavailable',complete},frames,cores,attempts} as Assertion201Dataset;
}
export async function persistAssertion201(args:Args,assertionId:string,guard:(client:Client)=>Promise<void>):Promise<Assertion201Result>{
 if(!Array.isArray(args)||args.length!==4||args.some(value=>typeof value!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(value))||typeof guard!=='function'||typeof assertionId!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(assertionId))fail('OCPP201_ASSERTION_AUTHORITY_REQUIRED',400);
 return withDatabase(client=>fencedTransaction(client,args.slice(),async()=>{
  await guard(client);const input=await assertionDataset201(client,args,assertionId),key=args.slice(0,3),result=evaluateOcpp201Assertion(input,assertionId),fingerprint=fingerprintAssertion201(result);
  const existing=(await client.query(`SELECT m.fingerprint,m.result_status,m.result_reason,m.source_count,p.payload FROM evlab.ocpp201_check_metadata m
   LEFT JOIN evlab.ocpp201_check_payloads p USING(workspace_id,environment_id,run_id,check_id)
   WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 AND m.check_id=$4`,[...key,assertionId])).rows[0];
  if(existing){
   if(!existing.payload)fail('OCPP201_ASSERTION_PAYLOAD_UNAVAILABLE');
   if(existing.fingerprint!==fingerprint||fingerprintAssertion201(existing.payload)!==existing.fingerprint||existing.result_status!==result.status||existing.result_reason!==result.reason||existing.source_count!==result.refs.length)fail('OCPP201_ASSERTION_CONFLICT');
   const sources=(await client.query('SELECT source_kind AS kind,source_id AS id,fingerprint FROM evlab.ocpp201_check_sources WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND check_id=$4 ORDER BY source_kind,source_id',[...key,assertionId])).rows;
   const canonicalRefs=(refs:any[])=>fingerprintAssertion201(refs.slice().sort((a,b)=>{const left=a.kind+':'+a.id,right=b.kind+':'+b.id;return left<right?-1:left>right?1:0;}));
   if(canonicalRefs(sources)!==canonicalRefs(result.refs))fail('OCPP201_ASSERTION_SOURCE_INTEGRITY');
  }else{
   await client.query(`INSERT INTO evlab.ocpp201_check_metadata(workspace_id,environment_id,run_id,check_id,step_index,subject,result_status,result_reason,fingerprint,source_count)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[...key,result.checkId,result.afterStep,result.subject,result.status,result.reason,fingerprint,result.refs.length]);
   await client.query('INSERT INTO evlab.ocpp201_check_payloads(workspace_id,environment_id,run_id,check_id,payload) VALUES($1,$2,$3,$4,$5::jsonb)',[...key,result.checkId,JSON.stringify(result)]);
   // A bounded bulk statement avoids thousands of individual network waits.
   if(result.refs.length)await client.query(`INSERT INTO evlab.ocpp201_check_sources(workspace_id,environment_id,run_id,check_id,source_kind,source_id,fingerprint)
    SELECT $1,$2,$3,$4,x.kind,x.id,x.fingerprint FROM jsonb_to_recordset($5::jsonb) AS x(kind text,id text,fingerprint text)`,[...key,result.checkId,JSON.stringify(result.refs)]);
  }
  await guard(client);const after=await assertionDataset201(client,args,assertionId);
  if(fingerprintAssertion201(after)!==fingerprintAssertion201(input))fail('OCPP201_ASSERTION_SOURCE_CHANGED');return result;
 }));
}

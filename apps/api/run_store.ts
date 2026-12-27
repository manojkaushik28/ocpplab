import {legacyRunSql,legacyStationSql,legacySuiteSql} from './protocol_scope';
import {assertCurrentOperation} from './operation_authority';
import {admitAuthorization,needsAuthorization,checkRunAuthorization} from './authorization_policy';
import {evidenceManifest} from './artifact_manifest';
import {EVIDENCE_FRAME_BOUND} from '../../packages/contracts/artifacts';
import {verifyResult} from '../../packages/contracts/results';
import {resultProjection,assertionEvidence} from './assertion_results';
import {TERMINATION_POLICY} from './run_termination';
import {suiteExecution,checkRunSuite} from './suite_policy';
import {caseSelection,caseSnapshotGateSql} from './case_policy';
import {caseEvidence} from './case_review_projection';
import {ENERGY_REVISION} from '../../packages/contracts/energy';
import {referenceSeal,checkRunReference} from './reference_policy';
import {referenceInput} from '../../packages/contracts/reference';
import {readEvidence,displayCapture} from './evidence_read';
import { savedTarget,checkRunTarget } from './targets';
import {savedModel,checkRunModel} from './model_policy';
import { checkAuthority } from './auth';
import { randomUUID,createHash } from 'node:crypto';
import type { Client } from 'pg';
import { ControlError, mayWrite, type Identity } from '../../packages/contracts/local';
import type { RunInput, SuiteInput } from '../../packages/contracts/runs';
import { verifyScope, type Scope } from './store';
import { BASELINE, TRANSPORT_REVISION } from './ocpp16';

export const RUN_FIELDS = `id,station_id AS "stationId",suite_revision_id AS "suiteRevisionId",
 created_by AS "createdBy",snapshot->'trigger' AS trigger,snapshot#>'{suiteExecution,catalogSelection}' AS "catalogSelection",state,cleanup,gate AS "recordedGate",
 CASE WHEN evidence_expired_at IS NOT NULL OR finished_at<=now()-INTERVAL '7 days'
   THEN 'Blocked' WHEN gate='Passed' AND coalesce((SELECT i.status FROM evlab.run_evidence_integrity i
     WHERE (i.workspace_id,i.environment_id,i.id)=(runs.workspace_id,runs.environment_id,runs.id)),'Unverified')<>'Complete'
     OR gate='Passed' AND (NOT evlab.case_review_gate(workspace_id,environment_id,id,snapshot) OR ${caseSnapshotGateSql()} IS NOT TRUE)
   THEN 'Blocked' ELSE gate END AS gate,
 CASE WHEN state IN ('Queued','Running') THEN 'Pending' ELSE
   coalesce((SELECT i.status FROM evlab.run_evidence_integrity i
     WHERE (i.workspace_id,i.environment_id,i.id)=(runs.workspace_id,runs.environment_id,runs.id)),'Unverified') END AS "captureIntegrity",
 expected_frame_count AS "expectedFrameCount",expected_check_count AS "expectedCheckCount",
 CASE WHEN evidence_expired_at IS NOT NULL OR finished_at<=now()-INTERVAL '7 days' THEN 'Expired'
   WHEN state IN ('Queued','Running') THEN 'Pending' ELSE 'Available' END AS "evidenceState",
 cancel_requested AS "cancelRequested",execution_phase AS "executionPhase",
 termination_state AS "terminationState",termination_reason AS "terminationReason",termination_recorded_at AS "terminationRecordedAt",
 cleanup_started_at AS "cleanupStartedAt",cleanup_deadline AS "cleanupDeadline",cleanup_finished_at AS "cleanupFinishedAt",
 cleanup_reason AS "cleanupReason",recovery_reason AS "recoveryReason",
 created_at AS "createdAt",started_at AS "startedAt",finished_at AS "finishedAt",reason`;

export async function write<T>(client: Client, scope: Scope, action: (current: Scope) => Promise<T>): Promise<T> {
  if (!mayWrite(scope.role)) throw new ControlError(403, 'ACCESS_DENIED', 'Operator access is required.');
  await client.query('BEGIN');
  try {
    // The workspace row serializes admissions and capacity accounting across processes.
    await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE', [scope.workspaceId]);
    const current = await verifyScope(client, scope.principal, scope.workspaceId, scope.environmentId, scope.acr, scope.authority);
    if (!mayWrite(current.role)) throw new ControlError(403, 'ACCESS_DENIED', 'Operator access is required.');
    const result = await action(current);
    await client.query('COMMIT'); return result;
  } catch (error) {
    await client.query('ROLLBACK');
    if ((error as { code?: string }).code === '23505') {
      throw new ControlError(409, 'STATE_CONFLICT', 'This station already has an admitted run.');
    }
    throw error;
  }
}

export async function idempotent(client: Client, scope: Scope, operation: string, key: string,
                          body: string, create: () => Promise<any>): Promise<any> {
  const args = [scope.workspaceId, scope.environmentId, scope.principal, operation, key];
  await client.query(`INSERT INTO evlab.idempotency(workspace_id,environment_id,principal,operation,key,body)
    VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`, [...args, body]);
  const previous = (await client.query(`SELECT body,result,created_at < now()-INTERVAL '24 hours' AS expired
    FROM evlab.idempotency WHERE workspace_id=$1 AND environment_id=$2 AND principal=$3 AND operation=$4 AND key=$5
    FOR UPDATE`, args)).rows[0];
  if (previous.expired) throw new ControlError(409, 'STATE_CONFLICT', 'Key expired; review existing work before retrying with a new key.');
  if (previous.body !== body) throw new ControlError(409, 'IDEMPOTENCY_CONFLICT', 'Key already used with different input.');
  if (previous.result) return previous.result;
  const result = await create();
  await client.query(`UPDATE evlab.idempotency SET result=$6::jsonb
    WHERE workspace_id=$1 AND environment_id=$2 AND principal=$3 AND operation=$4 AND key=$5`,
    [...args, JSON.stringify(result)]);
  return result;
}

export async function audit(client: Client, scope: Scope, action: string, id: string, requestId: string): Promise<void> {
  await client.query(`INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
    VALUES ($1,$2,$3,$4,$5,$6)`, [scope.workspaceId, scope.environmentId, scope.principal, action, id, requestId]);
}

export async function createSuite(client: Client, scope: Scope, input: SuiteInput, key: string, requestId: string, parent?: string): Promise<any> {
  return write(client, scope, async () => {
    if(parent && !(await client.query(`SELECT 1 FROM evlab.suites WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3 AND ${legacySuiteSql('suites')}`,[scope.workspaceId,scope.environmentId,parent])).rows.length)throw new ControlError(404,'NOT_FOUND','Suite revision not found.');
    return idempotent(client, scope, 'suites.create', key, JSON.stringify({parent:parent || null,...input}), async () => {
    let seriesId=randomUUID(),revision=1;
    if(parent){const previous=(await client.query(`SELECT series_id,revision FROM evlab.suites WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3 AND ${legacySuiteSql('suites')}`,[scope.workspaceId,scope.environmentId,parent])).rows[0];if(!previous)throw new ControlError(404,'NOT_FOUND','Suite revision not found.');seriesId=previous.series_id || parent;const latest=(await client.query('SELECT revision_id,revision FROM evlab.suites WHERE workspace_id=$1 AND environment_id=$2 AND series_id=$3 ORDER BY revision DESC LIMIT 1',[scope.workspaceId,scope.environmentId,seriesId])).rows[0];if(latest && latest.revision_id!==parent)throw new ControlError(409,'REVISION_CONFLICT','A newer suite revision exists. Keep or export this draft, then explicitly review the latest revision before editing it.',{parentRevisionId:'Latest saved revision: '+latest.revision_id});revision=Number(latest?.revision || previous.revision)+1;}
    const id=seriesId+'@'+revision;
    const resource = (await client.query(`INSERT INTO evlab.suites
      (workspace_id,environment_id,revision_id,name,definition,created_by,series_id,revision,parent_revision_id) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9)
      RETURNING revision_id AS "revisionId",name,definition,created_at AS "createdAt"`,
      [scope.workspaceId, scope.environmentId, id, input.name, JSON.stringify({...input,reference:referenceInput(input.reference)}), scope.principal,seriesId,revision,parent || null])).rows[0];
    await audit(client, scope, 'suite.created', id, requestId); return resource;
  });});
}

export async function createRun(client: Client, scope: Scope, input: RunInput, key: string, requestId: string,
                                baselineArchiveSha256:string,options?:{guard?:()=>Promise<void>;trigger?:{kind:'schedule';scheduleId:string;tickAt:string};onAdmitted?:(run:any)=>Promise<void>}):Promise<any>{
  if(input.trigger&&!scope.authority?.startsWith('credential:'))throw new ControlError(403,'CI_CREDENTIAL_REQUIRED','Use an explicit environment service credential for CI admission.');
  return write(client, scope, async current => {
   const namespace=(await client.query(`SELECT 1 FROM evlab.stations s JOIN evlab.suites q ON(q.workspace_id,q.environment_id)=(s.workspace_id,s.environment_id) WHERE s.workspace_id=$1 AND s.environment_id=$2 AND s.id=$3 AND q.revision_id=$4 AND ${legacyStationSql('s')} AND ${legacySuiteSql('q')}`,[scope.workspaceId,scope.environmentId,input.stationId,input.suiteRevisionId])).rows.length;
   if(!namespace)throw new ControlError(404,'NOT_FOUND','Station or suite revision not found.');
   if(input.authorizationSelection){await assertCurrentOperation(client,current,'authorizationcatalog.get');await assertCurrentOperation(client,current,'runs.create');}
   return idempotent(client, scope, 'runs.create', key, JSON.stringify(input), async () => {
    if(options?.guard)await options.guard();
    const ci=input.trigger,ciArgs=ci?[scope.workspaceId,scope.environmentId,scope.principal,ci.provider,ci.pipelineId,ci.executionId]:[];
    const inputSha=ci?createHash('sha256').update(JSON.stringify(input)).digest('hex'):'';
    if(ci){
      const previous=(await client.query('SELECT input_sha256,admission FROM evlab.ci_triggers WHERE workspace_id=$1 AND environment_id=$2 AND principal=$3 AND provider=$4 AND pipeline_id=$5 AND execution_id=$6',ciArgs)).rows[0];
      if(previous){if(previous.input_sha256!==inputSha)throw new ControlError(409,'CI_TRIGGER_CONFLICT','This CI execution is already bound to different input. Inspect its original run.');return previous.admission;}
      if((await client.query('SELECT count(*)::int AS n FROM evlab.ci_triggers WHERE workspace_id=$1 AND environment_id=$2',[scope.workspaceId,scope.environmentId])).rows[0].n>=10000)throw new ControlError(409,'CI_TRIGGER_LIMIT','The local environment reached its retained CI identity limit. Review existing execution history.');
    }
    const args = [scope.workspaceId, scope.environmentId];
    const station = (await client.query(`SELECT s.id,s.identity,s.model_revision_id,s.target_revision_id,
      m.configuration,m.name AS model_name,t.kind FROM evlab.stations s JOIN evlab.models m
      ON (m.workspace_id,m.environment_id,m.revision_id)=(s.workspace_id,s.environment_id,s.model_revision_id)
      JOIN evlab.targets t ON (t.workspace_id,t.environment_id,t.revision_id)=(s.workspace_id,s.environment_id,s.target_revision_id)
      WHERE s.workspace_id=$1 AND s.environment_id=$2 AND s.id=$3 AND s.archived_at IS NULL AND t.kind='internal' AND ${legacyStationSql('s')}`, [...args, input.stationId])).rows[0];
    const suite = (await client.query(`SELECT revision_id,name,definition FROM evlab.suites
      WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3 AND ${legacySuiteSql('suites')}`, [...args, input.suiteRevisionId])).rows[0];
    if (!station || !suite) throw new ControlError(404, 'NOT_FOUND', 'Station or suite revision not found.');
    const target=await savedTarget(client,current,station.target_revision_id);
    const model=await savedModel(client,current,station.model_revision_id);
    const catalogSelection=caseSelection(input.catalogCase,suite),executable=suiteExecution(scope.workspaceId,scope.environmentId,suite,input.inputs,input.caseId,input.caseSelection,catalogSelection);
    if(input.authorizationSelection && input.catalogCase)throw new ControlError(400,'VALIDATION_FAILED','Authorization catalog overrides cannot claim unchanged original regression-case coverage.');
    if(!input.authorizationSelection && needsAuthorization(executable.definition))throw new ControlError(400,'VALIDATION_FAILED','This workflow requires an explicit saved authorization catalog and alias.');
    const testIdentityFixture=input.authorizationSelection?await admitAuthorization(client,current,input.authorizationSelection,executable.definition):null;
    const snapshot = { version: 13,...(testIdentityFixture?{testIdentityFixture}:{}),...(catalogSelection?{catalogSelection}:{}),...(ci?{trigger:{...ci,provenance:'caller-supplied'}}:options?.trigger?{trigger:options.trigger}:{}),terminationPolicy:TERMINATION_POLICY,suiteExecution:executable,meteringRevision:ENERGY_REVISION, model,target,referenceFixture:referenceSeal(scope.workspaceId,scope.environmentId,suite), authority: current.authority, membershipRevision: current.membershipRevision, station, suite, seed: input.seed, engineRevision: 'local-native-runner@11',transportRevision:TRANSPORT_REVISION,persistenceRevision:'local-pg@2',
      baseline: BASELINE, baselineArchiveSha256, policyRevision: 'local-r0@1',
      limits: { runMs: 300000, stepMs: 30000, queueMs: 120000, cleanupMs: 30000 } };
    const resource = (await client.query(`INSERT INTO evlab.runs
      (workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate,reason,finished_at,expected_frame_count,expected_check_count,execution_phase)
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,CASE WHEN $8::boolean THEN 'Queued' ELSE 'Skipped' END,
       CASE WHEN $8::boolean THEN 'Pending' ELSE 'Complete' END,CASE WHEN $8::boolean THEN 'Pending' ELSE 'Blocked' END,
       CASE WHEN $8::boolean THEN NULL ELSE 'NO_CASES_SELECTED' END,CASE WHEN $8::boolean THEN NULL ELSE clock_timestamp() END,
       CASE WHEN $8::boolean THEN NULL ELSE 0 END,CASE WHEN $8::boolean THEN NULL ELSE 0 END,CASE WHEN $8::boolean THEN NULL ELSE 'Finished' END) RETURNING ${RUN_FIELDS}`,
      [...args, randomUUID(), input.stationId, input.suiteRevisionId, scope.principal, JSON.stringify(snapshot),executable.assertionManifest.selected])).rows[0];
    if(testIdentityFixture)await client.query('INSERT INTO evlab.authorization_run_bindings(workspace_id,environment_id,run_id,catalog_revision_id,seal) VALUES($1,$2,$3,$4,$5::jsonb)',[...args,resource.id,testIdentityFixture.catalogRevisionId,JSON.stringify(testIdentityFixture)]);
    if(ci)await client.query('INSERT INTO evlab.ci_triggers(workspace_id,environment_id,principal,provider,pipeline_id,execution_id,input_sha256,run_id,admission) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)',[...ciArgs,inputSha,resource.id,JSON.stringify(resource)]);
    if(options?.onAdmitted)await options.onAdmitted(resource);
    await audit(client, scope, 'run.created', resource.id, requestId); return resource;
  });});
}

export async function getRun(client: Client, scope: Scope, id: string,includeEvidence=false): Promise<any> {
  const args = [scope.workspaceId, scope.environmentId, id,includeEvidence];
  const run = (await client.query(`SELECT ${RUN_FIELDS},to_char(statement_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "evaluatedAt",snapshot-'authority' AS snapshot,
    CASE WHEN evidence_expired_at IS NOT NULL OR finished_at<=now()-INTERVAL '7 days' THEN NULL ELSE reference_state END AS "referenceState",
    (SELECT coalesce(jsonb_agg(jsonb_build_object('ordinal',c.ordinal,'title',c.title,'passed',c.passed,
     'expected',c.expected,'actual',c.actual,'frameSequence',c.frame_sequence::text,'checkId',c.check_id,'stepIndex',c.step_index,
     'required',c.required,'resultStatus',coalesce(c.result_status,'Legacy'),'resultReason',c.result_reason) ORDER BY c.ordinal),'[]'::jsonb)
     FROM evlab.run_checks c WHERE (c.workspace_id,c.environment_id,c.run_id)=(runs.workspace_id,runs.environment_id,runs.id)) AS checks,
    (SELECT to_jsonb(i) FROM evlab.run_assertion_integrity i WHERE (i.workspace_id,i.environment_id,i.id)=(runs.workspace_id,runs.environment_id,runs.id)) AS _assertions,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('epoch',nullif(d.epoch,''),'code',d.code,'severity',d.severity,'occurrences',d.occurrences,
     'schemaVerdict',d.schema_verdict,'firstAt',to_char(d.first_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
     'lastAt',to_char(d.last_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'payloadStored',false) ORDER BY d.first_at,d.code),'[]'::jsonb)
     FROM evlab.capture_diagnostics d WHERE (d.workspace_id,d.environment_id,d.run_id)=(runs.workspace_id,runs.environment_id,runs.id)) AS "captureDiagnostics",
    (SELECT jsonb_build_object('status',w.status,'frameCount',w.frame_count,'checkCount',w.check_count,'originalProvenance',w.status<>'Expired' AND w.frame_count>0 AND NOT EXISTS(SELECT 1 FROM evlab.frames f WHERE(f.workspace_id,f.environment_id,f.run_id)=(runs.workspace_id,runs.environment_id,runs.id) AND(f.capture_ordinal IS NULL OR f.validation_reference IS NULL))) FROM evlab.run_capture_integrity w WHERE(w.workspace_id,w.environment_id,w.id)=(runs.workspace_id,runs.environment_id,runs.id)) AS _wire,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('stepIndex',o.step_index,'kind',o.kind,'revision',o.revision,'beforeCount',o.before_count,'afterCount',o.after_count,'logicalAt',o.logical_at,'recordedAt',o.recorded_at,'sourceFingerprint',o.source_fingerprint) ORDER BY o.step_index),'[]'::jsonb) FROM evlab.authorization_fixture_operations o WHERE(o.workspace_id,o.environment_id,o.run_id)=(runs.workspace_id,runs.environment_id,runs.id)) AS _authorization_operations,
    CASE WHEN $4::boolean AND evidence_expired_at IS NULL AND(finished_at IS NULL OR finished_at>now()-INTERVAL '7 days') THEN
     (SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY f.sequence::bigint),'[]'::jsonb) FROM(SELECT sequence::text AS sequence,epoch,direction,action,wire,schema_valid AS "schemaValid",redaction_revision AS "redactionRevision",authored_step AS "authoredStep",capture_ordinal::text AS "captureOrdinal",validation_reference AS "validationReference",schema_fault_code AS "schemaFaultCode",to_char(captured_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "capturedAt"
      FROM evlab.frames WHERE(workspace_id,environment_id,run_id)=(runs.workspace_id,runs.environment_id,runs.id) ORDER BY frames.sequence LIMIT 4097)f)
     ELSE '[]'::jsonb END AS _frames,
    CASE WHEN $4::boolean AND evidence_expired_at IS NULL AND(finished_at IS NULL OR finished_at>now()-INTERVAL '7 days') THEN
     (SELECT count(*)::integer FROM evlab.frames WHERE(workspace_id,environment_id,run_id)=(runs.workspace_id,runs.environment_id,runs.id)) ELSE 0 END AS _retained_frames
    FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND ${legacyRunSql('runs')}`, args)).rows[0];
  if (!run) throw new ControlError(404, 'NOT_FOUND', 'Run not found.');
  const fixtureOperations=run._authorization_operations;delete run._authorization_operations;if(run.snapshot.testIdentityFixture)run.fixtureOperations=run.evidenceState==='Expired'?[]:fixtureOperations;
  const classification=run._assertions,rawFrames=run._frames,retainedFrames=run._retained_frames,wire=run._wire;delete run._assertions;delete run._frames;delete run._retained_frames;delete run._wire;
  Object.assign(run,resultProjection(run.snapshot,run.state,run.reason || run.terminationReason,run.checks,classification,run.executionPhase));
  const redactionScope=JSON.stringify([scope.workspaceId,scope.environmentId,id]);
  run.snapshot=readEvidence(run.snapshot,redactionScope);run.unrecordedChecks=readEvidence(run.unrecordedChecks,redactionScope);
  run.checks=run.checks.map((check:any)=>({...check,title:readEvidence(check.title,redactionScope),expected:readEvidence(check.expected,redactionScope),actual:readEvidence(check.actual,redactionScope)}));
  run.wireEvidence=wire;run.assertionEvidence=assertionEvidence(run.snapshot,run.state,classification);
  run.captureGaps=run.captureDiagnostics.filter((d:any)=>d.severity==='Blocking');
  if (run.evidenceState === 'Expired') run.checks = run.checks.map((check: any) =>
    ({ ...check, expected: null, actual: null, frameSequence: null }));
  if (run.gate === 'Passed' && (!run.checks.length || run.checks.some((check: any) => !check.passed || !check.frameSequence))) {
    run.gate = 'Blocked';
  }
  run.catalogEvidence=await caseEvidence(client,scope,run);
  if(run.catalogEvidence && run.catalogEvidence.status!=='Qualified' && run.gate==='Passed')run.gate='Blocked';
  run.verification=verifyResult(run);
  if(includeEvidence){
    run.evidenceFrames=rawFrames.slice(0,EVIDENCE_FRAME_BOUND).map((row:any)=>displayCapture(row,redactionScope));
    run.evidenceManifest=evidenceManifest(scope,run,run.evidenceFrames,'Inspection',null,retainedFrames,rawFrames.length>EVIDENCE_FRAME_BOUND);
    run.verification=run.evidenceManifest.verification;
    if(run.gate==='Passed' && run.verification.gate!=='Passed')run.gate='Blocked';
  }
  return run;
}

export async function cancelRun(client: Client, scope: Scope, id: string, requestId: string): Promise<any> {
  return write(client, scope, async current => {
    const args = [scope.workspaceId, scope.environmentId, id];
    const run = (await client.query(`SELECT created_by,state,cancel_requested FROM evlab.runs
      WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND ${legacyRunSql('runs')} FOR UPDATE`, args)).rows[0];
    if (!run) throw new ControlError(404, 'NOT_FOUND', 'Run not found.');
    if (current.role !== 'Administrator' && run.created_by !== current.principal) {
      throw new ControlError(403, 'ACCESS_DENIED', 'Only the owner or an administrator may cancel this run.');
    }
    if (['Queued', 'Running'].includes(run.state) && !run.cancel_requested) {
      await client.query(`UPDATE evlab.runs SET cancel_requested=true,
        state=CASE WHEN state='Queued' THEN 'Cancelled' ELSE state END,
        cleanup=CASE WHEN state='Queued' THEN 'Complete' ELSE cleanup END,
        gate=CASE WHEN state='Queued' THEN 'Blocked' ELSE gate END,
        reason=CASE WHEN state='Queued' THEN 'RUN_CANCELLED' ELSE reason END,
        termination_state=coalesce(termination_state,'Cancelled'),termination_reason=coalesce(termination_reason,'RUN_CANCELLED'),
        termination_recorded_at=coalesce(termination_recorded_at,clock_timestamp()),
        execution_phase=CASE WHEN state='Queued' THEN 'Finished' ELSE execution_phase END,
        finished_at=CASE WHEN state='Queued' THEN now() ELSE finished_at END
        WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`, args);
      await audit(client, scope, 'run.cancel.requested', id, requestId);
    }
    return getRun(client, scope, id);
  });
}

export async function ensureDispatch(client: Client, workspaceId: string, environmentId: string,
                                     id: string, fence: string, principal: Identity): Promise<void> {
  const result = await client.query(`SELECT r.cancel_requested,r.execution_phase,r.termination_state,r.snapshot->>'terminationPolicy' AS termination_policy,m.role,m.active,m.revision,r.snapshot->'membershipRevision' AS admitted_revision,r.snapshot->>'authority' AS authority,r.snapshot->>'meteringRevision' AS metering_revision,(r.started_at IS NOT NULL AND r.started_at+INTERVAL '5 minutes'>clock_timestamp()) AS execution_current FROM evlab.runs r
    JOIN evlab.members m ON m.workspace_id=r.workspace_id AND m.identity=$5
    JOIN evlab.run_reservations q ON (q.workspace_id,q.environment_id,q.run_id)=(r.workspace_id,r.environment_id,r.id)
      AND q.fence=r.fence AND q.state='Executing' AND (q.online_reserved_at IS NULL OR q.online_released_at IS NULL)
    JOIN evlab.environments e ON e.workspace_id=r.workspace_id AND e.id=r.environment_id
    JOIN evlab.projects p ON p.workspace_id=e.workspace_id AND p.id=e.project_id
    WHERE e.archived_at IS NULL AND p.archived_at IS NULL AND r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND r.fence=$4
      AND r.state='Running' AND r.lease_until>now()`, [workspaceId, environmentId, id, fence, principal]);
  const row = result.rows[0];
  if(row?.cancel_requested)throw new ControlError(409,'RUN_CANCELLED','Run cancellation requested.');
  if(row?.execution_phase==='Cleanup' || row?.termination_state)throw new ControlError(409,'EXECUTION_FINISHED','Normal execution has ended.');
  if (!row || !row.active || row.admitted_revision !== row.revision || !mayWrite(row.role)) throw new ControlError(403, 'DISPATCH_REVOKED', 'Run authority is no longer valid.');
  if(row.termination_policy!==TERMINATION_POLICY)throw new ControlError(403,'TERMINATION_POLICY_MISSING','This queued run has no current termination policy seal. Review and submit fresh work.');
  if(!row.execution_current)throw new ControlError(409,'RUN_TIMEOUT','The admitted run execution deadline has expired.');
  await checkAuthority(row.authority || '', principal, row.role === 'Administrator',{workspaceId,environmentId});
  await checkRunTarget(client,workspaceId,environmentId,id);
  await checkRunModel(client,workspaceId,environmentId,id);
  await checkRunReference(client,workspaceId,environmentId,id);
  if(row.metering_revision!==ENERGY_REVISION)throw new ControlError(403,'METERING_POLICY_MISSING','This queued run has no current metering policy seal. Review and submit fresh work.');
  await checkRunSuite(client,workspaceId,environmentId,id);
  await checkRunAuthorization(client,workspaceId,environmentId,id);
  if((await client.query("SELECT snapshot ? 'testIdentityFixture' AS selected FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3",[workspaceId,environmentId,id])).rows[0]?.selected)await checkAuthority(row.authority || '',principal,row.role==='Administrator',{workspaceId,environmentId});
  if (row.cancel_requested) throw new ControlError(409, 'RUN_CANCELLED', 'Run cancellation requested.');
}

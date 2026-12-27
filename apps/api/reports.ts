import {EVIDENCE_FRAME_BOUND} from '../../packages/contracts/artifacts';
import {operationFor} from '../../packages/contracts/catalog';
import {responseContract} from './control_contracts';
import {evidenceManifest} from './artifact_manifest';
import {REDACTION_REVISION} from './evidence';
import {displayCapture} from './evidence_read';
import type { Client } from 'pg';
import { ControlError } from '../../packages/contracts/local';
import {verifyScope,type Scope} from './store';
import { getRun } from './run_store';

export async function mayExport(client: Client, scope: Scope): Promise<boolean> {
  return (await client.query(`SELECT 1 FROM evlab.export_grants
    WHERE workspace_id=$1 AND environment_id=$2 AND identity=$3 AND active=true FOR SHARE`,
    [scope.workspaceId, scope.environmentId, scope.principal])).rows.length>0;
}

export async function report(client: Client, scope: Scope, id: string, requestId: string): Promise<any> {
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
  try{
  // Match mutation lock order: workspace, current membership, export grant.
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[scope.workspaceId]);
  scope=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  if (!await mayExport(client, scope)) throw new ControlError(403, 'ACCESS_DENIED', 'An explicit evidence export entitlement is required.');
  const run = await getRun(client, scope, id);
  if (run.evidenceState === 'Expired') throw new ControlError(410, 'EVIDENCE_EXPIRED', 'This run evidence has expired under the seven-day retention policy.');
  const retainedFrames=(await client.query(`SELECT count(*)::integer AS count FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3`,[scope.workspaceId,scope.environmentId,id])).rows[0].count;
  const rows = (await client.query(`SELECT sequence::text AS sequence,epoch,direction,action,wire,schema_valid AS "schemaValid",redaction_revision AS "redactionRevision",authored_step AS "authoredStep",capture_ordinal::text AS "captureOrdinal",validation_reference AS "validationReference",schema_fault_code AS "schemaFaultCode",
    captured_at AS "capturedAt" FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3
    ORDER BY frames.sequence LIMIT 4097`, [scope.workspaceId, scope.environmentId, id])).rows;
  const frames=rows.slice(0,EVIDENCE_FRAME_BOUND),truncated=rows.length>EVIDENCE_FRAME_BOUND;
  const expired=(await client.query(`SELECT evidence_expired_at IS NOT NULL OR finished_at<=clock_timestamp()-INTERVAL '7 days' AS expired
    FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,[scope.workspaceId,scope.environmentId,id])).rows[0]?.expired;
  if(expired)throw new ControlError(410,'EVIDENCE_EXPIRED','This run evidence expired while the report was being prepared.');
  const displayed=frames.map(row=>displayCapture(row,JSON.stringify([scope.workspaceId,scope.environmentId,id])));
  const manifest=evidenceManifest(scope,run,displayed,'Export',requestId,retainedFrames,truncated),complete=manifest.evidenceComplete,verification=manifest.verification;
  const prepared={schemaVersion:1,manifest,verification,evaluatedAt:run.evaluatedAt,run,frames:displayed,redacted:true,redactionPolicy:{revision:REDACTION_REVISION,aliasScope:'run',schemaVerdictSource:'original-wire',opaqueErrorsOmitted:true},evidenceComplete:complete,gate:verification.gate};
  const operation=operationFor('GET','runs/'+id+'/report');if(!operation)throw new Error('Report operation contract is unavailable.');
  responseContract(operation,200,JSON.parse(JSON.stringify(prepared)));
  await client.query(`INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
    VALUES ($1,$2,$3,'report.exported',$4,$5)`,[scope.workspaceId,scope.environmentId,scope.principal,id,requestId]);
  await client.query('COMMIT');return prepared;
  }catch(error){await client.query('ROLLBACK');throw error;}
}

function xml(value: unknown): string {
  return String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export function junit(result: any): string {
  const run = result.run;
  const inconclusive=run.checks.filter((c:any)=>c.resultStatus==='Inconclusive').length;
  const missing=run.unrecordedChecks || [];
  const failures=run.checks.filter((c:any)=>c.resultStatus==='Failed' || c.resultStatus!=='Inconclusive' && !c.passed).length;
  const errors=(result.gate==='Passed'?0:1)+inconclusive;
  const cases=run.checks.map((check:any)=>`<testcase classname="local.ocpp16" name="${xml(check.title+(check.checkId?' ['+check.checkId+']':''))}">${check.resultStatus==='Inconclusive'?`<error message="Assertion evidence unavailable">${xml(check.resultReason)}; evidence frame ${xml(check.frameSequence)}</error>`:check.passed?'':`<failure message="Expected ${xml(JSON.stringify(check.expected))}; observed ${xml(JSON.stringify(check.actual))}">Evidence frame ${xml(check.frameSequence)}</failure>`}</testcase>`).join('')+
   missing.map((p:any)=>`<testcase classname="local.ocpp16.planned" name="${xml(p.title+' ['+p.checkId+']')}"><skipped message="${xml(p.resultStatus)}">${xml(p.reason)}; planned entry only, no recorded comparison</skipped></testcase>`).join('');
  const manifestProperties=result.manifest?Object.entries({manifestRevision:result.manifest.revision,preparationId:result.manifest.preparationId,workspaceId:result.manifest.scope.workspaceId,environmentId:result.manifest.scope.environmentId,evidenceSource:'Virtual station / internal reference / owned loopback',frameCount:result.manifest.inventory.returnedFrames,retainedFrameCount:result.manifest.inventory.retainedFrames,recordedCheckCount:result.manifest.inventory.recordedChecks,evidenceComplete:result.evidenceComplete,gate:result.gate,engineRevision:result.manifest.versions.engine,policyRevision:result.manifest.versions.policy,modelRevision:result.manifest.versions.model,targetRevision:result.manifest.versions.target,suiteRevision:result.manifest.versions.suite}).map(([name,value])=>`<property name="${xml(name)}" value="${xml(value ?? 'Unavailable')}"/>`).join(''):'';
  const caseProperties=run.catalogEvidence?Object.entries({catalogRevision:run.catalogEvidence.selection?.catalogRevision,caseId:run.catalogEvidence.selection?.caseId,caseDefinitionSha256:run.catalogEvidence.selection?.definitionSha256,caseEvidenceState:run.catalogEvidence.status,requiredManualCount:run.catalogEvidence.requiredManualCount,confirmedManualCount:run.catalogEvidence.confirmedManualCount,reviewRevision:run.catalogEvidence.current?.[0]?.revision}).map(([name,value])=>`<property name="${xml(name)}" value="${xml(value ?? 'Unavailable')}"/>`).join(''):'';
  const gateCase = `<testcase classname="local.release" name="Required execution, cleanup and evidence gate">${result.gate!=='Passed' ?
    `<error message="Gate blocked">Execution=${xml(run.state)}; cleanup=${xml(run.cleanup)}; evidenceComplete=${xml(result.evidenceComplete)}; reason=${xml(run.reason || 'Required checks did not pass')}; captureGaps=${xml((run.captureGaps || []).map((g:any)=>g.code).join(','))}</error>` : ''}</testcase>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites><testsuite name="${xml(run.snapshot.suite.name)}" tests="${run.checks.length + missing.length + 1}" failures="${failures}" errors="${errors}" skipped="${missing.length}"><properties><property name="runId" value="${xml(run.id)}"/><property name="baseline" value="${xml(run.snapshot.baseline)}"/><property name="redactionPolicy" value="${REDACTION_REVISION}"/><property name="verificationPolicy" value="${xml(result.verification?.policyRevision || 'Unavailable')}"/><property name="evaluatedAt" value="${xml(result.evaluatedAt || 'Unavailable')}"/>${manifestProperties}${caseProperties}</properties>${cases}${gateCase}</testsuite></testsuites>\n`;
}

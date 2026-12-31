import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Validator, type Schema} from 'jsonschema';
import {Client} from '../../../packages/clients/typescript/src/index';
import {OPERATIONS} from '../../../packages/clients/typescript/src/operations';
import {inspectRunEvidence} from '../../../packages/clients/examples/run_inspection';
import {EVIDENCE_MANIFEST_REVISION, EVIDENCE_FRAME_BOUND} from '../../../packages/contracts/artifacts';
const scope = {workspaceId: 'owned', environmentId: 'local'}, runId = 'original-run', path = '/w/owned/e/local/runs/original-run';
const config = {baseUrl: 'http://127.0.0.1:1', ...scope, token: 'controlled-not-account-authority'};
const now = '2026-12-28T00:00:00.000Z';
const validation = {revision: 'controlled-validation@1', baseline: 'Controlled DTO fixture, not a protocol qualification', kind: 'payload-schema', schemaId: 'controlled', schemaPath: 'controlled', schemaSha256: 'a'.repeat(64)};
const frame = (i: number): any => ({sequence: String(9007199254740993n + BigInt(i)), epoch: 'original-epoch', direction: i % 2 ? 'in' : 'out', action: 'Heartbeat', wire: i % 2 ? [3, 'safe-alias', {currentTime: now}] : [2, 'safe-alias', 'Heartbeat', {}], schemaValid: true, capturedAt: now, redactionRevision: 'controlled-redaction@1', displayRedactionRevision: 'controlled-redaction@1', schemaVerdictSource: 'original-wire', messageId: 'safe-alias', authoredStep: null, captureOrdinal: String(i + 1), validationReference: validation, schemaFaultCode: null, provenanceState: 'Observed'});
function view(): any {
  const verification = {policyRevision: 'local-result-verification@1', terminal: true, gate: 'Passed', blockers: []};
  const run: any = {id: runId, stationId: 'original-station', suiteRevisionId: 'original-suite@1', createdBy: 'controlled', state: 'Passed', cleanup: 'Complete', recordedGate: 'Passed', gate: 'Passed', captureIntegrity: 'Complete', expectedFrameCount: 2, expectedCheckCount: 1, evidenceState: 'Available', cancelRequested: false, createdAt: now, startedAt: now, finishedAt: now, reason: null, terminationReason: null, cleanupReason: null, recoveryReason: null, evaluatedAt: now,
    snapshot: {baseline: 'controlled-local-baseline', engineRevision: 'controlled-engine@1', seed: 26, policyRevision: 'controlled-policy@1', transportRevision: 'controlled-transport@1', station: {model_revision_id: 'original-model@1', target_revision_id: 'original-target@1'}, suite: {revision_id: 'original-suite@1'}},
    checks: [{ordinal: 1, title: 'Original recorded comparison', passed: true, expected: 'controlled', actual: 'controlled', frameSequence: frame(1).sequence, checkId: 'step-1', stepIndex: 1, required: true, resultStatus: 'Passed', resultReason: null}],
    unrecordedChecks: [], captureDiagnostics: [], captureGaps: [], assertionCoverage: {policyRevision: 'local-assertion-policy@1', status: 'Complete', selected: true, requiredCount: 1, recordedCount: 1, missingRequired: 0, nonPassing: 0, unexpected: 0, inconclusive: 0, unproven: 0, complete: true},
    wireEvidence: {status: 'Complete', frameCount: 2, checkCount: 1, originalProvenance: true}, assertionEvidence: {status: 'Complete', complete: true, requiredCount: 1, recordedCount: 1, nonPassing: 0, inconclusive: 0}, verification, evidenceFrames: [frame(0), frame(1)]};
  run.evidenceManifest = {revision: EVIDENCE_MANIFEST_REVISION, kind: 'Inspection', preparationId: null, scope: {...scope}, runId, evaluatedAt: now,
    source: {station: 'Virtual', target: 'InternalReference', transport: 'OwnedLoopback', capture: 'QualifiedOriginalInventory'},
    versions: {baseline: run.snapshot.baseline, engine: run.snapshot.engineRevision, policy: run.snapshot.policyRevision, model: 'original-model@1', target: 'original-target@1', suite: run.suiteRevisionId, transport: run.snapshot.transportRevision},
    redaction: {revision: 'controlled-redaction@1', aliasScope: 'run', schemaVerdictSource: 'original-wire', opaqueErrorsOmitted: true},
    execution: {state: 'Passed', recordedGate: 'Passed', terminationReason: null, cleanup: 'Complete', cleanupReason: null, recoveryReason: null, terminal: true},
    inventory: {expectedFrames: 2, expectedChecks: 1, retainedFrames: 2, returnedFrames: 2, recordedChecks: 1, unrecordedChecks: 0, qualificationIntegrity: 'Complete', wireIntegrity: 'Complete', comparisonEvidence: 'Complete', assertionCoverage: 'Complete', evidenceState: 'Available', truncated: false},
    evidenceComplete: true, gate: 'Passed', verification: structuredClone(verification), links: {run: path, frames: path + '#captured-evidence'}, preparationMeaning: 'Authorized private inspection, never an export entitlement or public share'};
  return run;
}
function block(value: any, incomplete = true): any {
  value.gate = 'Blocked'; value.verification = {policyRevision: 'local-result-verification@1', terminal: !['Queued', 'Running'].includes(value.state), gate: 'Blocked', blockers: incomplete ? ['REPORT_EVIDENCE_INCOMPLETE'] : ['CURRENT_GATE_NOT_PASSED']};
  value.evidenceManifest.gate = 'Blocked'; value.evidenceManifest.evidenceComplete = !incomplete; value.evidenceManifest.verification = structuredClone(value.verification); return value;
}
function partial(): any {const value = block(view()); value.evidenceFrames.pop(); value.wireEvidence.status = 'Incomplete'; value.captureIntegrity = 'Incomplete'; Object.assign(value.evidenceManifest.inventory, {retainedFrames: 1, returnedFrames: 1, wireIntegrity: 'Incomplete', qualificationIntegrity: 'Incomplete'}); value.evidenceManifest.source.capture = 'UnavailableOrIncomplete'; return value;}
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const op = OPERATIONS.find(op => op.id === 'runs.get')!;
const contract = (v: unknown) => assert.equal(new Validator().validate(v, op.response as unknown as Schema).valid, true, 'ACTUAL_RELEASED_RUN_DETAIL_SCHEMA_REQUIRED');
[view(), partial()].forEach(contract);
const vectors = process.env.EVLAB_MANIFEST_VECTORS_OUT;
assert(vectors?.startsWith(process.cwd() + '/.local/qualification/'));
fs.writeFileSync(vectors!, JSON.stringify({scope, runId, path, normal: view(), partial: partial()}) + '\n');

test('one exact scoped runs.get includeEvidence=true read returns original manifest, not a report preparation', async () => {
  assert.equal(op.method, 'GET'); assert.equal(op.capability, 'read'); assert(op.query.includes('includeEvidence')); let calls = 0;
  await transport(async (url, init) => {calls++; const u = new URL(String(url)); assert.equal(u.pathname, '/v1/workspaces/owned/environments/local/runs/' + runId); assert.deepEqual([...u.searchParams], [['includeEvidence', 'true']]); assert.equal(init?.method, 'GET'); assert.equal(init?.body, undefined); return json(view());}, async () => {const result = await inspectRunEvidence(new Client(config), scope, runId); assert.deepEqual(result, view()); assert.equal(result.evidenceManifest.kind, 'Inspection'); assert.equal(result.evidenceManifest.preparationId, null);}); assert.equal(calls, 1);
});
test('complete recorded mismatch remains Failed/Blocked even with complete original captured inventory', async () => {
  const failed = block(view(), false); failed.state = 'Failed'; failed.recordedGate = 'Blocked'; failed.captureIntegrity = 'Incomplete'; failed.checks[0].passed = false; failed.checks[0].actual = 'different-controlled'; failed.checks[0].resultStatus = 'Failed'; failed.assertionCoverage.complete = false; failed.assertionCoverage.status = 'Incomplete'; failed.assertionCoverage.nonPassing = 1; failed.assertionEvidence.nonPassing = 1;
  Object.assign(failed.evidenceManifest.execution, {state: 'Failed', recordedGate: 'Blocked'}); Object.assign(failed.evidenceManifest.inventory, {qualificationIntegrity: 'Incomplete', assertionCoverage: 'Incomplete'}); contract(failed);
  await transport(async () => json(failed), async () => {const value = await inspectRunEvidence(new Client(config), scope, runId); assert.equal(value.evidenceManifest.evidenceComplete, true); assert.equal(value.evidenceManifest.inventory.wireIntegrity, 'Complete'); assert.equal(value.evidenceManifest.gate, 'Blocked'); assert.equal(value.checks[0].passed, false);});
});
test('recorded Passed execution/gate and retained counts do not promote missing original frames to complete', async () => {
  await transport(async () => json(partial()), async () => {const value = await inspectRunEvidence(new Client(config), scope, runId); assert.equal(value.state, 'Passed'); assert.equal(value.recordedGate, 'Passed'); assert.equal(value.gate, 'Blocked'); assert.equal(value.evidenceManifest.evidenceComplete, false); assert.equal(value.evidenceManifest.inventory.retainedFrames, 1); assert.equal(value.checks[0].frameSequence, frame(1).sequence); assert.equal(value.evidenceFrames.some(f => f.sequence === value.checks[0].frameSequence), false);});
});
test('qualified original capture may coexist with unavailable comparisons and unrecorded planned work', async () => {
  const v = block(view()); v.checks = []; v.unrecordedChecks = [{checkId: 'step-1', stepIndex: 1, title: 'Original planned comparison', required: true, resultStatus: 'NotRun', reason: 'No recorded comparison', source: 'Planned projection; no recorded comparison', frameSequence: null}]; v.assertionEvidence.complete = false; v.assertionEvidence.status = 'Incomplete'; v.assertionEvidence.recordedCount = 0;
  Object.assign(v.evidenceManifest.inventory, {recordedChecks: 0, unrecordedChecks: 1, comparisonEvidence: 'Incomplete'}); contract(v);
  await transport(async () => json(v), async () => {const value = await inspectRunEvidence(new Client(config), scope, runId); assert.equal(value.evidenceManifest.source.capture, 'QualifiedOriginalInventory'); assert.equal(value.evidenceManifest.evidenceComplete, false); assert.equal(value.evidenceManifest.inventory.unrecordedChecks, 1);});
});
test('nonterminal and unverified-provenance evidence never become complete, while legacy versions stay null', async () => {
  const active = block(view()); active.state = 'Running'; active.gate = 'Pending'; active.evidenceState = 'Pending'; active.verification.terminal = false; Object.assign(active.evidenceManifest.execution, {state: 'Running', terminal: false}); active.evidenceManifest.verification.terminal = false; active.evidenceManifest.inventory.evidenceState = 'Pending'; contract(active);
  const unproven = block(view()); unproven.wireEvidence.originalProvenance = false; unproven.evidenceManifest.source.capture = 'UnavailableOrIncomplete'; unproven.evidenceFrames.forEach((f: any) => {f.captureOrdinal = null; f.validationReference = null; f.provenanceState = 'LegacyUnavailable';}); contract(unproven);
  const legacy = block(view(), false); delete legacy.snapshot.policyRevision; delete legacy.snapshot.transportRevision; delete legacy.snapshot.station; Object.assign(legacy.evidenceManifest.versions, {policy: null, transport: null, model: null, target: null}); contract(legacy);
  for (const v of [active, unproven, legacy]) await transport(async () => json(v), async () => {assert.deepEqual(await inspectRunEvidence(new Client(config), scope, runId), v);});
});
test('4096 returned frames and larger retained inventory preserve truncation and blocked incompleteness', async () => {
  const v = block(view()); v.evidenceFrames = Array.from({length: EVIDENCE_FRAME_BOUND}, (_, i) => frame(i)); Object.assign(v.evidenceManifest.inventory, {retainedFrames: 4097, returnedFrames: 4096, truncated: true}); contract(v);
  await transport(async () => json(v), async () => {const value = await inspectRunEvidence(new Client(config), scope, runId); assert.equal(value.evidenceFrames.length, 4096); assert.equal(value.evidenceManifest.evidenceComplete, false); assert.equal(value.evidenceManifest.inventory.retainedFrames, 4097);});
});
test('manifest identity, scope, source, versions, preparation kind and current links refuse mismatches', async () => {
  for (const mutate of [(v: any) => {v.id = 'foreign';}, (v: any) => {v.evidenceManifest.runId = 'foreign';}, (v: any) => {v.evidenceManifest.scope.workspaceId = 'foreign';}, (v: any) => {v.evidenceManifest.kind = 'Export'; v.evidenceManifest.preparationId = 'not-an-inspection';}, (v: any) => {v.evidenceManifest.source.station = 'Physical';}, (v: any) => {v.evidenceManifest.versions.model = 'different@1';}, (v: any) => {v.evidenceManifest.links.run = 'https://external.invalid/run';}, (v: any) => {v.evidenceManifest.links.frames = '/w/foreign/e/local/runs/original-run#captured-evidence';}]) {const v = view(); mutate(v); await transport(async () => json(v), async () => {await assert.rejects(inspectRunEvidence(new Client(config), scope, runId), {code: 'INVALID_RESPONSE'});});}
});
test('count/completeness, verification and redaction contradictions are refused without filling evidence', async () => {
  for (const mutate of [(v: any) => {v.evidenceManifest.inventory.returnedFrames++;}, (v: any) => {v.evidenceManifest.inventory.recordedChecks++;}, (v: any) => {v.evidenceManifest.verification.gate = 'Blocked';}, (v: any) => {v.evidenceManifest.redaction.schemaVerdictSource = 'redacted-body';}, (v: any) => {v.evidenceFrames.reverse();}, (v: any) => {v.evidenceFrames[0].displayRedactionRevision = 'different';}, (v: any) => {v.snapshot.authority = 'must-not-return';}, (v: any) => {delete v.expectedFrameCount; v.evidenceManifest.inventory.expectedFrames = null;}, (v: any) => {v.evidenceFrames[0].provenanceState = 'LegacyUnavailable';}, (v: any) => {v.captureIntegrity = 'Unverified'; v.evidenceManifest.inventory.qualificationIntegrity = 'Unverified';}]) {const v = view(); mutate(v); await transport(async () => json(v), async () => {await assert.rejects(inspectRunEvidence(new Client(config), scope, runId), {code: 'INVALID_RESPONSE'});});}
  const invented = partial(); invented.evidenceManifest.evidenceComplete = true;
  await transport(async () => json(invented), async () => {await assert.rejects(inspectRunEvidence(new Client(config), scope, runId), {code: 'INVALID_RESPONSE'});});
  const empty = view(); empty.evidenceFrames = []; empty.checks = []; Object.assign(empty.evidenceManifest.inventory, {retainedFrames: 0, returnedFrames: 0, recordedChecks: 0});
  await transport(async () => json(empty), async () => {await assert.rejects(inspectRunEvidence(new Client(config), scope, runId), {code: 'INVALID_RESPONSE'});});
});
test('expired inclusion is a 410 error with no automatic historical summary/report/frames fallback', async () => {
  let calls = 0; await transport(async () => {calls++; return json({error: {code: 'EVIDENCE_EXPIRED', requestId: 'controlled'}}, 410);}, async () => {await assert.rejects(inspectRunEvidence(new Client(config), scope, runId), {code: 'EVIDENCE_EXPIRED', status: 410, requestId: 'controlled'});}); assert.equal(calls, 1);
  const malformed = partial(); malformed.evidenceState = 'Expired'; malformed.evidenceManifest.inventory.evidenceState = 'Expired';
  await transport(async () => json(malformed), async () => {await assert.rejects(inspectRunEvidence(new Client(config), scope, runId), {code: 'INVALID_RESPONSE'});});
});
test('access, source/storage errors and uncertain reads do not synthesize or retry evidence', async () => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'ACCESS_DENIED'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {let calls = 0; await transport(async () => {calls++; return json({error: {code, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(inspectRunEvidence(new Client(config), scope, runId), {code, status, requestId: 'controlled'});}); assert.equal(calls, 1);}
  const failure = Error('Controlled included-evidence interruption'); let calls = 0; await transport(async () => {calls++; throw failure;}, async () => {await assert.rejects(inspectRunEvidence(new Client(config), scope, runId), error => error === failure);}); assert.equal(calls, 1);
});
test('local links and frame identity remain navigation only and do not initiate downloads or effects', async () => {
  let calls = 0; await transport(async () => {calls++; return json(view());}, async () => {const value = await inspectRunEvidence(new Client(config), scope, runId); assert.equal(value.evidenceManifest.links.run, path); assert.equal(value.evidenceManifest.links.frames, path + '#captured-evidence'); assert.equal(value.evidenceManifest.links.run + '#frame-' + value.evidenceFrames[0].sequence, path + '#frame-9007199254740993'); assert.equal(value.evidenceManifest.preparationId, null);}); assert.equal(calls, 1);
});
test('invalid identity/scope and pre-aborted requests never call token/fetch; caller mutation cannot change binding', async () => {
  let calls = 0; const lab = new Client({...config, token: () => {calls++; return config.token;}}), abort = new AbortController(); abort.abort();
  await transport(async () => {calls++; return json({});}, async () => {await assert.rejects(inspectRunEvidence(lab, scope, '../foreign'), {code: 'VALIDATION_FAILED'}); await assert.rejects(inspectRunEvidence(lab, scope, runId, abort.signal), {code: 'ABORTED'});}); assert.equal(calls, 0);
  const selected = {...scope}, delayed = new Client({...config, token: async () => {selected.workspaceId = 'foreign'; return config.token;}});
  await transport(async () => json(view()), async () => {assert.deepEqual((await inspectRunEvidence(delayed, selected, runId)).evidenceManifest.scope, scope);});
});

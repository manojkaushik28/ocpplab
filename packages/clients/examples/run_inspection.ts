import {LabError, type Client, type JsonRecord} from '@ev-lab/client';
export type InspectionScope = {workspaceId: string; environmentId: string};
export type RunInspection = JsonRecord & {evidenceManifest: JsonRecord; evidenceFrames: JsonRecord[]};
type ObjectValue = Record<string, unknown>;
const object = (v: unknown): v is ObjectValue => !!v && typeof v === 'object' && !Array.isArray(v);
const full = (v: string, regex: RegExp) => regex.exec(v)?.[0] === v;
const id = (v: unknown): v is string => typeof v === 'string' && full(v, /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/);
const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 2147483647;
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 4000;
const sequence = (v: unknown): v is string => typeof v === 'string' && full(v, /^[1-9][0-9]{0,18}$/) && BigInt(v) <= 9223372036854775807n;
const time = (v: unknown): v is string => typeof v === 'string' && full(v, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])$/)
  && Number.isFinite(Date.parse(v)) && new Date(v.slice(0, 19) + 'Z').toISOString().slice(0, 19) === v.slice(0, 19);
const known = (v: unknown): string | null => typeof v === 'string' && !!v ? v : null;
const equal = (a: ObjectValue, b: ObjectValue) => Object.keys(a).length === Object.keys(b).length && Object.entries(b).every(([k, v]) => a[k] === v);
function requireValue(condition: unknown, code = 'INVALID_RESPONSE'): asserts condition {
  if (!condition) throw new LabError(code, 'Use the exact original run, scoped Inspection manifest and retained inventory.');
}
function verification(v: unknown, terminal: boolean): asserts v is JsonRecord {
  requireValue(object(v) && Object.keys(v).sort().join(',') === 'blockers,gate,policyRevision,terminal' && v.policyRevision === 'local-result-verification@1'
    && v.terminal === terminal && ['Passed', 'Blocked'].includes(String(v.gate)) && Array.isArray(v.blockers) && v.blockers.length <= 12
    && v.blockers.every(c => typeof c === 'string' && full(c, /^[A-Z][A-Z0-9_]{0,127}$/)) && new Set(v.blockers).size === v.blockers.length && (v.gate !== 'Passed' || v.blockers.length === 0));
}
function inspection(value: unknown, scope: InspectionScope, originalId: string): RunInspection {
  requireValue(object(value) && value.id === originalId && ['Queued', 'Running', 'Passed', 'Failed', 'TimedOut', 'Cancelled', 'InfrastructureError', 'Skipped'].includes(String(value.state))
    && ['Pending', 'Complete', 'Uncertain'].includes(String(value.cleanup)) && ['Pending', 'Passed', 'Blocked'].includes(String(value.recordedGate))
    && ['Pending', 'Passed', 'Blocked'].includes(String(value.gate)) && ['Available', 'Pending'].includes(String(value.evidenceState)) && time(value.evaluatedAt)
    && text(value.captureIntegrity) && object(value.snapshot) && !Object.hasOwn(value.snapshot, 'authority') && Array.isArray(value.checks) && value.checks.length <= 32 && Array.isArray(value.unrecordedChecks));
  const run: JsonRecord = value, m = run.evidenceManifest, frames = run.evidenceFrames;
  requireValue(object(m) && m.revision === 'local-evidence-manifest@1' && m.kind === 'Inspection' && m.preparationId === null
    && object(m.scope) && equal(m.scope, scope) && m.runId === originalId && m.evaluatedAt === run.evaluatedAt && Array.isArray(frames) && frames.length <= 4096 && typeof m.evidenceComplete === 'boolean');
  const terminal = !['Queued', 'Running'].includes(run.state);
  const manifestVerification = m.verification;
  verification(manifestVerification, terminal);
  verification(run.verification, terminal);
  requireValue(m.gate === manifestVerification.gate && run.verification.gate === manifestVerification.gate
    && run.verification.policyRevision === manifestVerification.policyRevision && run.verification.blockers.length === manifestVerification.blockers.length
    && run.verification.blockers.every((code: string, i: number) => code === manifestVerification.blockers[i])
    && (m.gate === 'Passed' ? run.gate === 'Passed' : ['Pending', 'Blocked'].includes(run.gate)));
  const execution = m.execution;
  requireValue(object(execution) && execution.state === run.state && execution.recordedGate === run.recordedGate && execution.cleanup === run.cleanup && execution.terminal === terminal
    && execution.terminationReason === (run.terminationReason || run.reason || null) && execution.cleanupReason === (run.cleanupReason || null) && execution.recoveryReason === (run.recoveryReason || null));
  const inventory = m.inventory, wire = run.wireEvidence, comparison = run.assertionEvidence;
  requireValue(object(inventory) && ['retainedFrames', 'returnedFrames', 'recordedChecks', 'unrecordedChecks'].every(k => count(inventory[k]))
    && inventory.returnedFrames === frames.length && frames.length === Math.min(4096, inventory.retainedFrames as number)
    && typeof inventory.truncated === 'boolean' && inventory.truncated === ((inventory.retainedFrames as number) > 4096)
    && inventory.recordedChecks === run.checks.length && inventory.unrecordedChecks === run.unrecordedChecks.length
    && inventory.qualificationIntegrity === run.captureIntegrity && inventory.wireIntegrity === (object(wire) ? wire.status : 'Unavailable')
    && inventory.comparisonEvidence === (object(comparison) ? comparison.status : 'Unavailable') && inventory.assertionCoverage === (run.assertionCoverage?.status || 'Unavailable') && inventory.evidenceState === run.evidenceState);
  for (const [key, field] of [['expectedFrames', 'expectedFrameCount'], ['expectedChecks', 'expectedCheckCount']])
    requireValue(Object.hasOwn(run, field) && (run[field] === null || count(run[field])) && (inventory[key] === null || count(inventory[key])) && inventory[key] === run[field]);
  const qualified = object(wire) && wire.status === 'Complete' && wire.originalProvenance === true;
  requireValue(object(m.source) && equal(m.source, {station: 'Virtual', target: 'InternalReference', transport: 'OwnedLoopback', capture: qualified ? 'QualifiedOriginalInventory' : 'UnavailableOrIncomplete'}));
  const redaction = m.redaction;
  requireValue(object(redaction) && text(redaction.revision) && redaction.aliasScope === 'run' && redaction.schemaVerdictSource === 'original-wire' && redaction.opaqueErrorsOmitted === true);
  const s = run.snapshot;
  const versions = {baseline: known(s.baseline), engine: known(s.engineRevision), policy: known(s.policyRevision), model: known(s.model?.revisionId || s.station?.model_revision_id),
    target: known(s.target?.revisionId || s.station?.target_revision_id), suite: known(s.suite?.revision_id || run.suiteRevisionId), transport: known(s.transportRevision)};
  requireValue(object(m.versions) && equal(m.versions, versions));
  const seen = new Set<string>(); let previous: bigint | null = null;
  for (const f of frames) {
    requireValue(object(f) && sequence(f.sequence) && (previous === null || BigInt(f.sequence) > previous) && text(f.epoch) && ['in', 'out'].includes(String(f.direction)) && text(f.action)
      && Array.isArray(f.wire) && typeof f.schemaValid === 'boolean' && time(f.capturedAt) && f.schemaVerdictSource === 'original-wire' && f.displayRedactionRevision === redaction.revision
      && text(f.redactionRevision) && ['Observed', 'LegacyUnavailable'].includes(String(f.provenanceState)));
    if (f.provenanceState === 'Observed') requireValue(sequence(f.captureOrdinal) && object(f.validationReference));
    else requireValue(f.captureOrdinal === null || f.validationReference === null);
    requireValue(!qualified || f.provenanceState === 'Observed');
    seen.add(f.sequence); previous = BigInt(f.sequence);
  }
  for (const c of run.checks) requireValue(object(c) && typeof c.passed === 'boolean' && (c.frameSequence === null || sequence(c.frameSequence)));
  if (m.evidenceComplete) requireValue(terminal && run.cleanup === 'Complete' && qualified && !inventory.truncated && frames.length > 0 && run.checks.length > 0
    && inventory.retainedFrames === frames.length && object(comparison) && (comparison.status === 'Legacy' || comparison.complete === true) && run.checks.every((c: JsonRecord) => seen.has(c.frameSequence)));
  else requireValue(m.gate === 'Blocked' && manifestVerification.blockers.includes('REPORT_EVIDENCE_INCOMPLETE'));
  if (m.gate === 'Passed') requireValue(m.evidenceComplete && run.state === 'Passed' && run.evidenceState === 'Available' && run.captureIntegrity === 'Complete' && run.checks.every((c: JsonRecord) => c.passed));
  const path = '/w/' + encodeURIComponent(scope.workspaceId) + '/e/' + encodeURIComponent(scope.environmentId) + '/runs/' + encodeURIComponent(originalId);
  requireValue(object(m.links) && equal(m.links, {run: path, frames: path + '#captured-evidence'}));
  return run as RunInspection; // Never promotes a gate from count, provenance or completeness.
}
export async function inspectRunEvidence(lab: Client, scope: InspectionScope, originalRunId: string, signal?: AbortSignal): Promise<RunInspection> {
  requireValue(object(scope) && Object.keys(scope).sort().join(',') === 'environmentId,workspaceId'
    && Object.values(scope).every(v => typeof v === 'string' && full(v, /^[A-Za-z0-9_.-]{1,64}$/)) && id(originalRunId), 'VALIDATION_FAILED');
  const selected = {...scope};
  return inspection(await lab.call('runs.get', {id: originalRunId, query: {includeEvidence: true}, signal}), selected, originalRunId);
}

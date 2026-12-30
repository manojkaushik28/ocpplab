# Inspect a run and its retained evidence manifest with the SDKs

Use the executable [Python](../../packages/clients/examples/run_inspection.py) and
[TypeScript](../../packages/clients/examples/run_inspection.ts) modules beside your
caller with their SDK available. Importing them performs no credential lookup,
request, export or activation. This workflow uses only **`runs.get`**, with its
existing **read** capability and `includeEvidence=true` query. Use an existing
explicitly scoped approved client; these examples introduce no grants.

```python
from run_inspection import inspect_run_evidence

run = inspect_run_evidence(lab, scope, original_run_id)
manifest = run['evidenceManifest']
recording_complete = manifest['evidenceComplete']
qualified_gate = manifest['gate']
```

```typescript
import {inspectRunEvidence} from './run_inspection.js';

const run = await inspectRunEvidence(lab, scope, originalRunId, signal);
const manifest = run.evidenceManifest;
const recordingComplete = manifest.evidenceComplete;
const qualifiedGate = manifest.gate;
```

`lab` is your existing client; `scope` is
`{'workspaceId': workspace_id, 'environmentId': environment_id}` in Python or
`{workspaceId, environmentId}` in TypeScript from the same configuration. The run
ID is the exact original selection, not a guessed latest run. TypeScript accepts
the existing optional AbortSignal. Each function issues **one scoped GET**, with
no body or idempotency key. It never calls `runs.frames` or `runs.report` and does
not save a file, format JUnit, share evidence or contact an external recipient.

Use the current server's advertised evidence-inclusion capability. An older
response without a coherent included manifest is rejected rather than assembled
from separate reads. Ordinary detail without inclusion remains a separate existing
operation variant; the examples do not silently fall back to it.

## Bind one private Inspection, not an Export preparation

The manifest must identify `local-evidence-manifest@1`, kind **Inspection**,
`preparationId=null`, exact workspace/environment and original run, and the same
evaluation time as the returned run. Kind Export or a preparation ID is not a
substitute. This inspection creates no export entitlement, export audit receipt,
public share or download proof. Report export remains a separate operation and
current entitlement, outside this workflow.

Virtual station, InternalReference and OwnedLoopback are source labels for the
existing local workflow, not physical qualification or a new protocol/profile.
Baseline, engine, policy, model, target, suite and transport revisions are bound to
the returned original snapshot's declared values. Missing legacy version values
stay null, not a generic/latest revision. These are consistency checks over an
authorized projection, not independent verification of the private source or a
reconstruction of its original normative schemas.

The redaction metadata remains run-scoped with original-wire verdicts and opaque
errors omitted. Included frame identities are ascending decimal strings, including
values beyond safe JavaScript integer precision. The helper checks bounded inventory,
original provenance markers and redaction/version consistency; it neither validates
the displayed wire body as the original payload nor reverses redaction. Keep all
included evidence, private aliases, snapshots and checks out of logs or model prompts.

## Recording completeness is separate from result qualification

Preserve original execution `state`, `recordedGate`, first termination cause,
cleanup/recovery facts, current run gate and current manifest verification. A run
whose recorded state/gate were Passed can now be Blocked after original frames or
comparisons become unavailable. It must not become a fresh passing observation
just because a historic label or a retained frame count is present.

Conversely, a fully recorded **failed comparison** can have complete original
capture and `evidenceComplete=true` while execution remains Failed and the qualified
gate stays Blocked. Recording completeness does not mean all comparisons passed,
all policy/manual-review requirements are satisfied or the run is accepted.
`qualificationIntegrity`, `wireIntegrity`, `comparisonEvidence` and
`assertionCoverage` are separate axes. QualifiedOriginalInventory alone cannot
supply missing comparisons, prove effects or create a passing gate.

Inventory distinguishes expected sealed counts (possibly null for legacy data),
actual retained/returned frames, recorded checks and unrecorded planned work.
Planned projection entries are not recorded comparisons. Missing frame references
remain unavailable; no check payload or comparison is reconstructed. Nonterminal,
empty, unproven, missing or truncated included evidence cannot claim complete
recording or a Passed manifest. Blockers are retained, including the source's
`REPORT_EVIDENCE_INCOMPLETE` when recording is incomplete; the examples never
recalculate a more favorable gate.

At most **4,096 frames** are included. A larger actual retained count keeps
`truncated=true` with incomplete/Blocked metadata. Returned length alone is not the
expected original inventory and is not a complete artifact. Existing SDK response
byte limits also apply: a large body may be refused before reaching the frame-count
bound. No budget is raised, no partial body is treated as success and no later page
or report download is requested automatically.

## Expiry and current authority remain explicit failures

The actual included-evidence path rejects expired evidence with HTTP **410
`EVIDENCE_EXPIRED`**. The helper propagates that error and performs no report,
frames or historical-summary fallback. The original summary may remain separately
readable under current authority, but choosing that read is a new explicit caller
action without inclusion. It cannot restore expired bytes or claim an Inspection
success. Missing or inconsistent source observations also fail or remain explicitly
incomplete; an HTTP error never becomes synthetic evidence.

401/403, missing/inaccessible run 404, source/storage errors and transport
interruption retain the SDK's original error and make no hidden retry. Caller-held
older data is historical only. After reviewing access/source recovery, a separate
explicit request uses the original run/scope; it never changes the selection or
reuses a failed preparation as permission. TypeScript forwards AbortSignal and a
pre-aborted call performs no token/fetch request. Python keeps its existing bounded
synchronous request timeout without claiming instantaneous cancellation.

## Use only exact current scoped navigation

The manifest's run and captured-evidence links must be the exact relative console
routes for the selected scope and original run. Foreign scope, external origin or
an unrelated frames route is refused. For an actually included frame, its disclosure
is `manifest.links.run + '#frame-' + frame.sequence`; a check pointing to a missing
frame has no available disclosure in this observation. Do not synthesize it.

These links are navigation, not grants for run/frame/export APIs or continued
retention. No link is followed by the example. An opened console view must still
apply current authority and evidence availability. A received private Inspection
is not proof of browser filesystem save, external delivery or release qualification.

Run `python3 -I -B tests/manifest_sdk_examples_test.py` from the dependency-linked
checkout. It checks actual Python/TypeScript SDK calls and controlled responses
against the released run-detail schema with the installed pinned schema checker,
using the existing manifest revision/frame bound. Cases cover original identity,
provenance/count/completeness axes, failed complete recording, missing comparisons,
legacy unknown versions, truncation, expired inclusion, scoped links and failures
without fallback. No live IAM, repeatable-read/expiry race, server, browser, native
runtime, installed package, protocol execution, export entitlement or report
download is exercised. Earlier [DEV-026 native/browser evidence](../47_report_manifest_and_delivery_contract.md)
retains its separate historical scope and broader pending acceptance.

# Authored device comparisons and complete terminal results

**Description:** Define immutable authored comparison plans, complete retained evidence inventories, and independently evaluated results for local OCPP 2.0.1 device sessions.

**Status: partial isolated implementation.** Authored admission, result evaluation, retained evidence loading and the public journal have source and focused execution evidence. The [queued admission checks](../planning/evidence/dev046-assessed-admission.json) use actual SQL with a controlled operation catalog and opaque authority registry. The current public journal reader is separately qualified under Node and Perry below. The full native control workflow, real IAM, API/client mounting and final combined installation remain open. This device-profile result design does not activate an operation, select another baseline or make cleanup intent sufficient for a Passed result.

## Concrete current gap

**Current inactive journal increment:** the shared selected-payload leaf, closed public journal parser, private-to-public composer and exact-operation read service are now canonical source. The [contract evidence](../planning/evidence/dev046-journal-contract.json) records129 focused journal checks, original/shared/differential71, UTF8extra3 and frame84; the [service evidence](../planning/evidence/dev046-journal-service.json) records33 controlled transaction/access checks and TypeScript. The [current public reader](../planning/evidence/dev046-public-journal-postgresql.json) subsequently passes ten actual Node/PostgreSQL checks over four unchanged fixedV2-authored workflows. The [pinned Perry reader](../planning/evidence/dev046-public-journal-native.json) also passes the same ten actual PostgreSQL reader checks; current actor/control timing and real IAM remain unqualified. The [unmounted viewer](../planning/evidence/dev046-journal-ui.json) passes56 controlled DOM checks and finite synthetic browser checks for keyboard/focus, stale/access clearing, mobile layouts, actual200-percent zoom, dark desktop and reduced-motion media; full accessibility and actual journal HTTP/current-IAM remain open. No new route, catalog revision or UI is mounted. This does not inherit native qualification from the earlier private retained reader.

`packages/contracts/ocpp201_device.ts` accepts a title, description and typed command or Step. Neither DTO seals an expected response, setting value, effect or case result. `SourceSeal` deliberately says `sourceSuiteUse: 'FixtureOnlyNotAuthoredSteps'`. The actual command/core/attempt/effect/Step sources describe observations; they cannot independently supply expected test answers.

`runtime-terminal.ts` seals actual closure, original drain/frontier, cursor transition and shared online release. Its `TerminalRequest.outcome` is requested termination intent. `RuntimeCleanup.requested.outcome === 'Passed'`, a complete close, a successful HTTP request or an RPC Accepted is insufficient for a Passed test. The new evaluator must independently determine the result from a separately authored plan and complete retained originals. Existing exploratory sessions remain useful but return **NotEvaluated / NO_AUTHORED_PLAN**.

## Recommended resource and time boundary

Create one immutable **comparison-plan revision** before admitting an assessed run. Seal literal expectations before the run is queued and before any actor/resource claim. Binding expectations only after an observed action or deriving them from a response, fixture default, current actor snapshot or previously recorded outcome is forbidden.

The plan contains bounded ordered case templates for the existing four controls and eight local Steps. Each case includes its original title/description, exact typed action and independently authored comparisons. A later immutable case binding connects that template to the actual server-admitted Command or ManualStep resource **in the same transaction as its original request/authority row, before claim**. Expected values never come from the admitted resource's eventual result.

A sealed plan cannot be edited, appended, replaced or rebound after assessed admission. New expectations require a new revision and a new run. An existing interactive session cannot acquire assessment status retroactively. Extra/unplanned commands or Steps are retained and make the assessed inventory unqualified; they are never filtered away. This closes the entire run's expected action set while allowing ordinary automatic Boot/Heartbeat/Status traffic through explicit automatic-origin rules.

## Closed typed requests

Proposed original types (not implementation or normative schema content):

```ts
type DevicePlanInput = {
  format: 'local-device201-comparison-plan@1';
  profile: 'local-ocpp201-device-controls@1';
  title: string; description: string;
  cases: readonly PlannedCase[];
};
type PlannedCase = {
  key: string;
  action:
    | {kind:'Command'; request:Device201CommandInput}
    | {kind:'ManualStep'; request:Device201StepInput};
  comparisons: readonly Comparison[];
};
type Comparison = {
  key:string; title:string; description:string;
  at:{kind:'AfterCase'; caseKey:string}|{kind:'Terminal'};
  predicate:DevicePredicate;
};
type AssessedSessionInput = {
  format:'local-device201-assessed-session-input@1';
  session:Device201SessionInput;
  comparisonPlanRevisionId:string;
};
```

Require 1..64 cases, at most32 controls and32 Steps, 1..8 comparisons per case and at most128 comparisons/run. Case/comparison keys are bounded original aliases, unique in their domain. Titles1..100 and descriptions0..500 use the existing closed Unicode/control-character policy. The entire create request remains at most64KiB with the existing bounded JSON depth/node limits; cardinality maxima do not waive that aggregate size. No expressions, scripts, SQL, regular expressions, generic JSONPath, raw wire selectors, external URLs or model-provided executable predicates.

Cases execute in authored order. A comparison may target its own AfterCase, a later authored case checkpoint or Terminal. References to unknown/earlier-inapplicable checkpoints, cycles, unused/duplicate case bindings and resource substitutions are rejected before execution. For example: expect OnIdle Reset's response Scheduled in its own case, then expect its actual reboot after the later named Stop case. This never authorizes a new Stop/reset merely to satisfy a comparison and never extends the existing3s RPC,30s active Step or300s run budgets.

### Initial predicate vocabulary

All expected values are explicit literals from the closed original model vocabulary. Each predicate has a fixed typed selector and evidence rule, not an arbitrary property path.

| Predicate | Independent expected value | Required actual evidence |
|---|---|---|
| ControlResponse | Accepted / Rejected / Scheduled, or a bounded per-item result vector | Original planned command binding, actual Written/Received correlation, selected schema/receipt/build and safe response; preserve item order, scope and omission-versus-explicit Actual. |
| SettingResult | Exact setting/attribute/item ordinal, result status, optional typed returned value | Original Get/Set request item and corresponding response item. Requested value alone cannot prove applied state. Unknown/read-only rejection can match an explicitly authored negative case. |
| ConfiguredSetting | Exact allowed typed configured Actual value | Original LocalModel before/after and ModelApplied observation under the original command; ModelCommit alone is intent. |
| EffectiveSetting | Exact allowed typed effective runtime value | Original runtime before/after, RuntimeApplied and any required observed reboot. RebootRequired/configured value alone cannot match effective runtime. |
| Availability | Exact Station/Evse/Connector target and Operative/Inoperative | Authored scope preserved, actual response and LocalAvailability/AvailabilityApplied or independent unchanged proof. Scheduled is not applied. |
| ResetObserved | Exact successor epoch delta1 and required observed reboot | Original Reset owner/claim, ReplyWritten, ResetStarted intent, actual complete old-epoch close, new owned handshake, RemoteReset Boot Accepted, fresh Status, RuntimeApplied/RebootObserved and immutable disposition. |
| StepLocal | Applied / Unchanged / Rejected | Original Step request/claim, enter checkpoint, actual bounded branch and independently re-evaluated Step outcome sources. Empty caller sources or a stored Applied string are insufficient. |
| Delivery | Acknowledged or declared bounded NotSent/Rejected observation | Real original attempt/frame/correlation receipts. Prepared, a send invocation, timeout, Pending and Unconfirmed cannot be promoted to Acknowledged. |
| Transaction | Exact logical event kind/sequence, bounded whole Wh, active flag or event-count delta at a declared checkpoint | All original cores/creation epochs, producer bindings, attempt intents, original coordinator per delivery and actual selected safe meter/token payloads. Same immutable core may replay on a new wire epoch. |
| Connection | Exact Ready/Disconnected, epoch delta0/1, Boot-present/absent and complete closure where required | Original Boot/Status/private identity/reservation, actual retained handshake/Detached/Attached/drain and Step source; ordinary Reconnect must not invent a Boot. |

Null/unavailable are distinct. Missing evidence produces Unknown/Unconfirmed, never a literal null that happens to equal an expected value. A negative state assertion such as unchanged availability needs actual before/after anchors. Absence/count predicates are evaluated only against a complete sealed inventory, never a truncated list. No physical/external capability is inferred.

## Persistence and original authority seams

Use separate proposed tables, outside the normal migrator until qualification:

1. `device201_comparison_plan_metadata` and private `..._payloads`: scoped immutable revision, header/definition fingerprints, case/comparison counts, original author/audit metadata. Current create grant and actual human assurance or exact machine grant are checked before/after waits. Plan authorship is data provenance, not continuing action authority.
2. `device201_run_plan_bindings`: born atomically with assessed queued admission, source fingerprint, plan revision/fingerprint, original full assessed-request fingerprint and assessment-policy revision. The run snapshot gets a separate immutable `deviceAssessment` sibling. **Do not add hidden fields to exact SourceSeal@1** or infer a plan from its fixture-only source suite.
3. `device201_case_bindings`: one per plan case, exact Command/ManualStep resource ID/request/resource/authority fingerprints and admission ordinal, born with original resource before its claim. Same-body/different-resource or later lookup/backfill cannot substitute it.
4. `device201_comparison_metadata`, private `..._payloads` and bounded `..._sources`: immutable expected/actual/status/reason records for each authored comparison, original plan/case/checkpoint fingerprints and exact verified sources. Bodies and source members are born with metadata, never added after loss.
5. `device201_terminal_inventory_metadata` plus normalized member rows/private manifest: one final source cut per original execution fence. Counts and streaming domain-separated fingerprints cover every selected family, not only passing evidence.
6. `device201_result_metadata` and private result body: one original evaluation-policy revision, plan/source/inventory/cleanup/result fingerprint, case/comparison summaries and derived gate. Common run result references this record atomically; requested outcome is stored separately from the derived gate.

Plan definitions are revision resources. Assessed admission checks current scoped availability and immutable original revision payloads. Materializing a planned action still needs **that actual dispatcher's original current authority** and the exact operation, including GetVariables as write. Do not copy a plan author's old opaque reference/MFA into a worker, use the latest dispatcher as an old Reset owner, or turn a Session-create grant into all four command grants. Unattended execution requires an actual current bounded service credential with exact operations; no bearer is stored in a plan.

`AssessedSessionInput` deliberately has its own discriminator. The current original Session-request loader/authority operation union must be extended explicitly for this request and operation; the unmodified v1 closed loader cannot silently discard the plan ID. Queue binding, full original request, captured Session authority and immutable source/plan hashes must be cross-checked before first execution. This is a named integration dependency, not an implemented capability.

## Complete final source inventory

The trusted loader runs one scoped same-client repeatable-read/fenced finalization transaction after actual owned close/drain settles. It independently loads SQL metadata and original private bodies, validates hashes/chronology/scope/source/fence, and fails on overflow rather than `LIMIT`-truncating into a complete inventory. It cannot accept caller arrays/expected counts as authority.

Inventory families include:

- run source metadata/private seal, original selected model/target/extension/source-suite revision fingerprints, original private seed availability/fingerprint, first execution, runtime cursor, source-fault rows and common run/reservation/cleanup anchors;
- Session/Command/ManualStep original authority metadata/private bodies, full original request bodies, command aliases and Step claims;
- **every** common entry metadata/private payload: frames, control cores/received/written/response/uncertainty, model/runtime/availability/reset intents and observations, transaction cores and all attempts, diagnostics and RuntimeCleanup;
- all nine-action wire metadata/private associations and all immutable producer bindings/origins, including automatic traffic, creation epoch, original producer and distinct Reset/Reconnect delivery coordinator;
- effect reservation/local model/local availability/application/reboot/disposition rows and originals; every drain cap/frontier/body/finish;
- all handshake/connection metadata/bodies, Step checkpoint/outcome metadata/bodies/source members, and the shared evidence-volume ledger;
- original plan definition, admission binding, case bindings and exact authored comparison definitions.

Private seed, raw RPC/token/transaction IDs, opaque authorities and private account fields remain internal. Inventory can bind their original fingerprints/presence through verified private loaders without returning them. Public results expose logical aliases, original action/Step titles, bounded typed expected/actual values and safe source refs/counts only.

Use ordered per-row canonical hashes and streaming aggregate fingerprints; never serialize a whole8192-entry/4096-frame/ref inventory through the64KiB single-body serializer. A per-row/body limit stays64KiB, frame limit64KiB, total profile ledger16MiB. Authored plan/comparison/result tables must join the authoritative whole-profile volume ledger before any assessed admission; independent local estimates are insufficient.

The source cut is **before comparison/result output creation**, avoiding recursive self-hashes. It includes RuntimeCleanup. A database final-seal constraint must reject any later semantic source/control/Step/effect/capture insertion for that run. Harmless final result/audit rows are a separate output family. New source or late underlying callbacks cannot upgrade the cut. A closure failure/unsettled frontier records uncertainty and blocks Passed. Merely seeing runtime phase Terminal is not enough to assume every source producer stopped.

## Independent evaluation and result states

The pure device evaluator consumes only a trusted loaded `DeviceTerminalInput`, the original plan and policy revision. It uses readonly structural readers and re-evaluates original local-action, request/response, item correlation, transaction ordering/retry/offline, setting/effect, connection/epoch and cleanup rules. Stored Step local status, effect disposition, comparison status or prior gate is checked for consistency but never used as its own oracle. Re-evaluation does not open sockets, allocate identities, perform effects, register a new original actor or reconstruct a missing payload.

Each comparison has `Matched | Mismatched | Unconfirmed | NotReached`, with a bounded safe reason, explicit expected value, typed actual observation or Unavailable, and exact original sources. A Completed Authorize/control rejection can be **Matched** when rejection was authored. It does not imply successful authorization or an applied device effect. A known per-item rejection can match while accepted items independently require their own original application proof. Scheduled/late/pending/timeout cannot masquerade as observed application.

Result has independent axes:

```ts
type DeviceResult = {
  authored:'Bound'|'Absent';
  source:'Complete'|'Incomplete'|'Expired'|'Corrupt';
  comparisons:'Matched'|'Mismatched'|'Unconfirmed'|'NotEvaluated';
  cleanup:'Complete'|'Uncertain';
  gate:'Passed'|'Failed'|'Blocked'|'NotEvaluated';
  termination:'Completed'|'Cancelled'|'TimedOut'|'InfrastructureError';
};
```

**Passed** requires a nonempty bound plan; every planned case claimed exactly once; every authored comparison Matched; complete validated every-source inventory; no unplanned/unexplained action; actual complete cleanup/online release; no unresolved intent/application/delivery, active/unended transaction, source fault, late-work uncertainty or terminal lifecycle failure; and consistent original common termination. Cancellation/timeout/infrastructure termination cannot yield Passed even if an intermediate comparison matched.

**Failed** means a definite authored mismatch with complete trustworthy source and safe complete cleanup, including an unexpected Rejected where Accepted was authored. **Blocked** means missing/corrupt/incomplete source, unfinished planned work, unresolved Pending/Unconfirmed/Scheduled effect, active transaction, uncertain cleanup, source fault or inconsistent original records. **NotEvaluated** is the intentional exploratory/absent-plan result. No vacuous all-of-empty success. Expected fault cases may have matching comparisons but remain Blocked if their terminal delivery/effect/cleanup truth is unresolved. Historical source expiry is not a new test failure.

These are private device-assessment labels, not new values for the existing common `runs.gate` constraint. Preserve that shared enum: derived Passed maps to common state Passed/gate Passed; a definite mismatch maps to Failed/Blocked; unresolved proof maps to InfrastructureError/Blocked unless original cancellation/timeout already takes precedence. Intentional exploratory completion is proposed as existing common Skipped/Blocked with `NO_AUTHORED_PLAN`, while device assessment remains NotEvaluated; its finalizer needs an explicit tested Skipped path rather than pretending an operational session passed or failed. Current `RuntimeTerminal.TerminalOutcome` does not accept Skipped, so this is a concrete additive finalization dependency, not something current cleanup already does. No existing five-action state/DTO/enum is broadened by this document.

Keep immutable recorded result facts separate from current availability. A later authorized GET may return metadata200 with recorded gate plus `currentSource:'Expired'`; it must not claim a currently re-evaluated Passed. Source-dependent comparison/journal/report retrieval returns410 on expiry and503 on missing/corrupt required originals, rather than rebuilding from metadata or a cached answer. Exact response DTOs and public source projections need separate review.

The [private retention component](../planning/evidence/dev046-device-retention.json) explicitly covers16 per-run body/RPC/seed/authority stores. Every deletion independently requires exact device scope/context, common Finished terminal state, finite original finish and the actual database seven-day deadline. An early expiry marker alone cannot authorize deletion. A null-fence terminal queued admission may expire without inventing an execution or result. The authorized outer transaction owns workspace/environment/run locks, rollback and uncertain COMMIT; the leaf opens no connection or transaction and retries nothing. Preserve metadata, source memberships, charged volume, cut ledgers and shared plan/extension definitions. No refund, backfill, trigger bypass or reconstruction is permitted. The component is inactive canonical source with 75 controlled cases and seven census checks. The separate actual PostgreSQL checkpoint (13 cases) verifies unexpired denial and 28 executed plus 4 queued private-row deletions with unchanged metadata and volume accounting; some families were empty, and fixture-only eight-day ages are explicit. Native and normal sweeper integration remain open. Normal schema049 does not contain the proposed device stores and must not reference them unconditionally.

## Proposed operations and integration seams

Propose seven **new** exact operations, with no current catalog number/revision assigned here:

- `devicePlans201.create`, `devicePlans201.list`, `devicePlans201.get`;
- `deviceTests201.create` for explicit assessed admission;
- `deviceResults201.get`, `deviceResults201.report` (JSON original safe evidence);
- `deviceResults201.journal` (separate complete bounded allowlisted journal, read capability).

These are proposed names, not catalog entries. Existing catalog95 and frozen credentials/consents stay unchanged. New operation coverage must be deliberate in future SDK/CLI/MCP/schema/discovery grants. Read-only MCP may expose only reviewed reads; no implicit write from a result read. Report requires its own exact current export operation and a separate active scoped evidence-export entitlement for both human and credential access. Lock that entitlement in the same transaction and recheck it with current scope before committing the export audit. Report cannot inherit another profile's report scope. Result get requires its own read operation and does not require an export entitlement.

Suggested ports:

- `ComparisonPlanRepository.create/get/list`: typed immutable resource, current exact gate, scoped revision/audit/idempotency.
- `AssessedAdmission.create`: atomic common run/source/Session authority/plan binding, current gates after waits, no default plan.
- `PlannedActionAdmission.bind`: mandatory original case/request fingerprint check in same resource-birth transaction before command/Step claim; exact original current action owner.
- `DeviceTerminalLoader.load`: trusted every-family loader and overflow discriminator, no private material in public projection.
- `evaluateDeviceTerminal`: pure independent gate/comparisons, no DB/network/clock/global default input.
- `DeviceResultFinalizer.seal`: current fenced worker, actual cleanup and source cut, one immutable comparison/inventory/result/common terminal commit; uncertain COMMIT is not blindly retried/replaced.
- `DeviceResultReads`: scoped current exact read/export grant before and after waits and immediately before commit; historical reads do not demand former command writers still have permission today and never grant a new effect.
- `DeviceJournalRead`: separate exact current read operation, same locked retained-source reevaluation and final tails, then a closed journal document. It does not append journal fields to an existing result or report.

Worker termination first records the original requested cause and bounded actual cleanup. It then derives the gate; caller-provided Passed never writes a qualified result. Expected and actual are rendered separately in console/client examples, with clear Pending/Unconfirmed/Expired/NotEvaluated states and links to actual retained safe sources. The original five-action executor/gate/result DTOs remain separate; four reverse-CALL frames must not be removed to make an old input pass.

## Finite acceptance plan and implementation order

1. Closed plan/request/selector types and original examples; positive nonempty plans, duplicate/cycle/unknown checks, literal/type/size/count boundaries; absent/empty plan never Passed.
2. Immutable plan/admission/case binding SQL plus actual permission/current-tail tests: author versus dispatcher, same-body different revision/resource, replay no-backfill, before-claim birth, old grants/consents fail closed, default95zeroDB.
3. Pure terminal evaluator with independently authored literals and source mutations: all four controls/eight Steps, accepted and authored negative outcomes, item omission/default Actual, configured versus effective/RebootRequired, exact scope, pending OnIdle versus observed reboot, original Reset owner versus later Get, same-core retry/new epoch, first Pending/untouched suffix, no invented Ended.
4. Complete inventory loader: each family missing/foreign/corrupt/duplicate/extra/overflow, actual schema/build/receipt mismatch, raw-ID masking, private seed/body loss, immutability, late row after final cut,1024/4096 refs and streaming hashes without raising64KiB limits.
5. Actual disposable PostgreSQL constraints/atomic rollback/lock waits/retention/whole-volume accounting, actual native Perry loader/evaluator compatibility, real same-process current OIDC/exact grants and fenced worker finalization. Preserve synthetic/controlled labels independently.
6. Actual retained socket workflows plus worker gate: positive whole plan; known rejection Matched; definite mismatch Failed; source loss/uncertain delivery/active transaction/cleanup failure Blocked; cancel/timeout keeps original cause; all planned actions accounted, no unplanned action filtering; restart/uncertain commit cannot improve a result.
7. Versioned HTTP response contracts, SDK/CLI/read-only MCP parity and UI expected/actual/source states, export audits, permission/expiry reads, accessibility and source-expired handling; only then catalog/capability activation.

No extra owner decision is currently required. Routine engineering can proceed after review. Material open dependencies are the current retained Step/service integration, full device source/capture/effect/cleanup qualification, final source-cut/write-freeze semantics, explicit assessed Session authority loader, complete volume/retention inclusion and the future exact catalog/worker/API integration.


## Plan resource service checkpoint

The canonical inactive plan service implements immutable create, bounded metadata list and original-definition read. Titles and descriptions come from the literal authored definition and remain immutable. Create needs the exact `devicePlans201.create` write grant; list/get need their exact read grants and current scope/account assurance. A plan author does not supply a later dispatcher grant. Compiled95 currently exposes none of these operations.

List returns at most200 summaries with matched/returned counts and an explicit truncation flag. `definitionState: Retained` reports private-body presence at that list cut, not actor readiness or a qualified test result. Get and assessed admission independently validate the original body, fingerprint, counts and scope. A purged body leaves immutable metadata visible to authorized readers as `Unavailable`; get or create-receipt replay returns `410 PLAN_DEFINITION_UNAVAILABLE`. Retries never reconstruct it. Create uses a new revision and atomically births metadata/body/audit with the existing idempotency contract. A conflicting body reusing a key returns conflict.

[Finite service evidence](../planning/evidence/dev046-plan-resources.json) records19 controlled access checks and9 canonical PostgreSQL checks with actual membership/account SQL and controlled opaque registry/catalog. Native/real-OIDC, the complete role/state/capacity matrix, public catalog/routes/clients/console and complete assessed execution remain separate qualification work.

## Current retained result and public contract checkpoint

A historical inactive source graph passes the finite Node/PostgreSQL Plug → Authorize → Get assessment:11checks,197original source rows,16frames and4comparisons, including independent reevaluation, exact export entitlement/audit, concurrent payload locking, missing-body denial without repair and current seven-day expiry. The2-file identity final-hook observer is included in the fresh qualification. Native assessed results, real OIDC, creator loss, queued never-executed handling and broader mismatch/recovery/transaction branches remain open. See the [integration evidence](../planning/evidence/dev046-assessed-results-integration.json).

`packages/contracts/ocpp201_device_results.ts` provides a separate closed public response parser for Finished and5metadata states and a Finished-only report envelope. It exposes no private source helper, ticket or authority.32pure scenarios and45controlled service-coupling cases pass, including actual plan revision punctuation, all metadata states and device Failed versus common Blocked. This code has no route, profile capability or UI mount yet. See the [contract evidence](../planning/evidence/dev046-public-result-contract.json).

The unmounted console component implements those six states using the shared neutral design system. It displays each comparison's title, description, expected value, actual value and logical source references. Common run state and cleanup remain separate from the device assessment. It labels observations as the latest retrieved result, and report inspection makes no file-save claim. Loading, errors, access changes and parent expiry signals clear private content, including on detached screens. Fifty-six controlled DOM checks and the global TypeScript check pass. Finite actual Chrome checks pass for paging and focus, all six states, stale-response clearing, native 200% zoom and inspected 390 × 672 dark / 320 × 672 light regions. Full assistive-technology, contrast, motion and narrow-table keyboard qualification, route mounting and server expiry-signal integration remain pending; see the [viewer evidence](../planning/evidence/dev046-result-ui.json).


## Queued terminal results without invented execution

Cancelled, TimedOut, Failed and InfrastructureError runs may return NotExecuted only when their original never-started header, released reservation, immutable assessed admission and plan remain consistent and every execution-evidence family is absent. The original common cause, Pending cleanup and Blocked gate remain visible; the device assessment is NotEvaluated. A claimed run cannot use this branch merely because its execution row is missing. Reports return conflict before any export audit.

The reader SHARE-locks the original run/reservation, source bodies and existing accounting ledger through COMMIT. All 39 device evidence families mutate that same ledger. Existing frame constraints exclude proper device-profile legacy frames. A separate mandatory `local-device201-result-namespace@1` guard rejects device legacy assertion INSERT/UPDATE; the reader verifies its exact installed function/trigger and fails closed if missing, disabled or altered. The new DDL remains outside the normal migrator. Current read/export account and operation checks remain independent of historical creator authority.

[Finite evidence](../planning/evidence/dev046-queued-result-reader.json) records 140 controlled cases and 39 actual PostgreSQL checks, including all four terminal causes, missing originals without repair, current permission denials, real claim/maintenance and purge waits, namespace exclusions and concurrent accounting inserts/updates. This guarantees a serialized read cut through commit. It does not promise continuous currency, claimed-before-first-execution recovery, native compatibility, real OIDC or API/UI activation.


The separate unchanged-source table audit confirms keyboard reach to all inspected columns and source disclosures at actual 390 × 672 and 320 × 672 widths. Native 200% zoom retained readable comparison cells and disclosure access. Chrome reduced-motion emulation produced auto scrolling and disabled transitions while local keyboard actions made no new data requests; the original media preference was restored. This does not qualify combined 320px/200% use, OS preferences, every reduced-motion interaction, full assistive technology or rendered contrast.


## Stored failure before a later cancellation

The first non-null stored termination state, reason and recorded time take precedence over a later cancellation. Keep cancelRequested as an independent fact. Runtime cleanup receipts and their final recheck, current result headers, source-cut validation and the new exact result SQL proposal apply the same rule. A retained header with an inconsistent cancellation override is rejected, never reinterpreted into passing evidence.

[Finite correction evidence](../planning/evidence/dev046-first-cause-candidate.json) records 319 controlled checks and ten actual PostgreSQL checkpoints on nine genuine retained Plug runs. It verifies original reasons and microsecond timestamps, both held-lock commit orders, full source/result agreement and a valid-INSERT savepoint counterfactual followed by exact rejection of a forged override. The old c171 SQL and earlier graphs remain historical; the new inactive proposal hash is c001da91. Normal migrations, native/real-OIDC and full worker activation remain separate.

## Closed journal payload boundary

The private normalized evidence subset is not a public response contract. A separate pure projector must build a new payload from an explicit field and value allowlist for BootNotification, Heartbeat, Authorize, StatusNotification, TransactionEvent, Reset, ChangeAvailability, GetVariables and SetVariables. CALLERROR exposes only the selected RPC error category and `detailsOmitted: true`. It never forwards an input object, RPC identifier, raw token, transaction identifier, status description, custom data, certificate, arbitrary variable value or schema error body.

Inputs are already verified selected safe payloads, not wire envelopes. Token and transaction references must use logical aliases; variable selectors and values must belong to the owned virtual station's nonsecret model. Nested keys, item counts, finite numbers, timestamps and enums are checked. Unknown fields, omission markers, unsupported values, accessors, sparse arrays and excess depth or size make the entire payload Unavailable. The projector does not truncate, strip an unknown field and claim complete coverage, or manufacture a replacement value. It returns a frozen fresh copy with a static failure reason that never includes the offending value.

This boundary supplies neither source provenance nor current permission. The same locked retained loader, original-source verification, exact current read/export grant, expiry check and final freshness tail remain mandatory before any later route can publish it. This leaf initially remains unmounted; no catalog, DTO, client, normal journal or support claim changes with its introduction. Acceptance includes each selected request/response and RPC error shape, known variable domains, unknown and nested sensitive fields, raw identifiers, hostile structures, resource limits, input immutability and output immutability. Native, current-IAM and mounted UI acceptance remain separate.

## Original delivery order

For each original TransactionCore, evaluate the latest original attempt ordinal and the last original append within that ordinal. Inventory family order, identifier sorting and phase-name ranking are not chronology. `Acknowledged` sorts before `Prepared` and `Written` in the inventory's identifier order; that must not turn a genuinely completed delivery into an unresolved one. An older acknowledgement must also never cover a later prepared, timed-out or unconfirmed retry.

Validate the original append-sequence domain and uniqueness, while retaining the independent original phase, producer, coordinator, binding, frame and state proofs. Missing or contradictory originals remain unavailable or blocked. A terminal acknowledgement must come from the original recorded attempt and its verified source, never from an authored expectation or a reconstructed row. Acceptance includes reordered inventory families, every permitted retry ordinal, old acknowledgement followed by a pending retry, conflicting chronology and invalid sequence metadata. The [separately reviewed correction](../planning/evidence/dev046-attempt-order.json) passes72 controlled cases and the unchanged actual PostgreSQL assertions across four authored workflows and ten checkpoints. Normal, active Unplug and offline replay pass; the unended transaction stays Blocked. Native and public integration remain open, and the earlier falsely blocked result is preserved in its immutable historical graph.

## Closed journal frame projection

Compose the closed per-action payload boundary with an explicit capture-metadata projection before building a public journal. Input is the private retained evaluator's captured-frame subset; the projector supplies no source proof or current grant. Each output carries only the original frame and logical wire references, epoch, role, direction, capture stage, action/type, separate wall/logical timestamps, selected payload, validation category/result and validator build/manifest fingerprints. Omit schema paths/bodies, RPC identifiers and internal provenance fields. Enumeration order is not a cross-clock chronology, and a Written or Received capture alone is not delivery acknowledgement.

Require closed own-data records/arrays, supported action/type pairs, consistent direction/stage and error-envelope basis, supported projection with no omissions, unique frame references and consistent same-wire fingerprint/action/epoch. Validate all fields before producing any array. Unknown metadata, malformed fingerprints, unsupported values, partial payloads, accessors, hidden/symbol/inherited fields, duplicates, conflicting wire bindings or count/byte overflow make the whole projection Unavailable with a static reason. Preserve a verified empty frame subset without inferring an empty transaction history. Apply the 4096-capture and 16MiB output limits incrementally; do not truncate or silently skip an item. Acceptance covers all nine actions and RPC errors, metadata/payload privacy, malformed references, wire conflicts, separate clocks/stages, hostile structures, bounds and immutable fresh outputs. Service/DTO/catalog/client/UI mounting and native retained-source qualification remain separate gates.

## Separate public device journal document

The proposed `deviceResults201.journal` operation has read capability and a separate `GET ocpp201-device/runs/{id}/journal` relative path. Existing 95 operations, frozen credential ceilings, consent requests and the five-action `runs201.journal` operation are unchanged until explicit integration and qualification. Current `deviceResults201.get`, a generic read scope, plan authorship or historical creator authority do not substitute for this exact grant. The initial document is not an export and requires no unrelated result/report grant. Read-only MCP can expose it only after its own exact-operation/client qualification.

Use `local-device201-journal-resource@1`. The closed top-level document contains only `format`, `profile`, `baselineId`, `protocolQualification: InternalNineActionDeviceSubset`, three-key `scope` (workspace/environment/run), server `evaluatedAt`, `proof`, `coverage`, `result`, `frames`, `transactions`, `cases`, `diagnostics` and `cleanup`. `result` is the independently checked finished public result projection, retaining recorded/current, comparison and common-state distinctions. `proof` names TerminalWholeInventory and the original source/inventory fingerprints/count; it is produced only after the real locked retained loader and reevaluator succeed. Neither a DTO parser nor a private evidence brand supplies proof or authority.

`coverage` names each included subset and explicitly omits connection history, effect-state history, authority/identity internals and generic entry bodies. Frames use the closed capture/payload projection above. Transactions use fresh closed original core/attempt facts: retain core creation epoch separately from delivery wire epoch, original alias/sequence/event/time/reason/whole-Wh observations and producer references; retain attempt ordinal/phase/offline and original wire/producer/coordinator references where actually present. `NotReferencedByThisRecord` means precisely that; never relabel it NoAllocation. Grouped phases are not a reconstructed wall chronology. Referenced original frames/wires must resolve consistently inside the document. Do not infer missing energy, a delivered delta, tariff or price.

Cases contain only the successful typed normalizer facts already proven for each authored key, with unavailable authored keys called out in coverage. Command responses pass the selected action payload allowlist. Local Step outcome, effect, delivery and completion remain independent. Comparisons keep original authored title/description, expected/actual/status and verified safe source pointers through `result`. Diagnostics contain only their closed retained code/severity/classification and original source/epoch: no timestamp exists to project. Cleanup contains the actual terminal reevaluation status/reasons/original references and recorded cleanup interval; it is not proof of a new protocol action.

Build all fields under the original retained locks with the same current account/membership/exact-operation checks before and after waits, independent source/retention checks and final freshness tails immediately before COMMIT. A proven blocked or failed run remains useful journal evidence; Passed is not required. Nonterminal or never-executed returns409; expiry before/during read returns410; missing/corrupt/unproven originals or projection failure returns503; foreign scope/profile returns scoped404; current authorization preserves401/403. No successful empty document substitutes for unavailable evidence, and no cached payload, private seed or metadata reconstruction is used. Apply a complete 16MiB UTF8 document bound without truncation or pagination. A true independently proven zero-event run can have empty arrays with explicit coverage.

Implement and qualify the closed DTO/parser and all subset projections first, then the unmounted same-client service and denial/final-tail tests. Follow with genuine PostgreSQL/native retained-source cases, exact catalog/capability/frozen-consent integration, generated clients/CLI/read-only MCP, mounted UI states and the final source-only installation. The current payload/frame leaves and private four-workflow history checkpoint do not imply that this document or operation is implemented.

# Test scenario authoring and run execution

**Description:** This specification defines how users create versioned suites, start reproducible runs, inspect results and cancel or recover interrupted work. It sets the rules for meaningful passing and failing outcomes and for consistent automated release gates.

Status: Draft. Proposed owner: QA/release owner. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-RUN-001 — Scenario suite authoring and versioning

- Description: Allow operators to create reusable test suites through the interface or declarative files. Validate steps, inputs, fixtures, assertions and execution limits before publishing an immutable revision that can be used by a run.

- Release / business need: R0; [BR-03](../00_business_requirements.md#br-03--release-readiness-assessment).
- Prerequisites and inputs: Operator; UI or declarative steps, typed inputs, fixtures, setup/cleanup and assertions.
- Rules and success behavior: Validate actions against version coverage; pin immutable suite revision, parameter matrix and deterministic seed. Support waits, accepted/rejected outcomes and typed payload/state/latency assertions; reject unbounded loops or concurrency.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Invalid fixture, assertion type or unavailable action prevents publishing.
- Data effects: Suite revision and validation diagnostics.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-03 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an unsupported action in a suite, when published, then validation names the step and required coverage.

## FR-RUN-002 — Run creation, configuration snapshots and duplicate requests

- Description: Create a run from an explicit suite, target, fixture, seed and workload budget, then save the configuration needed to reproduce it. Treat a retry of the same creation request as the same logical run and reject conflicting reuse of its idempotency key.

- Release / business need: R0; [BR-09](../00_business_requirements.md#br-09--automated-testing-and-ci-integration).
- Prerequisites and inputs: Operator/service identity; suite revision, target revision, inputs, seed, limits and idempotency key.
- Rules and success behavior: Use one permissioned control API. Atomically snapshot suite/target/engine/fixture/schema versions and reserve capacity. Same key and canonical body within 24 h returns same run; different body returns conflict.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unauthorized target, excessive budget or conflicting key rejected before enqueue.
- Data effects: Run snapshot, admission event and capacity reservation.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-18 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a retried identical request, when submitted concurrently, then one run and one capacity reservation exist.

## FR-RUN-003 — Test execution and result classification

- Description: Execute the selected checks and report the result of each assertion as well as the overall run. Distinguish a failed business assertion from a timeout, cancellation, intentional skip or execution-system failure, and require complete evidence before a passing gate.

- Release / business need: R0; [BR-03](../00_business_requirements.md#br-03--release-readiness-assessment).
- Prerequisites and inputs: Admitted run; bounded workers and logical clock.
- Rules and success behavior: Record case assertions independently; expected business rejection can pass. Assertion mismatch → Failed; deadline expiry → Timed Out; execution dependency failure → Infrastructure Error; no selected cases → Skipped. Terminal outcome is stable and never overwritten by late frames.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Bounded transport retries apply only to safe/idempotent operations; uncertain physical action is not blindly retried.
- Data effects: Case results, attempt history, timeline and final verdict.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-03 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a deterministic meter mismatch, when run, then Failed links expected/actual values to its exact frame.

## FR-RUN-004 — Run cancellation, cleanup and recovery

- Description: Allow an authorized user to cancel queued or active work and observe its cleanup. Stop new steps, reconcile resources already in use and show uncertainty when a device action or interrupted job cannot be confirmed after cancellation or restart.

- Release / business need: R0; [BR-21](../00_business_requirements.md#br-21--platform-operation-and-recovery).
- Prerequisites and inputs: Operator or administrator; queued/running run and cancellation reason.
- Rules and success behavior: Cancel prevents new work, requests safe cleanup, then records Cancelled with cleanup result. Run cancellation and cleanup have separate deadlines. On restart, recover leases and reconcile pending side effects before reuse.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing cleanup acknowledgment records uncertain device state and Infrastructure Error in cleanup evidence; cancellation outcome stays Cancelled.
- Data effects: Cancellation event, cleanup cases, released slots and recovery audit.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-09 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given cancellation while charging, when cleanup times out, then no new action starts, uncertain state is visible and reserved capacity is reclaimed.

## FR-RUN-005 — Machine-readable results, schedules and CI gates

- Description: Make run results usable by automated checks from the first local release. Later scheduling, CLI and webhook integrations must use the same result and permission rules, and a notification problem must remain separate from the test outcome.

- Release / business need: R0 machine result; R1 scheduling and CI integration; [BR-09](../00_business_requirements.md#br-09--automated-testing-and-ci-integration).
- Prerequisites and inputs: Scoped service identity; schedule or CI commit reference and release-gate policy.
- Rules and success behavior: R0 exposes JSON/JUnit machine results and a local end-to-end verification exit status. R1 stores trigger/commit identity, deduplicates scheduled ticks, defines non-overlap/misfire policy and adds CLI/webhook delivery. Default gate passes only complete required Passed cases with no infrastructure errors.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing evidence, skipped required case, timeout or infrastructure failure cannot be presented as a passing release gate. Webhook delivery failure is an integration-delivery status and never changes the durable test verdict; CI waits or polls the authorized result and blocks if it cannot obtain a complete result.
- Data effects: Trigger, gate decision and export artifacts.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-10 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a required failed assertion, when CI consumes results, then the gate exits nonzero with the evidence link.

## Suite and execution contract refinements

The scenario format has an explicit schema version and immutable revision. The minimum R0 step types are connect, wait-for-state, authorize, local-start, meter, local-stop and assert; version adapters own their wire actions. Every wait/action has a wall deadline; parameter matrices expand to a declared finite case count before admission. Fixtures and inputs have typed schemas and unit annotations; unknown keys and unknown step/assertion kinds fail validation. Setup/cleanup refer only to resources owned by that run. Publication never makes an unsupported protocol action executable.

Typed assertions distinguish envelope kind (CALLRESULT/CALLERROR), schema validity, expected business rejection, payload field, domain state, energy/unit and wall latency. A matched expected negative outcome passes; absence of required evidence does not. Cleanup runs after successful and failed execution as well as cancellation. Capture the chosen terminalization/cleanup policy revision in the snapshot. Queue waiting, dispatch execution and cleanup have separate bounded deadlines; proposed defaults and resolution remain DEC-05 inputs.

Expected callback-timeout cases set their step/run budget to include the peer's declared timeout plus fixture grace, or explicitly assert a shorter local-budget outcome. A local step timeout is not proof that the peer violated its protocol timeout. Tests reaching physical hardware use wall pacing; accelerated logical fixtures cannot accelerate physical heartbeat or command deadlines.

The release-gate decision remains Pending while cleanup or required evidence completion is pending, even if the execution assertions are already known. `run.finished` preserves the execution outcome; `cleanup.finished` and completeness updates may arrive later and cannot rewrite it. Publish a final gate only after those required conditions are resolved; polling and export include the same gate revision. A failed notification channel cannot turn a durable Passed or Failed execution into a different test result.

## FR-RUN-006 — Visual and declarative workflow authoring

- Description: Author the same versioned test workflow through an accessible step editor and a declarative file, with validation that preserves the last valid revision.

- Release / business need: R1 enhanced editor; [BR-30](../00_business_requirements.md#br-30--versioned-product-learning-and-integration-guidance).
- Prerequisites and inputs: Typed workflow schema, protocol/action catalog, variables, revision and fixture.
- Rules and success behavior: Support start/end/delay/call/expect/assert nodes, templates, tags, duplicate and validated import/export. Canvas and text use one schema; disconnected nodes, unsupported actions, unbounded loops and invalid references block publication. Autosave reports saving/saved/conflict/retry and runs use an immutable saved revision.
- Permission: Operator author/editor; publication and run use existing suite/target permissions.
- Failure and recovery: Parse errors identify line/column without replacing a valid canvas; concurrent edits conflict; an unsaved/invalid workflow cannot start.
- Data effects: Workflow/revision, typed graph, validation diagnostics and run snapshot.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-36 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Round-trip editor/file preserves semantics; malformed or unbounded graphs fail before execution; save failure cannot silently run an old or unsaved draft.

## FR-RUN-007 — Protocol test catalogs and per-case evidence provenance

- Description: Maintain licensed or originally authored version-specific test cases with explicit automated, manual and inconclusive outcomes.

- Release / business need: R1/R2 per qualified protocol; [BR-30](../00_business_requirements.md#br-30--versioned-product-learning-and-integration-guidance).
- Prerequisites and inputs: Case catalog/version/role, license provenance, expected coverage, fixture and current execution ID.
- Rules and success behavior: Select suite/module/case; distinguish normative conformance, product regression and manual evidence. Preserve immutable run/case results, latest-run versus historical-case timestamps, required skipped/inconclusive checks and reviewer/withdrawal records. Reference catalog counts are not our coverage commitments.
- Permission: Permitted readers; authorized test operator/reviewer; independent approval where required.
- Failure and recovery: No applicable checks, empty peer data or incomplete run cannot pass; a prior passed case is not evidence for the latest run.
- Data effects: Catalog revisions/license, run/case evidence and manual-review/withdrawal audit.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-36 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: A module completion cannot silently mark unexecuted cases passed; case source/version and current evidence remain identifiable in every report.

### Local lease and event recovery contract

A fenced durable mutation locks its run and evaluates the current fence, Running state and lease expiry after any lock wait. Writes that were started earlier do not borrow a stale statement timestamp. Metadata outbox entries share the state/capture transaction, maintain per-run order and stable IDs, and are read through authorized durable checkpoints. Delivery is at least once on retry; consumers deduplicate stable event IDs. Restart never recreates an uncertain outgoing command, response or missing terminal success. Run cleanup and its evidence remain separate from the business result.

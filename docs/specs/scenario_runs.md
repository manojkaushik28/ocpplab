# Scenario authoring and execution

Status: Draft. Proposed owner: QA/release owner. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-RUN-001 — Publish versioned suites

- Release / business need: R0; [BR-03](../00_business_requirements.md#br-03--make-release-readiness-evidence-based).
- Prerequisites and inputs: Editor/operator; UI or declarative steps, typed inputs, fixtures, setup/cleanup and assertions.
- Rules and success behavior: Validate actions against version coverage; pin immutable suite revision, parameter matrix and deterministic seed. Support waits, accepted/rejected outcomes and typed payload/state/latency assertions; reject unbounded loops or concurrency.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Invalid fixture, assertion type or unavailable action prevents publishing.
- Data effects: Suite revision and validation diagnostics.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-03 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an unsupported action in a suite, when published, then validation names the step and required coverage.

## FR-RUN-002 — Create idempotent bounded runs

- Release / business need: R0; [BR-09](../00_business_requirements.md#br-09--automate-routine-release-checks).
- Prerequisites and inputs: Operator/service identity; suite revision, target revision, inputs, seed, limits and idempotency key.
- Rules and success behavior: Use one permissioned control API. Atomically snapshot suite/target/engine/fixture/schema versions and reserve capacity. Same key and canonical body within 24 h returns same run; different body returns conflict.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unauthorized target, excessive budget or conflicting key rejected before enqueue.
- Data effects: Run snapshot, admission event and capacity reservation.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-18 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a retried identical request, when submitted concurrently, then one run and one capacity reservation exist.

## FR-RUN-003 — Execute and classify outcomes

- Release / business need: R0; [BR-03](../00_business_requirements.md#br-03--make-release-readiness-evidence-based).
- Prerequisites and inputs: Admitted run; bounded workers and logical clock.
- Rules and success behavior: Record case assertions independently; expected business rejection can pass. Assertion mismatch → Failed; deadline expiry → Timed Out; execution dependency failure → Infrastructure Error; no selected cases → Skipped. Terminal outcome is stable and never overwritten by late frames.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Bounded transport retries apply only to safe/idempotent operations; uncertain physical action is not blindly retried.
- Data effects: Case results, attempt history, timeline and final verdict.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-03 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a deterministic meter mismatch, when run, then Failed links expected/actual values to its exact frame.

## FR-RUN-004 — Cancel, clean up and recover runs

- Release / business need: R0; [BR-21](../00_business_requirements.md#br-21--operate-and-recover-the-service-reliably).
- Prerequisites and inputs: Operator or administrator; queued/running run and cancellation reason.
- Rules and success behavior: Cancel prevents new work, requests safe cleanup, then records Cancelled with cleanup result. Run cancellation and cleanup have separate deadlines. On restart, recover leases and reconcile pending side effects before reuse.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing cleanup acknowledgment records uncertain device state and Infrastructure Error in cleanup evidence; cancellation outcome stays Cancelled.
- Data effects: Cancellation event, cleanup cases, released slots and recovery audit.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-09 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given cancellation while charging, when cleanup times out, then no new action starts, uncertain state is visible and reserved capacity is reclaimed.

## FR-RUN-005 — Schedule and gate CI runs

- Release / business need: R1; [BR-09](../00_business_requirements.md#br-09--automate-routine-release-checks).
- Prerequisites and inputs: Scoped service identity; schedule or CI commit reference and release-gate policy.
- Rules and success behavior: Store trigger/commit identity, deduplicate scheduled ticks, define non-overlap and misfire policy, emit JUnit/JSON and signed delivery notifications. Default gate passes only complete required Passed cases with no infrastructure errors.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing evidence, skipped required case, timeout or delivery failure cannot be presented as a passing release gate.
- Data effects: Trigger, gate decision and export artifacts.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-10 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a required failed assertion, when CI consumes results, then the gate exits nonzero with the evidence link.

# Complete task plan and closure checklist for EV Lab

**Description:** This register gives every existing development task a clear title, original deliverable, current implemented subset, remaining work, prerequisites, responsible discipline and evidence required to finish. It includes all 106 tasks; no unfinished feature is removed because it is later, optional, credential-dependent or deferred.

Status: Updated 2026-12-26 from repository source and recorded engineering tests. Bounded task closures reference executed engineering evidence; they do not promote whole release, SCN/AC or DX acceptance. Start with the [master execution plan](14_development_execution_plan.md).

Latest scoped evidence update: 2026-12-29. Individual task briefs retain their own review dates; historical receipts are not promoted to current-source acceptance.

Generated from [the machine-readable task register](planning/tasks.json) by `python3 scripts/plan.py`. Edit that register and regenerate this document and the backlog status cells together. The [backlog](15_development_backlog.md) retains original deliverables, requirement mappings, dependencies and relative sizes.

## Current task accounting

| State | Tasks | Meaning |
| --- | --- | --- |
| Done | 10 | The bounded original task has recorded completion evidence; this does not accept a whole release. |
| Partial | 58 | Some working code or qualification exists; the full original task and its closure checks remain unfinished. |
| Not started | 36 | No delivered implementation of this task; specifications and related source references are preparation only. |
| Deferred | 2 | Hosting work explicitly postponed by the user; it remains part of the full completion target. |
| Total | 106 | 35 R0 + 42 R1 + 29 R2 tasks, preserving all original IDs. |

Partial is intentionally conservative. A working local SDK or signup path does not finish distribution, provider paths and all acceptance conditions of its parent task. These counts are not a percentage of effort and do not mean only one working product feature exists. Source links identify inspected code or specifications, not proof that every check passed.

## Execution wave index

| Wave | Outcome | Tasks | Completion boundary |
| --- | --- | --- | --- |
| [W1](#w1) | Close the local charging foundation | 35 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |
| [W2](#w2) | Complete real accounts, privacy and sharing | 6 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |
| [W3](#w3) | Complete developer tooling and automation | 10 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |
| [W4](#w4) | Complete test authoring and fleet operations | 10 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |
| [W5](#w5) | Deliver read-only Google ADK fleet chat | 3 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |
| [W6](#w6) | Qualify OCPP 2.0.1 and selected 1.6 profiles | 4 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |
| [W7](#w7) | Deliver external lab, proxy, private runner and bounded load | 8 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |
| [W8](#w8) | Deliver OCPI 2.2.1 and deterministic roaming data | 10 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |
| [W9](#w9) | Deliver later protocols, replay, comparison and energy | 11 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |
| [W10](#w10) | Deliver individually confirmed agent actions | 2 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |
| [W11](#w11) | Complete commerce and the customer portal | 4 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |
| [W12](#w12) | Complete deferred hosted and enterprise qualification | 3 | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |

Implementation work may overlap only where prerequisites are satisfied. This is engineering sequencing, not authorization to provision infrastructure or run external/physical effects. W12 hosting remains deferred. The final cross-product release audit in the master plan is mandatory after applicable waves; it is not a substitute for completing these tasks.

## Decisions and owner configuration

The user selected the Google ADK JavaScript SDK; D01 now tracks runtime qualification, not a pending Python exception. Later questions are asked one at a time when they become blocking. Already selected product name, green highlights, Perry/PostgreSQL, Keycloak, public signup, social providers, MFA audience, local-first priority and the approved local OCPP baseline/limits must not be asked again.

| Gate | Clear question or configuration | When needed | Recommendation | Current state |
| --- | --- | --- | --- | --- |
| D01 — Google ADK JavaScript runtime compatibility | Use the qualified bundled official ADK JavaScript SDK under native Perry; qualify each added model/worker/API path separately. | Before connecting ADK to the product in W5 | Retain native Perry API, charging runner and optional ADK worker. No Python or Node product service is needed for the qualified orchestration path. | Resolved for native Perry ADK JavaScript orchestration and worker/API loopback-provider qualification, 2026-12-24. No Python or Node product-service exception. Live configured models and complete AI acceptance remain unfinished. |
| D02 — Normative artifacts, provenance and distribution | Resolve exact edition/errata and usage rights for new OCPP/OCPI versions and any licensed cases/media. | Before the affected version/catalog handler and before public redistribution | Use official immutable artifacts, original fixtures and internal artifact storage; review distribution separately. | Local OCPP 1.6 already approved. Owner selected exact OCPP 2.0.1 Edition 4 / November 2026 errata / appendices v1.5 on 2026-12-26, recorded in docs/standards/ocpp201-local-selection.json. No runtime support or redistribution implied. Later OCPI/version/artifact rights choices remain open; do not re-ask these approved local pins. |
| D03 — Version-specific action and optional-module scope | Select concrete action/profile/module rows per version, including hub or energy features; broad version names are insufficient. | Before the affected W6/W9 adapter or profile execution | Qualify core lifecycle first, then individual device and optional profiles with positive/negative/recovery evidence. | Owner selected BootNotification/Heartbeat/Authorize/StatusNotification/TransactionEvent for the first local internal profile, then separately approved Reset/ChangeAvailability/GetVariables/SetVariables for owned local virtual/internal device work. Immutable receipts: docs/standards/ocpp201-internal-action-selection.json and docs/standards/ocpp201-device-action-selection.json. The existing five-action profile/grants are unchanged; new device runtime needs separate qualification. Physical/external enrollment and all other action/module selections remain open. |
| D04 — External targets and assigned lab devices | Actual authorized staging URLs, device assignments, credential references and network/route ownership. | Before any non-fixture external or physical connection in W7 onward | Build and test locally first; enroll explicit staging/lab destinations before external execution. | No actual external target or assigned physical device supplied. This does not block local fixture development. |
| D05 — Confirmed agent write subset | Select operations/targets and exact user confirmation/expiry/revocation behavior. | Before enabling an action-taking MCP/operator path in W10 | Keep fleet chat read-only; start with bounded virtual-lab operations and precise per-action confirmation. | No write subset approved; current MCP remains read-only. |
| D06 — Commercial offerings and provider | Plans/units/rates/currency/tax rules, billing provider and sandbox credentials. | Before commercial pricing, checkout or billed entitlement activation in W11 | Build a versioned usage ledger and sandbox reconciliation before offering purchase flows. | Open; no invented prices, provider or successful purchases. |
| D07 — Owned public/legal/privacy content | Owned domain/contact/legal text, data controller and deletion/retention exceptions. | Before publishing legal claims or final account/commercial data policy | Implement technical controls locally; use owner-reviewed policies and truthful unavailable states until configured. | Open for affected public/legal claims; does not block ordinary local engineering. |
| D08 — Resume AWS India hosting | Exact India AWS region, account/compute/server, budget, domain/TLS and operational owner. | Only when the user resumes the deferred W12 hosting phase | Use the already-selected single-server Docker Compose approach with off-host backups and a measured restore drill. | Explicitly deferred; no provisioning, spending or deployment authorization inferred. |
| D09 — Private-runner, load and enterprise deployment profile | Execution host/network, workload/stop budget and selected enterprise requirements. | Before the relevant W7/W12 measured workload or topology qualification | Use isolated local runners and bounded local load fixtures first; offer only measured deployment profiles. | Open for external capacity/topology; no enterprise SLA or unlimited workload assumed. |
| D10 — Optional energy and booking extension definition | Choose the version/profile and a named separately packaged booking extension, schema, budget and expected effects. | Before affected W9 extension execution | Keep sandbox extensions explicitly named and isolated; separate accepted requests from observed charging effects. | Open; full planning includes these tasks rather than silently dropping them. |
| D11 — Notification/enquiry destinations | Approved destination, sender/recipient routing and integration secrets. | Before external mail, webhook or enquiry acceptance | Use Mailpit/local callback fixtures during development, then verify actual configured delivery and retries. | External SMTP credentials deferred by user; webhook/enquiry destinations not provided. |
| D12 — Offered client/agent compatibility matrix | Supported runtime/OS/architecture, MCP client and agent integration inventory with test evidence. | Before publishing installers or compatibility claims | Qualify the current macOS local packages first; add Linux/Windows and named clients individually before offering them. | Engineering can draft and test the matrix without requesting routine implementation approval. |
| C01 — Google/GitHub OAuth credentials | Owner-configured local provider app credentials in protected configuration. | Final provider activation and end-to-end account/MFA tests | Use separate local OAuth apps and documented callback URLs; do not paste secrets into chat. | User will configure later; broker templates already exist. |
| C02 — External SMTP credentials | Owner-configured host, port, sender and protected authentication credentials. | Final external signup/recovery/invitation/alert delivery tests | Continue real local mail tests with Mailpit; qualify external delivery after configuration. | User will configure later; protected SMTP template already exists. |
| C03 — Selected LLM model/provider credentials | A selected provider adapter and provider-specific model ID, protected API key/gateway configuration and explicit remote-evidence setting. | Live model compatibility and fleet-answer acceptance | Use disabled defaults and offline runner tests; verify each configured provider rather than promising universal compatibility. | User will configure a model/provider later. Native JS orchestration is qualified; hosted/provider-specific live acceptance remains pending. |

## W1

**Close the local charging foundation**

### DEV-001

**Qualify the native Perry HTTP listener**

**Description:** Reproduce the maintained listener failure; inspect native server/event-loop bindings using the existing HIR evidence; patch or qualify a supported Perry path and retain a failing reproduction until a real loopback response is observed.

State: **Done**. Original release: R0. Package: PC-01. Responsible discipline: Platform. Relative size: Spike.

- Current subset: Native listener and LLVM wrapper qualification work.
- Remaining work: Retain the pinned toolchain reproduction in clean-install checks; no new listener implementation is needed.
- Complete only when: A native loopback response and orderly shutdown are evidenced on the pinned compiler; retain the manifest and reproduction.
- Prerequisites: None.
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [scripts/build_native.py](../scripts/build_native.py), [apps/api/compatibility.ts](../apps/api/compatibility.ts).

- Implementation brief: [Qualify the native Perry HTTP listener](tasks/DEV-001.md).

### DEV-002

**Qualify WebSocket lifecycle and correlation**

**Description:** Verify upgrade/subprotocol, bounded frames, unique CALL correlation, disconnect, timeout, cancellation and reconnect epochs on a local-only Perry transport.

State: **Done**. Original release: R0. Package: PC-01. Responsible discipline: Protocol/runtime. Relative size: Spike.

- Current subset: 35 native client cases, 11 native server checks and the original smoke fixture qualify loopback upgrade/subprotocol, immutable bounded frames, correlation, deadlines/cancellation, abrupt loss, forced close and reconnect epochs. API/identity regressions pass.
- Remaining work: No remaining implementation identified in the bounded DEV-002 transport contract. Preserve these cases; other lifecycle, platform, external/TLS and release acceptance tasks remain separate.
- Complete only when: All declared transport branches terminate within budget with no unmatched response accepted or leaked connection.
- Prerequisites: [DEV-001](#dev-001).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/ocpp16.ts](../apps/api/ocpp16.ts), [tests/ocpp_native.mjs](../tests/ocpp_native.mjs), [tests/websocket_native.mjs](../tests/websocket_native.mjs), [docs/22_local_foundation_integrity.md](../docs/22_local_foundation_integrity.md), [scripts/qualify_transport.py](../scripts/qualify_transport.py), [scripts/runtime_compat.py](../scripts/runtime_compat.py), [tests/ocpp_server_native.mjs](../tests/ocpp_server_native.mjs), [docs/23_native_transport_qualification.md](../docs/23_native_transport_qualification.md), [docs/planning/evidence/dev002-transport.json](../docs/planning/evidence/dev002-transport.json).

- Implementation brief: [Qualify WebSocket lifecycle and correlation](tasks/DEV-002.md).

### DEV-003

**Qualify persistence and runtime validation**

**Description:** Extend the existing successful pg probes to committed writes, rollback, concurrent admission, restart and supported non-dynamic payload validation; inspect the actual dependency graph.

State: **Done**. Original release: R0. Package: PC-01. Responsible discipline: Platform. Relative size: Spike.

- Current subset: Real native commit/rollback/value binding, concurrent migration recovery, idle/deadline outage handling, two-process idempotent/run admission, pinned validation and bounded sustained resource checks are qualified; 30 API and seven identity regressions pass.
- Remaining work: No remaining implementation identified in the bounded DEV-003 qualification task. Full reference-workload NFRs, hosted recovery, other task contracts and whole release acceptance remain separate.
- Complete only when: Commit/rollback/restart and conflicting admission fixtures preserve scoped records and limits with bounded resources.
- Prerequisites: None.
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/store.ts](../apps/api/store.ts), [tests/native_api_test.py](../tests/native_api_test.py), [scripts/qualify_persistence.py](../scripts/qualify_persistence.py), [scripts/local_db.py](../scripts/local_db.py), [apps/api/persistence-qualification.ts](../apps/api/persistence-qualification.ts), [docs/24_persistence_runtime_qualification.md](../docs/24_persistence_runtime_qualification.md), [docs/planning/evidence/dev003-persistence.json](../docs/planning/evidence/dev003-persistence.json).

- Implementation brief: [Qualify persistence and runtime validation](tasks/DEV-003.md).

### DEV-004

**Pin the official OCPP 1.6J baseline**

**Description:** Inspect the complete official package, errata, schemas and usage terms; record immutable digests and action coverage. Obtain the required standard/license review before handler work.

State: **Done**. Original release: R0. Package: PC-02. Responsible discipline: Protocol/licensing. Relative size: Spike.

- Current subset: The unchanged approved baseline and all 64 archive identities, 56 schemas and 28 action pairs have reviewed provenance. Local-only usage and excluded redistribution are explicit. Twenty-two native checks, eight fault/boundary tests, six HTTP boundary tests and guarded website build pass.
- Remaining work: No remaining work identified for the approved local R0 engineering baseline task. Public redistribution/external rights review, later version pins and full per-action/profile behavior acceptance remain separate D02/feature gates.
- Complete only when: Every implemented action resolves to an approved artifact digest and reviewed usage disposition; no normative files leak into public assets.
- Prerequisites: None.
- Owner decision/configuration: D02.
- Inspected source or existing evidence: [docs/25_ocpp16_baseline_review.md](../docs/25_ocpp16_baseline_review.md), [docs/standards/ocpp16-baseline-candidate.json](../docs/standards/ocpp16-baseline-candidate.json), [docs/standards/ocpp16-local-review.json](../docs/standards/ocpp16-local-review.json), [scripts/fetch_standards.py](../scripts/fetch_standards.py), [scripts/standards_guard.py](../scripts/standards_guard.py), [scripts/qualify_standards.py](../scripts/qualify_standards.py), [apps/api/standards-qualification.ts](../apps/api/standards-qualification.ts), [tests/test_standards.py](../tests/test_standards.py), [docs/planning/evidence/dev004-standards.json](../docs/planning/evidence/dev004-standards.json).

- Implementation brief: [Pin the official OCPP 1.6J baseline](tasks/DEV-004.md).

### DEV-005

**Make local tooling reproducible**

**Description:** Document pinned tools, environment placeholders, isolated PostgreSQL lifecycle and build inputs; keep preview and full-stack startup modes explicit. Add actual full-stack commands only as their services become runnable.

State: **Done**. Original release: R0. Package: PC-01. Responsible discipline: Platform. Relative size: M.

- Current subset: A 200-file clean source snapshot installed locked dependencies, built native API/CLI/browser artifacts, and passed 39 tooling steps. Prerequisite reporting, artifact integrity/recovery, owned service isolation, real-account and fixture startup, both application signals, failed-child shutdown, port-conflict refusal and retained-data restarts are qualified. Thirty source tests, 30 native API/CLI tests and seven real Keycloak tests pass. Committed application data, cluster identity and a Keycloak user survive explicit service stops/restarts.
- Remaining work: No remaining work identified in the supported-host local tooling task. Fresh OS provisioning, Linux/Windows distribution, full in-flight-run NFR/SCN acceptance, external provider activation and hosted deployment remain separate tasks/gates.
- Complete only when: A clean supported machine follows the guide without relying on old .local or dist artifacts.
- Prerequisites: [DEV-001](#dev-001), [DEV-003](#dev-003).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/tasks/DEV-005_local_tooling.md](../docs/tasks/DEV-005_local_tooling.md), [docs/26_local_tooling_and_recovery.md](../docs/26_local_tooling_and_recovery.md), [docs/planning/evidence/dev005-local-tooling.json](../docs/planning/evidence/dev005-local-tooling.json), [scripts/doctor.py](../scripts/doctor.py), [scripts/build_artifacts.py](../scripts/build_artifacts.py), [scripts/build.py](../scripts/build.py), [scripts/build_native.py](../scripts/build_native.py), [scripts/dev_local.py](../scripts/dev_local.py), [scripts/local_db.py](../scripts/local_db.py), [scripts/identity.py](../scripts/identity.py), [scripts/local_config.py](../scripts/local_config.py), [scripts/qualify_clean_build.py](../scripts/qualify_clean_build.py), [scripts/qualify_local_tooling.py](../scripts/qualify_local_tooling.py), [tests/test_local_tooling.py](../tests/test_local_tooling.py), [package-lock.json](../package-lock.json), [.env.example](../.env.example).

- Implementation brief: [Make local tooling reproducible](tasks/DEV-005_local_tooling.md).

### DEV-006

**Implement scoped control and event contracts**

**Description:** Define /v1 resource discovery/mutations, typed errors, filter-bound cursors, event ordering, idempotency and operation states; validate request bodies server-side.

State: **Done**. Original release: R0. Package: PC-03. Responsible discipline: Platform. Relative size: M.

- Current subset: All 35 released environment operations have typed status/body/query/response/error contracts. Durable per-run replay, gap/reset, finite SSE batches and operation monitoring pass native and real-identity qualification.
- Remaining work: No DEV-006 local contract work remains; full release SCN/AC/DX acceptance and later feature contracts remain separate.
- Complete only when: Reviewed catalog-to-handler/schema fixtures prove scope, idempotency, errors and replay semantics for every released operation.
- Prerequisites: [DEV-001](#dev-001), [DEV-003](#dev-003).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/main.ts](../apps/api/main.ts), [packages/contracts/catalog.ts](../packages/contracts/catalog.ts), [apps/api/pagination.ts](../apps/api/pagination.ts), [apps/api/control_contracts.ts](../apps/api/control_contracts.ts), [apps/api/events.ts](../apps/api/events.ts), [packages/contracts/operation_schemas.ts](../packages/contracts/operation_schemas.ts), [scripts/qualify_control.py](../scripts/qualify_control.py), [tests/control_contracts_test.py](../tests/control_contracts_test.py), [docs/planning/evidence/dev006-control-contracts.json](../docs/planning/evidence/dev006-control-contracts.json), [docs/27_control_contracts_and_replay.md](../docs/27_control_contracts_and_replay.md).

- Implementation brief: [Implement scoped control and event contracts](tasks/DEV-006.md).

### DEV-007

**Persist isolated workspace environments**

**Description:** Create migrations, scoped repositories, membership-derived queries, project/environment/internal-target seed and foreign-scope fixtures.

State: **Partial**. Original release: R0. Package: PC-03. Responsible discipline: Platform. Relative size: M.

- Current subset: Implemented scoped project detail and environment metadata, revisioned lifecycle with Location/idempotency, transactional original seeds, current membership checks after admission waits, composite schedule/credential storage constraint, and labelled feedback/focus-aware forms. A reproducible 101-test qualification passes across four scopes, isolated database crashes/restarts, native API, real Keycloak, replay and UI tooling. Finite actual real-account Settings project/environment keyboard creation, named errors, rename/archive/restore and context switch were additionally observed, including native browser200%, genuine390px and light/dark boundaries in separately pinned phases.
- Remaining work: Complete screen-reader/whole contrast and every applicable role/state/account/invitation transition and release-qualified acceptance. Actual200-percent Settings zoom and finite keyboard/mobile lifecycle observations are now recorded; they do not qualify the entire task or a newer authentication source build.
- Complete only when: Foreign IDs and stale memberships cannot expose or mutate any environment resource, including indirect references.
- Prerequisites: [DEV-006](#dev-006).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/store.ts](../apps/api/store.ts), [apps/api/migrations/007_identity.sql](../apps/api/migrations/007_identity.sql), [tests/identity_integration.py](../tests/identity_integration.py), [apps/api/workspaces.ts](../apps/api/workspaces.ts), [apps/api/seed_environment.ts](../apps/api/seed_environment.ts), [apps/api/migrations/019_workspace_lifecycle.sql](../apps/api/migrations/019_workspace_lifecycle.sql), [apps/console/workspaces.ts](../apps/console/workspaces.ts), [tests/workspace_lifecycle_test.py](../tests/workspace_lifecycle_test.py), [apps/api/migrations/021_schedule_scope.sql](../apps/api/migrations/021_schedule_scope.sql), [tests/workspace_isolation_test.py](../tests/workspace_isolation_test.py), [scripts/workspace_lab.py](../scripts/workspace_lab.py), [scripts/qualify_workspaces.py](../scripts/qualify_workspaces.py), [docs/planning/evidence/dev007-workspace-isolation.json](../docs/planning/evidence/dev007-workspace-isolation.json), [docs/planning/evidence/dev007-workspace-ui.json](../docs/planning/evidence/dev007-workspace-ui.json), [docs/29_workspace_isolation_qualification.md](../docs/29_workspace_isolation_qualification.md), [docs/planning/evidence/dev033-team-accessibility.json](../docs/planning/evidence/dev033-team-accessibility.json).

- Implementation brief: [Persist isolated workspace environments](tasks/DEV-007.md).

### DEV-008

**Enforce seeded roles and local service identities**

**Description:** Implement Admin/Engineer/Viewer mapping, scoped service identity expiry/revocation, local invitation lifecycle fixtures and last-admin guards in explicit loopback-only development mode. Real hosted invitations are a later increment.

State: **Partial**. Original release: R0. Package: PC-03. Responsible discipline: Platform. Relative size: M.

- Current subset: Implemented monotonic membership/account authority, permanent credential revocation on membership/MFA-policy changes, exact dispatch scope/role ceiling, real Keycloak owner-status checks through a read-only client, non-revivable refreshed-token logout, stale invitation conflict checks, concurrent last-Administrator protection and run-owned cleanup. Dedicated native identity, scheduled-run and ADK active/queued lifecycle tests accompany the implementation; qualification evidence records exact source hashes and executed checks. The final qualification passed 121 tests, and two separate disposable-cluster upgrade cases prove pending-link revocation, accepted history/expiry preservation and zero-frame failure of old unversioned queued work. Separate finite real-account Team observations now cover recipient-specific action names, distinct table regions, actual role/revoke/remove focused feedback, committed mutation/list503 recovery, Viewer read-only screens, genuine390px/light-dark and native200%. A separate real-MFA compatibility fixture genuinely issues an exact six-operation credential on native113/schema51, then upgrades the same owned issuer/database/API endpoint to117/schema52. Ten checkpoints prove original token/read/list/key continuity, no new-operation inheritance, explicit new singleton access and durable owner revocation without revival. Provider disable uses the disposable IdP management fixture, not product self-disable UX. A separate native local-v1.28 to local-v1.32 upgrade passed ten checkpoints on an isolated issuer, database and API port. An original stations.list credential retained its exact grant after migrations 050–054. It received HTTP 403 for trace operations. A separate projection grant worked and both credentials were revoked. The normal installation was preserved.
- Remaining work: Complete credential/accessibility and every account/invitation/role/state transition, including browser invitation acceptance, full screen-reader/contrast/motion and release acceptance. Recorded finite Team keyboard/focus/error/mobile/actual200-percent checks do not close those broader branches or qualify newer authentication source.
- Complete only when: Role removal, credential revocation and MFA changes stop new dispatch while run-owned cleanup remains possible.
- Prerequisites: [DEV-007](#dev-007).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/auth.ts](../apps/api/auth.ts), [apps/api/credentials.ts](../apps/api/credentials.ts), [apps/api/membership.ts](../apps/api/membership.ts), [apps/api/owner_status.ts](../apps/api/owner_status.ts), [apps/api/migrations/022_authority_lifecycle.sql](../apps/api/migrations/022_authority_lifecycle.sql), [apps/api/assistant.ts](../apps/api/assistant.ts), [apps/api/run_store.ts](../apps/api/run_store.ts), [apps/api/schedules.ts](../apps/api/schedules.ts), [apps/console/team.ts](../apps/console/team.ts), [scripts/identity.py](../scripts/identity.py), [scripts/qualify_authority.py](../scripts/qualify_authority.py), [tests/identity_lifecycle_test.py](../tests/identity_lifecycle_test.py), [tests/assistant_api_test.py](../tests/assistant_api_test.py), [docs/30_authority_lifecycle_qualification.md](../docs/30_authority_lifecycle_qualification.md), [docs/planning/evidence/dev008-authority-lifecycle.json](../docs/planning/evidence/dev008-authority-lifecycle.json), [tests/authority_upgrade_test.py](../tests/authority_upgrade_test.py), [docs/planning/evidence/dev008-authority-upgrade.json](../docs/planning/evidence/dev008-authority-upgrade.json), [docs/planning/evidence/dev033-team-accessibility.json](../docs/planning/evidence/dev033-team-accessibility.json), [docs/planning/evidence/local-trace-validation-integration.json](../docs/planning/evidence/local-trace-validation-integration.json), [docs/95_local_trace_validation_workflow.md](../docs/95_local_trace_validation_workflow.md), [docs/planning/evidence/dev088-normal-credential-continuity.json](../docs/planning/evidence/dev088-normal-credential-continuity.json).

- Implementation brief: [Enforce seeded roles and local service identities](tasks/DEV-008.md).

### DEV-009

**Register only internal R0 targets**

**Description:** Persist the seeded reference target, immutable revisions and deny-default external dispatch. Reject foreign/changed/unapproved targets before transport use.

State: **Partial**. Original release: R0. Package: PC-03. Responsible discipline: Platform. Relative size: M.

- Current subset: Implemented immutable persisted internal target definitions, exact scoped target detail/list and captured revision fingerprints, rechecked before normal dispatch. Unsupported definitions and queued substitution are denied; native transport explicitly refuses redirects; target chooser checks the actual saved revision. API/CLI/OpenAPI/catalog parity includes the new read-only target-detail operation without widening old machine grants. Reproducible qualification passed 129 tests against exact source/build hashes. Finite actual target-choice keyboard/focus, native200%, genuine390px and owned target-read503/explicit recovery were observed against the immutable internal-target artifact; unsupported choices were not silently substituted. Read-only internal target inspection keeps the original 1.6J revision and 2.0.1 selection independent. A disposable Perry fixture returned one target in each namespace. No station connection or admission was requested.
- Remaining work: Complete every applicable target/role/state and assistive-technology/contrast/release-qualified acceptance beyond the recorded finite target-choice keyboard/focus/error/mobile/actual200-percent observations. External enrollment remains its later gated task.
- Complete only when: A forged, changed or external target cannot send traffic through local admission or tooling.
- Prerequisites: [DEV-008](#dev-008).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/store.ts](../apps/api/store.ts), [apps/api/run_store.ts](../apps/api/run_store.ts), [apps/api/targets.ts](../apps/api/targets.ts), [apps/api/migrations/023_internal_targets.sql](../apps/api/migrations/023_internal_targets.sql), [apps/api/ocpp16.ts](../apps/api/ocpp16.ts), [packages/contracts/catalog.ts](../packages/contracts/catalog.ts), [packages/clients/openapi.json](../packages/clients/openapi.json), [tests/targets_policy_test.py](../tests/targets_policy_test.py), [scripts/qualify_targets.py](../scripts/qualify_targets.py), [docs/31_internal_target_policy.md](../docs/31_internal_target_policy.md), [docs/planning/evidence/dev009-internal-targets.json](../docs/planning/evidence/dev009-internal-targets.json), [docs/planning/evidence/dev033-team-accessibility.json](../docs/planning/evidence/dev033-team-accessibility.json), [docs/planning/evidence/dev009-dev040-dev081-delivery-and-targets.json](../docs/planning/evidence/dev009-dev040-dev081-delivery-and-targets.json).

- Implementation brief: [Register only internal R0 targets](tasks/DEV-009.md).

### DEV-010

**Reserve workload limits atomically**

**Description:** Apply the eight accepted defaults; serialize concurrent admission, queue expiry, wall-clock usage and release/reconciliation. Keep unapproved commercial prices separate.

State: **Partial**. Original release: R0. Package: PC-03. Responsible discipline: Platform. Relative size: M.

- Current subset: Implemented transaction-owned per-run reservations, database-enforced two-run execution capacity, ten online reservations before transport, explicit release and bounded uncertain-owner quarantine/reconciliation, scoped operational durations and peaks, and a health capacity panel. Native two-process, retry, queue/cancel, crash and real-identity scheduled/API admission fixtures exercise the implementation. Reproducible qualification passed 137 tests with exact source/build hashes. Finite actual Health UI observations now cover idle and one legitimate native internal run usage, explicit denominators/meaning, owned read503 with historical labels, keyboard focus/region access, explicit recovery, genuine390px/light-dark and native200%.
- Remaining work: Complete every applicable health/capacity role/state, full assistive-technology/contrast and release acceptance beyond the finite recorded Health panel observations. One internal run is not ten-online/two-concurrent capacity-exhaustion or commercial billing proof.
- Complete only when: Concurrent API, scheduler and retry submissions never overshoot the approved capacities or strand reservations.
- Prerequisites: [DEV-009](#dev-009).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/run_store.ts](../apps/api/run_store.ts), [apps/api/runner.ts](../apps/api/runner.ts), [tests/native_api_test.py](../tests/native_api_test.py), [apps/api/capacity.ts](../apps/api/capacity.ts), [apps/api/migrations/024_workload_reservations.sql](../apps/api/migrations/024_workload_reservations.sql), [apps/console/operations.ts](../apps/console/operations.ts), [tests/capacity_reservations_test.py](../tests/capacity_reservations_test.py), [tests/capacity_identity_test.py](../tests/capacity_identity_test.py), [scripts/qualify_capacity.py](../scripts/qualify_capacity.py), [docs/32_workload_capacity_and_usage.md](../docs/32_workload_capacity_and_usage.md), [docs/planning/evidence/dev010-capacity-reservations.json](../docs/planning/evidence/dev010-capacity-reservations.json), [docs/planning/evidence/dev033-team-accessibility.json](../docs/planning/evidence/dev033-team-accessibility.json).

- Implementation brief: [Reserve workload limits atomically](tasks/DEV-010.md).

### DEV-011

**Implement durable jobs, leases and outbox**

**Description:** Atomically commit admission, immutable snapshot, reservation and outbox event; fence stale workers and deduplicate events. Persist cleanup status separately from run outcome.

State: **Done**. Original release: R0. Package: PC-03. Responsible discipline: Platform. Relative size: M.

- Current subset: Implemented row-locked active lease/fence checks with current time after lock waits; explicit pre/post-guarded evidence/check/observation transactions; consistent run-first locking; deadline verification before terminal commit. Existing atomic run/snapshot/reservation/idempotency/events and durable checkpoints are exercised through eleven actual native/database failure boundaries. Reproducible qualification passed 148 tests, including eleven actual native/database failure and expiry boundaries.
- Remaining work: No remaining work identified in the bounded local durable-job/fence/metadata-outbox task. External broker/webhook delivery, hosted failover topology and whole release acceptance remain separate tasks/gates.
- Complete only when: Kill/restart at each state boundary preserves one logical admission, fenced writes and explainable recovery.
- Prerequisites: [DEV-010](#dev-010).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/runner.ts](../apps/api/runner.ts), [apps/api/schedules.ts](../apps/api/schedules.ts), [apps/api/migrations/012_run_events.sql](../apps/api/migrations/012_run_events.sql), [docs/22_local_foundation_integrity.md](../docs/22_local_foundation_integrity.md), [apps/api/run_fence.ts](../apps/api/run_fence.ts), [apps/api/migrations/025_fenced_run_mutations.sql](../apps/api/migrations/025_fenced_run_mutations.sql), [apps/api/job-qualification.ts](../apps/api/job-qualification.ts), [tests/job_recovery_test.py](../tests/job_recovery_test.py), [scripts/qualify_jobs.py](../scripts/qualify_jobs.py), [docs/33_durable_job_and_outbox_recovery.md](../docs/33_durable_job_and_outbox_recovery.md), [docs/planning/evidence/dev011-job-recovery.json](../docs/planning/evidence/dev011-job-recovery.json).

- Implementation brief: [Implement durable jobs, leases and outbox](tasks/DEV-011.md).

### DEV-012

**Redact evidence before durable storage**

**Description:** Validate original volatile input, apply consistent safe aliases, persist original schema verdict and redacted display evidence; record capture gaps and scoped audit.

State: **Done**. Original release: R0. Package: PC-03. Responsible discipline: Platform/security. Relative size: M.

- Current subset: Implemented original-wire validation with stable run-scoped private aliases before durable capture, immutable wire input, bounded fail-closed redaction and cleanup reserve, metadata-only capture diagnostics, blocking integrity gaps, safe validation paths and legacy scrubbing with protected restorable rollback. Native/API/trace/JSON/JUnit/CLI/database/audit/log and assistant sentinel fixtures pass. Reproducible qualification passed 157 engineering tests, plus the separate 35-client/11-server transport matrix and smoke fixture.
- Remaining work: No remaining work identified in the bounded local evidence privacy task. Unknown arbitrary free-text semantic detection is not claimed. Backup lifecycle belongs to DEV-013; complete release and unrelated interactive UI acceptance remain separate.
- Complete only when: Sentinel credentials and identifiers are absent from persisted frames, errors, exports and diagnostics across all tested paths.
- Prerequisites: [DEV-007](#dev-007).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/ocpp16.ts](../apps/api/ocpp16.ts), [apps/api/reports.ts](../apps/api/reports.ts), [apps/api/traces.ts](../apps/api/traces.ts), [apps/api/evidence.ts](../apps/api/evidence.ts), [apps/api/evidence_capture.ts](../apps/api/evidence_capture.ts), [apps/api/evidence_read.ts](../apps/api/evidence_read.ts), [apps/api/migrations/026_evidence_redaction.sql](../apps/api/migrations/026_evidence_redaction.sql), [apps/api/redaction-qualification.ts](../apps/api/redaction-qualification.ts), [tests/evidence_redaction_test.py](../tests/evidence_redaction_test.py), [tests/evidence_peer.mjs](../tests/evidence_peer.mjs), [scripts/qualify_evidence.py](../scripts/qualify_evidence.py), [docs/34_evidence_privacy_and_capture_gaps.md](../docs/34_evidence_privacy_and_capture_gaps.md), [docs/planning/evidence/dev012-evidence-redaction.json](../docs/planning/evidence/dev012-evidence-redaction.json), [docs/planning/evidence/dev012-transport-regression.json](../docs/planning/evidence/dev012-transport-regression.json).

- Implementation brief: [Redact evidence before durable storage](tasks/DEV-012.md).

### DEV-013

**Expire retained evidence and exports**

**Description:** Implement scoped artifact references, retention/deletion jobs, index/blob cleanup and export invalidation using accepted evidence/audit defaults; document local recovery.

State: **Partial**. Original release: R0. Package: PC-03. Responsible discipline: Data/platform. Relative size: M.

- Current subset: Implemented immediate source-bound expiry, transactional 100-run/100-derived/5000-event/audit maintenance, metadata tombstones, repaired-copy cleanup and protocol-index invalidation. Owned private backup creation is journaled before bytes; source deadlines, hashes, permissions, resumable manifest batches and ninety-day tombstones govern recovery/cleanup. Fixed concurrent sweep lock upgrading and cancellation-vs-fence reason races. Qualification passed 173 engineering tests; actual settings loading, keyboard focus and 390px reflow were observed. Workspace settings now preserves a completed sweep receipt across a failed refresh and requires a current read after an uncertain write. Twenty-five handler controls passed. Native Perry and Chrome with Keycloak MFA verified two explicit batches of 5,000 and one audit record, an interrupted response, zero eligible records after recovery and 375 px reflow. At actual Chrome 200% zoom, the settings panel passed keyboard focus, reduced-motion and overflow checks. Three groups of 41 visible text samples measured at least 5.74:1 in light mode and 7.18:1 in dark mode.
- Remaining work: Complete assistive technology, remaining visual states and remaining role and failure coverage before full release acceptance.
- Complete only when: Expiry immediately blocks evidence use; resumable cleanup removes every retained copy within the approved policy.
- Prerequisites: [DEV-012](#dev-012), [DEV-010](#dev-010).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/operations.ts](../apps/api/operations.ts), [apps/api/reports.ts](../apps/api/reports.ts), [apps/api/migrations/027_retention_artifacts.sql](../apps/api/migrations/027_retention_artifacts.sql), [scripts/artifact_retention.py](../scripts/artifact_retention.py), [scripts/local_db.py](../scripts/local_db.py), [scripts/dev_local.py](../scripts/dev_local.py), [tests/retention_recovery_test.py](../tests/retention_recovery_test.py), [tests/test_artifact_retention.py](../tests/test_artifact_retention.py), [scripts/qualify_retention.py](../scripts/qualify_retention.py), [docs/35_retention_artifact_and_recovery_policy.md](../docs/35_retention_artifact_and_recovery_policy.md), [docs/planning/evidence/dev013-retention-recovery.json](../docs/planning/evidence/dev013-retention-recovery.json), [docs/planning/evidence/dev013-settings-review.json](../docs/planning/evidence/dev013-settings-review.json), [docs/implementation/DEV-013-local-recovery.md](../docs/implementation/DEV-013-local-recovery.md), [docs/planning/evidence/dev013-native-retention-recovery.json](../docs/planning/evidence/dev013-native-retention-recovery.json).

- Implementation brief: [Expire retained evidence and exports](tasks/DEV-013.md).

### DEV-014

**Create versioned single-station models**

**Description:** Persist original AC/DC/custom model revisions, EVSE/connector identity mapping and bounded limits; label all created stations simulated.

State: **Partial**. Original release: R0. Package: PC-04. Responsible discipline: Protocol. Relative size: M.

- Current subset: Implemented local-single-model@2 with explicit EVSE/connector/OCPP mapping, kW limits, local AC/DC/Custom compatibility and bounded protocol metadata used by native BootNotification. Model revisions are database-immutable with recorded parent lineage; legacy definitions and prior snapshots stay unchanged. Snapshot v5 seals full model content/fingerprint and dispatch rejects substituted, missing or altered definitions while retaining owned cleanup. Legacy flat request keys resolve original results; new create/revise bindings are separate. Fresh-source local-v1.5 client generation, native CLI and actual create/revise/detail/empty/readonly/station-selection/mobile UI checks are recorded. Full qualification passed 183 engineering tests. Explicit retries now preserve the model draft, exact revision selection and station identity. The editor retains the original save body, parent and idempotency key while the outcome is uncertain. Twenty-seven controlled checks passed. Chrome recovered from three interrupted reads and PostgreSQL confirmed one station linked to the exact model revision. Focus, 375 px and sampled contrast checks passed. Existing model recovery checks now use full original catalog records. All 27 controlled handler cases passed, including authored draft protection.
- Remaining work: Complete light and dark contrast and motion review beyond the tested samples, assistive technology, real-account paths and actual 200-percent zoom for model create/revise/detail/select screens. Electrical dynamics, fleet topology, physical interoperability and other profiles remain separate tasks.
- Complete only when: Changing a model never changes an existing station revision or prior run; invalid combinations are rejected.
- Prerequisites: [DEV-007](#dev-007), [DEV-004](#dev-004).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/catalog_resources.ts](../apps/api/catalog_resources.ts), [apps/api/migrations/011_catalog_and_sites.sql](../apps/api/migrations/011_catalog_and_sites.sql), [apps/api/model_policy.ts](../apps/api/model_policy.ts), [apps/api/migrations/028_model_revisions.sql](../apps/api/migrations/028_model_revisions.sql), [apps/console/catalog.ts](../apps/console/catalog.ts), [tests/model_revisions_test.py](../tests/model_revisions_test.py), [scripts/generate_clients.py](../scripts/generate_clients.py), [scripts/qualification_results.py](../scripts/qualification_results.py), [scripts/qualify_models.py](../scripts/qualify_models.py), [docs/36_model_revisions_and_compatibility.md](../docs/36_model_revisions_and_compatibility.md), [docs/planning/evidence/dev014-model-revisions.json](../docs/planning/evidence/dev014-model-revisions.json), [docs/planning/evidence/dev014-model-ui-review.json](../docs/planning/evidence/dev014-model-ui-review.json), [docs/implementation/DEV-014-local-recovery.md](../docs/implementation/DEV-014-local-recovery.md), [docs/planning/evidence/dev014-local-recovery.json](../docs/planning/evidence/dev014-local-recovery.json), [docs/planning/evidence/dev014-dev050-dev081-model-catalog-recovery.json](../docs/planning/evidence/dev014-dev050-dev081-model-catalog-recovery.json).

- Implementation brief: [Create versioned single-station models](tasks/DEV-014.md).

### DEV-015

**Implement the OCPP 1.6J wire adapter**

**Description:** Use pinned schemas for OCPP-J framing, correlation, validation/errors and reviewed action subset; separate transport identity/sequence from payload fields.

State: **Done**. Original release: R0. Package: PC-04. Responsible discipline: Protocol. Relative size: L.

- Current subset: Seven selected native actions now preserve exact pinned schema identities, original safe fault categories and per-epoch capture-attempt order. Bidirectional trace correlation, offline validation and bounded capture draining share the original-wire evidence contract.
- Remaining work: Bounded DEV-015 engineering scope complete. External/physical transport, other action profiles, whole-release acceptance and shared screen accessibility retain their separate tasks/gates.
- Complete only when: Each approved 1.6 action has positive, expected-negative and recovery evidence tied to its schema revision.
- Prerequisites: [DEV-002](#dev-002), [DEV-004](#dev-004), [DEV-012](#dev-012).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/ocpp16.ts](../apps/api/ocpp16.ts), [apps/api/migrations/029_wire_provenance.sql](../apps/api/migrations/029_wire_provenance.sql), [apps/api/ocpp-action-qualification.ts](../apps/api/ocpp-action-qualification.ts), [tests/ocpp_actions_native.mjs](../tests/ocpp_actions_native.mjs), [tests/wire_provenance_test.py](../tests/wire_provenance_test.py), [scripts/qualify_adapter.py](../scripts/qualify_adapter.py), [docs/37_wire_adapter_provenance.md](../docs/37_wire_adapter_provenance.md), [docs/planning/evidence/dev015-wire-adapter.json](../docs/planning/evidence/dev015-wire-adapter.json), [docs/planning/evidence/dev015-provenance-ui-review.json](../docs/planning/evidence/dev015-provenance-ui-review.json).

- Implementation brief: [Implement the OCPP 1.6J wire adapter](tasks/DEV-015.md).

### DEV-016

**Build the internal reference CSMS**

**Description:** Implement accepted/rejected/error/delay fixtures with visible station/session state, unsupported-action errors and logical-time controls only for synthetic counterparts.

State: **Partial**. Original release: R0. Package: PC-04. Responsible discipline: Protocol. Relative size: L.

- Current subset: Immutable suite-owned reference profiles, original scoped admission seals, deterministic synthetic clocks, bounded selected-action errors/delays, atomic business rejection and fenced retained state are implemented. Friendly suite fields and run-state panels use the neutral UI. The required logical tick remains blank and invalid after draft restoration. A malformed rule is linked to its field. Controlled Chrome at 200% passed 28 checks including keyboard editing and read-only review.
- Remaining work: Complete live execution, authorization and publication checks, full contrast, assistive technology and release acceptance.
- Complete only when: Reference behavior is reproducible by saved revision and cannot affect another run or hide an unsupported action.
- Prerequisites: [DEV-015](#dev-015), [DEV-014](#dev-014).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/reference_csms.ts](../apps/api/reference_csms.ts), [apps/api/reference_policy.ts](../apps/api/reference_policy.ts), [apps/api/migrations/030_reference_fixtures.sql](../apps/api/migrations/030_reference_fixtures.sql), [packages/contracts/reference.ts](../packages/contracts/reference.ts), [apps/console/suite_builder.ts](../apps/console/suite_builder.ts), [apps/console/runs.ts](../apps/console/runs.ts), [tests/reference_fixtures_test.py](../tests/reference_fixtures_test.py), [tests/reference_native.py](../tests/reference_native.py), [scripts/qualify_reference.py](../scripts/qualify_reference.py), [docs/38_internal_reference_fixtures.md](../docs/38_internal_reference_fixtures.md), [docs/planning/evidence/dev016-reference-fixtures.json](../docs/planning/evidence/dev016-reference-fixtures.json), [docs/implementation/DEV-016-reference-zoom.md](../docs/implementation/DEV-016-reference-zoom.md), [docs/planning/evidence/dev016-dev028-dev039-dev047-dev081-workflows.json](../docs/planning/evidence/dev016-dev028-dev039-dev047-dev081-workflows.json).

- Implementation brief: [Build the internal reference CSMS](tasks/DEV-016.md).

### DEV-017

**Connect, boot and maintain a virtual station**

**Description:** Implement accepted/pending/rejected boot, heartbeat and reconnect; station readiness requires accepted observed boot.

State: **Partial**. Original release: R0. Package: PC-04. Responsible discipline: Protocol. Relative size: M.

- Current subset: Original boot replies establish run/epoch-owned readiness; current station reads distinguish history, lease/cancellation/freshness and live socket loss. Serialized wall-time heartbeats and bounded safe boot retries/reconnect execute over owned native sockets. Local-v1.6 retains older client revisions. The native local-v1.34 MFA browser workflow recovered a failed model inventory read and an interrupted station creation receipt using the original body and key. The station detail and investigation mounted at 200% zoom. The internal run used that exact station.
- Remaining work: Complete remaining station list, reconnection, role, keyboard, contrast and assistive technology acceptance. Physical and external provisioning retain separate gates.
- Complete only when: Accepted, pending, rejected and lost-connection cases show observed state and leave no abandoned station connection.
- Prerequisites: [DEV-016](#dev-016).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/station_connection.ts](../apps/api/station_connection.ts), [apps/api/runner.ts](../apps/api/runner.ts), [apps/api/migrations/031_station_connections.sql](../apps/api/migrations/031_station_connections.sql), [apps/api/migrations/032_cancelled_connection_readiness.sql](../apps/api/migrations/032_cancelled_connection_readiness.sql), [tests/station_connections_test.py](../tests/station_connections_test.py), [tests/station_native.py](../tests/station_native.py), [scripts/qualify_connections.py](../scripts/qualify_connections.py), [docs/39_station_connection_observations.md](../docs/39_station_connection_observations.md), [docs/planning/evidence/dev017-station-connections.json](../docs/planning/evidence/dev017-station-connections.json), [docs/planning/evidence/dev017-dev018-dev023-station-report.json](../docs/planning/evidence/dev017-dev018-dev023-station-report.json).

- Implementation brief: [Connect, boot and maintain a virtual station](tasks/DEV-017.md).

### DEV-018

**Complete the internal charging lifecycle**

**Description:** Implement plug/authorize/start/meter/stop with one transaction, explicit units and nondecreasing energy; rejected authorization creates no transaction.

State: **Partial**. Original release: R0. Package: PC-04. Responsible discipline: Protocol. Relative size: L.

- Current subset: Virtual plug/unplug, accepted/rejected/concurrent transaction boundaries, exact decimal Wh/kWh register normalization, nonzero delivered-energy deltas and strict retained session acknowledgment/correlation are implemented; missing effects remain uncertain and cleanup preserves original run outcome. Chrome at actual 200% zoom with reduced motion started an internal run from the original station. The native runner completed the charging lifecycle with 20 frames, a passing gate and completed cleanup.
- Remaining work: Complete remaining rendered accessibility, interrupted cleanup and SCN/AC release acceptance.
- Complete only when: Each session transition has correlated evidence; uncertain or incomplete transactions never become a passing result.
- Prerequisites: [DEV-017](#dev-017).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/runner.ts](../apps/api/runner.ts), [apps/api/insights.ts](../apps/api/insights.ts), [packages/contracts/energy.ts](../packages/contracts/energy.ts), [apps/api/session_evidence.ts](../apps/api/session_evidence.ts), [tests/charging_lifecycle_test.py](../tests/charging_lifecycle_test.py), [scripts/qualify_lifecycle.py](../scripts/qualify_lifecycle.py), [docs/40_charging_lifecycle_contract.md](../docs/40_charging_lifecycle_contract.md), [docs/planning/evidence/dev018-charging-lifecycle.json](../docs/planning/evidence/dev018-charging-lifecycle.json), [docs/planning/evidence/dev018-browser-review.json](../docs/planning/evidence/dev018-browser-review.json), [docs/planning/evidence/dev017-dev018-dev023-station-report.json](../docs/planning/evidence/dev017-dev018-dev023-station-report.json).

- Implementation brief: [Complete the internal charging lifecycle](tasks/DEV-018.md).

### DEV-019

**Author and save typed suite revisions**

**Description:** Implement declarative suite schema, bounded waits/assertions/parameters/seed, immutable revisions and unsupported-action diagnostics. The enhanced canvas comes later.

State: **Partial**. Original release: R0. Package: PC-04. Responsible discipline: Runner. Relative size: M.

- Current subset: Immutable local-suite@2 authoring, scoped non-persisting validation, original JSON import/export, five typed capture-backed assertion kinds, persisted expected negative outcomes, eight unit-typed parameters, sixteen explicit cases and sealed one-input-set admission are implemented. Input-key normalization preserves concurrent idempotent retries; legacy defaults remain 20 frames/six checks. Chrome at 200% zoom with reduced motion passed 28 mounted suite editor checks including seven layouts and seven focus samples. Real quota exhaustion preserved text and keyboard retry saved after space was released. A controlled read refusal preserved the original draft and parent. Suite details and exports require the selected revision. Uncertain saves retain the draft and original retry key. Confirmed saves stay visible after a failed refresh. Passed 28 controlled Chrome checks and five isolated native cases.
- Remaining work: Complete full rendered accessibility acceptance including authenticated 200% zoom and reduced-motion coverage for save and execution; enhanced graph/autosave stays DEV-042. Focused desktop/mobile/light/dark/import/export/save/case-run/error/keyboard and Viewer outage feedback review passed.
- Complete only when: All supported suites round-trip with stable semantics; unsupported or unsafe step sequences fail before dispatch.
- Prerequisites: [DEV-006](#dev-006), [DEV-004](#dev-004).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/console/suite_builder.ts](../apps/console/suite_builder.ts), [packages/contracts/runs.ts](../packages/contracts/runs.ts), [apps/api/run_store.ts](../apps/api/run_store.ts), [packages/contracts/suite_authoring.ts](../packages/contracts/suite_authoring.ts), [apps/api/suite_assertions.ts](../apps/api/suite_assertions.ts), [apps/api/suite_policy.ts](../apps/api/suite_policy.ts), [tests/suite_authoring_test.py](../tests/suite_authoring_test.py), [scripts/qualify_authoring.py](../scripts/qualify_authoring.py), [docs/41_typed_suite_authoring_contract.md](../docs/41_typed_suite_authoring_contract.md), [docs/planning/evidence/dev019-typed-suite-authoring.json](../docs/planning/evidence/dev019-typed-suite-authoring.json), [docs/planning/evidence/dev019-browser-review.json](../docs/planning/evidence/dev019-browser-review.json), [docs/implementation/DEV-042-draft-zoom.md](../docs/implementation/DEV-042-draft-zoom.md), [docs/planning/evidence/dev019-dev042-editor-zoom.json](../docs/planning/evidence/dev019-dev042-editor-zoom.json), [docs/planning/evidence/dev019-dev081-suite-revisions.json](../docs/planning/evidence/dev019-dev081-suite-revisions.json), [docs/implementation/DEV-019-suite-recovery.md](../docs/implementation/DEV-019-suite-recovery.md).

- Implementation brief: [Author and save typed suite revisions](tasks/DEV-019.md).

### DEV-020

**Snapshot and deduplicate run admission**

**Description:** Bind suite, model, target, engine, fixture and schema versions; canonical-body retries return one logical run/reservation, conflicts remain explicit.

State: **Done**. Original release: R0. Package: PC-04. Responsible discipline: Runner. Relative size: M.

- Current subset: Immutable suite/model/target/fixture/schema/engine/policy/seed/budget snapshots with six-way concurrent same-key admission, conflict and lost-response retry qualification.
- Remaining work: No known remaining implementation in this bounded admission task. Preserve these regression cases as new triggers or adapters are added; full release and adjacent task gates remain separate.
- Complete only when: One logical request produces one run using immutable revisions; changed input with the same key conflicts.
- Prerequisites: [DEV-011](#dev-011), [DEV-019](#dev-019), [DEV-014](#dev-014).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/run_store.ts](../apps/api/run_store.ts), [tests/native_api_test.py](../tests/native_api_test.py), [tests/native_api_test.py](../tests/native_api_test.py), [docs/planning/evidence/local-foundation-2026-12-23.json](../docs/planning/evidence/local-foundation-2026-12-23.json).

- Implementation brief: [Snapshot and deduplicate run admission](tasks/DEV-020.md).

### DEV-021

**Execute assertions and classify outcomes**

**Description:** Execute saved suites over the internal charge path; persist per-case expected/actual evidence, required applicability, stable terminal outcome and capture completeness.

State: **Partial**. Original release: R0. Package: PC-04. Responsible discipline: Runner. Relative size: L.

- Current subset: Sealed required assertion IDs/steps/evidence, Passed/Failed/Inconclusive comparisons, explicit no-selection Skipped results and Pending/NotRun/Skipped planned projections are implemented. Missing/substituted/wrong-step/foreign proof blocks qualification; database/worker deadline and terminal guards preserve original outcomes. Focused approved desktop/mobile/keyboard/light/dark browser review completed. Schedule summary/tick reads now use a consistent snapshot. The run result screen links only retained assertion frames. Missing evidence keeps the historical comparison and displays an unavailable label. Chrome at 200% verified exact frame focus and recovery with reduced motion and controlled results. Nineteen controlled legacy result checks passed at 200% zoom after the report inspection integration.
- Remaining work: Complete authenticated rendered coverage, contrast, screen-reader and release acceptance. The mounted browser checks used controlled results.
- Complete only when: A missing required assertion, incomplete capture or uncertain cleanup cannot produce a current passing gate.
- Prerequisites: [DEV-018](#dev-018), [DEV-020](#dev-020).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/runner.ts](../apps/api/runner.ts), [apps/api/reports.ts](../apps/api/reports.ts), [docs/22_local_foundation_integrity.md](../docs/22_local_foundation_integrity.md), [docs/42_assertion_classification_contract.md](../docs/42_assertion_classification_contract.md), [docs/planning/evidence/dev021-assertion-classification.json](../docs/planning/evidence/dev021-assertion-classification.json), [docs/planning/evidence/dev021-browser-review.json](../docs/planning/evidence/dev021-browser-review.json), [tests/assertion_classification_test.py](../tests/assertion_classification_test.py), [apps/api/comparison_store.ts](../apps/api/comparison_store.ts), [docs/implementation/DEV-021-result-zoom.md](../docs/implementation/DEV-021-result-zoom.md), [docs/planning/evidence/dev021-dev022-dev078-dev088-workflows.json](../docs/planning/evidence/dev021-dev022-dev078-dev088-workflows.json), [docs/planning/evidence/dev026-dev081-verified-inspection.json](../docs/planning/evidence/dev026-dev081-verified-inspection.json).

- Implementation brief: [Execute assertions and classify outcomes](tasks/DEV-021.md).

### DEV-022

**Cancel, clean up and recover interrupted runs**

**Description:** Stop admission/dispatch, enforce separate cancellation/cleanup deadlines, reconcile leases on restart and preserve uncertain effects without unsafe retry.

State: **Partial**. Original release: R0. Package: PC-04. Responsible discipline: Runner. Relative size: L.

- Current subset: First durable non-success termination cause is immutable across late cleanup cancellation and actual worker loss. All cleanup protocol/close/drain stages share one recorded 30-second budget; uncertain stop is never blindly replayed. Normal work and expired cleanup capture are fenced. Recovery preserves intent, records a separate reason/audit and reclaims capacity. Additive legacy metadata remains unavailable. Focused browser review fixed NotRun-at-cleanup projection, padded details and focused cancellation feedback. The interrupted result view showed an uncertain cleanup, planned-only stop, blocked gate and unavailable frame notice with keyboard focus at 200% zoom. The controlled mounted workflow passed 19 checks. The run screen checks the signed-in account, environment and current role before submitting cancellation. An uncertain response requires a fresh read. Cleanup and the original termination cause remain separate. Passed 50 controlled browser checks and two disposable native cancellation cases.
- Remaining work: Verify live interrupted cleanup and cancellation coverage, remaining role, contrast and screen-reader checks and SCN/AC release acceptance.
- Complete only when: Cancellation preserves the first terminal cause, attempts bounded cleanup and exposes uncertainty without replaying effects.
- Prerequisites: [DEV-021](#dev-021).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/runner.ts](../apps/api/runner.ts), [apps/api/run_store.ts](../apps/api/run_store.ts), [docs/22_local_foundation_integrity.md](../docs/22_local_foundation_integrity.md), [docs/43_run_termination_and_cleanup_contract.md](../docs/43_run_termination_and_cleanup_contract.md), [docs/planning/evidence/dev022-run-termination.json](../docs/planning/evidence/dev022-run-termination.json), [docs/planning/evidence/dev022-browser-review.json](../docs/planning/evidence/dev022-browser-review.json), [tests/run_termination_test.py](../tests/run_termination_test.py), [apps/api/run_termination.ts](../apps/api/run_termination.ts), [apps/api/migrations/034_run_termination.sql](../apps/api/migrations/034_run_termination.sql), [docs/implementation/DEV-021-result-zoom.md](../docs/implementation/DEV-021-result-zoom.md), [docs/planning/evidence/dev021-dev022-dev078-dev088-workflows.json](../docs/planning/evidence/dev021-dev022-dev078-dev088-workflows.json), [docs/planning/evidence/dev022-dev081-cancellation-and-events.json](../docs/planning/evidence/dev022-dev081-cancellation-and-events.json), [docs/implementation/DEV-022-cancellation-recovery.md](../docs/implementation/DEV-022-cancellation-recovery.md).

- Implementation brief: [Cancel, clean up and recover interrupted runs](tasks/DEV-022.md).

### DEV-023

**Export consistent local machine results**

**Description:** Produce JSON/JUnit plus stable local verification exit status; missing, skipped-required or incomplete evidence cannot yield a passing gate. No SDK/CLI is required for this R0 increment.

State: **Partial**. Original release: R0. Package: PC-04. Responsible discipline: Runner/QA. Relative size: M.

- Current subset: Single-observation API run details and repeatable scoped JSON/JUnit report transactions prevent mixed evidence snapshots. Versioned verification/blocker metadata is shared with the native CLI; exit 0/1/2 distinguishes qualified, obtained blocked and unavailable/malformed/watch-timeout results. Actual terminal classes, pruning interleavings, expiry, export denial, audit rollback, XML safety and six negative native-client responses are qualified. Approved browser review saved/parsed real JSON/JUnit downloads and verified focused revocation denial and refreshed controls. Native local-v1.34 Chrome at 200% zoom refreshed the original run to terminal, then downloaded JSON and JUnit separately. Both files matched the run. The JSON report carried all 20 frames and a passing gate. Report preparation verifies the selected run and source before browser save. Ten isolated native cases covered inspection, export, expiry and scope.
- Remaining work: Complete contrast, screen-reader and remaining SCN/AC/DX acceptance. The historical intermittent loading stall remains without a confirmed cause.
- Complete only when: API, JSON, JUnit and CLI agree on outcome, required evidence, cleanup and current gate for every terminal class.
- Prerequisites: [DEV-021](#dev-021), [DEV-022](#dev-022).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/reports.ts](../apps/api/reports.ts), [apps/cli/main.ts](../apps/cli/main.ts), [docs/22_local_foundation_integrity.md](../docs/22_local_foundation_integrity.md), [docs/44_machine_result_contract.md](../docs/44_machine_result_contract.md), [docs/planning/evidence/dev023-machine-results.json](../docs/planning/evidence/dev023-machine-results.json), [docs/planning/evidence/dev023-browser-review.json](../docs/planning/evidence/dev023-browser-review.json), [tests/result_consistency_test.py](../tests/result_consistency_test.py), [packages/contracts/results.ts](../packages/contracts/results.ts), [docs/planning/evidence/dev017-dev018-dev023-station-report.json](../docs/planning/evidence/dev017-dev018-dev023-station-report.json), [docs/planning/evidence/dev026-dev081-verified-inspection.json](../docs/planning/evidence/dev026-dev081-verified-inspection.json).

- Implementation brief: [Export consistent local machine results](tasks/DEV-023.md).

### DEV-024

**Wire correlated trace investigation**

**Description:** Implement scoped queries/streams, pagination and failure-to-frame/state navigation with preserved filters, connection epochs and completeness indicators.

State: **Partial**. Original release: R0. Package: PC-05. Responsible discipline: Console. Relative size: M.

- Current subset: Persisted scoped committed-identity snapshots, exact filter/page/authority binding, stable pagination, current retention gaps, original request correlation and live/pause event updates work. Exact frame/return navigation and bounded loading/retry are verified through approved browser review. The full checkpoint passed 325 engineering tests and 266 standalone native checks. The mounted trace view now supports stopping a slow read and retrying the same filters or cursor. Failed live refreshes preserve the prior observation. The return policy accepts paused and live trace links after sign-in. Twenty-five UI controls and 16 route checks passed. Native MFA and Chrome at 200% verified both exact request pairs, five frames per page, keyboard access and 20 retained originals. Trace navigation validates the selected filters and suspends stale and expired links. New protocol-bound snapshots retain removed members as explicit gaps without changing the original count. Mixed and unverifiable cursors are rejected. Passed 51 controlled Chrome checks at 200% zoom, 25 recovery cases, 16 namespace cases and 13 isolated native checks including the previously failing pruned-member case.
- Remaining work: Complete remaining contrast, assistive technology, live-update and role coverage, and SCN/AC/DX acceptance. The historical intermittent loading stall still lacks a confirmed cause.
- Complete only when: Investigators reach the correct frame from a failed check; foreign/stale cursors cannot widen the query.
- Prerequisites: [DEV-021](#dev-021), [DEV-012](#dev-012).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/45_trace_investigation_contract.md](../docs/45_trace_investigation_contract.md), [apps/api/traces.ts](../apps/api/traces.ts), [apps/api/migrations/035_trace_snapshots.sql](../apps/api/migrations/035_trace_snapshots.sql), [apps/console/trace_view.ts](../apps/console/trace_view.ts), [apps/console/loading_watchdog.ts](../apps/console/loading_watchdog.ts), [tests/trace_investigation_test.py](../tests/trace_investigation_test.py), [scripts/qualify_traces.py](../scripts/qualify_traces.py), [docs/planning/evidence/dev024-trace-investigation.json](../docs/planning/evidence/dev024-trace-investigation.json), [docs/planning/evidence/dev024-browser-review.json](../docs/planning/evidence/dev024-browser-review.json), [docs/implementation/DEV-024-local-recovery.md](../docs/implementation/DEV-024-local-recovery.md), [docs/planning/evidence/dev024-native-trace-recovery.json](../docs/planning/evidence/dev024-native-trace-recovery.json), [docs/planning/evidence/dev024-dev081-scoped-trace-pages.json](../docs/planning/evidence/dev024-dev081-scoped-trace-pages.json), [docs/implementation/DEV-024-trace-navigation.md](../docs/implementation/DEV-024-trace-navigation.md).

- Implementation brief: [Wire correlated trace investigation](tasks/DEV-024.md).

### DEV-025

**Show evidence-backed internal health**

**Description:** Separate charger/backend Unknown/fresh/Stale states, last-seen and stream-pause indicators; deduplicate internal alerts without configured external notifications.

State: **Partial**. Original release: R0. Package: PC-05. Responsible discipline: Console/platform. Relative size: M.

- Current subset: Independent point-in-time API/database, actual worker, current station and original retained reference-response health is qualified. Negotiated 60-second heartbeat freshness uses 150 seconds; Stale retains the original signal. Scoped original problem projections preserve cause/cleanup/recovery and NotConfigured delivery with zero attempts. The local checkpoint passed 346 engineering tests and 266 standalone native checks, plus approved focused browser recovery/access/mobile review. Health now disables stale navigation, clears denied observations, distinguishes unknown measurements from zero and checks account, role and workspace on recovery. Passed 58 controlled Chrome checks at 200% zoom and two isolated native read cases.
- Remaining work: Operational alert provider adapter, destination/routing, retries and receipt qualification remain deferred/gated under D11. Complete whole-release rendered accessibility, actual browser zoom and SCN-21/AC-21 acceptance.
- Complete only when: Unknown, stale and degraded sources remain distinct; each alert has evidence, deduplication and delivery status.
- Prerequisites: [DEV-017](#dev-017), [DEV-024](#dev-024).
- Owner decision/configuration: D11.
- Inspected source or existing evidence: [docs/46_internal_health_contract.md](../docs/46_internal_health_contract.md), [apps/api/health_observations.ts](../apps/api/health_observations.ts), [apps/console/health_view.ts](../apps/console/health_view.ts), [tests/health_observations_test.py](../tests/health_observations_test.py), [scripts/qualify_health.py](../scripts/qualify_health.py), [docs/planning/evidence/dev025-internal-health.json](../docs/planning/evidence/dev025-internal-health.json), [docs/planning/evidence/dev025-browser-review.json](../docs/planning/evidence/dev025-browser-review.json), [docs/planning/evidence/dev025-dev081-dev106-health-observations.json](../docs/planning/evidence/dev025-dev081-dev106-health-observations.json), [docs/implementation/DEV-025-health-recovery.md](../docs/implementation/DEV-025-health-recovery.md).

- Implementation brief: [Show evidence-backed internal health](tasks/DEV-025.md).

### DEV-026

**Deliver scoped redacted reports and downloads**

**Description:** Render human reports and authorized JSON/JUnit artifacts with manifest/version/source/completeness links; foreign or revoked downloads fail.

State: **Partial**. Original release: R0. Package: PC-05. Responsible discipline: Console/platform. Relative size: M.

- Current subset: Coherent included-evidence inspection, shared source/version/inventory manifests, independent recording completeness and qualification, bounded entitled JSON/JUnit preparation and audited downloads. Actual saved artifacts, body/source failure and explicit retry, revocation, expiry and focus qualified locally; 368 engineering tests and 266 standalone native checks passed. Report feedback now appears beside JSON and JUnit. Both controls share the pending lock and stale selections cannot produce a download. Fourteen controlled Chrome checks at genuine 200% zoom verified visible keyboard retry, exact saved bytes and refused stale responses. The run viewer verifies original scope and inventory before display and binds JSON and JUnit to the selected run. Expiry removes protected evidence and offers explicit reload. Passed 39 controlled Chrome checks at 200% zoom with both original downloads byte-matched and 10 isolated native manifest checks.
- Remaining work: Complete whole SCN-17/AC-17, authenticated browser 200% coverage and full rendered accessibility and release acceptance. Public sharing remains outside this local scope.
- Complete only when: Allowed downloads contain complete redacted evidence; foreign/revoked/expired requests fail at delivery time.
- Prerequisites: [DEV-023](#dev-023), [DEV-013](#dev-013), [DEV-024](#dev-024).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/run_inspection.ts](../apps/api/run_inspection.ts), [apps/api/artifact_manifest.ts](../apps/api/artifact_manifest.ts), [apps/api/reports.ts](../apps/api/reports.ts), [apps/console/report_view.ts](../apps/console/report_view.ts), [packages/contracts/artifacts.ts](../packages/contracts/artifacts.ts), [docs/47_report_manifest_and_delivery_contract.md](../docs/47_report_manifest_and_delivery_contract.md), [docs/planning/evidence/dev026-report-manifests.json](../docs/planning/evidence/dev026-report-manifests.json), [docs/planning/evidence/dev026-browser-review.json](../docs/planning/evidence/dev026-browser-review.json), [docs/planning/evidence/dev026-report-recovery-zoom.json](../docs/planning/evidence/dev026-report-recovery-zoom.json), [docs/planning/evidence/dev026-dev081-verified-inspection.json](../docs/planning/evidence/dev026-dev081-verified-inspection.json), [docs/implementation/DEV-026-manifest-recovery.md](../docs/implementation/DEV-026-manifest-recovery.md).

- Implementation brief: [Deliver scoped redacted reports and downloads](tasks/DEV-026.md).

### DEV-027

**Replace shape checks with offline schema validation**

**Description:** Generate supported action forms from the pinned artifact, field-level errors and saved synthetic examples; prove zero send capability in R0.

State: **Partial**. Original release: R0. Package: PC-05. Responsible discipline: Console/protocol. Relative size: M.

- Current subset: 28 private schema-derived request forms, original validated synthetic examples, safe bounded nested field diagnostics, zero-dispatch validation and reusable versioned example files. 130 affected-boundary engineering tests and focused approved browser edit/error/download/import/outage/recovery/access/mobile review passed. The offline playground opens collapsed fields when a user follows an error link. Invalid nested values preserve the JSON draft. The integrated mounted console passed 32 controlled Chrome checks at 200% zoom.
- Remaining work: Complete live schema validation, SCN-23/AC-23, full rendered accessibility and release acceptance. Protocol send remains a separate later scope.
- Complete only when: Every released offline action example passes the pinned validator; missing fields fail without any transport call.
- Prerequisites: [DEV-015](#dev-015), [DEV-006](#dev-006).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/offline_forms.ts](../apps/api/offline_forms.ts), [apps/api/ocpp16.ts](../apps/api/ocpp16.ts), [apps/console/playground.ts](../apps/console/playground.ts), [tests/offline_playground_test.py](../tests/offline_playground_test.py), [docs/48_offline_playground_contract.md](../docs/48_offline_playground_contract.md), [docs/planning/evidence/dev027-offline-playground.json](../docs/planning/evidence/dev027-offline-playground.json), [docs/planning/evidence/dev027-browser-review.json](../docs/planning/evidence/dev027-browser-review.json), [docs/planning/evidence/dev027-dev033-dev078-integrated.json](../docs/planning/evidence/dev027-dev033-dev078-integrated.json), [docs/implementation/DEV-027-playground-zoom.md](../docs/implementation/DEV-027-playground-zoom.md).

- Implementation brief: [Replace shape checks with offline schema validation](tasks/DEV-027.md).

### DEV-028

**Enable the real local first-run console**

**Description:** Connect local access, workspace/environment context, station creation, saved suite, run start, detail and rerun to real /v1 records. Keep public synthetic routes isolated.

State: **Partial**. Original release: R0. Package: PC-05. Responsible discipline: Console. Relative size: L.

- Current subset: Reviewed new-run preparation preserves actual admitted defaults/cases/overrides/no-case input and exact source context; current source/authority/revision checks prevent silent substitution. Account-scoped drafts, safe sign-in return and current-session-only cross-tab recovery implemented. 124 affected tests and isolated real-account email/MFA/onboarding/station/run/repeat/mobile review passed. Six scoped return-route checks preserved station and site filters across the sign-in redirect without replaying a cursor. The checks used browser modules and controlled data. New accounts without memberships go directly to guided setup. The workflow retains the original request across MFA and retries. Existing members retain the chooser. Six route checks and 45 controlled Chrome checks passed.
- Remaining work: Complete browser signup/recovery/enrollment and environment-switch/uncertain-admission/outage matrix, actual 200-percent zoom and full rendered/release acceptance.
- Complete only when: A new verified user completes the real local workflow and recovers from denied, unavailable and stale-state cases.
- Prerequisites: [DEV-008](#dev-008), [DEV-014](#dev-014), [DEV-021](#dev-021), [DEV-024](#dev-024).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/console/runs.ts](../apps/console/runs.ts), [apps/console/auth.ts](../apps/console/auth.ts), [apps/console/onboarding.ts](../apps/console/onboarding.ts), [packages/contracts/console_workflow.ts](../packages/contracts/console_workflow.ts), [docs/49_signed_in_workflow_and_rerun_contract.md](../docs/49_signed_in_workflow_and_rerun_contract.md), [docs/planning/evidence/dev028-console-workflow.json](../docs/planning/evidence/dev028-console-workflow.json), [docs/planning/evidence/dev028-browser-review.json](../docs/planning/evidence/dev028-browser-review.json), [docs/planning/evidence/dev016-dev028-dev039-dev047-dev081-workflows.json](../docs/planning/evidence/dev016-dev028-dev039-dev047-dev081-workflows.json), [docs/planning/evidence/dev071-dev073-guided-onboarding.json](../docs/planning/evidence/dev071-dev073-guided-onboarding.json).

- Implementation brief: [Enable the real local first-run console](tasks/DEV-028.md).

### DEV-029

**Finish the original product-led website**

**Description:** Reuse the owner-selected EV Lab shared visual system system, outcome-led hero, product navigation, original previews and exact coverage labels; every active CTA leads to an available account/demo/docs flow.

State: **Partial**. Original release: R0. Package: PC-17. Responsible discipline: UI/content. Relative size: M.

- Current subset: Original neutral website now has six current-product guides, dedicated SDK/CLI/read-only MCP/skill pages, accurate scoped API/onboarding/troubleshooting/changelog guidance and usable next actions. 72 tests include actual HTTP route/fragment/publication checks and real native/Keycloak execution of both published SDK examples; focused desktop/mobile/keyboard/theme review corrected 320px header overflow. Current selected1.6/201 scope, terminal journal, JSON-only201 vs JSON/JUnit1.6 and CLI limits are corrected in the public copy. Eighteen actual static HTTP methods and four focused browser groups pass, including actual200% and390px; the merged copy/contrast site is active with19 database table hashes and seven protected configurations unchanged.
- Remaining work: Full rendered accessibility/zoom and whole release/publication acceptance; later solution/resource/search/commercial/legal/delivery work remains tracked separately.
- Complete only when: Each public CTA reaches a working flow; every support claim links to accepted coverage and demo data is labelled.
- Prerequisites: [DEV-028](#dev-028).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [scripts/pages.py](../scripts/pages.py), [apps/website](../apps/website), [docs/50_public_product_website_contract.md](../docs/50_public_product_website_contract.md), [scripts/website_content.py](../scripts/website_content.py), [docs/planning/evidence/dev029-public-website.json](../docs/planning/evidence/dev029-public-website.json), [docs/planning/evidence/dev029-browser-review.json](../docs/planning/evidence/dev029-browser-review.json), [docs/planning/evidence/dev029-public-copy.json](../docs/planning/evidence/dev029-public-copy.json), [docs/planning/evidence/dev029-public-css-activation.json](../docs/planning/evidence/dev029-public-css-activation.json).

- Implementation brief: [Finish the original product-led website](tasks/DEV-029.md).

### DEV-030

**Harden the isolated charging preview**

**Description:** Retain Perry/WASM full workflow, failure inspection, reduced-motion static state and explicit synthetic sample report; verify that public previews never call product transports.

State: **Partial**. Original release: R0. Package: PC-17. Responsible discipline: UI/QA. Relative size: M.

- Current subset: Perry/WASM lifecycle, priority pause on hidden/preference/dialog changes, static reduced-motion/manual path, pending disabled initialization, immediate load failure and late recovery implemented. 74 affected tests include actual compiled WASM with transports denied and nine shipped-bridge host cases; isolated real browser completion/failure/report/focus/reset/mobile/asset-outage recovery passed.
- Remaining work: Full cross-origin browser network instrumentation, actual browser motion preference, complete assistive-technology/contrast/zoom and whole release/publication acceptance.
- Complete only when: The public preview completes its workflow without a private API or live target request and remains usable without motion.
- Prerequisites: None.
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/website/src/demo.ts](../apps/website/src/demo.ts), [tests/test_workflow.py](../tests/test_workflow.py), [tests/test_http.py](../tests/test_http.py), [docs/51_isolated_public_preview_contract.md](../docs/51_isolated_public_preview_contract.md), [tests/preview_bridge.mjs](../tests/preview_bridge.mjs), [docs/planning/evidence/dev030-public-preview.json](../docs/planning/evidence/dev030-public-preview.json), [docs/planning/evidence/dev030-browser-review.json](../docs/planning/evidence/dev030-browser-review.json).

- Implementation brief: [Harden the isolated charging preview](tasks/DEV-030.md).

### DEV-031

**Make enquiry availability truthful**

**Description:** Show unconfigured status by default. Implement bounded validation and delivery-result behavior only with a configured approved integration; never show fake success.

State: **Partial**. Original release: R0. Package: PC-17. Responsible discipline: UI/platform. Relative size: M.

- Current subset: Disabled-by-default contact/demo/plan availability, strict input/origin validation, protected fixed local callback, real validated receipts, salted minimal metadata, fenced exact-key retry/rotation/restart handling and bounded budgets implemented. 161 affected tests and isolated actual browser validation/uncertainty/retry/focus/theme/mobile/outage/recovery/final-receipt checks passed.
- Remaining work: D11 external provider/destination/routing/credential activation and qualification; complete pending/edit/availability-focus rendered matrix and full accessibility/zoom/release acceptance.
- Complete only when: Configured delivery produces a real receipt; unavailable or failed delivery never displays success.
- Prerequisites: [DEV-006](#dev-006).
- Owner decision/configuration: D11.
- Inspected source or existing evidence: [scripts/pages.py](../scripts/pages.py), [docs/specs/website.md](../docs/specs/website.md), [docs/52_enquiry_delivery_contract.md](../docs/52_enquiry_delivery_contract.md), [apps/api/enquiries.ts](../apps/api/enquiries.ts), [apps/website/src/enquiries.ts](../apps/website/src/enquiries.ts), [docs/planning/evidence/dev031-enquiry-delivery.json](../docs/planning/evidence/dev031-enquiry-delivery.json), [docs/planning/evidence/dev031-browser-review.json](../docs/planning/evidence/dev031-browser-review.json).

- Implementation brief: [Make enquiry availability truthful](tasks/DEV-031.md).

### DEV-032

**Publish tested local onboarding guidance**

**Description:** Document actual prerequisites and scoped package-manager selection, real account setup, first station/suite/run, evidence and safe recovery; keep fixture identities separate and exclude internal requirements/unavailable installers from customer output.

State: **Partial**. Original release: R0. Package: PC-17. Responsible discipline: Developer experience. Relative size: M.

- Current subset: Published local setup/first-run/recovery guide with scoped npm pin selection. Clean source/dependency/runtime qualification executes documented commands and 68 tests against independent actual application services; the same publicly registered account completes verification/recovery/MFA/onboarding/Passed and Failed runs, reports and restart recovery with preserved evidence/new epochs. Focused 320px/copy/keyboard/theme guide review passed.
- Remaining work: Interactive browser password/authenticator enrollment and complete accessibility/zoom/whole release acceptance; other host/installer compatibility remains separately qualified.
- Complete only when: A new reader completes setup, first run, failure investigation and recovery without undocumented fixtures.
- Prerequisites: [DEV-028](#dev-028), [DEV-026](#dev-026), [DEV-027](#dev-027).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [README.md](../README.md), [docs/17_local_execution_delivery.md](../docs/17_local_execution_delivery.md), [docs/19_identity_and_tenant_onboarding.md](../docs/19_identity_and_tenant_onboarding.md), [docs/53_customer_local_onboarding_contract.md](../docs/53_customer_local_onboarding_contract.md), [scripts/qualify_customer_onboarding.py](../scripts/qualify_customer_onboarding.py), [tests/customer_onboarding_test.py](../tests/customer_onboarding_test.py), [docs/planning/evidence/dev032-customer-onboarding.json](../docs/planning/evidence/dev032-customer-onboarding.json), [docs/planning/evidence/dev032-browser-review.json](../docs/planning/evidence/dev032-browser-review.json).

- Implementation brief: [Publish tested local onboarding guidance](tasks/DEV-032.md).

### DEV-033

**Verify shared operational UI states**

**Description:** Review shared tokens/components, compact list/detail/log paths, loading/empty/error/success, keyboard/focus, screen reader, 200% zoom and mobile layouts on real local screens.

State: **Partial**. Original release: R0. Package: PC-05. Responsible discipline: UI/QA. Relative size: L.

- Current subset: Shared pending/uncertain form controls and focus recovery, Viewer-safe station route, named code/table regions, measured neutral contrast and intermediate header reflow are implemented. 103 affected tests and recorded role/theme/responsive/native-result/error recovery browser observations pass within their stated limits. Separate finite administration phases now record actual native200%, genuine390px/light-dark/reduced-motion static usability, Settings/target/Health states, Team focus and recipient naming corrections, committed-write/list503 recovery and fresh Viewer restrictions. Read-only documentation-viewer14-group search/filter/detail/keyboard/390/theme/actual200/reduced-motion observations are separately pinned; all226 embedded documents have headings and explicit descriptions. Source-derived contrast review found readable stale-result text faded below4.5:1. Four container-opacity declarations were removed; measured muted-on-surface contrast is5.742 light and7.175 dark. A scoped authorization action rule prevents character-level wrapping. Four source-derived contrast regressions and separate finite actual component browser checks pass. Whole rendered/WCAG conformance remains open; static activation is tracked separately. The shared interface passed 126 controlled Chrome checks across three widths and two themes. The installed portal serves the new UI and Keycloak displays EV Lab. Eleven checks covered existing site and HTTP routes. The live UI includes grouped navigation, station status filters and page-scoped run history filters. The preview and installed-version stage each passed 240 controlled Chrome checks. The staged display matched anonymized connection and run states from one real workspace. The live portal passed 41 signed-in Chrome checks with a local MFA administrator. The registration theme guards deferred password fields. The checks covered real station and run filters, three overview widths, both themes and logout. Four-step setup uses the EV Lab identity, scoped progress and shared themes. Tested in Chrome at 200% and 320 CSS pixels with keyboard and reduced motion.
- Remaining work: Complete full screen-reader/assistive-technology and measured whole contrast/compositing, every applicable role/state/account/invitation and loading/network transition, full motion conformance, pointer source-link follow-up and whole release acceptance. Actual200%/reduced-motion results are finite named-screen observations, not a full matrix; original source/evidence backlinks were resolved on disk but not browser-followed outside the static copy.
- Complete only when: Loading, empty, error, success, focus and contrast checks pass on the complete screen matrix with recorded evidence.
- Prerequisites: [DEV-028](#dev-028), [DEV-024](#dev-024), [DEV-026](#dev-026).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/console](../apps/console), [docs/93_ui_ux_guidelines.md](../docs/93_ui_ux_guidelines.md), [tests/test_http.py](../tests/test_http.py), [docs/54_operational_accessibility_contract.md](../docs/54_operational_accessibility_contract.md), [docs/planning/ui_state_matrix.json](../docs/planning/ui_state_matrix.json), [docs/planning/evidence/dev033-ui-states.json](../docs/planning/evidence/dev033-ui-states.json), [docs/planning/evidence/dev033-browser-review.json](../docs/planning/evidence/dev033-browser-review.json), [scripts/qualify_ui_states.py](../scripts/qualify_ui_states.py), [docs/planning/evidence/dev033-team-accessibility.json](../docs/planning/evidence/dev033-team-accessibility.json), [docs/planning/evidence/dev033-docs-viewer.json](../docs/planning/evidence/dev033-docs-viewer.json), [docs/planning/evidence/dev033-stale-contrast.json](../docs/planning/evidence/dev033-stale-contrast.json), [tests/ui_contrast_test.py](../tests/ui_contrast_test.py), [docs/planning/evidence/dev029-public-css-activation.json](../docs/planning/evidence/dev029-public-css-activation.json), [docs/planning/evidence/dev027-dev033-dev078-integrated.json](../docs/planning/evidence/dev027-dev033-dev078-integrated.json), [docs/planning/evidence/dev033-workspace-overview.json](../docs/planning/evidence/dev033-workspace-overview.json), [docs/planning/evidence/dev033-live-workspace.json](../docs/planning/evidence/dev033-live-workspace.json), [docs/planning/evidence/dev071-dev073-guided-onboarding.json](../docs/planning/evidence/dev071-dev073-guided-onboarding.json).

- Implementation brief: [Verify shared operational UI states](tasks/DEV-033.md).

### DEV-034

**Package reproducible local startup and recovery**

**Description:** Wire actual migrate/seed/start/stop/reset tooling, readiness checks, clear port/config errors and isolated data handling. Native services must shut down cleanly without leaving test processes.

State: **Partial**. Original release: R0. Package: PC-05. Responsible discipline: Platform/QA. Relative size: M.

- Current subset: Private coordinator ownership journal, exclusive lock, actual status/stop/explicit orphan recovery and current setup guidance are implemented. Nine real process/data recovery drills and 77 unit/viewer executions pass; actual private dump/isolated restore retains the canary and migration ledger.
- Remaining work: Destructive reset and live restore remain unavailable pending the complete scoped retention/recovery contract. Identity backup and whole release acceptance remain open.
- Complete only when: Startup/restart/stop recover cleanly and never change an unrelated process, cluster or user's data.
- Prerequisites: [DEV-005](#dev-005), [DEV-022](#dev-022), [DEV-013](#dev-013).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [scripts/dev_local.py](../scripts/dev_local.py), [scripts/local_db.py](../scripts/local_db.py), [scripts/identity.py](../scripts/identity.py), [scripts/local_runtime.py](../scripts/local_runtime.py), [scripts/qualify_local_runtime.py](../scripts/qualify_local_runtime.py), [docs/55_local_runtime_recovery_contract.md](../docs/55_local_runtime_recovery_contract.md), [docs/planning/evidence/dev034-local-runtime.json](../docs/planning/evidence/dev034-local-runtime.json).

- Implementation brief: [Package reproducible local startup and recovery](tasks/DEV-034.md).

### DEV-035

**Accept the complete local R0 release**

**Description:** Run the release-qualified R0 scenarios, isolation/redaction/limits/restart and real transport workflow; attach immutable evidence and reviewer findings. Existing preview tests are only regression coverage.

State: **Partial**. Original release: R0. Package: PC-05. Responsible discipline: QA/release. Relative size: L.

- Current subset: Generated an assertion/evidence index for 12 local scenario branches and 14 NFRs. A separate pinned pre-DEV-036 binary completed 1229 passing charges over 600.719 seconds with 8444 read and 24580 capture-to-API visibility samples, no errors or observed overshoot, and recorded sampled resources.
- Remaining work: Close incomplete tasks 001-034; execute and review every required local release assertion, full accessibility and browser display/network checks. Requalify measurements against the final release artifact; the current compatibility-fixed API is a different binary. No full R0/SCN/AC acceptance is recorded.
- Complete only when: Each required R0 assertion has fixture, expected/actual, artifact and reviewer evidence; no unresolved blocking defect remains.
- Prerequisites: [DEV-023](#dev-023), [DEV-024](#dev-024), [DEV-025](#dev-025), [DEV-026](#dev-026), [DEV-027](#dev-027), [DEV-029](#dev-029), [DEV-030](#dev-030), [DEV-031](#dev-031), [DEV-032](#dev-032), [DEV-033](#dev-033), [DEV-034](#dev-034).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/10_delivery_and_acceptance.md](../docs/10_delivery_and_acceptance.md), [docs/05_non_functional_requirements.md](../docs/05_non_functional_requirements.md), [docs/56_local_release_qualification_contract.md](../docs/56_local_release_qualification_contract.md), [scripts/qualify_local_workload.py](../scripts/qualify_local_workload.py), [docs/planning/r0_release_matrix.json](../docs/planning/r0_release_matrix.json), [docs/planning/evidence/dev035-native-workload.json](../docs/planning/evidence/dev035-native-workload.json), [scripts/release_matrix.py](../scripts/release_matrix.py).

- Implementation brief: [Accept the complete local R0 release](tasks/DEV-035.md).


## W2

**Complete real accounts, privacy and sharing**

### DEV-070

**Qualify self-hosted Keycloak integration**

**Description:** Pin stable service/client artifacts; implement supported OIDC interfaces and issuer/subject mappings; reject local development identities outside local mode.

State: **Partial**. Original release: R1. Package: PC-06. Responsible discipline: Identity/platform. Relative size: L.

- Current subset: Local real Keycloak OIDC/PKCE, introspection/UserInfo and stable subject accounts work.
- Remaining work: Complete dependency/outage/recovery/session and hosted configuration qualification.
- Complete only when: Real tokens, issuer/client constraints, logout and outage cases fail closed; fixture identities cannot authenticate remotely.
- Prerequisites: [DEV-035](#dev-035), [DEV-008](#dev-008).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [scripts/identity.py](../scripts/identity.py), [apps/api/auth.ts](../apps/api/auth.ts), [tests/identity_integration.py](../tests/identity_integration.py).

- Implementation brief: [Qualify self-hosted Keycloak integration](tasks/DEV-070.md).

### DEV-071

**Deliver public signup with three login methods**

**Description:** Implement verified email/password, Google and GitHub through Keycloak; isolated workspace setup, safe account linking, recovery and sessions; no manual admission gate.

State: **Partial**. Original release: R1. Package: PC-06. Responsible discipline: Identity/UI. Relative size: L.

- Current subset: Public email signup, verification/recovery and tenant creation work; social broker templates exist. The first local Keycloak account journey now collects organization and workspace details in separate steps, verifies MFA and confirms the returned workspace before proceeding. Controlled browser checks covered the handoff and a lost creation response.
- Remaining work: Activate and qualify Google/GitHub, safe linking and provider failure/recovery after credentials arrive.
- Complete only when: All three real login paths create/access the correct account and tenant without email-only implicit merging.
- Prerequisites: [DEV-070](#dev-070).
- Owner decision/configuration: C01, C02.
- Inspected source or existing evidence: [apps/console/login.ts](../apps/console/login.ts), [apps/console/onboarding.ts](../apps/console/onboarding.ts), [scripts/identity.py](../scripts/identity.py), [docs/planning/evidence/dev071-dev073-guided-onboarding.json](../docs/planning/evidence/dev071-dev073-guided-onboarding.json).

- Implementation brief: [Deliver public signup with three login methods](tasks/DEV-071.md).

### DEV-072

**Require administrator MFA across every login path**

**Description:** Gate new creator and promoted-administrator access on enrolled MFA assurance; optional enrollment for other members. Qualify chosen factors, recovery and revoked sessions.

State: **Partial**. Original release: R1. Package: PC-06. Responsible discipline: Identity/security. Relative size: L.

- Current subset: Creator/admin MFA and persistent optional non-admin MFA work for local password accounts.
- Remaining work: Qualify promotion, recovery, weak sessions and administrator MFA across both social providers.
- Complete only when: No login or stale pre-promotion session bypasses administrator MFA; recovery preserves the platform assurance requirement.
- Prerequisites: [DEV-071](#dev-071).
- Owner decision/configuration: C01.
- Inspected source or existing evidence: [apps/api/auth.ts](../apps/api/auth.ts), [apps/console/onboarding.ts](../apps/console/onboarding.ts), [tests/identity_integration.py](../tests/identity_integration.py).

- Implementation brief: [Require administrator MFA across every login path](tasks/DEV-072.md).

### DEV-073

**Deliver hosted memberships and account administration**

**Description:** Add actual invitation expiry/single use, workspace switching, scoped role changes, profile/session settings and last-admin guards; organization grouping never implies membership.

State: **Partial**. Original release: R1. Package: PC-06. Responsible discipline: Platform/console. Relative size: M.

- Current subset: Recipient-bound invitations, role revisions, workspace switching and last-admin guards exist. Optional team setup creates individual private links for Viewer or Operator recipients. A reload checks membership and does not recreate invitations. Controlled checks covered Viewer, skip and sign-out.
- Remaining work: Complete invitation mail delivery, profile/session administration and full expiry/race/revocation coverage.
- Complete only when: Expired/reused invitations fail, changed roles apply promptly and the last active Administrator cannot be removed.
- Prerequisites: [DEV-072](#dev-072).
- Owner decision/configuration: C02.
- Inspected source or existing evidence: [apps/api/membership.ts](../apps/api/membership.ts), [apps/console/team.ts](../apps/console/team.ts), [apps/console/onboarding.ts](../apps/console/onboarding.ts), [docs/planning/evidence/dev071-dev073-guided-onboarding.json](../docs/planning/evidence/dev071-dev073-guided-onboarding.json).

- Implementation brief: [Deliver hosted memberships and account administration](tasks/DEV-073.md).

### DEV-074

**Implement hosted privacy and deletion controls**

**Description:** Separate optional analytics consent, account versus shared-data ownership, export/deletion status and backup/legal retention; configure owned legal/security-contact content.

State: **Not started**. Original release: R1. Package: PC-06. Responsible discipline: Privacy/platform. Relative size: L.

- Current subset: Account deletion and full privacy controls are not implemented.
- Remaining work: Build own-data export/deletion jobs, shared-data ownership/last-admin safeguards, consent and retention/tombstone behavior.
- Complete only when: Deletion/export are authorized, resumable and scoped; required shared records remain protected and backup policy is explicit.
- Prerequisites: [DEV-073](#dev-073), [DEV-013](#dev-013).
- Owner decision/configuration: D07.
- Inspected source or existing evidence: [docs/specs/product_access.md](../docs/specs/product_access.md), [docs/08_security_and_permissions.md](../docs/08_security_and_permissions.md).

- Implementation brief: [Implement hosted privacy and deletion controls](tasks/DEV-074.md).

### DEV-075

**Release expiring authorized evidence sharing**

**Description:** Implement scoped sharing grants, expiry/revocation and download-time authorization; no public access through predictable artifact URLs.

State: **Not started**. Original release: R1. Package: PC-06. Responsible discipline: Platform/security. Relative size: M.

- Current subset: Reports require current authenticated access; expiring sharing is not delivered.
- Remaining work: Add explicit scope-bound sharing grants, expiry/revocation and delivery-time entitlement checks.
- Complete only when: Expired/revoked/foreign shares cannot resolve or download artifacts; no predictable URL grants access.
- Prerequisites: [DEV-073](#dev-073), [DEV-026](#dev-026).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/observability.md](../docs/specs/observability.md), [docs/specs/product_access.md](../docs/specs/product_access.md).

- Implementation brief: [Release expiring authorized evidence sharing](tasks/DEV-075.md).


## W3

**Complete developer tooling and automation**

### DEV-036

**Generate the reviewed operation catalog**

**Description:** Define stable operation IDs, schemas, scopes, read/write classes, pagination/idempotency and operation lifecycle; generate discovery from reviewed released contracts.

State: **Partial**. Original release: R1. Package: PC-08. Responsible discipline: Developer experience. Relative size: M.

- Current subset: Current local-v1.28 catalog has95 released operations with explicit client dispositions. Exact-operation selection is active in the normal local API/CLI/console, preserving omission defaults and frozen ceilings. Separate controlled25/DOM20, candidate native16, old-server compatibility1, central native16 and corrected-build browser12 groups pass. A missing browser module was repaired with a five-case static-import publication guard. Guarded paired activation preserved19 tables and seven protected configurations; no migration or protocol expansion. Current source discovery is local-v1.30/117 with exact generated client dispositions; the normal installation remains local-v1.28/95. Actual real-MFA117 client checks preserve exact manual ceilings and exclude all four payload-validation operations from MCP even with API grants. A separate actual113-born credential survives the51-to52 upgrade for its original operations but receives403 for new operations; no automatic grant widening occurs.
- Remaining work: Complete success/error/request/response parity for every released operation across every client and whole SCN-28/AC-28/NFR-17 acceptance. Broader browser/role/assistive-technology coverage and registry/hosted distribution remain separate.
- Complete only when: Every released operation has matching schemas and an explicit UI/CLI/SDK/MCP/documentation disposition.
- Prerequisites: [DEV-006](#dev-006), [DEV-023](#dev-023).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [packages/contracts/catalog.ts](../packages/contracts/catalog.ts), [scripts/generate_clients.py](../scripts/generate_clients.py), [packages/clients/parity.json](../packages/clients/parity.json), [docs/57_developer_catalog_discovery_contract.md](../docs/57_developer_catalog_discovery_contract.md), [packages/contracts/client_dispositions.json](../packages/contracts/client_dispositions.json), [tests/catalog_discovery_test.py](../tests/catalog_discovery_test.py), [scripts/qualify_client_discovery.py](../scripts/qualify_client_discovery.py), [docs/planning/evidence/dev036-client-discovery.json](../docs/planning/evidence/dev036-client-discovery.json), [docs/planning/evidence/dev045-journal-developer.json](../docs/planning/evidence/dev045-journal-developer.json), [docs/specs/developer_operation_selection.md](../docs/specs/developer_operation_selection.md), [docs/planning/evidence/dev036-operation-selection.json](../docs/planning/evidence/dev036-operation-selection.json), [packages/contracts/operation_selection.ts](../packages/contracts/operation_selection.ts), [apps/console/operation_selection_ui.ts](../apps/console/operation_selection_ui.ts), [tests/operation_selection_test.py](../tests/operation_selection_test.py), [tests/operation_selection_ui_test.py](../tests/operation_selection_ui_test.py), [tests/test_build_import_graph.py](../tests/test_build_import_graph.py), [docs/planning/evidence/dev036-operation-selection-central.json](../docs/planning/evidence/dev036-operation-selection-central.json), [docs/planning/evidence/dev036-operation-selection-ui.json](../docs/planning/evidence/dev036-operation-selection-ui.json), [docs/planning/evidence/dev036-operation-selection-activation.json](../docs/planning/evidence/dev036-operation-selection-activation.json), [docs/planning/evidence/local-trace-validation-integration.json](../docs/planning/evidence/local-trace-validation-integration.json), [docs/95_local_trace_validation_workflow.md](../docs/95_local_trace_validation_workflow.md).

- Implementation brief: [Generate the reviewed operation catalog](tasks/DEV-036.md).

### DEV-037

**Implement developer credentials and local sign-in storage**

**Description:** Complete show-once grant creation/expiry/revocation/rotation, scoped browser authorization through the selected Keycloak service, OS credential storage and explicit CI service-token precedence.

State: **Partial**. Original release: R1. Package: PC-08. Responsible discipline: Platform/security. Relative size: L.

- Current subset: Scoped show-once grants, real verified/MFA account browser consent, exact loopback/S256/one-use exchange, connected-app self-revocation, native macOS encrypted storage, explicit CI precedence and fixture selection, secret-free status/logout and storage-failure recovery. 165 regression tests, six native OS-store and six pipe cases pass; focused consent denial/mobile/theme/keyboard review recorded.
- Remaining work: Full interactive browser approval and locked-store prompts, complete credential/accessibility/release acceptance and additional OS providers remain unqualified. Local first-party client only; no remote third-party OAuth activation.
- Complete only when: All credential sources obey scope/expiry/revocation, safe precedence and no plaintext or diagnostic fallback leakage.
- Prerequisites: [DEV-036](#dev-036), [DEV-008](#dev-008).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/credentials.ts](../apps/api/credentials.ts), [apps/console/developers.ts](../apps/console/developers.ts), [tests/identity_integration.py](../tests/identity_integration.py), [docs/58_developer_login_and_keyring_contract.md](../docs/58_developer_login_and_keyring_contract.md), [apps/cli/private_process.ts](../apps/cli/private_process.ts), [tests/cli_private_process_native.ts](../tests/cli_private_process_native.ts), [scripts/qualify_cli_pipes.py](../scripts/qualify_cli_pipes.py), [docs/planning/evidence/dev037-private-pipes.json](../docs/planning/evidence/dev037-private-pipes.json), [apps/api/developer_authorization.ts](../apps/api/developer_authorization.ts), [apps/api/migrations/037_developer_authorizations.sql](../apps/api/migrations/037_developer_authorizations.sql), [apps/console/developer_consent.ts](../apps/console/developer_consent.ts), [apps/cli/developer_login.ts](../apps/cli/developer_login.ts), [apps/cli/keyring.ts](../apps/cli/keyring.ts), [tests/developer_authorization_test.py](../tests/developer_authorization_test.py), [scripts/qualify_developer_login.py](../scripts/qualify_developer_login.py), [docs/planning/evidence/dev037-developer-login.json](../docs/planning/evidence/dev037-developer-login.json), [docs/planning/evidence/dev037-native-keyring.json](../docs/planning/evidence/dev037-native-keyring.json), [docs/planning/evidence/dev037-consent-browser.json](../docs/planning/evidence/dev037-consent-browser.json).

- Implementation brief: [Implement developer credentials and local sign-in storage](tasks/DEV-037.md).

### DEV-038

**Ship the discoverable command line**

**Description:** Implement help/schema/human/JSON modes, bounded file/stdin inputs, submit/watch/cancel/export, safe retries and stable exits; qualify each supported OS independently.

State: **Partial**. Original release: R1. Package: PC-08. Responsible discipline: Developer experience. Relative size: L.

- Current subset: Current-host native CLI has exact account-free schema/discovery, command help, default JSON/explicit human tables and qualification, bounded UTF-8 regular-file/stdin input with five-second EOF, pre-authentication generic catalog body validation, original-key replay/conflict, safe typed errors and unchanged gate/JUnit semantics. 138 affected regression tests passed.
- Remaining work: Full every-operation/every-client DX acceptance and D12 supported installer/OS/architecture distribution matrix. Only the actual local macOS source-built binary is qualified; no untested downloads offered.
- Complete only when: DX command/output/exit fixtures pass on each offered OS/architecture; only qualified binaries are downloadable.
- Prerequisites: [DEV-036](#dev-036), [DEV-037](#dev-037), [DEV-023](#dev-023).
- Owner decision/configuration: D12.
- Inspected source or existing evidence: [apps/cli/main.ts](../apps/cli/main.ts), [apps/cli/skills.ts](../apps/cli/skills.ts), [docs/59_discoverable_cli_contract.md](../docs/59_discoverable_cli_contract.md), [apps/cli/input.ts](../apps/cli/input.ts), [apps/cli/output.ts](../apps/cli/output.ts), [apps/cli/call.ts](../apps/cli/call.ts), [tests/cli_contract_test.py](../tests/cli_contract_test.py), [scripts/qualify_discoverable_cli.py](../scripts/qualify_discoverable_cli.py), [docs/planning/evidence/dev038-discoverable-cli.json](../docs/planning/evidence/dev038-discoverable-cli.json).

- Implementation brief: [Ship the discoverable command line](tasks/DEV-038.md).

### DEV-039

**Integrate scheduled and CI-triggered runs**

**Description:** Persist trigger/commit identity, deduplicate schedule ticks and implement non-overlap/misfire semantics plus incomplete-evidence CI failure.

State: **Partial**. Original release: R1. Package: PC-08. Responsible discipline: Runner/platform. Relative size: M.

- Current subset: Durable scoped CI execution/commit identity, cross-key concurrent deduplication and canonical conflicts; caller-supplied provenance in results/UI, current typed CLI/SDK inputs and tested provider-neutral CI example. Scheduled run/tick linkage is atomic; competing/stale/killed/finalizer-failed/dependency-interrupted workers recover the original tick and current authority without catch-up bursts. 193 affected regressions pass, including sixteen owned real-account/native fault cases. The schedule list now opens independently of authoring inventories. In a real-MFA administrator browser, the station read failed and recovered with the draft intact. Exact original-key resolution after a committed create returned one schedule. After a committed keyboard disable with a lost response, an explicit refresh showed revision 2 disabled. PostgreSQL held zero ticks and runs. Passed 29 controls and the 375 px Chrome workflow on local-v1.33 under Node test tooling. The local CI guide and Python and TypeScript examples separate admission from observation. Twenty controlled checks passed. Chrome at 200% showed all four caller-supplied fields, verification notice and failed gate without clipping. Scheduled runs checks current access before changes, requires a fresh selection after credential generation changes and removes stale links. Recent ticks identify their original schedule even outside the 100-row list. Passed 33 controlled browser checks, 35 DOM tests and one namespace check.
- Remaining work: Complete wider role and accessibility checks, live CI deduplication, native CLI, every-client and SCN/AC/release acceptance. Hosted runner access and code-host commit verification remain inactive.
- Complete only when: Duplicate ticks/triggers have one run; revoked access stops admission and incomplete evidence fails CI.
- Prerequisites: [DEV-038](#dev-038), [DEV-011](#dev-011).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/schedules.ts](../apps/api/schedules.ts), [apps/console/schedules.ts](../apps/console/schedules.ts), [docs/60_ci_trigger_and_schedule_recovery_contract.md](../docs/60_ci_trigger_and_schedule_recovery_contract.md), [apps/api/migrations/038_ci_triggers.sql](../apps/api/migrations/038_ci_triggers.sql), [packages/contracts/triggers.ts](../packages/contracts/triggers.ts), [apps/api/run_store.ts](../apps/api/run_store.ts), [tests/ci_schedule_test.py](../tests/ci_schedule_test.py), [tests/schedule_tick_native.ts](../tests/schedule_tick_native.ts), [scripts/ci_run.py](../scripts/ci_run.py), [scripts/qualify_ci_schedule.py](../scripts/qualify_ci_schedule.py), [docs/planning/evidence/dev039-ci-schedule.json](../docs/planning/evidence/dev039-ci-schedule.json), [docs/planning/evidence/dev039-schedule-recovery.json](../docs/planning/evidence/dev039-schedule-recovery.json), [docs/implementation/DEV-039-local-recovery.md](../docs/implementation/DEV-039-local-recovery.md), [docs/planning/evidence/dev016-dev028-dev039-dev047-dev081-workflows.json](../docs/planning/evidence/dev016-dev028-dev039-dev047-dev081-workflows.json), [docs/planning/evidence/dev039-dev081-schedule-history.json](../docs/planning/evidence/dev039-dev081-schedule-history.json), [docs/implementation/DEV-039-schedule-zoom.md](../docs/implementation/DEV-039-schedule-zoom.md).

- Implementation brief: [Integrate scheduled and CI-triggered runs](tasks/DEV-039.md).

### DEV-040

**Deliver inspectable result webhooks**

**Description:** Implement destination approval, supported signing library integration, event IDs, replay-window validation, bounded retry and delivery history. No notification destination is preconfigured.

State: **Partial**. Original release: R1. Package: PC-08. Responsible discipline: Platform/security. Relative size: M.

- Current subset: Human Administrator/MFA approved local aliases, scoped read-grant bindings, original-key/revision controls and reviewed replacement; stable minimal signed result events, fenced durable attempts and five-attempt bounded retry; independent delivery history/exact event inspection and no verdict changes. Native HMAC signing/window checks, protected disabled bootstrap and 90-day payload purge with replay-preventing identity tombstones. 211 affected regressions and eight separate native signature cases passed; focused desktop/mobile/theme/keyboard/unconfigured review corrected heading hierarchy. Result delivery retains readable history during credential outages and checks event, run and binding identity. Uncertain creation retains the original key. Interrupted updates require a fresh read. Passed 44 controlled Chrome checks and three stored-result namespace checks.
- Remaining work: D11 external destination/secrets/routing and actual live delivery acceptance; browser notification/binding submissions, full pointer/AT/zoom/motion/every-role-state and SCN/AC/client/release acceptance. No external receiver is configured.
- Complete only when: Lost responses, duplicate/reordered events and denied destinations produce one explainable delivery outcome without secret leakage.
- Prerequisites: [DEV-036](#dev-036), [DEV-023](#dev-023).
- Owner decision/configuration: D11.
- Inspected source or existing evidence: [docs/specs/automation.md](../docs/specs/automation.md), [docs/61_result_webhook_delivery_contract.md](../docs/61_result_webhook_delivery_contract.md), [apps/api/migrations/039_result_webhooks.sql](../apps/api/migrations/039_result_webhooks.sql), [apps/api/webhook_admin.ts](../apps/api/webhook_admin.ts), [apps/api/webhook_config.ts](../apps/api/webhook_config.ts), [apps/api/webhook_worker.ts](../apps/api/webhook_worker.ts), [packages/contracts/webhook_signature.ts](../packages/contracts/webhook_signature.ts), [apps/console/webhooks.ts](../apps/console/webhooks.ts), [scripts/configure_webhooks.py](../scripts/configure_webhooks.py), [tests/webhook_delivery_test.py](../tests/webhook_delivery_test.py), [tests/webhook_signature_native.ts](../tests/webhook_signature_native.ts), [scripts/qualify_result_webhooks.py](../scripts/qualify_result_webhooks.py), [docs/planning/evidence/dev040-result-webhooks.json](../docs/planning/evidence/dev040-result-webhooks.json), [docs/planning/evidence/dev040-delivery-browser.json](../docs/planning/evidence/dev040-delivery-browser.json), [docs/planning/evidence/dev009-dev040-dev081-delivery-and-targets.json](../docs/planning/evidence/dev009-dev040-dev081-delivery-and-targets.json), [docs/implementation/DEV-040-delivery-recovery.md](../docs/implementation/DEV-040-delivery-recovery.md).

- Implementation brief: [Deliver inspectable result webhooks](tasks/DEV-040.md).

### DEV-041

**Release CLI and API customer guides**

**Description:** Generate released endpoint/CLI docs, auth, async polling, errors/quotas, compatibility and changelog; execute each quickstart against synthetic targets.

State: **Partial**. Original release: R1. Package: PC-17. Responsible discipline: Developer experience. Relative size: M.

- Current subset: Generated local-v1.28/95-operation reference and explicit local-package prerequisites. Separate five clean artifact checks use declared npm10.8.2, Python wheel/sdist and TypeScript tarball without source fallback. The installed-package TypeScript authorization quickstart and Python SDK workflow separately passed against the actual native API with real PKCE/MFA and a public exact seven-operation credential. Package READMEs and public setup now require the TypeScript build before install; no registry publication. Historical89/reference-browser proof remains separate.
- Remaining work: Complete every-operation/client quickstart and full SCN-39/AC-39/release/assistive-technology/zoom acceptance; additional OS/runtime installation matrix and D12 publication/license decisions remain open. Hosted/provider prerequisites stay explicit.
- Complete only when: Every published local quickstart executes; unavailable packages, commands and configuration show accurate prerequisites.
- Prerequisites: [DEV-038](#dev-038), [DEV-039](#dev-039), [DEV-040](#dev-040).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/18_local_operations_and_cli.md](../docs/18_local_operations_and_cli.md), [docs/20_developer_and_fleet_delivery.md](../docs/20_developer_and_fleet_delivery.md), [docs/63_generated_developer_reference_contract.md](../docs/63_generated_developer_reference_contract.md), [scripts/developer_reference.py](../scripts/developer_reference.py), [packages/clients/catalog-provenance.json](../packages/clients/catalog-provenance.json), [docs/planning/evidence/dev041-developer-reference.json](../docs/planning/evidence/dev041-developer-reference.json), [docs/planning/evidence/dev041-reference-browser.json](../docs/planning/evidence/dev041-reference-browser.json), [docs/planning/evidence/dev041-installed-sdk.json](../docs/planning/evidence/dev041-installed-sdk.json), [packages/clients/python/README.md](../packages/clients/python/README.md), [packages/clients/typescript/README.md](../packages/clients/typescript/README.md), [packages/clients/examples/authorization-quickstart.ts](../packages/clients/examples/authorization-quickstart.ts), [tests/sdk_package_install_test.py](../tests/sdk_package_install_test.py).

- Implementation brief: [Release CLI and API customer guides](tasks/DEV-041.md).

### DEV-078

**Ship Python and TypeScript clients**

**Description:** Generate resource models, paging/polling, cancellation, authorized downloads, safe retries and pinned compatibility tests over the released operation catalog.

State: **Partial**. Original release: R2. Package: PC-12. Responsible discipline: Developer experience. Relative size: L.

- Current subset: The original repository-local Python/TypeScript client checkpoint used local-v1.30/117. A frozen native117/schema52 real-MFA workflow passes12 checkpoints with Python, TypeScript12 checks and a dedicated nativeCLI nine calls: exact manual grants, selected local payload validation, review/export, current revocation and old/new read ceilings. The subsequent TypeScript request-bound-only delta has separate seven-case controlled UTF8/transport evidence and inverse source recovery; it is not relabelled a new HTTP run. A separate10-checkpoint compatibility run genuinely mints the old six-operation credential on113/schema51 and preserves that same token/owner/issuer/DB/API endpoint through upgrade to117/schema52, without new-operation inheritance. Both credentials are revoked and owned resources removed. These checks cover specific runtime and package combinations. A focused follow-up restricts raw validateCreate transport in both SDKs to explicit HTTP(S) loopback destinations before token access or body serialization; Python8 and TypeScript10 controlled conditions pass. Prior real-MFA client receipts retain their original source scope. A separate native local-v1.28 to local-v1.32 upgrade passed ten checkpoints on an isolated issuer, database and API port. An original stations.list credential retained its exact grant after migrations 050–054. It received HTTP 403 for trace operations. A separate projection grant worked and both credentials were revoked. The normal installation was preserved. The Python and TypeScript SDKs reject terminal results after the watch deadline. Python supports cooperative cancel_event and bounds each watch read by the remaining time, the configured timeout and ten seconds. TypeScript handles local abort and deadline while waiting for a token or HTTP response. Neither path sends a server cancellation. Passed 18 Python and 20 TypeScript controls, five clean package checks, six discovery checks and the focused transport suite on local-v1.33. Both clients now return bounded, scoped JSON report bytes and metadata in memory. Twenty-one controls passed. A native Keycloak MFA fixture verified the original run, passing gate, evidence completeness and HTTP 401 after revocation with both clients. Python and TypeScript now provide scoped typed session list, page iteration and detail reads. Twenty-four controlled checks passed. Both SDKs read an original 123 Wh attempt and a range starting at its capture in a native MFA fixture. Both denied detail and download after revocation. The scoped Python and TypeScript clients now download original session measurement bytes with the selected range, null gaps and truncation metadata. Twenty-two new controls and 45 report and history regressions passed. Both typed clients now check capture bounds, requested page size and cursor progress before yielding records. Eighteen new cases and 24 typed session regressions passed.
- Remaining work: Qualify live measurement export entitlement, current authority, server pagination, generated response models, remaining download and uncertainty paths, current-account watch behavior and distribution. Keep historical continuity evidence separate.
- Complete only when: Released client/runtime combinations pass cross-client positive/negative fixtures and clean package installation.
- Prerequisites: [DEV-036](#dev-036), [DEV-038](#dev-038).
- Owner decision/configuration: D12.
- Inspected source or existing evidence: [packages/clients/python/evcharginglab/__init__.py](../packages/clients/python/evcharginglab/__init__.py), [packages/clients/typescript/src/index.ts](../packages/clients/typescript/src/index.ts), [tests/sdk_integration.mjs](../tests/sdk_integration.mjs), [docs/planning/evidence/local-trace-validation-integration.json](../docs/planning/evidence/local-trace-validation-integration.json), [docs/95_local_trace_validation_workflow.md](../docs/95_local_trace_validation_workflow.md), [docs/planning/evidence/trace-local-transport.json](../docs/planning/evidence/trace-local-transport.json), [docs/planning/evidence/dev088-normal-credential-continuity.json](../docs/planning/evidence/dev088-normal-credential-continuity.json), [docs/planning/evidence/dev078-observation-recovery.json](../docs/planning/evidence/dev078-observation-recovery.json), [docs/implementation/DEV-078-local-recovery.md](../docs/implementation/DEV-078-local-recovery.md), [docs/implementation/DEV-078-json-report-download.md](../docs/implementation/DEV-078-json-report-download.md), [docs/planning/evidence/dev049-dev078-native-integration.json](../docs/planning/evidence/dev049-dev078-native-integration.json), [docs/implementation/DEV-078-typed-sessions.md](../docs/implementation/DEV-078-typed-sessions.md), [docs/planning/evidence/dev049-dev078-session-links.json](../docs/planning/evidence/dev049-dev078-session-links.json), [docs/implementation/DEV-078-session-measurement-downloads.md](../docs/implementation/DEV-078-session-measurement-downloads.md), [docs/planning/evidence/dev021-dev022-dev078-dev088-workflows.json](../docs/planning/evidence/dev021-dev022-dev078-dev088-workflows.json), [docs/planning/evidence/dev027-dev033-dev078-integrated.json](../docs/planning/evidence/dev027-dev033-dev078-integrated.json).

- Implementation brief: [Ship Python and TypeScript clients](tasks/DEV-078.md).

### DEV-079

**Implement workspace-scoped read-only MCP**

**Description:** Generate narrowed tool catalogs with consent, pagination, safe evidence links, expiry and revocation; omit and reject writes for read-only grants.

State: **Partial**. Original release: R2. Package: PC-12. Responsible discipline: Developer experience/security. Relative size: L.

- Current subset: Native stateless read-only MCP discovery/calls enforce frozen scoped token grants. Actual real-MFA source117 checks retain old envelope list/get tools while omitting and refusing all four local payload-validation operations, including projection/exportProjection despite valid API grants. This is intentional model-transport exclusion; API access does not imply MCP exposure. A focused follow-up restricts raw validateCreate transport in both SDKs to explicit HTTP(S) loopback destinations before token access or body serialization; Python8 and TypeScript10 controlled conditions pass. Prior real-MFA client receipts retain their original source scope. Read-only tools/list now pages through the current exact grant. Fourteen handler and five client cases passed. Native Perry with a disposable MFA administrator returned 32 tools in pages of 25 and 7. A station-only grant rejected the foreign cursor. Both grants passed the Python station example. Revocation returned HTTP 401.
- Remaining work: Complete connected-app OAuth and consent, remaining domain and selected-client compatibility checks, and full SCN-30 acceptance. Write-capable agent tools remain separately gated.
- Complete only when: Read-only clients cannot invoke writes; consent denial/revocation/foreign scope and bounded-result fixtures pass.
- Prerequisites: [DEV-036](#dev-036), [DEV-037](#dev-037), [DEV-026](#dev-026).
- Owner decision/configuration: D12.
- Inspected source or existing evidence: [apps/api/mcp.ts](../apps/api/mcp.ts), [tests/identity_integration.py](../tests/identity_integration.py), [docs/planning/evidence/local-trace-validation-integration.json](../docs/planning/evidence/local-trace-validation-integration.json), [docs/95_local_trace_validation_workflow.md](../docs/95_local_trace_validation_workflow.md), [docs/planning/evidence/trace-local-transport.json](../docs/planning/evidence/trace-local-transport.json), [docs/implementation/DEV-079-local-discovery.md](../docs/implementation/DEV-079-local-discovery.md), [docs/planning/evidence/dev079-native-discovery.json](../docs/planning/evidence/dev079-native-discovery.json).

- Implementation brief: [Implement workspace-scoped read-only MCP](tasks/DEV-079.md).

### DEV-080

**Publish versioned agent workflow skills**

**Description:** Implement manifest-derived generate-skills output and original install/update/remove guidance for selected agent paths; include provenance, managed-file lifecycle and tested drive/run/investigate/cleanup examples without credentials.

State: **Partial**. Original release: R2. Package: PC-12. Responsible discipline: Developer experience. Relative size: M.

- Current subset: Three original managed skills support generation/update/removal with inventory hashes. The versioned manifest records exact operations and file hashes. An offline installer supports explicit project and user destinations, dry-run, install, update and removal. Twenty-one controls and three native generation checks passed. The native CLI generated all three guides and the installer verified their exact bytes in a disposable project directory.
- Remaining work: Verify selected-agent discovery and execution, additional OS combinations and full release acceptance. Keep distribution, credentials and agent write authority separately gated.
- Complete only when: Install/update/remove preserve unrelated files and generated guidance contains only shipped commands with no credentials.
- Prerequisites: [DEV-038](#dev-038), [DEV-079](#dev-079).
- Owner decision/configuration: D12.
- Inspected source or existing evidence: [apps/cli/skills.ts](../apps/cli/skills.ts), [tests/test_skill_generation.py](../tests/test_skill_generation.py), [scripts/install_local_skills.py](../scripts/install_local_skills.py), [tests/skill_install_offline_test.py](../tests/skill_install_offline_test.py), [docs/implementation/DEV-080-local-installation.md](../docs/implementation/DEV-080-local-installation.md), [docs/planning/evidence/dev080-native-offline-installation.json](../docs/planning/evidence/dev080-native-offline-installation.json).

- Implementation brief: [Publish versioned agent workflow skills](tasks/DEV-080.md).

### DEV-081

**Complete SDK, MCP and skills quickstarts**

**Description:** Release separate client guides, compatibility/changelog and end-to-end examples only for shipped packages; test setup, failure and revoked-access guidance.

State: **Partial**. Original release: R2. Package: PC-17. Responsible discipline: Developer experience. Relative size: M.

- Current subset: Separate SDK, read-only MCP and managed skill guides now cover local installation, operation scopes, failure recovery and revocation. Clean Python and TypeScript installs passed five tests including current catalog parity and 401/404 responses. Four controlled MCP checks exercised the actual message handler. Native skill generation passed three lifecycle checks and all four guide commands. The installed Python and TypeScript examples and the read-only MCP example passed native Perry with real MFA on catalog 133. All stopped after revocation and the API returned 401. The session guide and local quickstart now use executable Python and TypeScript examples for filtered page iteration, exact ranges and null measurements. Sixteen controlled checks and four public guide tests passed. The read-only MCP example offers bounded station paging and the local CLI guide shows explicit cursor recovery. Nine MCP and guide checks, three CLI preparation checks and five discovery regressions passed. The public session guide and local quickstart now include executable Python and TypeScript measurement export examples. Twenty-four controlled cases and four guide regressions passed. The local CI quickstart and /docs/ci include tested two-phase Python and TypeScript examples. Incomplete evidence blocks a pass. The CLI helper cases used a controlled process. The local SDK quickstart explains capture bounds and cursor continuity for typed session pages. Added executable Python and TypeScript read-only trace examples with a separate export permission and a bounded inventory window. The fleet quickstart includes explicit preview, original receipt inspection and revision-only retry examples in Python and TypeScript. Seventeen controlled cases passed. Python and TypeScript examples cover scoped local tariff reads and price preview. Twenty-two controlled checks passed, including Unknown prices and known zero. Python and TypeScript StationTest examples list a bounded window and inspect exact authorization revisions. Passed 22 controlled SDK checks. Python and TypeScript examples cover the five original model catalog filters and exact detail checks for a selected template. Passed 22 controlled SDK cases. Python and TypeScript site examples cover scoped filtered pages, explicit cursor recovery, partial totals, supplied coordinates and selected revision checks. Passed 24 controlled SDK cases. Python and TypeScript station investigation examples use one stationinvestigation.get request and check the released response shape. Passed 13 cases per SDK. Read-only health.get examples preserve current and recorded source statuses, timestamps and bounded navigation. Passed 24 controlled SDK cases. Read-only traces.list examples preserve original snapshot positions, gaps and qualified request links. Passed 24 controlled SDK cases and a Python page traversal against the isolated native API through a fixture. Included-evidence examples use one runs.get read and preserve recording completeness, current qualification and expired evidence failures. Passed 24 controlled cases and native-response checks via a Python fixture. Read-only Python and TypeScript examples resume original run events using the opaque cursor with scope, gaps and termination checks. Passed 12 controls per language. Read-only suite examples page through retained inventory and compare the exact revision and authored definition to the captured list row. Passed 12 controls per language and a separate Python read of four revisions across two disposable native pages. Read-only case examples distinguish latest results from history and label original selection metadata consistency. Passed 12 controls per language and a separate Python Viewer read of three cases in a disposable native lab. Read-only schedule examples preserve independent schedule and tick bounds, distinguish admission from outcomes and retain original run references. Passed 12 controls per language, including released item schemas and separate tick checks. Python and TypeScript internal target examples compare the original 1.6J detail and independently select a returned 2.0.1 revision. Passed 12 controls per language and a Python read with a disposable native adapter. Python and TypeScript examples read original session cost estimates and bind their metadata to the retained attempt. Passed 12 controls per language and a separate Python read of two disposable native estimates.
- Remaining work: Qualify remaining operation examples, client and OS matrix, accessibility and SCN-39/AC-39 release acceptance. Keep registry distribution separate.
- Complete only when: Every offered quickstart succeeds on a clean supported environment and unsupported installs are absent.
- Prerequisites: [DEV-078](#dev-078), [DEV-079](#dev-079), [DEV-080](#dev-080), [DEV-041](#dev-041).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/20_developer_and_fleet_delivery.md](../docs/20_developer_and_fleet_delivery.md), [docs/16_developer_delivery_contracts.md](../docs/16_developer_delivery_contracts.md), [docs/planning/evidence/dev081-local-quickstarts.json](../docs/planning/evidence/dev081-local-quickstarts.json), [docs/quickstarts/local-sdk.md](../docs/quickstarts/local-sdk.md), [docs/quickstarts/local-mcp.md](../docs/quickstarts/local-mcp.md), [docs/quickstarts/local-skills.md](../docs/quickstarts/local-skills.md), [docs/implementation/DEV-081-typed-session-examples.md](../docs/implementation/DEV-081-typed-session-examples.md), [docs/planning/evidence/dev042-dev081-dev091-recovery.json](../docs/planning/evidence/dev042-dev081-dev091-recovery.json), [docs/implementation/DEV-081-cli-mcp-paging.md](../docs/implementation/DEV-081-cli-mcp-paging.md), [docs/quickstarts/local-cli.md](../docs/quickstarts/local-cli.md), [docs/planning/evidence/dev046-dev081-console-and-quickstarts.json](../docs/planning/evidence/dev046-dev081-console-and-quickstarts.json), [docs/planning/evidence/dev048-dev081-site-cursor-and-export-examples.json](../docs/planning/evidence/dev048-dev081-site-cursor-and-export-examples.json), [docs/planning/evidence/dev016-dev028-dev039-dev047-dev081-workflows.json](../docs/planning/evidence/dev016-dev028-dev039-dev047-dev081-workflows.json), [docs/quickstarts/local-ci.md](../docs/quickstarts/local-ci.md), [docs/planning/evidence/dev027-dev033-dev078-integrated.json](../docs/planning/evidence/dev027-dev033-dev078-integrated.json), [docs/planning/evidence/dev045-dev081-dev088-read-recovery.json](../docs/planning/evidence/dev045-dev081-dev088-read-recovery.json), [docs/quickstarts/retained-offline-traces.md](../docs/quickstarts/retained-offline-traces.md), [docs/planning/evidence/dev081-dev091-fleet-retry-and-examples.json](../docs/planning/evidence/dev081-dev091-fleet-retry-and-examples.json), [docs/quickstarts/fleet-client-steps.md](../docs/quickstarts/fleet-client-steps.md), [docs/planning/evidence/dev053-dev081-tariff-recovery.json](../docs/planning/evidence/dev053-dev081-tariff-recovery.json), [docs/quickstarts/local-test-tariffs.md](../docs/quickstarts/local-test-tariffs.md), [docs/planning/evidence/dev052-dev081-dev106-catalog-and-guide.json](../docs/planning/evidence/dev052-dev081-dev106-catalog-and-guide.json), [docs/quickstarts/synthetic-authorization-catalog.md](../docs/quickstarts/synthetic-authorization-catalog.md), [docs/planning/evidence/dev014-dev050-dev081-model-catalog-recovery.json](../docs/planning/evidence/dev014-dev050-dev081-model-catalog-recovery.json), [docs/quickstarts/original-model-catalog.md](../docs/quickstarts/original-model-catalog.md), [docs/planning/evidence/dev048-dev081-site-recovery.json](../docs/planning/evidence/dev048-dev081-site-recovery.json), [docs/quickstarts/local-sites.md](../docs/quickstarts/local-sites.md), [docs/planning/evidence/dev051-dev081-investigation-reads.json](../docs/planning/evidence/dev051-dev081-investigation-reads.json), [docs/quickstarts/station-investigation.md](../docs/quickstarts/station-investigation.md), [docs/planning/evidence/dev025-dev081-dev106-health-observations.json](../docs/planning/evidence/dev025-dev081-dev106-health-observations.json), [docs/quickstarts/local-health.md](../docs/quickstarts/local-health.md), [docs/planning/evidence/dev024-dev081-scoped-trace-pages.json](../docs/planning/evidence/dev024-dev081-scoped-trace-pages.json), [docs/quickstarts/local-traces.md](../docs/quickstarts/local-traces.md), [docs/planning/evidence/dev026-dev081-verified-inspection.json](../docs/planning/evidence/dev026-dev081-verified-inspection.json), [docs/quickstarts/run-inspection.md](../docs/quickstarts/run-inspection.md), [docs/planning/evidence/dev022-dev081-cancellation-and-events.json](../docs/planning/evidence/dev022-dev081-cancellation-and-events.json), [docs/quickstarts/run-events.md](../docs/quickstarts/run-events.md), [docs/planning/evidence/dev019-dev081-suite-revisions.json](../docs/planning/evidence/dev019-dev081-suite-revisions.json), [docs/quickstarts/suite-reads.md](../docs/quickstarts/suite-reads.md), [docs/planning/evidence/dev043-dev081-case-review.json](../docs/planning/evidence/dev043-dev081-case-review.json), [docs/quickstarts/original-case-results.md](../docs/quickstarts/original-case-results.md), [docs/planning/evidence/dev039-dev081-schedule-history.json](../docs/planning/evidence/dev039-dev081-schedule-history.json), [docs/quickstarts/schedule-reads.md](../docs/quickstarts/schedule-reads.md), [docs/planning/evidence/dev009-dev040-dev081-delivery-and-targets.json](../docs/planning/evidence/dev009-dev040-dev081-delivery-and-targets.json), [docs/quickstarts/internal-target-reads.md](../docs/quickstarts/internal-target-reads.md), [docs/planning/evidence/dev049-dev053-dev081-session-cost-recovery.json](../docs/planning/evidence/dev049-dev053-dev081-session-cost-recovery.json), [docs/quickstarts/session-cost-reads.md](../docs/quickstarts/session-cost-reads.md).

- Implementation brief: [Complete SDK, MCP and skills quickstarts](tasks/DEV-081.md).


## W4

**Complete test authoring and fleet operations**

### DEV-042

**Build the visual and declarative workflow editor**

**Description:** Use one typed graph/file schema for nodes/templates/tags, validation, accessible editing, autosave/conflicts and immutable saved-run revisions.

State: **Partial**. Original release: R1. Package: PC-09. Responsible discipline: UI/runner. Relative size: L.

- Current subset: Qualified finite local-suite@3 graph/file equivalence, original templates/tags, accessible stable-reference node editing, explicit account/environment tab draft recovery, delayed-response preservation and concurrent immutable-parent conflict protection. Separate finite production-module UI-only browser observations cover natural keyboard reference protection/reorder, malformed JSON and explicit invalid-tab restore, discard status focus, opaque-origin denied-storage in-memory retention/failed Retry, actual200% and genuine390px light/dark nodes/code/diagnostics. No API validation/save/run or authentication result is inferred from that static host. Local tab recovery protects unread and unreviewed records on storage regrant, preserves the parent and returns focus after retry. A late import or an unconfirmed save cannot replace or erase the draft. Twenty-nine controlled cases passed. Chrome at 200% zoom with reduced motion passed 28 mounted suite editor checks including seven layouts and seven focus samples. Real quota exhaustion preserved text and keyboard retry saved after space was released. A controlled read refusal preserved the original draft and parent. The closed recovery fixture now includes the catalog authorization dependencies and controlled listener. All 29 draft recovery cases passed.
- Remaining work: Server-synchronized draft/ETag collaboration, real browser policy-regrant, simultaneous browsers/every role/state/client, complete AT/contrast/motion and SCN-36/AC-36/release acceptance remain open. Finite UI-only storage-denial and actual200% observations supplement the separate historical native/real-account graph qualification; they do not close full-task acceptance.
- Complete only when: Visual and declarative representations execute identically and cannot silently overwrite a newer saved revision.
- Prerequisites: [DEV-019](#dev-019), [DEV-021](#dev-021).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/console/suite_builder.ts](../apps/console/suite_builder.ts), [packages/contracts/runs.ts](../packages/contracts/runs.ts), [docs/64_visual_workflow_authoring_contract.md](../docs/64_visual_workflow_authoring_contract.md), [apps/console/workflow_draft.ts](../apps/console/workflow_draft.ts), [packages/contracts/workflow.ts](../packages/contracts/workflow.ts), [tests/workflow_authoring_test.py](../tests/workflow_authoring_test.py), [docs/planning/evidence/dev042-workflow-graph.json](../docs/planning/evidence/dev042-workflow-graph.json), [docs/planning/evidence/dev042-graph-browser.json](../docs/planning/evidence/dev042-graph-browser.json), [docs/planning/evidence/dev042-editor-accessibility.json](../docs/planning/evidence/dev042-editor-accessibility.json), [docs/implementation/DEV-042-draft-recovery.md](../docs/implementation/DEV-042-draft-recovery.md), [docs/planning/evidence/dev042-dev081-dev091-recovery.json](../docs/planning/evidence/dev042-dev081-dev091-recovery.json), [docs/implementation/DEV-042-draft-zoom.md](../docs/implementation/DEV-042-draft-zoom.md), [docs/planning/evidence/dev019-dev042-editor-zoom.json](../docs/planning/evidence/dev019-dev042-editor-zoom.json), [docs/planning/evidence/dev026-dev081-verified-inspection.json](../docs/planning/evidence/dev026-dev081-verified-inspection.json).

- Implementation brief: [Build the visual and declarative workflow editor](tasks/DEV-042.md).

### DEV-043

**Add licensed original catalogs and per-case review**

**Description:** Implement module/case selection, source provenance, manual/inconclusive evidence, required skipped behavior, latest versus historical evidence and reviewer withdrawal.

State: **Partial**. Original release: R1. Package: PC-09. Responsible discipline: Protocol/QA. Relative size: L.

- Current subset: Three original local cases bind exact saved definitions and sealed provenance; human Administrator/MFA independent review, append-only conflict/idempotency/withdrawal history and current gate parity across API/lists/reports/CLI/SDK/delivery are implemented. 296 affected tests and focused browser review passed; normal app refreshed to catalog local-v1.19/migration 040. Case history discards superseded responses and mismatched run links. Review and withdrawal preserve the original request after uncertainty and require a fresh read after access or revision conflicts. Passed 36 controlled Chrome checks and five isolated native catalog cases.
- Remaining work: Broader original/licensed module/case coverage and complete SCN-36/AC-36, every-client, rendered accessibility/zoom/motion/role/state and release acceptance remain open. Only one explicitly selected case runs; no module-wide pass or fan-out is offered.
- Complete only when: Required skipped/inconclusive cases block pass; every case identifies source, revision, applicability and evidence.
- Prerequisites: [DEV-042](#dev-042), [DEV-026](#dev-026), [DEV-004](#dev-004).
- Owner decision/configuration: D02.
- Inspected source or existing evidence: [docs/specs/scenario_runs.md](../docs/specs/scenario_runs.md), [docs/65_original_case_catalog_and_review_contract.md](../docs/65_original_case_catalog_and_review_contract.md), [docs/planning/evidence/dev043-case-catalog.json](../docs/planning/evidence/dev043-case-catalog.json), [docs/planning/evidence/dev043-cases-browser.json](../docs/planning/evidence/dev043-cases-browser.json), [docs/planning/evidence/dev043-local-refresh.json](../docs/planning/evidence/dev043-local-refresh.json), [docs/planning/evidence/dev043-dev081-case-review.json](../docs/planning/evidence/dev043-dev081-case-review.json), [docs/implementation/DEV-043-case-review.md](../docs/implementation/DEV-043-case-review.md).

- Implementation brief: [Add licensed original catalogs and per-case review](tasks/DEV-043.md).

### DEV-047

**Build source-separated fleet inventories**

**Description:** Query/filter/sort/page simulated, physical and proxy observations with Never connected, unknown faults, partial-source failures and scope labels.

State: **Partial**. Original release: R1. Package: PC-07. Responsible discipline: Console/platform. Relative size: M.

- Current subset: Scoped source-separated inventory now supports bounded search/model/target/site/tag/connection filters, stable keyset sorting/paging, source availability, unknown faults, explicit saved topology and current observations. Native CLI/Python/TypeScript and current read authority agree. 225 affected tests and focused paging/detail-return/real outage/retry/history/delayed-response/320px/theme/focus browser checks passed; normal app refreshed to local-v1.20 / 40 operations. An expired fleet page offers an explicit restart with the same filters. A denied read clears prior rows and source summaries. Five fleet and six site handler checks passed. Eight controlled Chrome checks passed at 200% zoom. Fleet inventory now verifies scope, query and source counts, suspends stale station links, checks the original role and account on re-entry and restores the exact filters from station detail. Passed 51 controlled Chrome checks at 200% zoom, 11 cursor cases and 11 disposable native regressions. Dependent energy and retry panels passed 41 and 28 controlled checks.
- Remaining work: Physical/proxy adapter observations and mixed successful live-source failures depend on later enrollment/routing. Fault telemetry, actual one-hour cursor aging/pressure and complete SCN-26/AC-26/every-client/role/state/accessibility/remaining zoom/motion/release/performance acceptance remain open.
- Complete only when: Never connected, unknown and partial-source failures remain explicit; inventory does not present demo data as managed devices.
- Prerequisites: [DEV-028](#dev-028), [DEV-025](#dev-025).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/store.ts](../apps/api/store.ts), [apps/console/client.ts](../apps/console/client.ts), [docs/67_source_separated_inventory_contract.md](../docs/67_source_separated_inventory_contract.md), [docs/planning/evidence/dev047-fleet-inventory.json](../docs/planning/evidence/dev047-fleet-inventory.json), [docs/planning/evidence/dev047-fleet-browser.json](../docs/planning/evidence/dev047-fleet-browser.json), [docs/planning/evidence/dev047-local-refresh.json](../docs/planning/evidence/dev047-local-refresh.json), [docs/planning/evidence/dev016-dev028-dev039-dev047-dev081-workflows.json](../docs/planning/evidence/dev016-dev028-dev039-dev047-dev081-workflows.json), [docs/planning/evidence/dev047-fleet-inventory-recovery.json](../docs/planning/evidence/dev047-fleet-inventory-recovery.json), [docs/implementation/DEV-047-inventory-recovery.md](../docs/implementation/DEV-047-inventory-recovery.md).

- Implementation brief: [Build source-separated fleet inventories](tasks/DEV-047.md).

### DEV-048

**Implement sites and accessible maps**

**Description:** Add site CRUD/assignment, filters/favorites/clusters and non-map navigation; absent coordinates remain usable. Mapping/geocoding and partner publication require separate configuration.

State: **Partial**. Original release: R1. Package: PC-07. Responsible discipline: Console/platform. Relative size: L.

- Current subset: Revision-safe virtual site create/get/update, paired coordinate clears, supplied country/operator grouping, guarded archive/restore, explicit atomic station assignments, human-only private favorites and shared filtered/paged offline map/list/clusters. 203 affected tests and focused browser checks passed; normal app refreshed to local-v1.21 / migration 041 with records/configuration retained. Rejected cursors now offer a first-page restart with preserved filters. Stale site and map actions stay disabled until refresh. Six controlled handler tests and two projection tests passed. Chrome at 200% preserved the partial-source query and keyboard focus across a rejected cursor. Site refreshes preserve edited drafts and block stale saves. Failed station queries clear selections and unassignment only allows stations assigned to the selected site. Passed 67 controlled Chrome checks at 200% zoom, 11 cursor cases and 13 disposable native lifecycle regressions.
- Remaining work: Full address/time-zone and managed-site modeling, verified party/publication associations, any external map/geocoder adapter, live cursor aging and pressure under PostgreSQL and complete SCN-26/AC-26/client/role/state/AT/contrast/remaining authenticated zoom and motion/release/performance acceptance.
- Complete only when: Coordinate-free sites remain usable; site changes preserve references and map/list results share the same authorized scope.
- Prerequisites: [DEV-047](#dev-047).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/68_site_lifecycle_and_coordinate_map_contract.md](../docs/68_site_lifecycle_and_coordinate_map_contract.md), [apps/api/site_lifecycle.ts](../apps/api/site_lifecycle.ts), [apps/api/site_query.ts](../apps/api/site_query.ts), [apps/console/site_management.ts](../apps/console/site_management.ts), [packages/ui/site_map.ts](../packages/ui/site_map.ts), [scripts/qualify_site_lifecycle.py](../scripts/qualify_site_lifecycle.py), [docs/planning/evidence/dev048-site-lifecycle.json](../docs/planning/evidence/dev048-site-lifecycle.json), [docs/planning/evidence/dev048-sites-browser.json](../docs/planning/evidence/dev048-sites-browser.json), [docs/planning/evidence/dev048-local-refresh.json](../docs/planning/evidence/dev048-local-refresh.json), [docs/planning/evidence/dev048-dev081-site-cursor-and-export-examples.json](../docs/planning/evidence/dev048-dev081-site-cursor-and-export-examples.json), [docs/planning/evidence/dev048-dev081-site-recovery.json](../docs/planning/evidence/dev048-dev081-site-recovery.json), [docs/implementation/DEV-048-site-recovery.md](../docs/implementation/DEV-048-site-recovery.md).

- Implementation brief: [Implement sites and accessible maps](tasks/DEV-048.md).

### DEV-049

**Expose fleet sessions and power history**

**Description:** Add active/completed list/detail, chart/table/JSON, station/frame links, gap/unknown values and explicit whole-scope versus loaded-data denominators.

State: **Partial**. Original release: R1. Package: PC-07. Responsible discipline: Console/data. Relative size: M.

- Current subset: Scoped retained-attempt paging/detail, original correlated decimal energy/measured-power projection, explicit unknown/gap/price semantics, capture versus payload clocks, shared scatter/table/JSON, source/frame links and entitled audited export. 238 affected tests and focused real-account native/browser checks passed; normal app refreshed to local-v1.22 / 46 operations / unchanged migration 041 with records/configuration retained. Catalog local-v1.33 adds an optional owning run state to the retained-attempt list. Twenty controlled checks, six discovery tests and a real local charging run passed. Chrome verified one Passed attempt with 10 Wh, zero Failed attempts and filter restoration after detail navigation. Local-v1.34 adds an optional observed transaction-state filter with eight values and complete matching counts within bounded input. Twenty-five new controls, 20 existing cases and client discovery passed. Native PostgreSQL, both SDKs and Chrome at 200% verified one acknowledged stop and zero failed stops. The older request kept its original query shape. Scoped session list and attempt links survive sign-in and carry the original query. Eleven controlled sign-in and callback checks passed. The native Keycloak MFA workflow verified sign-in from a ranged attempt link, the scoped return to both selected filters and keyboard access at 200% zoom. Rejected page cursors now offer an explicit first-page restart with unchanged filters. Controlled one-hour expiry, 1,000-entry capacity, restart and exact retry checks passed. Chrome at 200% with controlled responses verified keyboard restart, preserved filters and a refreshed count after the rejected cursor. The retained session detail now clears stale test totals and keeps the original attempt and association explicit through refresh, denial and expiry. Passed 44 controlled browser checks.
- Remaining work: Verify native cursor capacity under load and real-account restart. Complete broader role and source coverage, remaining accessibility and SCN-27/AC-27 acceptance. Physical and proxy adapters and production power authoring require separate approved work.
- Complete only when: Chart/table/JSON agree on units, source, gaps and time range; absent measurements are not zero.
- Prerequisites: [DEV-047](#dev-047), [DEV-024](#dev-024).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/69_session_history_and_measurement_contract.md](../docs/69_session_history_and_measurement_contract.md), [apps/api/session_history.ts](../apps/api/session_history.ts), [apps/api/session_measurements.ts](../apps/api/session_measurements.ts), [apps/console/session_history.ts](../apps/console/session_history.ts), [scripts/qualify_session_history.py](../scripts/qualify_session_history.py), [docs/planning/evidence/dev049-session-history.json](../docs/planning/evidence/dev049-session-history.json), [docs/planning/evidence/dev049-sessions-browser.json](../docs/planning/evidence/dev049-sessions-browser.json), [docs/planning/evidence/dev049-local-refresh.json](../docs/planning/evidence/dev049-local-refresh.json), [docs/implementation/DEV-049-local-session-filters.md](../docs/implementation/DEV-049-local-session-filters.md), [docs/planning/evidence/dev049-session-run-filter.json](../docs/planning/evidence/dev049-session-run-filter.json), [docs/implementation/DEV-049-transaction-state.md](../docs/implementation/DEV-049-transaction-state.md), [docs/planning/evidence/dev049-dev078-native-integration.json](../docs/planning/evidence/dev049-dev078-native-integration.json), [docs/planning/evidence/dev049-session-return.json](../docs/planning/evidence/dev049-session-return.json), [docs/planning/evidence/dev049-dev078-session-links.json](../docs/planning/evidence/dev049-dev078-session-links.json), [docs/planning/evidence/dev049-cursor-recovery.json](../docs/planning/evidence/dev049-cursor-recovery.json), [docs/planning/evidence/dev049-dev053-dev081-session-cost-recovery.json](../docs/planning/evidence/dev049-dev053-dev081-session-cost-recovery.json).

- Implementation brief: [Expose fleet sessions and power history](tasks/DEV-049.md).

### DEV-050

**Publish a reviewed station model catalog**

**Description:** Create original/licensed model metadata/media, filters and immutable prefill revisions; simulated models never imply qualified physical behavior or vendor endorsement.

State: **Partial**. Original release: R1. Package: PC-07. Responsible discipline: Protocol/UI. Relative size: M.

- Current subset: Three project-original AC/DC/custom templates expose finite filters, exact definition/source metadata and an original virtual diagram. Explicit idempotent unchanged-template creation records immutable provenance; authored customization and exact saved-revision station handoff are separate. Legacy model resources/fingerprints and admitted snapshots are preserved. 236 affected tests, focused real-account browser checks and a guarded normal refresh to local-v1.23/49 operations/migration 042 passed. Station model review disables stale choices, verifies the original template and fingerprint and asks before replacing edited drafts. Same-account recovery checks the current role. Passed 65 controlled Chrome checks at 200% zoom and five isolated native catalog regressions.
- Remaining work: Additional D02 protocol/role baselines, licensed external OEM inventory/media if selected, broader catalog families/version rollout and large-catalog performance, complete every-client/role/state/AT/contrast/actual zoom/motion/SCN-26/AC-26 and final release/performance acceptance.
- Complete only when: Only reviewed model properties appear; prefill retains immutable provenance and implies no vendor endorsement.
- Prerequisites: [DEV-014](#dev-014), [DEV-047](#dev-047).
- Owner decision/configuration: D02.
- Inspected source or existing evidence: [apps/api/catalog_resources.ts](../apps/api/catalog_resources.ts), [apps/console/catalog.ts](../apps/console/catalog.ts), [docs/70_original_model_catalog_and_prefill_contract.md](../docs/70_original_model_catalog_and_prefill_contract.md), [apps/api/model_catalog.ts](../apps/api/model_catalog.ts), [apps/api/model_catalog_policy.ts](../apps/api/model_catalog_policy.ts), [packages/contracts/model_catalog.ts](../packages/contracts/model_catalog.ts), [apps/console/model_catalog.ts](../apps/console/model_catalog.ts), [docs/planning/evidence/dev050-model-catalog.json](../docs/planning/evidence/dev050-model-catalog.json), [docs/planning/evidence/dev050-models-browser.json](../docs/planning/evidence/dev050-models-browser.json), [docs/planning/evidence/dev050-local-refresh.json](../docs/planning/evidence/dev050-local-refresh.json), [docs/planning/evidence/dev014-dev050-dev081-model-catalog-recovery.json](../docs/planning/evidence/dev014-dev050-dev081-model-catalog-recovery.json), [docs/implementation/DEV-050-model-catalog-recovery.md](../docs/implementation/DEV-050-model-catalog-recovery.md).

- Implementation brief: [Publish a reviewed station model catalog](tasks/DEV-050.md).

### DEV-051

**Add version-aware station investigation panels**

**Description:** Show available network/connector/configuration/log/diagnostic data and permissioned selected action panels; unsupported or missing tabs explain prerequisites.

State: **Partial**. Original release: R1. Package: PC-07. Responsible discipline: Console/protocol. Relative size: L.

- Current subset: Version-aware read-only investigation separates saved model/labelled legacy normalization, current readiness and historical boot/heartbeat from missing device telemetry. Exact station history counts/newest-ten canonical gates and scoped run/log/session links preserve expiry; additional commands stay unavailable. Current exact operation checks after waits deny revoked service/human access. 269 affected tests and focused actual browser recovery/navigation/Viewer/320px/theme/focus checks passed; normal local-v1.24/50-operation/migration-042 app refreshed with records/configuration retained. Station investigation removes stale navigation during refresh, clears denied observations, verifies exact destinations and expires log links while preserving recorded results. Passed 55 controlled Chrome checks at 200% zoom and five isolated native read cases, including distinct protocol and unsupported-schema outcomes. Read-only station inspection examples verify the selected scope, current versus recorded observations, history ordering and retained evidence links. Passed 26 controlled cases.
- Remaining work: D03 selected authorized commands and separate queued/accepted/observed outcomes; real device diagnostics/firmware/certificates/read-only-write-only properties, continuous connector/fault/physical-network/energy-flow observations and physical uptime; additional protocol/source adapters; complete FR-FLT-006/SCN-27/AC-27/every-client/role/state/AT/contrast/actual zoom/motion and final release/performance acceptance.
- Complete only when: Panels show real available data, explicit unsupported states and final command evidence for selected actions.
- Prerequisites: [DEV-047](#dev-047), [DEV-049](#dev-049), [DEV-043](#dev-043).
- Owner decision/configuration: D03.
- Inspected source or existing evidence: [apps/console/client.ts](../apps/console/client.ts), [apps/api/catalog_resources.ts](../apps/api/catalog_resources.ts), [docs/71_station_investigation_contract.md](../docs/71_station_investigation_contract.md), [apps/api/station_investigation.ts](../apps/api/station_investigation.ts), [apps/console/station_investigation.ts](../apps/console/station_investigation.ts), [docs/planning/evidence/dev051-station-investigation.json](../docs/planning/evidence/dev051-station-investigation.json), [docs/planning/evidence/dev051-investigation-browser.json](../docs/planning/evidence/dev051-investigation-browser.json), [docs/planning/evidence/dev051-local-refresh.json](../docs/planning/evidence/dev051-local-refresh.json), [docs/planning/evidence/dev051-dev106-investigation-and-sites.json](../docs/planning/evidence/dev051-dev106-investigation-and-sites.json), [docs/implementation/DEV-051-investigation-recovery.md](../docs/implementation/DEV-051-investigation-recovery.md), [docs/planning/evidence/dev051-dev081-investigation-reads.json](../docs/planning/evidence/dev051-dev081-investigation-reads.json).

- Implementation brief: [Add version-aware station investigation panels](tasks/DEV-051.md).

### DEV-052

**Implement test authorization catalogs**

**Description:** Separate station/proxy/roaming stores and versioned accepted/blocked/expired/invalid/concurrent-transaction fixtures; cache invalidation remains a separate action.

State: **Partial**. Original release: R1. Package: PC-07. Responsible discipline: Protocol. Relative size: M.

- Current subset: Approved OCPP 1.6J StationTest immutable synthetic catalogs, strict aliases/status/expiry, explicit sealed run selection, native derived expiry/concurrent-start rejection, v4 fenced test-cache reset journal and retained observation UI. Six API/CLI/SDK/read-only MCP operations qualified with 401 affected tests and 89 separate native reference checks; focused actual browser recovery/run/Viewer checks pass. The StationTest catalog verifies exact revisions, preserves newer edits during delayed reads, restores scoped drafts after access recovery and requires explicit alias selection when switching catalogs. Passed 49 controlled Chrome checks at 200% zoom, isolated run selection checks and four disposable native catalog regressions.
- Remaining work: ProxyTest/RoamingTest and additional approved-version adapters; broader cache/local-list/device-command policies; complete FR-FLT-007/SCN-27/AC-27/every-client/role/state/private-mobile/AT/contrast/actual-zoom/motion and release/performance acceptance. No physical ClearCache or offline cache-hit charging claim.
- Complete only when: Expired/blocked/invalid and concurrent-use fixtures behave by version and cannot alter another authorization store.
- Prerequisites: [DEV-047](#dev-047), [DEV-043](#dev-043).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [apps/api/reference_csms.ts](../apps/api/reference_csms.ts), [packages/contracts/runs.ts](../packages/contracts/runs.ts), [docs/72_synthetic_authorization_catalog_contract.md](../docs/72_synthetic_authorization_catalog_contract.md), [docs/planning/evidence/dev052-authorization-baseline-preparation.json](../docs/planning/evidence/dev052-authorization-baseline-preparation.json), [apps/api/authorization_catalog.ts](../apps/api/authorization_catalog.ts), [apps/api/authorization_runtime.ts](../apps/api/authorization_runtime.ts), [apps/api/migrations/043_synthetic_authorization_catalog.sql](../apps/api/migrations/043_synthetic_authorization_catalog.sql), [tests/authorization_catalog_test.py](../tests/authorization_catalog_test.py), [tests/authorization_authority_test.py](../tests/authorization_authority_test.py), [tests/authorization_developer_parity_test.py](../tests/authorization_developer_parity_test.py), [packages/clients/examples/authorization-quickstart.ts](../packages/clients/examples/authorization-quickstart.ts), [docs/planning/evidence/dev052-authorization-catalog.json](../docs/planning/evidence/dev052-authorization-catalog.json), [docs/planning/evidence/dev052-authorization-browser.json](../docs/planning/evidence/dev052-authorization-browser.json), [docs/planning/evidence/dev052-parallel-ui.json](../docs/planning/evidence/dev052-parallel-ui.json), [docs/planning/evidence/dev052-local-refresh.json](../docs/planning/evidence/dev052-local-refresh.json), [docs/planning/evidence/dev052-dev081-dev106-catalog-and-guide.json](../docs/planning/evidence/dev052-dev081-dev106-catalog-and-guide.json), [docs/implementation/DEV-052-catalog-recovery.md](../docs/implementation/DEV-052-catalog-recovery.md).

- Implementation brief: [Implement test authorization catalogs](tasks/DEV-052.md).

### DEV-053

**Add basic test tariff cost breakdowns**

**Description:** Implement version-scoped tariffs, associations, decimal energy/time examples and unknown-price states; changing party invalidates incompatible associations.

State: **Partial**. Original release: R1. Package: PC-07. Responsible discipline: Data/protocol. Relative size: M.

- Current subset: Original immutable StationTest tariff and connector-association revisions, append-only retirement, scoped current bindings, exact digit-string arithmetic and original retained-session Known/Unknown preview plus immutable sealing/export/retention. Seventeen API/CLI/SDK/read-only MCP operations qualified with 432 affected tests, 1745 separate native arithmetic and 89 native reference checks. Focused real-account browser recovery/Viewer/mobile/actual 200% checks are recorded separately; guarded local refresh retained original records and protected configuration. The local tariff editor clears stale previews and disables association saves when a station revision changes or a tariff retires. Passed 49 controlled Chrome checks at 200% and 23 native tariff regressions on an isolated database with the existing local-v1.34 binary. Session estimates distinguish known zero from Unknown, check the original receipt before displaying or downloading and recover interrupted saves with the original key. Passed 44 controlled Chrome checks, 49 tariff editor regressions and three isolated native cases.
- Remaining work: ProxyTest/RoamingTest, live OCPI party/imported tariffs and physical/additional protocol adapters; tiers/parking/demand/proration/multiple taxes/additional currency precision and billing/payment behavior; broader capture/role/state/client/AT/contrast/motion/performance and full FR-FLT-008/SCN-27/AC-27/release acceptance.
- Complete only when: Fixture totals reproduce the selected tariff revision and rounding; missing prices stay unknown, not free.
- Prerequisites: [DEV-049](#dev-049).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/fleet_management.md](../docs/specs/fleet_management.md), [docs/73_test_tariff_cost_contract.md](../docs/73_test_tariff_cost_contract.md), [packages/contracts/test_tariff_math.ts](../packages/contracts/test_tariff_math.ts), [packages/contracts/test_tariffs.ts](../packages/contracts/test_tariffs.ts), [docs/planning/evidence/dev053-exact-arithmetic.json](../docs/planning/evidence/dev053-exact-arithmetic.json), [packages/contracts/test_price_schemas.ts](../packages/contracts/test_price_schemas.ts), [apps/api/test_tariffs.ts](../apps/api/test_tariffs.ts), [apps/api/test_tariff_policy.ts](../apps/api/test_tariff_policy.ts), [apps/api/test_cost_basis.ts](../apps/api/test_cost_basis.ts), [apps/api/test_session_cost.ts](../apps/api/test_session_cost.ts), [apps/api/migrations/044_original_test_tariffs.sql](../apps/api/migrations/044_original_test_tariffs.sql), [apps/console/test_tariffs.ts](../apps/console/test_tariffs.ts), [tests/tariff_cost_test.py](../tests/tariff_cost_test.py), [tests/tariff_developer_parity_test.py](../tests/tariff_developer_parity_test.py), [docs/planning/evidence/dev053-test-tariffs.json](../docs/planning/evidence/dev053-test-tariffs.json), [docs/planning/evidence/dev053-developer-parity.json](../docs/planning/evidence/dev053-developer-parity.json), [docs/planning/evidence/dev053-tariff-browser.json](../docs/planning/evidence/dev053-tariff-browser.json), [docs/planning/evidence/dev053-local-refresh.json](../docs/planning/evidence/dev053-local-refresh.json), [docs/planning/evidence/dev053-dev081-tariff-recovery.json](../docs/planning/evidence/dev053-dev081-tariff-recovery.json), [docs/implementation/DEV-053-tariff-recovery.md](../docs/implementation/DEV-053-tariff-recovery.md), [docs/planning/evidence/dev049-dev053-dev081-session-cost-recovery.json](../docs/planning/evidence/dev049-dev053-dev081-session-cost-recovery.json), [docs/implementation/DEV-053-session-cost-recovery.md](../docs/implementation/DEV-053-session-cost-recovery.md).

- Implementation brief: [Add basic test tariff cost breakdowns](tasks/DEV-053.md).

### DEV-091

**Deploy bounded fleets as durable asynchronous jobs**

**Description:** Preview unique identities/capacity, persist per-item stages, pause/resume/admission stop and retry-only-failed work; browser closure/restart cannot duplicate identities.

State: **Partial**. Original release: R2. Package: PC-14. Responsible discipline: Simulation/platform. Relative size: L.

- Current subset: The Fleet inventory panel previews station identities, model, site and target revisions and available online slots. Durable configuration jobs reserve identities and support pause, resume, stop and retry of failed items. A fresh PostgreSQL test with development sessions verified ten cases including restart, competing submissions, partial stop, and removal of access. Station creation leaves each configuration NeverConnected. A Chrome operator created one station through the mounted panel and saw its detail link. The database confirmed exactly one station. A disposable administrator with real MFA passed eight native Perry local-v1.32 checks. The worker created three distinct virtual stations under one job. Same-key replay returned the original receipt, and changed input and competing reservations returned 409. All three stations remained NeverConnected with zero runs and online reservations. The fleet panel keeps the original request and confirmed deployment ID through interrupted responses. Thirty-two controls and a local-v1.33 real-MFA Chrome workflow passed. The worker was off. An inventory failure, lost create response, failed detail read and lost pause response recovered through explicit actions. One job stopped at revision 3 with three stopped items, zero stations and zero runs. The Partial review now identifies failed stations and preserves the original deployment revision for retry. A failed read after a confirmed retry leaves the receipt visible. Stale, malformed and denied observations disable retry. Twenty-five new cases and 32 existing checks passed with controlled transaction ports. A real PostgreSQL and Perry restart retained the paused original and its receipt. The new process refused resume and retry without original authority. The queued job exposed two failed items. A separate job created two stations with no connections. Chrome verified the failed review and HTTP 409 at 200% zoom. The updated guidance passed 26 retry and 32 recovery controls. Inventory refresh preserves failed-item review. An explicit retry transfers focus to status and background polling preserves unrelated focus. Twenty-eight controlled Chrome checks at 200% zoom passed alongside 58 retry and recovery controls.
- Remaining work: Verify a successful live failed-item retry under valid original authority, remaining role and accessibility coverage and online connection, boot and lifecycle checks under the original quota.
- Complete only when: Concurrent/restarted bulk jobs never duplicate identities or exceed limits; partial success lists actual created/connected items.
- Prerequisites: [DEV-050](#dev-050), [DEV-011](#dev-011), [DEV-010](#dev-010).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/fleet_management.md](../docs/specs/fleet_management.md), [apps/api/run_store.ts](../apps/api/run_store.ts), [docs/planning/evidence/local-history-fleet-integration.json](../docs/planning/evidence/local-history-fleet-integration.json), [docs/implementation-dev091-local-fleet.md](../docs/implementation-dev091-local-fleet.md), [docs/planning/evidence/dev091-local-deployment.json](../docs/planning/evidence/dev091-local-deployment.json), [docs/planning/evidence/dev091-native-fleet-mfa.json](../docs/planning/evidence/dev091-native-fleet-mfa.json), [docs/planning/evidence/dev091-fleet-browser-recovery.json](../docs/planning/evidence/dev091-fleet-browser-recovery.json), [docs/implementation/DEV-091-local-recovery.md](../docs/implementation/DEV-091-local-recovery.md), [docs/implementation/DEV-091-failed-item-retry.md](../docs/implementation/DEV-091-failed-item-retry.md), [docs/planning/evidence/dev091-dev106-fleet-guides.json](../docs/planning/evidence/dev091-dev106-fleet-guides.json), [docs/planning/evidence/dev042-dev081-dev091-recovery.json](../docs/planning/evidence/dev042-dev081-dev091-recovery.json), [docs/planning/evidence/dev081-dev091-fleet-retry-and-examples.json](../docs/planning/evidence/dev081-dev091-fleet-retry-and-examples.json), [docs/implementation/DEV-091-retry-zoom.md](../docs/implementation/DEV-091-retry-zoom.md).

- Implementation brief: [Deploy bounded fleets as durable asynchronous jobs](tasks/DEV-091.md).


## W5

**Deliver read-only Google ADK fleet chat**

### DEV-096

**Explain failed assertions from cited evidence**

**Description:** Retrieve only authorized redacted frames/assertions; distinguish observed facts from suggestions and offer reviewed draft edits without any execution path.

State: **Partial**. Original release: R2. Package: PC-15. Responsible discipline: AI/security. Relative size: L.

- Current subset: Official Google ADK JavaScript SDK runs in a native Perry worker. Private scoped evidence jobs, cited failed-run explanations, redaction, deadlines, cancellation, revocation and expiry pass native loopback-provider qualification.
- Remaining work: Qualify configured live model/provider answer quality, supported runtime distribution and complete AI/release security/accessibility cases; broader evidence and draft-edit acceptance remain unfinished.
- Complete only when: Known failures produce authorized valid citations, No data where needed and no write/arbitrary-query capability.
- Prerequisites: [DEV-026](#dev-026), [DEV-037](#dev-037).
- Owner decision/configuration: D01, C03.
- Inspected source or existing evidence: [apps/assistant/worker.py](../apps/assistant/worker.py), [tests/assistant/test_adk_runner.py](../tests/assistant/test_adk_runner.py), [scripts/qualification/adk-native/main.ts](../scripts/qualification/adk-native/main.ts), [scripts/qualify_adk_js.py](../scripts/qualify_adk_js.py), [scripts/qualification/adk-native/bridge.mjs](../scripts/qualification/adk-native/bridge.mjs), [scripts/qualification/adk-native/bundle-entry.ts](../scripts/qualification/adk-native/bundle-entry.ts), [docs/planning/evidence/adk-js-native-compatibility.json](../docs/planning/evidence/adk-js-native-compatibility.json), [apps/assistant-js/agent.mjs](../apps/assistant-js/agent.mjs), [apps/assistant-js/worker.ts](../apps/assistant-js/worker.ts), [apps/api/assistant.ts](../apps/api/assistant.ts), [apps/api/assistant_evidence.ts](../apps/api/assistant_evidence.ts), [apps/console/assistant.ts](../apps/console/assistant.ts), [scripts/qualify_assistant.py](../scripts/qualify_assistant.py), [tests/assistant_js_native_test.py](../tests/assistant_js_native_test.py), [tests/assistant_api_test.py](../tests/assistant_api_test.py), [docs/planning/evidence/adk-js-worker-and-api.json](../docs/planning/evidence/adk-js-worker-and-api.json), [docs/28_native_adk_js_fleet_insight.md](../docs/28_native_adk_js_fleet_insight.md).

- Implementation brief: [Explain failed assertions from cited evidence](tasks/DEV-096.md).

### DEV-097

**Answer read-only fleet questions with tables and charts**

**Description:** Use reviewed constrained query interfaces, explicit time/denominators/citations and No data states; clarify ambiguous scope and exclude all writes.

State: **Partial**. Original release: R2. Package: PC-15. Responsible discipline: AI/data. Relative size: L.

- Current subset: Private Fleet insight uses four constrained environment evidence views and native ADK JS asynchronous jobs, with validated citations and database-derived accessible tables/charts. Twelve worker/API tests pass using owned loopback model fixtures.
- Remaining work: Complete richer fleet/roaming/time-range question coverage, real configured-model known-answer/security qualification and interactive accessibility/full acceptance. Full conversation history/budgets belong to DEV-098.
- Complete only when: Known-answer/foreign-sentinel fixtures prove scope, units, time, denominators and truthful missing-data behavior.
- Prerequisites: [DEV-047](#dev-047), [DEV-049](#dev-049), [DEV-096](#dev-096).
- Owner decision/configuration: D01, C03.
- Inspected source or existing evidence: [apps/api/insights.ts](../apps/api/insights.ts), [apps/console/insights.ts](../apps/console/insights.ts), [apps/assistant/worker.py](../apps/assistant/worker.py), [apps/api/assistant.ts](../apps/api/assistant.ts), [apps/api/assistant_evidence.ts](../apps/api/assistant_evidence.ts), [apps/console/assistant.ts](../apps/console/assistant.ts), [docs/planning/evidence/adk-js-worker-and-api.json](../docs/planning/evidence/adk-js-worker-and-api.json).

- Implementation brief: [Answer read-only fleet questions with tables and charts](tasks/DEV-097.md).

### DEV-098

**Persist scoped conversation history and AI budgets**

**Description:** Support suggested/new/recent conversations, streaming/cancel/delete, per-turn citation authorization and redaction before model delivery/storage; qualify provider/privacy policies first.

State: **Partial**. Original release: R2. Package: PC-15. Responsible discipline: AI/platform. Relative size: L.

- Current subset: Fleet insight supports private conversations with redacted drafts, current evidence checks, cancellation, deletion and expiry. The approved local policy is 30 days of retention and 50 admitted jobs per person per workspace environment per 30-day window. A protected setup command applies this policy. Fifteen actual development-session PostgreSQL and HTTP checks passed including overlap refusal, redaction, owner isolation, deletion and no-data completion with the worker disabled. Chrome verified draft submission without a model and the retained 1/50 quota after deletion. Controlled checks cover source expiry during delayed reads, workspace lock order, approved successor windows and stale UI responses. The native local-v1.33 Keycloak MFA workflow passed nine HTTP checkpoints with the approved history policy. Chrome verified explicit recovery after interrupted draft and submit receipts, a failed follow-up read and an uncertain deletion. The original bodies and keys matched. One job remained charged, the stored content was cleared and the model stayed off. Nineteen new mounted controls, 44 existing cases and strict TypeScript passed.
- Remaining work: Qualify remaining account roles, in-flight cancellation and expiry, full accessibility and release acceptance. Live provider streaming and trustworthy token or cost receipts require separate configuration.
- Complete only when: Scope switch/revocation prevents context reuse; budget/model failure preserves drafts and incomplete output cannot appear final.
- Prerequisites: [DEV-097](#dev-097).
- Owner decision/configuration: D01, C03.
- Inspected source or existing evidence: [docs/specs/ai_tools.md](../docs/specs/ai_tools.md), [docs/planning/evidence/local-history-fleet-integration.json](../docs/planning/evidence/local-history-fleet-integration.json), [docs/63_conversation_history.md](../docs/63_conversation_history.md), [docs/planning/evidence/dev098-history-job-quota.json](../docs/planning/evidence/dev098-history-job-quota.json), [docs/planning/evidence/dev098-native-history.json](../docs/planning/evidence/dev098-native-history.json), [docs/implementation/DEV-098-recovery.md](../docs/implementation/DEV-098-recovery.md).

- Implementation brief: [Persist scoped conversation history and AI budgets](tasks/DEV-098.md).


## W6

**Qualify OCPP 2.0.1 and selected 1.6 profiles**

### DEV-044

**Pin OCPP 2.0.1 independently**

**Description:** Review STD-02 edition/errata/schemas/license and selected lifecycle/action subset. Do not inherit 1.6J validators or support claims.

State: **Partial**. Original release: R1. Package: PC-18. Responsible discipline: Protocol/licensing. Relative size: Spike.

- Current subset: Independent owner-selected Edition4/November2026/appendicesv1.5 baseline, immutable five-action selection, exact archive/schema/vocabulary/ref guards and private deterministic AOT validator. Historical validator checkpoint passes167 tests plus1844 separate native checks across128 schemas. The guarded validator is now integrated into the qualified local five-action service. A complete source-only locked install separately fetched/generated its own validator, compiled Main/CLI and exercised actual five-action execution and restart without copying normal private outputs.
- Remaining work: Complete wider selected behavior/profile/release acceptance and any newly approved action registry qualification. Full general draft-06 compatibility, full OCPP support/certification and public normative redistribution are not established.
- Complete only when: An immutable independently reviewed manifest and per-action plan exist without inheriting 1.6 coverage.
- Prerequisites: [DEV-035](#dev-035).
- Owner decision/configuration: D02.
- Inspected source or existing evidence: [docs/standards](../docs/standards), [docs/03_capability_and_protocol_coverage.md](../docs/03_capability_and_protocol_coverage.md), [docs/66_ocpp201_independent_baseline_contract.md](../docs/66_ocpp201_independent_baseline_contract.md), [docs/standards/ocpp201-baseline-candidate.json](../docs/standards/ocpp201-baseline-candidate.json), [docs/planning/evidence/dev044-candidate-preparation.json](../docs/planning/evidence/dev044-candidate-preparation.json), [scripts/ocpp201_candidate.py](../scripts/ocpp201_candidate.py), [docs/74_ocpp201_behavior_review_preparation.md](../docs/74_ocpp201_behavior_review_preparation.md), [docs/planning/evidence/dev044-parallel-behavior-preparation.json](../docs/planning/evidence/dev044-parallel-behavior-preparation.json), [docs/standards/ocpp201-local-selection.json](../docs/standards/ocpp201-local-selection.json), [docs/standards/ocpp201-internal-action-selection.json](../docs/standards/ocpp201-internal-action-selection.json), [docs/75_ocpp201_native_validation_contract.md](../docs/75_ocpp201_native_validation_contract.md), [docs/76_ocpp201_internal_lifecycle_contract.md](../docs/76_ocpp201_internal_lifecycle_contract.md), [scripts/ocpp201_schema_guard.py](../scripts/ocpp201_schema_guard.py), [scripts/build_ocpp201_validator.py](../scripts/build_ocpp201_validator.py), [scripts/ocpp201_validator_corpus.py](../scripts/ocpp201_validator_corpus.py), [scripts/qualify_ocpp201_validator.py](../scripts/qualify_ocpp201_validator.py), [tools/ocpp201-validator](../tools/ocpp201-validator), [apps/api/ocpp201_validation.ts](../apps/api/ocpp201_validation.ts), [apps/api/ocpp201-private.d.ts](../apps/api/ocpp201-private.d.ts), [apps/api/ocpp201-validator-qualification.ts](../apps/api/ocpp201-validator-qualification.ts), [tests/ocpp201_validator_guard_test.py](../tests/ocpp201_validator_guard_test.py), [tests/ocpp201_validation_test.py](../tests/ocpp201_validation_test.py), [tests/ocpp201_publication_test.py](../tests/ocpp201_publication_test.py), [docs/planning/evidence/dev044-native-validator.json](../docs/planning/evidence/dev044-native-validator.json), [docs/planning/evidence/dev045-transport-feasibility.json](../docs/planning/evidence/dev045-transport-feasibility.json), [docs/planning/evidence/dev045-behavior-review.json](../docs/planning/evidence/dev045-behavior-review.json), [docs/planning/evidence/dev045-fresh-install.json](../docs/planning/evidence/dev045-fresh-install.json).

- Implementation brief: [Pin OCPP 2.0.1 independently](tasks/DEV-044.md).

### DEV-045

**Qualify virtual OCPP 2.0.1 lifecycle**

**Description:** Implement reviewed Boot/heartbeat and TransactionEvent lifecycle in separate adapters, including rejected, reconnect and interrupted-session cases; connect editor/case evidence.

State: **Partial**. Original release: R1. Package: PC-18. Responsible discipline: Protocol. Relative size: L.

- Current subset: Selected five-action internal OCPP2.0.1 and retained journal are active in the normal real-account local platform on local-v1.28/95 operations/schema049. Journal uses exact read grants, whole-source originals and independent authored comparison reevaluation, separate v1/v2 capability negotiation and private loader-limit discrimination. Separate finite checkpoints: native/Pg12, mountedHTTP34, real-account old94/new95 SDK/nativeCLI/read-onlyMCP9, controlled journal19/workspace26 and18 actual final-browser observation groups. Actual final browser covers retained positive/reconnect/unended/zero-event/failed comparisons,404/410/503 recovery, background focus retention, Viewer,390px/themes/reduced-motion/actual200% and download. Full source-only npm10.8.2 install, private generation, cold Main/CLI/site builds, default96 checks and real signup/verification/recovery/tenant/local charging/audit/restart pass in separate10-step backend and later6-step all-five-action checkpoints. Guarded paired normal refresh preserved hashes of all original records and seven protected configurations, without schema migration or synthetic normal runs. Earlier transport/lifecycle/storage/worker/client/browser/checkpoint counts remain historical and overlap these finite groups; none is a full-task/release total. The workspace clears previous result actions on run changes, offers exact retry after a failed selection and prevents overlapping frame reads. Twenty-six workspace tests and 34 controlled Chrome checks at 200% zoom passed.
- Remaining work: Finish the remaining lifecycle/high-water/profile/recovery, every client/role/state, full rendered accessibility and SCN/AC/release matrix. Live-prefix journal, additional device actions, later protocols and physical/external/provider/hosted work retain their own scopes and gates.
- Complete only when: Positive, rejected, reconnect and interrupted lifecycle branches pass against the selected 2.0.1 baseline.
- Prerequisites: [DEV-044](#dev-044), [DEV-017](#dev-017), [DEV-018](#dev-018), [DEV-021](#dev-021).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/simulation.md](../docs/specs/simulation.md), [docs/standards/ocpp201-internal-action-selection.json](../docs/standards/ocpp201-internal-action-selection.json), [docs/76_ocpp201_internal_lifecycle_contract.md](../docs/76_ocpp201_internal_lifecycle_contract.md), [docs/77_ocpp201_admission_and_evidence_contract.md](../docs/77_ocpp201_admission_and_evidence_contract.md), [docs/78_ocpp201_console_and_results_contract.md](../docs/78_ocpp201_console_and_results_contract.md), [docs/79_ocpp201_control_and_journal_contract.md](../docs/79_ocpp201_control_and_journal_contract.md), [packages/contracts/ocpp201_runtime.ts](../packages/contracts/ocpp201_runtime.ts), [packages/contracts/ocpp201_resources.ts](../packages/contracts/ocpp201_resources.ts), [apps/api/ocpp201_clock.ts](../apps/api/ocpp201_clock.ts), [apps/api/ocpp201_transport.ts](../apps/api/ocpp201_transport.ts), [apps/api/reference_csms201.ts](../apps/api/reference_csms201.ts), [apps/api/runner201.ts](../apps/api/runner201.ts), [apps/api/identity201.ts](../apps/api/identity201.ts), [apps/api/transaction_events201.ts](../apps/api/transaction_events201.ts), [docs/planning/evidence/dev045-engine-foundations.json](../docs/planning/evidence/dev045-engine-foundations.json), [docs/80_ocpp201_assertion_evidence_contract.md](../docs/80_ocpp201_assertion_evidence_contract.md), [docs/81_ocpp201_station_resource_contract.md](../docs/81_ocpp201_station_resource_contract.md), [docs/82_ocpp201_private_retention_contract.md](../docs/82_ocpp201_private_retention_contract.md), [apps/api/ocpp201_resources.ts](../apps/api/ocpp201_resources.ts), [apps/api/ocpp201_stations.ts](../apps/api/ocpp201_stations.ts), [apps/api/ocpp201_admission.ts](../apps/api/ocpp201_admission.ts), [apps/api/ocpp201_journal.ts](../apps/api/ocpp201_journal.ts), [apps/api/evidence201.ts](../apps/api/evidence201.ts), [apps/api/evidence_capture201.ts](../apps/api/evidence_capture201.ts), [apps/api/ocpp201_execution.ts](../apps/api/ocpp201_execution.ts), [apps/api/ocpp201_assertions.ts](../apps/api/ocpp201_assertions.ts), [apps/api/ocpp201_assertion_store.ts](../apps/api/ocpp201_assertion_store.ts), [apps/api/ocpp201_retention.ts](../apps/api/ocpp201_retention.ts), [docs/planning/evidence/dev045-storage-execution.json](../docs/planning/evidence/dev045-storage-execution.json), [docs/planning/evidence/dev045-control-resources.json](../docs/planning/evidence/dev045-control-resources.json), [docs/83_ocpp201_terminal_result_contract.md](../docs/83_ocpp201_terminal_result_contract.md), [docs/84_ocpp201_legacy_namespace_contract.md](../docs/84_ocpp201_legacy_namespace_contract.md), [docs/85_ocpp201_http_and_client_contract.md](../docs/85_ocpp201_http_and_client_contract.md), [docs/planning/evidence/dev045-terminal-results.json](../docs/planning/evidence/dev045-terminal-results.json), [docs/86_ocpp201_worker_observation_contract.md](../docs/86_ocpp201_worker_observation_contract.md), [docs/planning/evidence/dev045-worker-integration.json](../docs/planning/evidence/dev045-worker-integration.json), [docs/planning/evidence/dev045-http-control.json](../docs/planning/evidence/dev045-http-control.json), [docs/87_ocpp201_console_capability_contract.md](../docs/87_ocpp201_console_capability_contract.md), [docs/planning/evidence/dev045-http-capability.json](../docs/planning/evidence/dev045-http-capability.json), [docs/planning/evidence/dev045-developer-parity.json](../docs/planning/evidence/dev045-developer-parity.json), [docs/planning/evidence/dev045-public-ui.json](../docs/planning/evidence/dev045-public-ui.json), [docs/planning/evidence/dev045-private-ui.json](../docs/planning/evidence/dev045-private-ui.json), [docs/planning/evidence/dev045-proxy-ui-regression.json](../docs/planning/evidence/dev045-proxy-ui-regression.json), [docs/planning/evidence/dev045-http-audit.json](../docs/planning/evidence/dev045-http-audit.json), [docs/planning/evidence/dev045-mcp-audit.json](../docs/planning/evidence/dev045-mcp-audit.json), [docs/planning/evidence/dev045-local-refresh.json](../docs/planning/evidence/dev045-local-refresh.json), [docs/88_ocpp201_journal_projection_contract.md](../docs/88_ocpp201_journal_projection_contract.md), [docs/local_selected_standards_bootstrap.md](../docs/local_selected_standards_bootstrap.md), [docs/planning/evidence/dev045-console-followup.json](../docs/planning/evidence/dev045-console-followup.json), [docs/planning/evidence/dev045-selected-bootstrap.json](../docs/planning/evidence/dev045-selected-bootstrap.json), [apps/api/ocpp201_journal_read.ts](../apps/api/ocpp201_journal_read.ts), [apps/api/ocpp201_journal_projection.ts](../apps/api/ocpp201_journal_projection.ts), [packages/contracts/ocpp201_journal_projection.ts](../packages/contracts/ocpp201_journal_projection.ts), [docs/planning/evidence/dev045-journal-native.json](../docs/planning/evidence/dev045-journal-native.json), [docs/planning/evidence/dev045-journal-http.json](../docs/planning/evidence/dev045-journal-http.json), [docs/planning/evidence/dev045-journal-developer.json](../docs/planning/evidence/dev045-journal-developer.json), [docs/planning/evidence/dev045-journal-ui.json](../docs/planning/evidence/dev045-journal-ui.json), [docs/planning/evidence/dev045-fresh-install.json](../docs/planning/evidence/dev045-fresh-install.json), [docs/planning/evidence/dev045-journal-activation.json](../docs/planning/evidence/dev045-journal-activation.json), [docs/planning/evidence/dev045-dev081-dev088-read-recovery.json](../docs/planning/evidence/dev045-dev081-dev088-read-recovery.json), [docs/implementation/DEV-045-workspace-recovery.md](../docs/implementation/DEV-045-workspace-recovery.md).

- Implementation brief: [Qualify virtual OCPP 2.0.1 lifecycle](tasks/DEV-045.md).

### DEV-046

**Qualify selected 2.0.1 device actions**

**Description:** Implement only approved reset/availability/configuration/diagnostics and other individually selected profiles; preserve queued/accepted/observed outcome separation.

State: **Partial**. Original release: R1. Package: PC-18. Responsible discipline: Protocol. Relative size: L.

- Current subset: Earlier component work covered the four approved local device controls, original authority/source/connection/effect/Step/cleanup adapters, authored comparisons, whole retained inventories and closed result/journal contracts. The new journal parser/composer and exact-read service pass129 pure and33 controlled checks, original/shared/differential payload71, UTF8extra3/frame84 and TypeScript; its current public reader passes10 checks separately under Node/PostgreSQL (101.168s) and pinned Perry/PostgreSQL (107.924s) over4 genuine fixedV2 Node-authored workflows. Normal, active Unplug and OfflineReplay derivePassed; Unended remainsBlocked. Independent fingerprints/counts, current read denial/expiry and exact purge-lock orders pass. Separate frozen native retained-history10, actual original factory/supervisor14 and inactive stop/history/order/current-account regressions retain their own recorded scopes. The CurrentAccount delta passes11 actual leaf checks separately under Node and Perry. An ignored original-cap action/acknowledged-lease candidate passes44 controlled and6 actual SQL/socket overlap checks; it is not promoted. Native passive-observer mechanics24 pass without a performance claim. Normal local-v1.28/95 operations/schema049 and protected configurations remain unchanged; all historical failures remain linked in the evidence register. The unmounted journal viewer passes56 controlled DOM cases, exactbrowser4/Node7 closure and TypeScript; finite synthetic Chrome/AX checks cover keyboard paging, stale/access clearing, 320/390-pixel layouts, actual 200-percent zoom, dark desktop and reduced-motion media with no observed defect; actual HTTP/current-IAM and full accessibility remain pending. The ignored original-cap action/lease candidate now passes all20 actual replay/ownership/body-loss/8-pending checkpoints and28 exact negative diagnostics in76.146s. Its narrow replay-callback correction preserves deterministic missing-completion errors while leaving unknown storage and commit uncertainty unchanged. Eighteen closures prove Complete cleanup/online release; two deliberate missing-source cases retain exact uncertainty/held-slot outcomes. All40 physical peers close, no result is sealed, and canonical promotion awaits capacity/effect/native/IAM qualification. Earlier14/20 and15/20 failures remain preserved. The frozen passive await/query attachment separately passes34 controlled mechanics and3 actual Node/PostgreSQL cases (all four controls and two owner denials), with a balanced5798-query first-Set cohort. Native attachment and a native performance fix remain unqualified. Separate original-capacity C61 nowpassesall3actualNode/PostgreSQL/socket checkpoints in148.919s:32Steps+32Commands,64completions,64fullreplays+oldreplay,exactearly65thdenialbeforeDB,61-family completecuts andoriginaldrain/physicalclose/online release. Terminalevent/head andpaidfamilyaccounting areverified; CleaningexactbytesremainNotObserved withthedeclaredlowerbound. Native/currentIAM/D-effect/activation stillunqualified. A separate real-IAM journal run passes6/9 checkpoints, including real administrator MFA fixture membership, invited Viewer and manual service access plus exact issuance400/sibling403 denials. Membership loss/restoration then fails EXACT_PRODUCT_SUCCESS_REQUIRED; the exact positive sub-call was not captured. Owned resources are independently absent and1541 inputs/protected164 unchanged. Full IAM integration remains partial. Separate effect-stop projection32 controls, strict build and constructor-free noargs pass with7 tripwire channels allzero; this proves the closed read-only observer and actual VariableModel behavior only. Six actual actor/SQL/socket effect-stop purposes remain NotRun. The distinct corrected membership-fixture successor now passesall9 real-current-IAM journal checkpoints in118.446s, including restoredhuman read, oldcredential401, freshsingleton issuance/read, ownerdisabled403 withdurable revoke, reenabledoldcredential401 andsourceexpiry410. Independentcleanup confirmsallownedresources absent and1584/protected164 unchanged; normalcatalog/HTTP/clients/nativeactor remainunactivated. A separate two-named-entry-read/three-target candidate passes148 controlled cases and20 actualNode/PostgreSQL correctness conditions (worker7.078s), with genuine fresh reads, SHARE-lock/purge ordering, rollback/ledger and scope/fence failures. Independentcleanup verifiesstatus3beforedata removal, allgroupsgone and941/protected164 unchanged. Nativecompatibility/full4-control3s performance andcanonicalpromotion remainNotRun. Latest 28 December source integration mounts the original device host, immutable plans/session metadata, four explicit command routes, independent Finish and retained journal with shared113-operation discovery and generated clients. Eighteen controlled host checks pass. A dedicated current Main compiles and fresh001..051 native HTTP qualifies the offline workflow and exact rejection of development-only device authority. These facts do not qualify the device writer: the bounded current native attempt reaches Ready but first SetVariables submits at3716.143ms and times out at the original3-second RPC budget; the otherthree controls remainNotRun. Normal installation remains95/schema049. See device-offline-integration.json for current scope. A later genuine real-MFA Main HTTP workflow creates its own model, suite, station, profile and immutable plan and admits an assessed session202, but its original owner fails closed before Ready; no Finish, journal or command dispatch is qualified by that attempt. The underlying startup cause was not retained. A separate safe internal startup diagnostic now retains only fixed phase/fault categories, without logs, raw error messages, new authority, retries or changed limits; ten helper and18 host controlled cases pass. This is diagnostic preparation, not a successful native device workflow. Current source local-v1.30/117/schema52 separately qualifies opt-in local trace validation; those HTTP/client/browser passes are not device execution. An earlier genuine real-MFA idle diagnostic on the frozen117 Main admits an assessed session but fails beforeReady at fixed phase OriginalSupervisorStartup/faultUnavailable; the inner guard/native cause remains unproven and commands/Finish/journal remainNotRun on that attempt. Normal95 remains unactivated to the new source. Native v4 passed 51 component checks and compiled. The first real MFA attempt stopped at suite creation (503). The second reached queued admission (202) and failed at RuntimeIdentityBind before Ready. Both cleanups passed. The released session gate now permits identity binding. The original native v5 owner reached Ready and Finish returned 503. With the result writer catalog adapter, v6 passed real MFA, queued admission, Ready, idle Finish and journal reads by the owner, invited Viewer and exact manual credential. The idle case was NotReached and the assessment Blocked. The credential was revoked and cleanup passed. A separate v6 GetVariables attempt reached admission (202) and stopped during RuntimeBoot before Ready. The command, Finish and journal were not reached in that attempt. The failure and cleanup are recorded separately from the successful idle workflow. The combined native Perry build with 133 operations and schema 054 compiled. The separate real-MFA ReadIndicator owner admitted the session (202), then timed out in RuntimeBoot before Ready. The diagnostic was RuntimeMessageTimeout. GetVariables, Finish and journal retrieval were not run. Cleanup and protected file checks passed. The isolated diagnostic build compiled with 362 imports. In one real-MFA session the original owner admitted HTTP 202, then failed before Ready at RuntimeBoot with RuntimeEvidenceUnavailable. No timeout observation was exported. GetVariables, Finish and journal were not run. Cleanup, source pins and protected files passed. An original source read now keeps the first verified row throughout its transaction. A changed or missing row on a later get or list blocks the transaction even if the caller catches the denial. Four reproduced regressions now pass within 30 controls. Eight PostgreSQL lock and read cases passed. The cause of the native Boot failure remains open. The current local-v1.33 native build compiled with 360 imports. The disposable MFA session returned HTTP 202, then RuntimeMessageTimeout during Boot before Ready. The scoped observation found one wire allocation and four retained frame metadata rows. The first stored fault was outside the diagnostic allowlist. GetVariables, Finish and journal retrieval did not run. Cleanup and protected inputs passed. Four controlled startup cases distinguished peer timeout and guard timeout at the original deadline. In the next native run, the owner reached Ready and GetVariables returned HTTP 202. The command failed closed before a case checkpoint. Uncertainty was visible before the written record. The final observation showed one written and one uncertain record, zero responses, zero checkpoints and zero result rows. Finish and journal retrieval did not run. The controlled reproducer showed a pending write proof could complete after uncertainty. The runtime now settles an already-started proof under the original case limit before recording uncertainty. Four controls passed. On native local-v1.34 the owner reached Ready and admitted GetVariables. The request appeared at both peers, the first source fault was STORAGE_UNAVAILABLE and TIMEOUT was recorded with written false and wireReported true. No ControlReceived, reply plan, written proof, response or checkpoint was retained. The runtime closed before Finish and journal retrieval. The device console now blocks commands on stale or conflicting readiness, clears earlier confirmations on hide and Finish, and checks the original run and receipt before opening the journal. Twelve controlled console cases passed.
- Remaining work: Identify the storage boundary and original receiver failure, then qualify control proof and response handling within the original three-second deadline. Verify execution release and cleanup, all four approved Main command, Finish and journal workflows, current authority, restart, retention, consent, every-client behavior and lifecycle matrices. Preserve historical startup and late-proof evidence. Physical and external targets, later standards, hosted providers and publication retain separate gates.
- Complete only when: Each selected action has clause/schema/fixture evidence and separates command acceptance from observed effect.
- Prerequisites: [DEV-045](#dev-045), [DEV-043](#dev-043).
- Owner decision/configuration: D03.
- Inspected source or existing evidence: [docs/03_capability_and_protocol_coverage.md](../docs/03_capability_and_protocol_coverage.md), [docs/standards/ocpp201-device-action-selection.json](../docs/standards/ocpp201-device-action-selection.json), [docs/specs/ocpp201_device_controls.md](../docs/specs/ocpp201_device_controls.md), [apps/api/device201](../apps/api/device201), [tests/ocpp201_device_core_test.py](../tests/ocpp201_device_core_test.py), [docs/planning/evidence/dev046-device-core.json](../docs/planning/evidence/dev046-device-core.json), [docs/planning/evidence/dev046-profile-transport.json](../docs/planning/evidence/dev046-profile-transport.json), [docs/planning/evidence/dev046-wire-core.json](../docs/planning/evidence/dev046-wire-core.json), [docs/planning/evidence/dev046-promoted-transport.json](../docs/planning/evidence/dev046-promoted-transport.json), [packages/contracts/ocpp201_device.ts](../packages/contracts/ocpp201_device.ts), [tests/ocpp201_device_requests_test.py](../tests/ocpp201_device_requests_test.py), [docs/planning/evidence/dev046-request-contracts.json](../docs/planning/evidence/dev046-request-contracts.json), [docs/planning/evidence/dev046-diagnostic-transport.json](../docs/planning/evidence/dev046-diagnostic-transport.json), [apps/api/device201/source](../apps/api/device201/source), [apps/api/device201/admission.ts](../apps/api/device201/admission.ts), [apps/api/device201/private_identity.ts](../apps/api/device201/private_identity.ts), [tests/ocpp201_device_source_test.py](../tests/ocpp201_device_source_test.py), [docs/planning/evidence/dev046-durable-source.json](../docs/planning/evidence/dev046-durable-source.json), [apps/api/device201-source-qualification.ts](../apps/api/device201-source-qualification.ts), [apps/api/device201-admission-qualification.ts](../apps/api/device201-admission-qualification.ts), [tests/device201_source_store_test.py](../tests/device201_source_store_test.py), [docs/planning/evidence/dev046-canonical-source.json](../docs/planning/evidence/dev046-canonical-source.json), [apps/api/authority_snapshot.ts](../apps/api/authority_snapshot.ts), [tests/human_authority_proof_test.py](../tests/human_authority_proof_test.py), [docs/planning/evidence/dev046-human-authority-proof.json](../docs/planning/evidence/dev046-human-authority-proof.json), [apps/api/device201/runtime.ts](../apps/api/device201/runtime.ts), [tests/device201_runtime_test.py](../tests/device201_runtime_test.py), [docs/planning/evidence/dev046-runtime-composition.json](../docs/planning/evidence/dev046-runtime-composition.json), [apps/api/device201/effects/state.ts](../apps/api/device201/effects/state.ts), [tests/device201_effect_state_test.py](../tests/device201_effect_state_test.py), [docs/planning/evidence/dev046-effect-state.json](../docs/planning/evidence/dev046-effect-state.json), [docs/planning/evidence/dev046-connection-seam.json](../docs/planning/evidence/dev046-connection-seam.json), [tests/device201_connection_test.py](../tests/device201_connection_test.py), [docs/planning/evidence/dev046-effect-drain-sql-structure.json](../docs/planning/evidence/dev046-effect-drain-sql-structure.json), [apps/api/device201/effects/owned.ts](../apps/api/device201/effects/owned.ts), [docs/planning/evidence/dev046-owned-actor-state.json](../docs/planning/evidence/dev046-owned-actor-state.json), [apps/api/device201/authority](../apps/api/device201/authority), [tests/ocpp201_device_authority_test.py](../tests/ocpp201_device_authority_test.py), [docs/planning/evidence/dev046-original-authority.json](../docs/planning/evidence/dev046-original-authority.json), [docs/planning/evidence/dev046-authority-reader.json](../docs/planning/evidence/dev046-authority-reader.json), [docs/planning/evidence/dev046-established-authority.json](../docs/planning/evidence/dev046-established-authority.json), [docs/planning/evidence/dev046-retained-components.json](../docs/planning/evidence/dev046-retained-components.json), [docs/planning/evidence/dev046-effect-drain-sql47.json](../docs/planning/evidence/dev046-effect-drain-sql47.json), [docs/planning/evidence/dev046-effect-drain-sql-ms19.json](../docs/planning/evidence/dev046-effect-drain-sql-ms19.json), [apps/api/device201/authority/bootstrap.ts](../apps/api/device201/authority/bootstrap.ts), [apps/api/device201/provenance.ts](../apps/api/device201/provenance.ts), [apps/api/device201/source/birth.ts](../apps/api/device201/source/birth.ts), [docs/planning/evidence/dev046-native-bootstrap.json](../docs/planning/evidence/dev046-native-bootstrap.json), [docs/planning/evidence/dev046-runtime-producers.json](../docs/planning/evidence/dev046-runtime-producers.json), [docs/planning/evidence/dev046-provenance-sql.json](../docs/planning/evidence/dev046-provenance-sql.json), [apps/api/device201/provenance.schema.proposal.sql](../apps/api/device201/provenance.schema.proposal.sql), [docs/planning/evidence/dev046-native-execution-scope.json](../docs/planning/evidence/dev046-native-execution-scope.json), [docs/planning/evidence/dev046-native-runtime-compatibility.json](../docs/planning/evidence/dev046-native-runtime-compatibility.json), [docs/planning/evidence/dev046-capture-producers.json](../docs/planning/evidence/dev046-capture-producers.json), [docs/planning/evidence/dev046-cleanup-factory.json](../docs/planning/evidence/dev046-cleanup-factory.json), [docs/planning/evidence/dev046-source-owned-binding.json](../docs/planning/evidence/dev046-source-owned-binding.json), [apps/api/device201/source/owned.ts](../apps/api/device201/source/owned.ts), [tests/device201_cleanup_factory_test.py](../tests/device201_cleanup_factory_test.py), [tests/device201_source_owned_test.py](../tests/device201_source_owned_test.py), [docs/planning/evidence/dev046-cleanup-postgres.json](../docs/planning/evidence/dev046-cleanup-postgres.json), [docs/planning/evidence/dev046-runtime-authority-bridges.json](../docs/planning/evidence/dev046-runtime-authority-bridges.json), [docs/planning/evidence/dev046-runtime-claim.json](../docs/planning/evidence/dev046-runtime-claim.json), [apps/api/device201/runtime-authority.ts](../apps/api/device201/runtime-authority.ts), [apps/api/device201/identity-owned.ts](../apps/api/device201/identity-owned.ts), [docs/planning/evidence/dev046-cleanup-native.json](../docs/planning/evidence/dev046-cleanup-native.json), [docs/planning/evidence/dev046-identity-owned.json](../docs/planning/evidence/dev046-identity-owned.json), [docs/planning/evidence/dev046-owned-opening.json](../docs/planning/evidence/dev046-owned-opening.json), [docs/planning/evidence/dev046-connection-sql.json](../docs/planning/evidence/dev046-connection-sql.json), [docs/planning/evidence/dev046-owned-transition.json](../docs/planning/evidence/dev046-owned-transition.json), [docs/planning/evidence/dev046-runtime-authority-port.json](../docs/planning/evidence/dev046-runtime-authority-port.json), [docs/planning/evidence/dev046-diagnostic-port.json](../docs/planning/evidence/dev046-diagnostic-port.json), [docs/planning/evidence/dev046-source-validator-adapter.json](../docs/planning/evidence/dev046-source-validator-adapter.json), [docs/planning/evidence/dev046-runtime-execution.json](../docs/planning/evidence/dev046-runtime-execution.json), [docs/planning/evidence/dev046-runtime-evidence.json](../docs/planning/evidence/dev046-runtime-evidence.json), [docs/planning/evidence/dev046-step-branch.json](../docs/planning/evidence/dev046-step-branch.json), [docs/planning/evidence/dev046-retained-factory.json](../docs/planning/evidence/dev046-retained-factory.json), [docs/planning/evidence/dev046-evidence-volume.json](../docs/planning/evidence/dev046-evidence-volume.json), [docs/planning/evidence/dev046-native-factory.json](../docs/planning/evidence/dev046-native-factory.json), [docs/planning/evidence/dev046-retained-initial-postgres.json](../docs/planning/evidence/dev046-retained-initial-postgres.json), [docs/planning/evidence/dev046-terminal-lifecycle.json](../docs/planning/evidence/dev046-terminal-lifecycle.json), [docs/planning/evidence/dev046-retained-terminal-postgres.json](../docs/planning/evidence/dev046-retained-terminal-postgres.json), [docs/planning/evidence/dev046-retained-control-performance.json](../docs/planning/evidence/dev046-retained-control-performance.json), [docs/planning/evidence/dev046-retained-steps.json](../docs/planning/evidence/dev046-retained-steps.json), [docs/planning/evidence/dev046-drain-deadline-boundary.json](../docs/planning/evidence/dev046-drain-deadline-boundary.json), [docs/planning/evidence/dev046-compact-drain.json](../docs/planning/evidence/dev046-compact-drain.json), [docs/planning/evidence/dev046-source-performance.json](../docs/planning/evidence/dev046-source-performance.json), [docs/planning/evidence/dev046-retained-local-steps-postgres.json](../docs/planning/evidence/dev046-retained-local-steps-postgres.json), [docs/planning/evidence/dev046-retained-terminal-combined.json](../docs/planning/evidence/dev046-retained-terminal-combined.json), [docs/planning/evidence/dev046-retained-control-performance-combined.json](../docs/planning/evidence/dev046-retained-control-performance-combined.json), [docs/planning/evidence/dev046-frozen-planner-comparison.json](../docs/planning/evidence/dev046-frozen-planner-comparison.json), [docs/planning/evidence/dev046-source-batch-canonical-postgres.json](../docs/planning/evidence/dev046-source-batch-canonical-postgres.json), [docs/planning/evidence/dev046-compact-drain-canonical-postgres.json](../docs/planning/evidence/dev046-compact-drain-canonical-postgres.json), [docs/planning/evidence/dev046-entry-payload-boundary.json](../docs/planning/evidence/dev046-entry-payload-boundary.json), [docs/planning/evidence/dev046-retained-runtime-native.json](../docs/planning/evidence/dev046-retained-runtime-native.json), [docs/planning/evidence/dev046-execution-pass-selection.json](../docs/planning/evidence/dev046-execution-pass-selection.json), [docs/planning/evidence/dev046-prepared-selects.json](../docs/planning/evidence/dev046-prepared-selects.json), [docs/planning/evidence/dev046-four-controls-canonical-postgres.json](../docs/planning/evidence/dev046-four-controls-canonical-postgres.json), [docs/planning/evidence/dev046-prepared-selects-canonical-postgres.json](../docs/planning/evidence/dev046-prepared-selects-canonical-postgres.json), [docs/planning/evidence/dev046-offline-meter.json](../docs/planning/evidence/dev046-offline-meter.json), [docs/planning/evidence/dev046-reply-close-race.json](../docs/planning/evidence/dev046-reply-close-race.json), [docs/planning/evidence/dev046-native-controls-round1.json](../docs/planning/evidence/dev046-native-controls-round1.json), [docs/planning/evidence/dev046-native-pool.json](../docs/planning/evidence/dev046-native-pool.json), [docs/planning/evidence/dev046-terminal-fractional-budget.json](../docs/planning/evidence/dev046-terminal-fractional-budget.json), [docs/planning/evidence/dev046-reservation-prepared.json](../docs/planning/evidence/dev046-reservation-prepared.json), [docs/planning/evidence/dev046-reply-guard.json](../docs/planning/evidence/dev046-reply-guard.json), [docs/planning/evidence/dev046-offline-source-proof.json](../docs/planning/evidence/dev046-offline-source-proof.json), [docs/planning/evidence/dev046-reconnect-reader.json](../docs/planning/evidence/dev046-reconnect-reader.json), [docs/planning/evidence/dev046-assessed-admission.json](../docs/planning/evidence/dev046-assessed-admission.json), [docs/planning/evidence/dev046-plan-resources.json](../docs/planning/evidence/dev046-plan-resources.json), [docs/planning/evidence/dev046-node-native-comparison.json](../docs/planning/evidence/dev046-node-native-comparison.json), [docs/planning/evidence/dev046-replay-critical-path.json](../docs/planning/evidence/dev046-replay-critical-path.json), [docs/planning/evidence/dev046-current-scope-checkpoint.json](../docs/planning/evidence/dev046-current-scope-checkpoint.json), [docs/planning/evidence/dev046-assessed-results-integration.json](../docs/planning/evidence/dev046-assessed-results-integration.json), [docs/planning/evidence/dev046-current-offline-replay.json](../docs/planning/evidence/dev046-current-offline-replay.json), [docs/planning/evidence/dev046-public-result-contract.json](../docs/planning/evidence/dev046-public-result-contract.json), [docs/planning/evidence/dev046-current-native-critical-path.json](../docs/planning/evidence/dev046-current-native-critical-path.json), [docs/planning/evidence/dev046-private-registry.json](../docs/planning/evidence/dev046-private-registry.json), [docs/planning/evidence/dev046-result-ui.json](../docs/planning/evidence/dev046-result-ui.json), [docs/planning/evidence/dev046-queued-maintenance.json](../docs/planning/evidence/dev046-queued-maintenance.json), [docs/planning/evidence/dev046-source-owned-run-guard.json](../docs/planning/evidence/dev046-source-owned-run-guard.json), [docs/planning/evidence/dev046-source-owned-controls.json](../docs/planning/evidence/dev046-source-owned-controls.json), [docs/planning/evidence/dev046-original-worker-ownership.json](../docs/planning/evidence/dev046-original-worker-ownership.json), [docs/planning/evidence/dev046-shared-worker-isolation.json](../docs/planning/evidence/dev046-shared-worker-isolation.json), [docs/planning/evidence/dev046-original-factory-lifetime.json](../docs/planning/evidence/dev046-original-factory-lifetime.json), [docs/planning/evidence/dev046-queued-result-reader.json](../docs/planning/evidence/dev046-queued-result-reader.json), [docs/planning/evidence/dev046-source-owned-profile.json](../docs/planning/evidence/dev046-source-owned-profile.json), [docs/planning/evidence/dev046-cleanup-ownership-candidate.json](../docs/planning/evidence/dev046-cleanup-ownership-candidate.json), [docs/planning/evidence/dev046-first-cause-candidate.json](../docs/planning/evidence/dev046-first-cause-candidate.json), [docs/planning/evidence/dev046-public-admission-contract.json](../docs/planning/evidence/dev046-public-admission-contract.json), [docs/planning/evidence/dev046-diagnostic-boundaries.json](../docs/planning/evidence/dev046-diagnostic-boundaries.json), [docs/planning/evidence/dev046-normalized-evidence.json](../docs/planning/evidence/dev046-normalized-evidence.json), [docs/planning/evidence/dev046-device-retention.json](../docs/planning/evidence/dev046-device-retention.json), [docs/planning/evidence/dev046-transaction-history.json](../docs/planning/evidence/dev046-transaction-history.json), [docs/planning/evidence/dev046-original-new-work-barrier.json](../docs/planning/evidence/dev046-original-new-work-barrier.json), [docs/planning/evidence/dev046-journal-payload.json](../docs/planning/evidence/dev046-journal-payload.json), [docs/planning/evidence/dev046-attempt-order.json](../docs/planning/evidence/dev046-attempt-order.json), [docs/planning/evidence/dev046-journal-frames.json](../docs/planning/evidence/dev046-journal-frames.json), [docs/planning/evidence/dev046-current-account-prepared.json](../docs/planning/evidence/dev046-current-account-prepared.json), [docs/planning/evidence/dev046-native-reader-calibration.json](../docs/planning/evidence/dev046-native-reader-calibration.json), [docs/planning/evidence/dev046-native-retained-history.json](../docs/planning/evidence/dev046-native-retained-history.json), [docs/planning/evidence/dev046-original-action-overlap.json](../docs/planning/evidence/dev046-original-action-overlap.json), [docs/planning/evidence/dev046-journal-contract.json](../docs/planning/evidence/dev046-journal-contract.json), [docs/planning/evidence/dev046-journal-service.json](../docs/planning/evidence/dev046-journal-service.json), [docs/planning/evidence/dev046-native-await-mechanics.json](../docs/planning/evidence/dev046-native-await-mechanics.json), [docs/planning/evidence/dev046-public-journal-postgresql.json](../docs/planning/evidence/dev046-public-journal-postgresql.json), [docs/planning/evidence/dev046-journal-ui.json](../docs/planning/evidence/dev046-journal-ui.json), [docs/planning/evidence/dev046-public-journal-native.json](../docs/planning/evidence/dev046-public-journal-native.json), [docs/planning/evidence/dev046-original-action-replay.json](../docs/planning/evidence/dev046-original-action-replay.json), [docs/planning/evidence/dev046-await-attachment.json](../docs/planning/evidence/dev046-await-attachment.json), [docs/planning/evidence/dev046-original-action-capacity.json](../docs/planning/evidence/dev046-original-action-capacity.json), [docs/planning/evidence/dev046-real-iam-journal.json](../docs/planning/evidence/dev046-real-iam-journal.json), [docs/planning/evidence/dev046-effect-stop-projection.json](../docs/planning/evidence/dev046-effect-stop-projection.json), [docs/planning/evidence/dev046-entry-prepared-correctness.json](../docs/planning/evidence/dev046-entry-prepared-correctness.json), [docs/planning/evidence/device-offline-integration.json](../docs/planning/evidence/device-offline-integration.json), [docs/planning/evidence/local-trace-validation-integration.json](../docs/planning/evidence/local-trace-validation-integration.json), [docs/95_local_trace_validation_workflow.md](../docs/95_local_trace_validation_workflow.md), [docs/planning/evidence/dev046-startup-boundary-v4.json](../docs/planning/evidence/dev046-startup-boundary-v4.json), [docs/planning/evidence/dev046-native-idle-workflow.json](../docs/planning/evidence/dev046-native-idle-workflow.json), [docs/planning/evidence/dev046-native-read-attempt.json](../docs/planning/evidence/dev046-native-read-attempt.json), [docs/planning/evidence/dev046-integrated-native-read.json](../docs/planning/evidence/dev046-integrated-native-read.json), [docs/planning/evidence/dev046-boot-observation.json](../docs/planning/evidence/dev046-boot-observation.json), [docs/planning/evidence/dev046-source-first-observation.json](../docs/planning/evidence/dev046-source-first-observation.json), [docs/planning/evidence/dev046-native-current-boot.json](../docs/planning/evidence/dev046-native-current-boot.json), [tests/fixtures/device_boot_latch/SPEC.md](../tests/fixtures/device_boot_latch/SPEC.md), [docs/planning/evidence/dev046-native-command-uncertain.json](../docs/planning/evidence/dev046-native-command-uncertain.json), [tests/fixtures/device_command_latch/SPEC.md](../tests/fixtures/device_command_latch/SPEC.md), [docs/planning/evidence/dev046-native-proof-order.json](../docs/planning/evidence/dev046-native-proof-order.json), [docs/planning/evidence/dev046-dev081-console-and-quickstarts.json](../docs/planning/evidence/dev046-dev081-console-and-quickstarts.json).

- Implementation brief: [Qualify selected 2.0.1 device actions](tasks/DEV-046.md).

### DEV-055

**Qualify selected OCPP 1.6J device profiles**

**Description:** Review and implement selected remote start/stop, reset, availability, configuration, diagnostics, firmware, reservation/local-auth or smart-charging actions independently under STD-01. Start with virtual fixtures; hardware effects still require lab enrollment.

State: **Not started**. Original release: R1. Package: PC-10. Responsible discipline: Protocol. Relative size: L.

- Current subset: The core 1.6J action subset does not implement optional device profiles.
- Remaining work: Implement each selected 1.6 remote/configuration/diagnostic/firmware/reservation/auth/smart-charging profile independently.
- Complete only when: Selected profiles have positive, denial and recovery cases; optional capabilities are never inherited from core support.
- Prerequisites: [DEV-035](#dev-035), [DEV-043](#dev-043), [DEV-004](#dev-004).
- Owner decision/configuration: D03.
- Inspected source or existing evidence: [docs/03_capability_and_protocol_coverage.md](../docs/03_capability_and_protocol_coverage.md).

- Implementation brief: [Qualify selected OCPP 1.6J device profiles](tasks/DEV-055.md).


## W7

**Deliver external lab, proxy, private runner and bounded load**

### DEV-054

**Enable reviewed external target enrollment**

**Description:** Implement authorization attestation, independent approval, destination revalidation and deny-default network policy. Use local negative fixtures before any authorized staging connection.

State: **Not started**. Original release: R1. Package: PC-10. Responsible discipline: Security/platform. Relative size: L.

- Current subset: External targets are not enabled.
- Remaining work: Build destination review, credential references, revalidation and deny-default transport policy using local fixtures first.
- Complete only when: Redirect/DNS/substitution/revocation denial cases pass before any explicitly approved staging connection.
- Prerequisites: [DEV-009](#dev-009), [DEV-035](#dev-035).
- Owner decision/configuration: D04.
- Inspected source or existing evidence: [docs/specs/workspace.md](../docs/specs/workspace.md).

- Implementation brief: [Enable reviewed external target enrollment](tasks/DEV-054.md).

### DEV-056

**Enroll assigned physical lab chargers**

**Description:** Implement assignment, credential references, bounded ingress/reference connection and physical evidence labels. Only enrolled authorized lab devices may connect.

State: **Not started**. Original release: R1. Package: PC-10. Responsible discipline: Lab/protocol. Relative size: L.

- Current subset: No physical lab charger is enrolled.
- Remaining work: Build assignment, credential references, bounded ingress and physical evidence labels; qualify with an assigned device.
- Complete only when: Only the assigned authorized device connects; revocation stops new control and observed physical results are recorded.
- Prerequisites: [DEV-054](#dev-054), [DEV-017](#dev-017).
- Owner decision/configuration: D04.
- Inspected source or existing evidence: [docs/specs/simulation.md](../docs/specs/simulation.md).

- Implementation brief: [Enroll assigned physical lab chargers](tasks/DEV-056.md).

### DEV-057

**Implement route review, drain and rollback**

**Description:** Persist immutable routing revisions, precedence, independent review and single upstream; block active-session cutover until reviewed drain/stop conditions hold.

State: **Not started**. Original release: R1. Package: PC-10. Responsible discipline: Lab/platform. Relative size: L.

- Current subset: No live proxy route activation exists.
- Remaining work: Implement immutable route review, single-upstream precedence, active-session drain and rollback.
- Complete only when: Unreviewed or active-session cutover is refused; reviewed drain/rollback preserves one command authority.
- Prerequisites: [DEV-056](#dev-056).
- Owner decision/configuration: D04.
- Inspected source or existing evidence: [docs/specs/routing_traces.md](../docs/specs/routing_traces.md).

- Implementation brief: [Implement route review, drain and rollback](tasks/DEV-057.md).

### DEV-058

**Forward and capture one authoritative OCPP path**

**Description:** Preserve wire semantics, bounded capture/backpressure, direction/epoch/correlation and redacted copy; never duplicate device commands.

State: **Not started**. Original release: R1. Package: PC-10. Responsible discipline: Protocol. Relative size: L.

- Current subset: No live charger/backend forwarding path is delivered.
- Remaining work: Implement bounded forwarding, backpressure and redacted correlated capture without command duplication.
- Complete only when: Loss/backpressure fixtures preserve wire semantics, expose capture gaps and never dispatch a duplicated command.
- Prerequisites: [DEV-057](#dev-057), [DEV-012](#dev-012).
- Owner decision/configuration: D04.
- Inspected source or existing evidence: [docs/specs/routing_traces.md](../docs/specs/routing_traces.md).

- Implementation brief: [Forward and capture one authoritative OCPP path](tasks/DEV-058.md).

### DEV-059

**Enforce proxy groups and admission profiles**

**Description:** Implement known-device admission, enable/disable, backend eligibility, group/scoped token and transport evidence; qualify opt-in version-reviewed fallback fixtures separately and retain a deny-on-outage default.

State: **Not started**. Original release: R1. Package: PC-10. Responsible discipline: Lab/security. Relative size: L.

- Current subset: No proxy-group/admission-profile implementation exists.
- Remaining work: Add known-device admission, backend eligibility, scoped group grants and individually selected fallback behavior.
- Complete only when: Outage defaults to denial; group/fallback policy cannot confer another device's or backend's authority.
- Prerequisites: [DEV-058](#dev-058), [DEV-052](#dev-052).
- Owner decision/configuration: D03, D04.
- Inspected source or existing evidence: [docs/specs/routing_traces.md](../docs/specs/routing_traces.md).

- Implementation brief: [Enforce proxy groups and admission profiles](tasks/DEV-059.md).

### DEV-060

**Extend health and playground to approved targets**

**Description:** Add separate external path freshness and authorized playground sends linked to response/callback evidence; preserve the offline no-send mode.

State: **Not started**. Original release: R1. Package: PC-10. Responsible discipline: Platform/console. Relative size: M.

- Current subset: Current health and Playground cover internal observations/offline validation only.
- Remaining work: Add external path freshness and permissioned sends for reviewed targets while preserving offline no-send mode.
- Complete only when: Each authorized send links its actual response/effect; stale or denied external sources never appear healthy.
- Prerequisites: [DEV-054](#dev-054), [DEV-025](#dev-025), [DEV-027](#dev-027).
- Owner decision/configuration: D04.
- Inspected source or existing evidence: [docs/specs/observability.md](../docs/specs/observability.md).

- Implementation brief: [Extend health and playground to approved targets](tasks/DEV-060.md).

### DEV-103

**Enroll scoped private runners and job leases**

**Description:** Implement outbound polling, short-lived grants/lease epochs, target/env boundaries, revocation and reconcile-on-loss; no arbitrary shell jobs or broad network access.

State: **Not started**. Original release: R2. Package: PC-16. Responsible discipline: Platform/security. Relative size: L.

- Current subset: No customer private-runner enrollment exists.
- Remaining work: Build scoped enrollment, short-lived job grants, leases, target policy and revocation with a local runner fixture.
- Complete only when: A runner cannot take another tenant's job or exceed its target grant; stale/revoked workers cannot commit results.
- Prerequisites: [DEV-011](#dev-011), [DEV-054](#dev-054), [DEV-037](#dev-037).
- Owner decision/configuration: D04, D09.
- Inspected source or existing evidence: [docs/specs/automation.md](../docs/specs/automation.md), [docs/08_security_and_permissions.md](../docs/08_security_and_permissions.md).

- Implementation brief: [Enroll scoped private runners and job leases](tasks/DEV-103.md).

### DEV-104

**Execute bounded load and resilience plans**

**Description:** Implement reviewed ramp/hold/cooldown, ceilings, stop thresholds, wall-time latency/error/resource metrics and independent recovery evidence; benchmark only authorized targets.

State: **Not started**. Original release: R2. Package: PC-16. Responsible discipline: Performance/QA. Relative size: L.

- Current subset: Large-scale load/resilience qualification is not delivered.
- Remaining work: Implement approved bounded workloads, growth/stop thresholds and wall-time/resource/latency/error metrics.
- Complete only when: Stop thresholds bound load and recovery is measured with sample counts/denominators; no uncontrolled external traffic occurs.
- Prerequisites: [DEV-054](#dev-054), [DEV-010](#dev-010), [DEV-025](#dev-025).
- Owner decision/configuration: D04, D09.
- Inspected source or existing evidence: [docs/05_non_functional_requirements.md](../docs/05_non_functional_requirements.md), [docs/specs/automation.md](../docs/specs/automation.md).

- Implementation brief: [Execute bounded load and resilience plans](tasks/DEV-104.md).


## W8

**Deliver OCPI 2.2.1 and deterministic roaming data**

### DEV-061

**Resolve and pin the OCPI 2.2.1 baseline**

**Description:** Resolve STD-05 document/edition ambiguity, select CPO/eMSP directions/modules and record immutable artifacts plus derived-validator provenance.

State: **Not started**. Original release: R1. Package: PC-11. Responsible discipline: Roaming/licensing. Relative size: Spike.

- Current subset: No independently pinned OCPI 2.2.1 baseline exists.
- Remaining work: Resolve edition/document ambiguity and pin role/module/method artifacts and derived-validator provenance.
- Complete only when: Each selected CPO/eMSP interface resolves to reviewed immutable artifacts before handler implementation.
- Prerequisites: [DEV-035](#dev-035).
- Owner decision/configuration: D02.
- Inspected source or existing evidence: [docs/standards](../docs/standards), [docs/specs/roaming.md](../docs/specs/roaming.md).

- Implementation brief: [Resolve and pin the OCPI 2.2.1 baseline](tasks/DEV-061.md).

### DEV-062

**Persist reviewed roaming business identities**

**Description:** Validate role, country/party IDs and display/legal fields against selected edition; identity changes create reviewed partner revisions.

State: **Not started**. Original release: R1. Package: PC-11. Responsible discipline: Roaming. Relative size: M.

- Current subset: No roaming party/business identity store exists.
- Remaining work: Add version-aware country/party/role identity revisions and association validation.
- Complete only when: Party changes invalidate incompatible associations and cannot silently relabel historical roaming records.
- Prerequisites: [DEV-061](#dev-061), [DEV-007](#dev-007).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/roaming.md](../docs/specs/roaming.md).

- Implementation brief: [Persist reviewed roaming business identities](tasks/DEV-062.md).

### DEV-063

**Implement bilateral peer discovery and registration**

**Description:** Discover versions/endpoints and explicit module directions; review returned destinations and bootstrap references before exchanging credentials.

State: **Not started**. Original release: R1. Package: PC-11. Responsible discipline: Roaming. Relative size: L.

- Current subset: No bilateral peer onboarding exists.
- Remaining work: Implement versions/endpoints discovery, module directions, bootstrap exchange and reviewed destination changes.
- Complete only when: Local CPO/eMSP peers onboard both ways; foreign/returned unapproved destinations are refused.
- Prerequisites: [DEV-062](#dev-062), [DEV-054](#dev-054).
- Owner decision/configuration: D04.
- Inspected source or existing evidence: [docs/specs/roaming.md](../docs/specs/roaming.md).

- Implementation brief: [Implement bilateral peer discovery and registration](tasks/DEV-063.md).

### DEV-064

**Rotate and revoke partner credentials safely**

**Description:** Model bootstrap/exchange/active/rotating/revoked states, bounded overlap and failed exchange recovery without durable secret leakage.

State: **Not started**. Original release: R1. Package: PC-11. Responsible discipline: Roaming/security. Relative size: M.

- Current subset: No partner-token exchange/rotation lifecycle exists.
- Remaining work: Implement bootstrap/exchange/active/rotating/revoked states and bounded overlap with protected secret references.
- Complete only when: Failed exchanges recover without mixed authority; old/revoked tokens cannot read or mutate partner data.
- Prerequisites: [DEV-063](#dev-063).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/roaming.md](../docs/specs/roaming.md).

- Implementation brief: [Rotate and revoke partner credentials safely](tasks/DEV-064.md).

### DEV-065

**Synchronize selected roaming modules**

**Description:** Implement version-specific Locations/Tokens/Tariffs/Sessions/CDRs, push/pull paging, deduplication, conflicts and per-page durable checkpoints without advancing past missing data.

State: **Not started**. Original release: R1. Package: PC-11. Responsible discipline: Roaming. Relative size: L.

- Current subset: No OCPI module synchronization is delivered.
- Remaining work: Build selected Locations/Tokens/Tariffs/Sessions/CDRs push/pull with durable paging, conflicts and deduplication.
- Complete only when: Interrupted paging never skips missing data; retries and reordered updates preserve one scoped object history.
- Prerequisites: [DEV-064](#dev-064).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/roaming.md](../docs/specs/roaming.md).

- Implementation brief: [Synchronize selected roaming modules](tasks/DEV-065.md).

### DEV-066

**Track asynchronous command final outcomes**

**Description:** Separate transport/command acceptance from callback/final result; bind authenticated peer and response URL, deduplicate repeats and preserve late evidence.

State: **Not started**. Original release: R1. Package: PC-11. Responsible discipline: Roaming. Relative size: L.

- Current subset: No roaming asynchronous command/callback engine exists.
- Remaining work: Implement peer-bound response URLs, callback authentication, deadlines and separate accepted/final outcomes.
- Complete only when: A 2xx or accepted command never proves charger effect; duplicate, late and denied callbacks remain explainable.
- Prerequisites: [DEV-065](#dev-065).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/roaming.md](../docs/specs/roaming.md).

- Implementation brief: [Track asynchronous command final outcomes](tasks/DEV-066.md).

### DEV-067

**Reconcile transaction, Session and CDR records**

**Description:** Link charging and roaming records using versioned tariffs, decimal units/tax/rounding, duplicates and explicit mismatch evidence; no settlement or payments.

State: **Not started**. Original release: R1. Package: PC-11. Responsible discipline: Roaming/data. Relative size: L.

- Current subset: No transaction/Session/CDR reconciliation exists.
- Remaining work: Build versioned links, decimal tariff/unit/tax/rounding comparison and explicit mismatch evidence.
- Complete only when: Known fixtures identify exact missing/duplicate/cost mismatches without rewriting immutable CDRs or claiming settlement.
- Prerequisites: [DEV-066](#dev-066), [DEV-018](#dev-018), [DEV-053](#dev-053).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/roaming.md](../docs/specs/roaming.md).

- Implementation brief: [Reconcile transaction, Session and CDR records](tasks/DEV-067.md).

### DEV-068

**Implement roaming delivery queues and retry history**

**Description:** Persist exact object/peer revisions, attempts, accepted/refused/expired outcomes, next retry and reviewed rebuild/resubmission; queue receipts are not peer success.

State: **Not started**. Original release: R1. Package: PC-11. Responsible discipline: Roaming. Relative size: M.

- Current subset: No roaming delivery attempt queue exists.
- Remaining work: Persist object/peer revisions, attempts, retry deadlines and reviewed resubmission/rebuild history.
- Complete only when: Process loss, rejection and retry preserve payload provenance and never report a queue receipt as peer success.
- Prerequisites: [DEV-065](#dev-065), [DEV-011](#dev-011).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/roaming.md](../docs/specs/roaming.md).

- Implementation brief: [Implement roaming delivery queues and retry history](tasks/DEV-068.md).

### DEV-069

**Author role-aware core roaming workflows**

**Description:** Add push/pull/command/wait/session/CDR typed nodes with supported-role filtering and final effect assertions; optional extensions stay unavailable.

State: **Not started**. Original release: R1. Package: PC-11. Responsible discipline: Roaming/runner. Relative size: L.

- Current subset: No role-aware roaming workflow nodes exist.
- Remaining work: Add supported push/pull/command/wait/session/CDR nodes and final-effect assertions to the editor/runner.
- Complete only when: Unsupported roles/versions are blocked and an onboarding-to-session-to-CDR scenario has actual correlated evidence.
- Prerequisites: [DEV-042](#dev-042), [DEV-066](#dev-066), [DEV-068](#dev-068), [DEV-067](#dev-067).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/roaming.md](../docs/specs/roaming.md), [docs/specs/scenario_runs.md](../docs/specs/scenario_runs.md).

- Implementation brief: [Author role-aware core roaming workflows](tasks/DEV-069.md).

### DEV-092

**Generate deterministic synthetic roaming datasets**

**Description:** Create dependent object families in order, persist seed/revisions, safe preview and scoped clear; no automatic partner publication or deletion of captured data.

State: **Not started**. Original release: R2. Package: PC-14. Responsible discipline: Roaming/data. Relative size: L.

- Current subset: No deterministic synthetic roaming dataset jobs exist.
- Remaining work: Add seeded Locations/Tokens/Tariffs/Sessions/CDR datasets and reviewed publish/delivery selection.
- Complete only when: Same revision/seed reproduces the dataset; generation never publishes implicitly and delivery reports actual outcomes.
- Prerequisites: [DEV-065](#dev-065), [DEV-068](#dev-068).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/roaming.md](../docs/specs/roaming.md).

- Implementation brief: [Generate deterministic synthetic roaming datasets](tasks/DEV-092.md).


## W9

**Deliver later protocols, replay, comparison and energy**

### DEV-083

**Pin later standards and profile selections**

**Description:** Independently inspect STD-03/04/06 and select reviewed action/module/profile subsets, derived validators and original/licensed fixtures before adapters.

State: **Not started**. Original release: R2. Package: PC-13. Responsible discipline: Protocol/licensing. Relative size: Spike.

- Current subset: Later OCPP/OCPI artifacts and optional profile selections are not qualified.
- Remaining work: Pin each later standard/edition/schema/license and expand selected profiles into independent coverage rows.
- Complete only when: No adapter or public support claim inherits another version's approval, validator or test result.
- Prerequisites: [DEV-045](#dev-045), [DEV-061](#dev-061).
- Owner decision/configuration: D02, D03.
- Inspected source or existing evidence: [docs/standards](../docs/standards), [docs/03_capability_and_protocol_coverage.md](../docs/03_capability_and_protocol_coverage.md).

- Implementation brief: [Pin later standards and profile selections](tasks/DEV-083.md).

### DEV-084

**Qualify OCPP 2.1 lifecycle and selected features**

**Description:** Implement independent connection/TransactionEvent/device-profile adapters and complete lifecycle evidence; bidirectional/DER behavior is never inherited from core support.

State: **Not started**. Original release: R2. Package: PC-13. Responsible discipline: Protocol. Relative size: L.

- Current subset: No OCPP 2.1 adapter or lifecycle exists.
- Remaining work: Implement independently selected 2.1 lifecycle/device features and original version-specific cases.
- Complete only when: Selected 2.1 lifecycle/error/recovery fixtures pass; DER/bidirectional features are claimed only with their own evidence.
- Prerequisites: [DEV-083](#dev-083), [DEV-045](#dev-045), [DEV-043](#dev-043).
- Owner decision/configuration: D03.
- Inspected source or existing evidence: [docs/specs/simulation.md](../docs/specs/simulation.md).

- Implementation brief: [Qualify OCPP 2.1 lifecycle and selected features](tasks/DEV-084.md).

### DEV-085

**Qualify OCPI 2.1.1 and 2.3.0 separately**

**Description:** Implement role/module-specific discovery, sync, command and reconciliation differences; preserve independent version coverage and tariff revisions.

State: **Not started**. Original release: R2. Package: PC-13. Responsible discipline: Roaming. Relative size: L.

- Current subset: OCPI 2.1.1 and 2.3.0 are not implemented.
- Remaining work: Build independent version/role/module discovery, sync, commands, reconciliation and tariff differences.
- Complete only when: Both versions pass their own bilateral lifecycle and negative cases without cross-version field assumptions.
- Prerequisites: [DEV-083](#dev-083), [DEV-069](#dev-069).
- Owner decision/configuration: D03.
- Inspected source or existing evidence: [docs/specs/roaming.md](../docs/specs/roaming.md).

- Implementation brief: [Qualify OCPI 2.1.1 and 2.3.0 separately](tasks/DEV-085.md).

### DEV-086

**Qualify selected hubs and optional roaming modules**

**Description:** Implement only approved hub identities, HubClientInfo, ChargingProfiles and independently selected packaged extensions with their own artifacts and namespace.

State: **Not started**. Original release: R2. Package: PC-13. Responsible discipline: Roaming. Relative size: L.

- Current subset: No hub/optional roaming module implementation exists.
- Remaining work: Build only explicitly selected hub identities, HubClientInfo/ChargingProfiles or separately named packaged extensions.
- Complete only when: Each selected topology/module has role-specific positive/negative evidence and distinct extension provenance.
- Prerequisites: [DEV-085](#dev-085).
- Owner decision/configuration: D03.
- Inspected source or existing evidence: [docs/specs/roaming.md](../docs/specs/roaming.md).

- Implementation brief: [Qualify selected hubs and optional roaming modules](tasks/DEV-086.md).

### DEV-087

**Extend catalogs without rewriting historical results**

**Description:** Add per-version original/licensed test cases and manual review where relevant; required applicability and source/engine/suite revisions remain explicit.

State: **Not started**. Original release: R2. Package: PC-13. Responsible discipline: Protocol/QA. Relative size: L.

- Current subset: The expanded per-version reviewed case catalog is not delivered.
- Remaining work: Extend original/licensed case applicability, provenance/manual review and immutable historical result mapping.
- Complete only when: Adding or withdrawing a case cannot rewrite prior verdicts; new coverage identifies exact applicable case revisions.
- Prerequisites: [DEV-084](#dev-084), [DEV-085](#dev-085), [DEV-043](#dev-043), [DEV-051](#dev-051).
- Owner decision/configuration: D02.
- Inspected source or existing evidence: [docs/specs/scenario_runs.md](../docs/specs/scenario_runs.md).

- Implementation brief: [Extend catalogs without rewriting historical results](tasks/DEV-087.md).

### DEV-088

**Import sanitized traces for deterministic offline replay**

**Description:** Bound parse size/depth, preserve correlation and declared alias/time mappings; disable transports and prove zero egress on repeated playback.

State: **Partial**. Original release: R2. Package: PC-13. Responsible discipline: Runner/security. Relative size: L.

- Current subset: Current source local-v1.30/117/schema52 mounts the original six sanitized-envelope operations plus four explicit opt-in local payload-validation operations. Browser-only envelope review stays default with no raw request. The opt-in trusted-local server transiently checks selected private OCPP1.6/2.0.1 payloads and persists only the sanitized envelope, allowlisted fields and limited schema report; source authenticity, live effects, test acceptance and certification remain unproven. NativeHTTP13, retainedPG23 and migration21 qualify current bounds, atomicity, review separation, fresh current access/export, restart, delete/expiry/tombstones and49-to52/51-to52 row/receipt preservation. Separate real-MFA12 client checkpoints include Python, TypeScript12, nativeCLI9 and intentional exclusion of all four new MCP tools. Actual113-born credential continuity passes10 checkpoints on the same issuer/DB/API endpoint with no grant inheritance. Final isolated V5 installed-Chrome/native117/PG52 passes ten mandatory browser checks in9.257s: default no-raw review, explicit consent/baseline, synthetic307 denial before native storage with same-key manual recovery, saved report reopening, keyboard both-layer review,375px/reduced-motion, sanitized export, current export403 clearing, delete/tombstone and observed browser-storage privacy. Actual200percent zoom isNotRun and excluded from that count. Earlier113/envelope and V4 nine-checkpoint browser receipts remain historical. The normal local-v1.28/95/schema49 installation is not replaced, and the original feature remainsPartial. A focused follow-up restricts raw validateCreate transport in both SDKs to explicit HTTP(S) loopback destinations before token access or body serialization; Python8 and TypeScript10 controlled conditions pass. Prior real-MFA client receipts retain their original source scope. Manual-credential expiry now counts awaited query/COMMIT time through conservative deny-only receipts while preserving existing grant/owner/revocation reads;11 controlled service-boundary and8 native helper cases pass, and source-only Mainv3 compiles. A subsequent36.233s actual native-v3/current-MFA checkpoint proves manual positive read, four original transaction grants, committed backend idle and actual DB expiry followed by403 without projection/report/export audit. Its credential and all disposable resources are removed; the initial relay failure remains recorded separately. A separate native local-v1.28 to local-v1.32 upgrade passed ten checkpoints on an isolated issuer, database and API port. An original stations.list credential retained its exact grant after migrations 050–054. It received HTTP 403 for trace operations. A separate projection grant worked and both credentials were revoked. The normal installation was preserved. The reviewed trace screen now compares two complete local replays, downloads a versioned comparison after a fresh scoped export, and verifies the downloaded file against a reopened trace. Seventeen focused controls passed. In Chrome with real MFA, both final states matched for a reviewed two-event heartbeat trace. Search, comparison and verification generated zero additional requests. The explicit export used one request. Twenty-four Chrome checks at genuine 200% zoom exercised the mounted opt-in validation UI with controlled responses, five layouts and four keyboard focus samples. One consented synthetic submission was intercepted with zero raw escapes or off-origin requests. The browser now verifies sanitized bundle identity on save, open and export. An uncertain upload retains its exact request and a confirmed receipt survives list failure. Forty-two workspace controls, 17 comparison tests and 24 controlled Chrome checks at 200% passed. The explicit retry reused the exact key and body. Replay issued no requests. Scoped Python and TypeScript retained trace helpers read the bounded list, inspect a selected record and verify the sanitized export against its digest. Nineteen controlled cases and 24 typed client regressions passed. The offline replay guide now explains reviewed local comparison, manifest verification, transient server consent and unconfirmed request recovery. Seventeen offline comparison cases and controlled consent lifecycle checks passed.
- Remaining work: Complete remaining every-client/current-IAM/role/state coverage, real-account native validation at 200% zoom, full assistive-technology/contrast/accessibility, OS-wide egress/storage observation and SCN-11/AC-11/release acceptance before normal activation. The reviewed payload projection is a closed selected subset, not runnable raw replay or differential-CSMS evidence; all protocol variants, physical effects, source authenticity and certification stay unqualified. Preserve local-only opt-in processing, the no-model/no-third-party boundary, original limits and no-dispatch envelope playback.
- Complete only when: Untrusted traces cannot send live traffic; repeats yield reproducible results and malformed/secret-bearing inputs are handled safely.
- Prerequisites: [DEV-012](#dev-012), [DEV-021](#dev-021).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/routing_traces.md](../docs/specs/routing_traces.md), [docs/specs/trace_import_replay.md](../docs/specs/trace_import_replay.md), [packages/contracts/imported_trace.ts](../packages/contracts/imported_trace.ts), [tests/test_offline_trace.py](../tests/test_offline_trace.py), [docs/planning/evidence/dev088-envelope-foundation.json](../docs/planning/evidence/dev088-envelope-foundation.json), [apps/console/offline_trace.ts](../apps/console/offline_trace.ts), [tests/test_offline_trace_ui.py](../tests/test_offline_trace_ui.py), [tests/offline_trace_native_test.py](../tests/offline_trace_native_test.py), [tests/fixtures/offline_trace/native.ts](../tests/fixtures/offline_trace/native.ts), [docs/planning/evidence/device-offline-integration.json](../docs/planning/evidence/device-offline-integration.json), [tests/mounted_device_offline_test.py](../tests/mounted_device_offline_test.py), [tests/native_device_offline_cli_test.py](../tests/native_device_offline_cli_test.py), [tests/device_offline_migration_upgrade_test.py](../tests/device_offline_migration_upgrade_test.py), [tests/offline_trace_browser.mjs](../tests/offline_trace_browser.mjs), [docs/94_device_offline_local_workflows.md](../docs/94_device_offline_local_workflows.md), [docs/planning/evidence/local-trace-validation-integration.json](../docs/planning/evidence/local-trace-validation-integration.json), [docs/95_local_trace_validation_workflow.md](../docs/95_local_trace_validation_workflow.md), [docs/planning/evidence/trace-local-transport.json](../docs/planning/evidence/trace-local-transport.json), [docs/planning/evidence/dev088-normal-credential-continuity.json](../docs/planning/evidence/dev088-normal-credential-continuity.json), [docs/planning/evidence/dev088-dev106-browser-delivery.json](../docs/planning/evidence/dev088-dev106-browser-delivery.json), [docs/implementation/DEV-088-local-comparison.md](../docs/implementation/DEV-088-local-comparison.md), [docs/implementation/DEV-088-validation-zoom.md](../docs/implementation/DEV-088-validation-zoom.md), [docs/planning/evidence/dev088-dev106-replay-ui.json](../docs/planning/evidence/dev088-dev106-replay-ui.json), [docs/planning/evidence/dev021-dev022-dev078-dev088-workflows.json](../docs/planning/evidence/dev021-dev022-dev078-dev088-workflows.json), [docs/planning/evidence/dev045-dev081-dev088-read-recovery.json](../docs/planning/evidence/dev045-dev081-dev088-read-recovery.json), [docs/planning/evidence/dev088-dev106-replay-guide-recovery.json](../docs/planning/evidence/dev088-dev106-replay-guide-recovery.json).

- Implementation brief: [Import sanitized traces for deterministic offline replay](tasks/DEV-088.md).

### DEV-089

**Compare two approved CSMS builds**

**Description:** Use equivalent virtual inputs and explicit versioned normalization; preserve semantic differences and prohibit physical fan-out or live shadow commands.

State: **Not started**. Original release: R2. Package: PC-13. Responsible discipline: Runner/protocol. Relative size: L.

- Current subset: No differential CSMS comparison exists.
- Remaining work: Run identical immutable fixtures against two approved builds and report semantic result differences with evidence.
- Complete only when: Both targets are explicitly authorized and each difference resolves to correlated inputs/outcomes, not ordering noise.
- Prerequisites: [DEV-088](#dev-088), [DEV-054](#dev-054).
- Owner decision/configuration: D04.
- Inspected source or existing evidence: [docs/specs/scenario_runs.md](../docs/specs/scenario_runs.md).

- Implementation brief: [Compare two approved CSMS builds](tasks/DEV-089.md).

### DEV-090

**Add reviewed multi-backend investigation**

**Description:** Keep default priority, per-device route and health distinct; receive-only shadow evidence suppresses commands and cutover waits for drain/revision approval.

State: **Not started**. Original release: R2. Package: PC-13. Responsible discipline: Lab/security. Relative size: L.

- Current subset: No reviewed multi-backend investigation surface exists.
- Remaining work: Add independently scoped routes/backend views and comparison while retaining one authoritative device command path.
- Complete only when: Additional backends cannot duplicate physical commands; drain/revoke/failure cases preserve authority and clear source labels.
- Prerequisites: [DEV-058](#dev-058), [DEV-059](#dev-059).
- Owner decision/configuration: D04.
- Inspected source or existing evidence: [docs/specs/routing_traces.md](../docs/specs/routing_traces.md).

- Implementation brief: [Add reviewed multi-backend investigation](tasks/DEV-090.md).

### DEV-093

**Simulate EV arrivals and bounded site power sharing**

**Description:** Model logical-time state of charge, connector/site demand and energy integration with unit invariants; qualify any version-specific smart-charging commands separately.

State: **Partial**. Original release: R2. Package: PC-14. Responsible discipline: Simulation. Relative size: L.

- Current subset: Fleet inventory now includes a page-only EV arrival and power-sharing planner for active virtual sites with saved internal connector topology. The seeded logical timeline separates requested and allocated power, integrates watt-seconds and shows per-EV state of charge. Thirty-five focused cases and a Chrome workflow with two simultaneous arrivals passed. PostgreSQL verified both stations remained NeverConnected and no run was started. Chrome with a native Perry API and a disposable Keycloak MFA administrator recovered from an inventory failure and an actual site revision change. Both failures blocked planning until refresh. The two-EV timeline advanced at 375 px with zero simulation requests and zero runs. The planner checks current access and complete virtual inventory, clears site choices on denial and requires reselection after access returns. The energy simulation suite and 41 controlled Chrome checks at 200% zoom passed.
- Remaining work: Complete live role and inventory checks, accessibility and SCN-14/AC-14 acceptance. Version-specific control and observed power require separate approved profiles.
- Complete only when: Bounded simulations are reproducible, preserve units/limits and separate requested allocation from observed power.
- Prerequisites: [DEV-091](#dev-091), [DEV-018](#dev-018), [DEV-048](#dev-048).
- Owner decision/configuration: No additional owner input identified; resolve routine implementation choices within existing authorization..
- Inspected source or existing evidence: [docs/specs/simulation.md](../docs/specs/simulation.md), [docs/implementation/DEV-093-local-energy.md](../docs/implementation/DEV-093-local-energy.md), [docs/planning/evidence/dev093-local-energy.json](../docs/planning/evidence/dev093-local-energy.json), [docs/planning/evidence/dev093-native-energy-recovery.json](../docs/planning/evidence/dev093-native-energy-recovery.json), [docs/planning/evidence/dev093-dev106-energy-and-trace-guide.json](../docs/planning/evidence/dev093-dev106-energy-and-trace-guide.json), [docs/implementation/DEV-093-energy-zoom.md](../docs/implementation/DEV-093-energy-zoom.md).

- Implementation brief: [Simulate EV arrivals and bounded site power sharing](tasks/DEV-093.md).

### DEV-094

**Qualify scoped energy-limit experiments**

**Description:** Implement reviewed limit/clear operations with units/timezone/validity/freshness and distinct queued/acknowledged/observed outcomes; physical writes retain lab grants.

State: **Not started**. Original release: R2. Package: PC-14. Responsible discipline: Simulation/protocol. Relative size: L.

- Current subset: No energy-limit experiment feature is delivered.
- Remaining work: Build the selected version/profile limit requests, admission/expiry and observed-power evidence.
- Complete only when: Accepted requests alone cannot prove compliance; rejected/expired/missing-observation cases retain explicit uncertainty.
- Prerequisites: [DEV-093](#dev-093), [DEV-046](#dev-046).
- Owner decision/configuration: D03, D10.
- Inspected source or existing evidence: [docs/specs/energy_and_extensions.md](../docs/specs/energy_and_extensions.md).

- Implementation brief: [Qualify scoped energy-limit experiments](tasks/DEV-094.md).

### DEV-095

**Build the optional sandbox booking extension**

**Description:** Use a separately named extension and bounded state machine, concurrency/idempotency and expiry/no-show/fulfillment evidence; never label it an official OCPI core module.

State: **Not started**. Original release: R2. Package: PC-14. Responsible discipline: Roaming/platform. Relative size: L.

- Current subset: No optional sandbox booking extension exists.
- Remaining work: Select a named non-core extension schema and implement its scoped state machine and workflow fixtures.
- Complete only when: Booking acceptance, expiry/cancellation and charging effects remain distinct; no unsupported core-OCPI claim appears.
- Prerequisites: [DEV-092](#dev-092), [DEV-069](#dev-069).
- Owner decision/configuration: D10.
- Inspected source or existing evidence: [docs/specs/energy_and_extensions.md](../docs/specs/energy_and_extensions.md).

- Implementation brief: [Build the optional sandbox booking extension](tasks/DEV-095.md).


## W10

**Deliver individually confirmed agent actions**

### DEV-082

**Enable only separately selected confirmed write tools**

**Description:** Bind proposal/confirmation to principal, workspace, target/resource revisions, canonical inputs, expiry and budget; recheck before dispatch and deduplicate effects.

State: **Not started**. Original release: R2. Package: PC-12. Responsible discipline: Security/platform. Relative size: L.

- Current subset: MCP is deliberately read-only; no agent mutation path exists.
- Remaining work: Build proposals and precise bound confirmations for individually selected actions, with current permission and idempotent dispatch.
- Complete only when: Changed/expired/revoked proposals cannot run; one exact confirmation yields at most one authorized effect.
- Prerequisites: [DEV-079](#dev-079), [DEV-036](#dev-036).
- Owner decision/configuration: D05.
- Inspected source or existing evidence: [docs/specs/developer_tools.md](../docs/specs/developer_tools.md), [docs/08_security_and_permissions.md](../docs/08_security_and_permissions.md).

- Implementation brief: [Enable only separately selected confirmed write tools](tasks/DEV-082.md).

### DEV-099

**Add individually confirmed operator proposals**

**Description:** Use the same scoped write/confirmation interface for station proposals; revoked access or changed targets cancel dispatch and read-only chat retains no write capability.

State: **Not started**. Original release: R2. Package: PC-15. Responsible discipline: AI/security. Relative size: L.

- Current subset: No action-taking operator assistant is enabled.
- Remaining work: Build reviewed action proposals over the separately selected confirmed-tool contract; start from cited read-only investigation.
- Complete only when: Each effect requires an exact current confirmation; target/revision/permission changes invalidate the proposal.
- Prerequisites: [DEV-098](#dev-098), [DEV-082](#dev-082).
- Owner decision/configuration: D05.
- Inspected source or existing evidence: [docs/specs/ai_tools.md](../docs/specs/ai_tools.md).

- Implementation brief: [Add individually confirmed operator proposals](tasks/DEV-099.md).


## W11

**Complete commerce and the customer portal**

### DEV-100

**Implement explainable service usage and estimates**

**Description:** Define approved meters, clocks, rounding and late-event reconciliation; deduplicate usage and distinguish observation/estimate/quota/invoice without reference-price assumptions.

State: **Not started**. Original release: R2. Package: PC-16. Responsible discipline: Data/commercial. Relative size: L.

- Current subset: Current run counts are observations, not a commercial usage ledger.
- Remaining work: Implement versioned usage units, deduplication/effective dates and explainable estimates with unknown measurement states.
- Complete only when: Replay/reordered observations produce one auditable ledger effect and no definitive charge from missing measurements.
- Prerequisites: [DEV-010](#dev-010), [DEV-011](#dev-011).
- Owner decision/configuration: D06.
- Inspected source or existing evidence: [docs/specs/product_access.md](../docs/specs/product_access.md).

- Implementation brief: [Implement explainable service usage and estimates](tasks/DEV-100.md).

### DEV-101

**Integrate approved subscriptions and entitlements**

**Description:** After plan/provider/rate approval, implement verified events, effective-date changes/cancel, invoices and billing portal handoff; entitlement never creates membership.

State: **Not started**. Original release: R2. Package: PC-16. Responsible discipline: Platform/commercial. Relative size: L.

- Current subset: No subscriptions, payment-provider flow or plan entitlements exist.
- Remaining work: Select provider/offerings, then build sandbox checkout/portal, webhook processing and server-side entitlements.
- Complete only when: Duplicate/reordered billing events reconcile once and unconfigured/failed payments never appear purchased.
- Prerequisites: [DEV-100](#dev-100), [DEV-074](#dev-074).
- Owner decision/configuration: D06.
- Inspected source or existing evidence: [docs/specs/product_access.md](../docs/specs/product_access.md).

- Implementation brief: [Integrate approved subscriptions and entitlements](tasks/DEV-101.md).

### DEV-102

**Apply privacy to commercial records**

**Description:** Extend consent/deletion/retention and shared ownership rules to invoices/usage/provider events using approved legal retention; disclose actual outstanding obligations.

State: **Not started**. Original release: R2. Package: PC-16. Responsible discipline: Privacy/platform. Relative size: M.

- Current subset: Commercial data privacy/retention is not implemented.
- Remaining work: Apply selected purposes, ownership, retention/export/deletion rules to commercial identities and ledger records.
- Complete only when: Account deletion and commercial retention interact according to the approved policy without foreign-data disclosure.
- Prerequisites: [DEV-101](#dev-101).
- Owner decision/configuration: D06, D07.
- Inspected source or existing evidence: [docs/specs/product_access.md](../docs/specs/product_access.md).

- Implementation brief: [Apply privacy to commercial records](tasks/DEV-102.md).

### DEV-106

**Complete original product and learning content**

**Description:** Publish available solutions/integrations/resources/author metadata, searchable customer docs and configured security/contact/legal pages; calculators require approved rates and claims require evidence.

State: **Partial**. Original release: R2. Package: PC-17. Responsible discipline: Product/content. Relative size: M.

- Current subset: Original product/developer/customer pages exist for the current subset. The public /docs directory searches 27 guide titles, descriptions, category labels and link labels locally. It preserves browsing without JavaScript. Three static checks and five handler cases passed. Chrome verified a CLI match, keyboard focus, empty results, Escape, reset and the 375 px layout. The searchable directory now includes 21 guides. The new session-history guide connects the observed-state filters to measurement exports and authorized Python and TypeScript report downloads. Four focused tests and Chrome navigation at 100% and 200% passed. The 22-guide directory now includes /docs/offline-replay with a five-event synthetic exercise and a read-only Python example. Three guide checks passed and Chrome opened the guide from search at 100% and 200% zoom. The offline replay guide includes tested Python and TypeScript retained trace examples with separate export authority. Five guide cases and six controlled SDK steps passed. The isolated site passed three guide search tests, five DOM checks and 18 website and HTTP checks. The /docs/test-tariffs guide demonstrates per-line rounding and Unknown versus known zero with exact SDK examples. Four guide checks and five DOM fixtures passed on an isolated render. The /docs/virtual-sites guide covers the current-page coordinate grid, partial source totals, cursor recovery and current site reads in both SDKs. Four static checks and five DOM cases passed on an isolated render. The /docs/offline-replay guide uses current Evidence navigation and covers the optional local server flow separately from browser-only review. Five controlled guide cases checked current labels, links and examples. The /docs/health guide explains independent reference and station observations, missing values and source recovery with both SDKs. Four static checks and five DOM cases passed on an isolated render. The /docs/run-evidence guide covers original manifests, report access and expiry with both SDK examples. Four static and five DOM cases passed on an isolated render. The searchable scheduled runs guide covers admission, original run evidence, partial inventory and interrupted reads. It includes exact read-only Python and TypeScript examples. Passed four isolated static and five DOM checks.
- Remaining work: Complete remaining solution, integration and resource pages, authorship, release notes, accessibility and public release acceptance.
- Complete only when: The complete route/content audit has working CTAs, tested snippets, accurate claims and no leaked internal documents.
- Prerequisites: [DEV-081](#dev-081), [DEV-032](#dev-032).
- Owner decision/configuration: D07, D11.
- Inspected source or existing evidence: [scripts/pages.py](../scripts/pages.py), [docs/09_public_website.md](../docs/09_public_website.md), [docs/specs/website.md](../docs/specs/website.md), [docs/planning/evidence/dev088-dev106-browser-delivery.json](../docs/planning/evidence/dev088-dev106-browser-delivery.json), [docs/implementation/DEV-106-guide-search.md](../docs/implementation/DEV-106-guide-search.md), [docs/implementation/DEV-106-session-history-guide.md](../docs/implementation/DEV-106-session-history-guide.md), [docs/planning/evidence/dev091-dev106-fleet-guides.json](../docs/planning/evidence/dev091-dev106-fleet-guides.json), [docs/implementation/DEV-106-offline-replay-guide.md](../docs/implementation/DEV-106-offline-replay-guide.md), [docs/planning/evidence/dev088-dev106-replay-ui.json](../docs/planning/evidence/dev088-dev106-replay-ui.json), [docs/planning/evidence/dev093-dev106-energy-and-trace-guide.json](../docs/planning/evidence/dev093-dev106-energy-and-trace-guide.json), [docs/planning/evidence/dev052-dev081-dev106-catalog-and-guide.json](../docs/planning/evidence/dev052-dev081-dev106-catalog-and-guide.json), [docs/planning/evidence/dev051-dev106-investigation-and-sites.json](../docs/planning/evidence/dev051-dev106-investigation-and-sites.json), [docs/planning/evidence/dev088-dev106-replay-guide-recovery.json](../docs/planning/evidence/dev088-dev106-replay-guide-recovery.json), [docs/planning/evidence/dev025-dev081-dev106-health-observations.json](../docs/planning/evidence/dev025-dev081-dev106-health-observations.json), [docs/planning/evidence/dev026-dev081-verified-inspection.json](../docs/planning/evidence/dev026-dev081-verified-inspection.json), [docs/planning/evidence/dev106-scheduled-runs-guide.json](../docs/planning/evidence/dev106-scheduled-runs-guide.json).

- Implementation brief: [Complete original product and learning content](tasks/DEV-106.md).


## W12

**Complete deferred hosted and enterprise qualification**

### DEV-076

**Prepare deferred AWS India Compose delivery**

**Description:** Choose exact India region, account/eligible server, sizing and budget later; create pinned Compose configuration, TLS/DNS, scoped secret references, durable volumes and resource/health controls.

State: **Deferred**. Original release: R1. Package: PC-06. Responsible discipline: Operations. Relative size: L.

- Current subset: Local identity containers exist; no AWS environment has been provisioned.
- Remaining work: When hosting resumes, select exact India region/account/compute/budget and prepare pinned TLS/DNS/secret/volume/health Compose deployment.
- Complete only when: A reviewable package passes isolated staging checks and uses approved resources; deployment requires explicit authorization.
- Prerequisites: [DEV-070](#dev-070), [DEV-034](#dev-034).
- Owner decision/configuration: D08.
- Inspected source or existing evidence: [infra/identity](../infra/identity), [docs/11_deployment_and_operations.md](../docs/11_deployment_and_operations.md).

- Implementation brief: [Prepare deferred AWS India Compose delivery](tasks/DEV-076.md).

### DEV-077

**Prove off-host recovery and hosted release readiness**

**Description:** Restore application/identity/evidence artifacts into isolation, preserve revoked access and deletion tombstones, measure proposed recovery targets and run all signup/MFA/provider-outage cases.

State: **Deferred**. Original release: R1. Package: PC-06. Responsible discipline: Operations/QA. Relative size: L.

- Current subset: Off-host hosted recovery and release evidence are not complete.
- Remaining work: Back up and restore application/identity/evidence to an isolated host, preserve revocations/deletions and measure recovery.
- Complete only when: A lost-host drill restores permitted state from off-host backups within selected targets and all hosted login/outage cases pass.
- Prerequisites: [DEV-076](#dev-076), [DEV-074](#dev-074), [DEV-075](#dev-075), [DEV-073](#dev-073).
- Owner decision/configuration: D08.
- Inspected source or existing evidence: [docs/11_deployment_and_operations.md](../docs/11_deployment_and_operations.md), [docs/05_non_functional_requirements.md](../docs/05_non_functional_requirements.md).

- Implementation brief: [Prove off-host recovery and hosted release readiness](tasks/DEV-077.md).

### DEV-105

**Qualify selected enterprise deployment policies**

**Description:** Implement only selected dedicated/private-runner/data-location/identity controls and tested backup/export boundaries. AWS India first-hosting selection is not an enterprise SLA.

State: **Not started**. Original release: R2. Package: PC-16. Responsible discipline: Operations/security. Relative size: L.

- Current subset: No enterprise topology or deployment policy has been qualified.
- Remaining work: Select an enterprise profile and validate network/data boundaries, deployment/recovery and private-runner controls.
- Complete only when: Only the selected measured topology is offered; customer isolation and restore/revocation cases pass without an invented SLA.
- Prerequisites: [DEV-103](#dev-103), [DEV-077](#dev-077).
- Owner decision/configuration: D08, D09.
- Inspected source or existing evidence: [docs/11_deployment_and_operations.md](../docs/11_deployment_and_operations.md), [docs/specs/product_access.md](../docs/specs/product_access.md).

- Implementation brief: [Qualify selected enterprise deployment policies](tasks/DEV-105.md).

## Updating completion evidence

For each task attach the source revision, exact fixture/environment/artifact revisions, expected and actual outcome, positive/denial/recovery results, applicable SCN/AC/DX/NFR child evidence, known limitations and reviewer. A complete feature includes its API/data model, private UI states, developer-client disposition and customer documentation wherever its original deliverable requires them. A mock, accepted request or compile-only probe cannot close the task.

Do not mark a task Done solely because some constituent code works. Keep credential activation, standards qualification, hardware evidence, distribution and deferred hosting visible until satisfied. Any scope reduction needs an explicit recorded user decision and must not be reported as completion of the original full scope.

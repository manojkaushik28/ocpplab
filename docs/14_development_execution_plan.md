# Complete development execution plan for EV Charging Lab

**Description:** This is the master plan for completing every task in the EV Charging Lab backlog. It reconciles existing implementation, sequences the remaining work, defines concrete milestone demonstrations and completion evidence, and separates development from owner-controlled credentials, external execution and deferred hosting.

Status: Execution resumed 2026-12-23 after the user instructed development of all tasks under this plan. The first W1 increment delivers run-integrity/recovery fixes, native fault qualification and fresh-source build tooling; DEV-020 and DEV-002 have bounded engineering closure. See [current W1 delivery](22_local_foundation_integrity.md). This does not approve the pending ADK runtime exception, activate deferred providers, provision infrastructure or accept the full release.

The completion target is **all 106 existing tasks**, preserving their IDs and requirement mappings: **35 R0, 42 R1 and 29 R2**, covering **31 business requirements, 75 functional requirements, 40 SCN/AC families and 20 NFRs**. There are **24 additional developer acceptance cases**. Later or optional work stays visible until completed or explicitly changed by the user. Deferred work is not counted as finished.

Use the [complete task-by-task closure checklist](21_complete_task_plan.md) to execute this plan. The [backlog](15_development_backlog.md) retains each original description, dependency, responsible discipline, size and requirement mapping. The [machine-readable register](planning/tasks.json) drives the closure checklist and backlog status cells; `python3 scripts/plan.py --check` verifies all tasks, dependencies, wave assignments, evidence paths and coverage counts. The [implementation status](94_implementation_status.md) records the working product and its limits.

## Confirmed direction and planning assumptions

| Area | Direction to preserve |
| --- | --- |
| Product and UX | EV Charging Lab; owner-selected Codex-inspired neutral palette; original product-led website; shared compact operational components; accessible typography, focus, status and responsive behavior |
| Application runtime | TypeScript/Perry native API and charging engine; semantic browser host and Perry/WASM public preview. A Node product backend was declined |
| AI | Google ADK selected with configurable model/provider credentials. Official ADK JavaScript SDK selected. Bundled SDK passes native Perry offline orchestration; model/evidence/UI integration and live provider qualification remain open |
| Data | PostgreSQL owns application state, jobs, evidence references, grants and audit; existing migrations are immutable once applied |
| Accounts | Real local Keycloak, public verified signup, organization/entity/workspace onboarding, email/password plus configured Google/GitHub, mandatory Administrator MFA and optional non-administrator MFA |
| Immediate delivery | Complete the real local product using local services and controlled protocol peers. Fixture authentication remains an explicit separate mode; public demo data remains synthetic |
| Approved local bounds | 10 online virtual stations per workspace, 2 concurrent runs, 5 min/run, 30 s/step, 2 min queue, 30 s cleanup, 7-day evidence, 90-day audit; 64 KiB text frames and 8 outstanding calls per connection |
| Standards | Approved official OCPP 1.6 edition 2 with April 2025 core/JSON errata and pinned checksums. Other versions/profiles require their own artifact and coverage qualification |
| Credentials | The user will supply Google/GitHub, external SMTP and model credentials later. Implement configuration and local test paths now; retain real-provider acceptance as unfinished until executed |
| Hosting | Existing AWS infrastructure in India, single-server Docker Compose, is selected for later. Exact region/account/compute/domain/sizing and provisioning remain deferred |

The user explicitly requested automatic continuation after each task on 2026-12-24. Continue in dependency order through all unblocked tasks without asking for routine permission. Keep partially verified tasks Partial, carry their outstanding checks forward, and pause only for a concrete unresolved decision or genuine blocker.

The user's development authorization applies to the full planned product. Do not request another blanket implementation approval for ordinary reversible local engineering. Ask only for a concrete unresolved choice or action outside existing authorization. Recording all tasks in the plan does not select an unknown billing provider, optional protocol profile, physical device, external destination, agent write operation, purchase or deployment.

## Reconciled starting point

The current local product already has real verified accounts and tenant onboarding, MFA/team controls, scoped developer credentials, native internal charging runs, saved model/suite revisions, traces/reports, local clients/CLI/read-only MCP/managed skills, sites/station metadata, session evidence, analytics, durable events and scheduled runs. These are reusable implementation, not work to restart from scratch. See [developer/fleet delivery](20_developer_and_fleet_delivery.md), [identity delivery](19_identity_and_tenant_onboarding.md), [operations](18_local_operations_and_cli.md) and [charging execution](17_local_execution_delivery.md).

The reconciliation records **8 bounded tasks Done, 49 Partial, 47 Not started and 2 Deferred**. Partial means that working code exists but the original parent task's complete contracts, UI, failure/recovery, distribution or acceptance obligations are unfinished. These numbers do not measure effort or imply only one functioning feature. No overall completion percentage is claimed.

Existing native/API/identity/browser checks are useful evidence, but none replaces the complete release scenario family or every DX case. This planning review does not promote any acceptance register row to Passed. The precise remaining deliverable and closure test for every task are in the [106-item checklist](21_complete_task_plan.md).

## Execution waves and complete scope

Wave order follows the dependency graph. A wave is a work package, not a calendar promise or an all-or-nothing barrier: a task can start when its own prerequisites are satisfied. For example, missing social-provider credentials must not stop independent CLI, editor or local protocol work. Source-backed local fixture work can proceed while external activation waits.

| Wave | Task coverage | Deliverable and demonstration | Exit evidence |
| --- | --- | --- | --- |
| [W1](21_complete_task_plan.md#w1) — local foundation | DEV-001–035; 35 tasks | Close protocol/runtime/schema/tenant/limits/jobs/redaction/retention gaps. Demonstrate clean real-account onboarding → station/suite → real charge → failed assertion → exact frame → report → cancellation/restart recovery. Complete local public pages and screen states | Complete R0 scenario branches and applicable NFRs; clean installation/recovery; no missing assertion or incomplete cleanup accepted as a pass |
| [W2](21_complete_task_plan.md#w2) — accounts, privacy and sharing | DEV-070–075; 6 tasks | Complete real login/linking/MFA/team/session lifecycle, own-data export/deletion and expiring evidence grants. Qualify Google/GitHub and SMTP after owner configuration | Three-provider positive/negative/recovery evidence, last-admin/race/revocation protections, privacy/deletion and sharing expiry tests |
| [W3](21_complete_task_plan.md#w3) — developer ecosystem | DEV-036–041, DEV-078–081; 10 tasks | Finish the catalog and typed clients, browser OAuth/keyring, CLI distribution, CI trigger metadata, scheduler faults, result webhooks, MCP consent/client compatibility, skills and tested quickstarts | Catalog/handler/client/docs parity, stable errors/exits, no duplicate effects, revoked/foreign grants denied and qualified offered packages |
| [W4](21_complete_task_plan.md#w4) — authoring and fleet | DEV-042–043, DEV-047–053, DEV-091; 10 tasks | Complete visual/declarative workflows, reviewed per-case catalogs, source-separated inventories, sites/maps, session/power history, model catalog, diagnostic/authorization/tariff panels and durable bulk deployment | Graph/file semantic round-trip, immutable evidence, unknown/gap/denominator accuracy, scoped per-item bulk progress and capacity-safe restart/retry |
| [W5](21_complete_task_plan.md#w5) — read-only AI | DEV-096–098; 3 tasks | Resolve ADK runtime, connect scoped evidence retrieval and asynchronous jobs, then deliver cited explanations, fleet tables/charts, history, cancel and budgets | Known-answer/foreign-sentinel/revoked-context/no-data/injection/model-failure fixtures; no arbitrary SQL, shell or write authority |
| [W6](21_complete_task_plan.md#w6) — protocol depth | DEV-044–046, DEV-055; 4 tasks | Pin OCPP 2.0.1 independently, build its lifecycle, then qualify selected 2.0.1 device actions and additional selected OCPP 1.6 profiles | Per-version/action positive, negative and recovery evidence; accepted command kept distinct from observed effect |
| [W7](21_complete_task_plan.md#w7) — lab/proxy/runners/load | DEV-054, DEV-056–060, DEV-103–104; 8 tasks | Build target review, assigned physical devices, route review/drain/rollback, bounded forwarding/admission, target health/Playground, private-runner leases and bounded load tooling | Local denial/fault fixtures first; explicit staging/device enrollment before live tests; single command authority and measured stop/recovery behavior |
| [W8](21_complete_task_plan.md#w8) — OCPI 2.2.1 | DEV-061–069, DEV-092; 10 tasks | Pin the edition and roles; build business identities, discovery/credentials, modules, callbacks, delivery queues, transaction/Session/CDR reconciliation, workflows and deterministic datasets | Local CPO/eMSP onboarding-to-CDR evidence, pagination checkpoints, replay-safe retries and immutable discrepancy records; external partners only after enrollment |
| [W9](21_complete_task_plan.md#w9) — later protocols and experiments | DEV-083–090, DEV-093–095; 11 tasks | Qualify selected OCPP 2.1 and OCPI 2.1.1/2.3.0/hub profiles, extend cases, add offline replay/build comparison/multi-backend investigation, arrival/power simulation, energy limits and named optional booking extension | Independent standard/role/profile fixtures, no replay egress, reproducible comparison and clear requested-versus-observed/extension state |
| [W10](21_complete_task_plan.md#w10) — confirmed agent actions | DEV-082, DEV-099; 2 tasks | Build selected write-MCP/operator proposals with exact resource/input/revision/expiry confirmation and idempotent dispatch | Changed, expired or revoked proposals cannot execute; one confirmed operation has at most one effect; fleet chat stays read-only |
| [W11](21_complete_task_plan.md#w11) — commerce and customer portal | DEV-100–102, DEV-106; 4 tasks | Build explainable usage/estimates, selected subscription/provider entitlements, commercial privacy and complete original customer-facing product/docs/resources content | Ledger/provider replay and entitlement tests, approved legal/rate content, tested snippets and all public routes/CTAs/claims audited |
| [W12](21_complete_task_plan.md#w12) — hosted and enterprise | DEV-076–077, DEV-105; 3 tasks | When the user resumes hosting, prepare/review the AWS India Compose package, off-host recovery and selected enterprise topology | Authorized staging/deployment, measured lost-host restore, preserved revocations/deletion policy and selected topology evidence; explicitly deferred today |

The 12 task lists cover each existing task exactly once. No optional backlog item is quietly removed. A selected protocol family does not mean every optional feature in that standard, and an isolated sandbox extension does not become a core OCPI support claim. If an owner later declines a feature, record that as a scope change rather than calling the original task complete.

## First implementation sequence after this planning pass

Resume W1 by auditing the real implementation against the existing contracts, fixing cancellation/lease/restart/redaction/limits gaps and closing the clean-install and browser-report delivery checks. Bring the remaining API/result/model/suite contracts to the same reviewed baseline before extending them. Finish the local screen/state matrix and attach R0 child acceptance evidence, then close DEV-035.

W2 and W3 extend already working local account/developer code. Keep Google/GitHub/SMTP provider checks open until credentials arrive, while completing local privacy/sharing, keyring/consent, CI/webhook fixtures and client parity. W4 then establishes the richer fleet/workflow evidence needed by W5. The selected ADK JavaScript SDK and private read-only worker/job path now pass local native qualification. Live model configuration and complete W5 acceptance remain open; independent local work continues.

W6–W9 add standards and integration domains according to their individual prerequisites. Build owned local CSMS/CPO/eMSP/runner/callback fixtures before using external resources. W10 follows reliable scoped read evidence and the selected exact-confirmation action contract. W11 follows versioned units and privacy ownership. W12 stays on the full plan but is not activated by local development work.

## Per-task implementation contract

For every task the closure checklist specifies title, description, responsible discipline, relative size, dependency IDs, current subset, inspected source, remaining deliverable, owner-controlled gates and a concrete completion test. The implementation package must then contain the applicable API/data model/migration, operational UI, developer-client disposition, failure/recovery behavior and customer guidance. A frontend-only example does not complete a backend feature.

Before changes, identify the affected BR/FR/SCN/AC/NFR and version/role/profile rows from the existing backlog and traceability register. Expand L-sized tasks into reviewable increments without replacing the parent task or dropping its remaining scope. Routine reversible technical choices use the existing approved stack; add a decision only when the unknown choice affects the owner's provider, product policy, external effects, credentials, spend or commitments.

New migrations must preserve applied checksums, tenant constraints, immutable revisions, idempotency and auditable transitions. Protocol identifiers cannot confer application scope. Rebuildable projections do not replace authoritative records. New catalog operations must not silently widen issued developer grants. Every automation path uses current server-side authority and the same run/evidence verdict rules.

## Screen and API completion checklist

| Product area | Required end-to-end path | Required states |
| --- | --- | --- |
| Public website | Outcome headline → original simulated preview → actual product/docs/demo/account route | Accurate capabilities/versions, reduced motion, working navigation/CTA, mobile and truthful unconfigured enquiries |
| Account and workspace | Signup/verify/login → MFA → entity/workspace → team/profile/session/privacy | Linking/recovery, expired invitation, wrong tenant, revoked session, last admin, denied/deleting/exporting/success |
| Fleet and sites | Filtered inventory/map/list → station/model/site → connector/session/power/configuration/log | Never connected, unknown/gap/stale, partial source failure, revision conflict, archive/restore and partial bulk result |
| Test authoring | Template/catalog/graph/file → validate/save revision → review target/budget → submit | Unsupported case/profile, invalid graph, stale save, no capacity, duplicate retry and queued/cancelled states |
| Results and evidence | Run → assertion/case → correlated frame → authorized report/share | Separate execution/cleanup/gate, capture gap, inconclusive/skipped required case, expired/revoked evidence |
| Developer access | Grant/login/consent → schema/help → API/SDK/CLI/MCP/skills → result/CI | Scope mismatch, expiry/rotation/revoke, keyring failure, bounded input/result, safe timeout and stable exit/error |
| Roaming/proxy | Party/peer/route review → connection/sync/command/delivery → final effect/reconciliation | Denied target, drain/revoke, partial page, failed callback, retry/conflict, missing record and version-role mismatch |
| AI and commerce | Authorized question → cited answer/history, or usage estimate → selected sandbox subscription | No data, model/budget failure, cancel/partial output, revoked context, unknown usage and failed/unconfigured payment |
| Operations | Observed health/policy → alert/delivery → retention/recovery/restore | Unknown/fresh/stale/degraded, unavailable dependency, denied change, resumable deletion and failed restore |

Apply the current neutral design system in docs/93_ui_ux_guidelines.md throughout: typography, spacing, borders, buttons, forms, tables, badges, icons, focus and motion. Every key screen needs loading, empty, error and success states, keyboard operation, visible focus, meaningful status text, contrast and mobile/200% zoom checks. Do not expose an unusable feature as a working navigation destination.

## Verification, evidence and complete-product gates

Product tests and planning checks prove different things. Existing tests remain regression evidence. Close a task with its own positive, denial and recovery conditions; close a release/scenario family only when all applicable child branches pass. Use source/artifact revisions, fixture seed, role/environment, expected/actual, assertion/frame reference, result and reviewer for each evidence record. Named reviewers can be assigned at handover; do not invent staff or mark self-inspection as independent acceptance.

| Completion gate | Required evidence |
| --- | --- |
| Task closure | Every original deliverable and explicit completion test satisfied; current code, UI/client/docs where applicable, tests and limitations recorded |
| Local product | All W1 task conditions and R0 branches accepted; clean real-account setup through charging/failure/evidence/cancel/restart works without seeded fixture dependence |
| Feature expansion | Every delivered version/role/action/module/profile has its own approved artifact and lifecycle/error/recovery evidence |
| Developer ecosystem | All 24 DX cases with applicable runtime/OS/client/agent branches; operation parity and every offered quickstart/package tested |
| Full requirement acceptance | All 40 SCN/AC families and 20 NFRs have required child evidence across the final selected full scope; no unexecuted branch is passed by a partial fixture |
| Provider and physical acceptance | Real configured Google/GitHub/SMTP/LLM/billing/delivery paths and assigned external/device effects tested; disabled settings alone do not pass |
| Hosted completion | Deferred W12 resumed explicitly, approved environment qualified and measured off-host restore/identity/deletion/revocation behavior accepted |
| Final whole-product audit | All 106 original tasks closed, no unresolved blocking defect, route/claim/documentation audit complete, supported distribution/configuration inventory and recovery handover supplied |

Until the final whole-product gate passes, report exactly which milestones are accepted and which work remains. A decision/credential/hardware/hosting gate left open prevents the affected full task from being called complete. It does not prevent independent local tasks from progressing. Never substitute synthetic success, a queued request, a compile-only probe or a selected provider name for operational evidence.

## Decisions from the user and configuration timing

The [decision/configuration table](21_complete_task_plan.md#decisions-and-owner-configuration) records 12 decision/qualification topics and 3 credential groups with timing and recommendations. D01 now has a passing native Perry/ADK JavaScript offline orchestration result. No Python or Node product-service exception is needed for that path. Model/provider, Google/GitHub and SMTP credentials will be configured later by the user; they do not block independent local implementation. See [the JavaScript SDK qualification](../scripts/qualification/adk-native/README.md).

Google/GitHub and SMTP are already selected; ask for activation only when the user is ready to configure the protected files. Do not request secrets in chat. Model/provider selection and actual key/gateway configuration are needed for live AI qualification, not offline orchestration tests. Later standard/profile, external-target/device, exact agent-write, commercial/legal, extension, workload and hosted details are asked one at a time at their affected implementation/activation boundary.

No further AWS setup question is needed now. AWS geography, single-server Compose and the choice of Keycloak/public signup/current neutral branding are already decided. Exact India region code and resource details remain deferred. No cloud purchase, publication, registry upload, Git push or deployment is included in this planning request.

## Scheduling, estimates and progress reporting

This plan supplies an executable dependency order and milestone outcomes, not a fabricated completion date. Existing S/M/L/Spike sizes remain relative; large protocol/fleet/enterprise tasks must be decomposed and estimated from actual qualified dependencies. Credential, assigned-hardware, owner-choice and deferred-hosting wait time is tracked separately from active engineering. A calendar commitment needs actual available capacity and resolved unknowns.

At each handover report: tasks closed; implemented but unfinished tasks; scenario/DX evidence accepted; open defects; blocked dependencies; owner decisions/configuration needed next; and the next demonstrable milestone. Regenerate the closure checklist/backlog from the register, run the plan and viewer checks, and update the implementation/evidence register. Do not label a milestone or the whole platform complete while any of its required tasks remain Partial, Not started or Deferred.

## Sequential development update — 2026-12-24

The user requested development one task at a time and approved a specification-first workflow. DEV-001/002/003/004/005 and DEV-020 now have bounded closure evidence. DEV-005 began with its [implementation brief](tasks/DEV-005_local_tooling.md), then completed [clean local installation/startup/recovery qualification](26_local_tooling_and_recovery.md). The approved baseline and prior native transport/persistence evidence retain their separate scopes.

DEV-006 is locally qualified. The next unfinished foundation task is **DEV-007 — persist isolated workspace environments**; backend isolation/recovery qualification now passes 101 tests, with keyboard/lifecycle/mobile UI checks observed. Only the actual 200% browser zoom verification remains unexecuted after the native browser driver failed; task closure stays pending. Retain the linked specifications and close each remaining obligation with evidence. Resolve routine local choices within existing authorization; ask one question with a recommendation only when a product/owner decision is needed. All 106 task specifications are now linked from [the task specification index](tasks/README.md), with task-specific interfaces/data/verification and explicit gates. The user requested completing every specification before further feature implementation; that checkpoint is recorded in [specification review evidence](planning/evidence/all-task-specifications.json). Full release acceptance, future distribution rights and external/provider/deployment gates remain separate.

Automatic continuation has reached DEV-015 after backend qualification of [evidence privacy](34_evidence_privacy_and_capture_gaps.md), [retention](35_retention_artifact_and_recovery_policy.md) and [model revisions](36_model_revisions_and_compatibility.md). The latest combined regression passed 183 tests. DEV-013/014 keep their unexecuted interactive checks; full SCN/AC/DX acceptance remains Not run. The execution-state register carries these obligations forward without blocking independent backend work.

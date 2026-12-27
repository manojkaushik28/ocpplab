# Implementation plan and acceptance scenarios

**Description:** This document organizes implementation into reviewable slices and defines how the resulting behavior will be demonstrated. It connects each slice to fixtures, failure cases, demo steps and acceptance records while keeping proposed checks separate from executed results.

Status: Canonical release verification, **no whole release acceptance recorded**. Individual runtime engineering checkpoints are linked from the implementation/task evidence registers. Owner: QA/release lead. SCN definitions and AC evidence records are canonical here. A product report is not certification. [Traceability](91_traceability.md) maps every FR and BR to these cases.

The [execution plan](14_development_execution_plan.md) and [development backlog](15_development_backlog.md) translate these scenarios into 106 delivery tasks. They do not change SCN/AC definitions or mark any scenario passed. Local DEV-035 is the R0 acceptance gate; mixed-release scenarios require separately identified evidence for each delivered increment.

## Ordered implementation slices

Each row is independently reviewable. Paths are proposed ownership, not existing application files. Approve prerequisites and interface details before coding. Root npm verification commands exist for the current preview. Product integration/startup commands remain implementation obligations until the actual services are wired and qualified.

| Slice and release | Title | Description | Owning paths and dependencies | Interfaces and fixtures | Negative cases and verification | Demonstration steps |
| --- | --- | --- | --- | --- | --- | --- |
| S0 / R0 foundation | Establish workspace access and control contracts | Create the scoped workspace foundation, seeded environment and permission-controlled contracts that every later test path uses. | packages/contracts, apps/api, docs; DEC-01/02/04/05 | Scoped identities, environment/target seed, run/event contracts; two-workspace fixture | Contract validation, SCN-04/05/17/18; lint/typecheck/build/unit | Select seeded environment, show denied foreign record and approved internal target |
| S1 / R0 protocol vertical slice | Complete a charge and produce test evidence | Build the smallest working protocol path from virtual-station connection to a complete charging session, a deliberate failed assertion and a machine-readable result. | packages/ocpp, apps/runner, packages/test-fixtures; S0 + STD-01 | Typed versioned suite authoring, local OCPP-J reference connection and R0 JSON/JUnit/local machine result; seed 41 full charge | SCN-01/02/03/09, NFR-07/09; protocol integration and restart | Connect → boot → authorize → meter → stop; show deterministic failed assertion and cleanup |
| S2 / R0 usable product | Deliver the public demo and usable first-run console | Connect the product website, isolated sample demo and console screens so a user can complete onboarding, run a test and investigate its evidence. | apps/website, apps/console, packages/ui; S1 evidence/API | Browser-only demo, onboarding, station detail, run results, offline Playground, internal Health, export and run-again; own synthetic previews | SCN-25/17/21/23, NFR-04/06/14; browser desktop/mobile/keyboard and redaction | Public demo → safe sign-in intent → seed run → frame → return → printable report |
| S3 / R1 automation/operations | Integrate automation and operational recovery | Add the selected CI clients, schedules, notifications and hosted operational checks over the accepted first-release contracts. | apps/api, apps/runner, integration adapters; accepted R0 | Versioned API/CLI, JUnit/JSON, webhooks, health/restore fixtures | SCN-10/18/21; CI gate mismatch and restore drill | Submit same run twice, show one run, fail gate and inspect evidence |
| S4 / R1 protocol/lab | Add selected OCPP 2.0.1 and physical lab testing | Extend the protocol adapter and station workflows to the reviewed 2.0.1 subset, assigned physical chargers and approved staging routes. | packages/ocpp, apps/runner, reviewed route deployable; STD-02 + DEC-07 | 2.0.1 core/device subset, enrolled charger/route, single upstream | SCN-06/19; policy/timeout/drain/rollback evidence | Full 2.0.1 charge; assigned physical boot via reviewed staging route |
| S5 / R1 roaming | Deliver bilateral OCPI 2.2.1 validation | Implement the selected sandbox CPO/eMSP workflow from discovery and credential exchange through module synchronization, commands and charging-record reconciliation. | packages/ocpi, apps/api/runner/console; STD-05 + peer policy | CPO/eMSP 2.2.1 bilateral onboarding, core modules, callbacks, reconciliation | SCN-07/08/13; paging, duplicate, failed rotation and missing callback | Discover → credentials → modules → Session/CDR → reconciliation |
| S6 / R2 protocol and replay | Add later protocol versions, replay and comparison | Introduce independently approved protocol editions and repeatable offline or paired-build testing with explicit normalization and timing limits. | protocol adapters, runner, fixtures; STD-03/04/06 + accepted prior slices | 2.1/remaining OCPI lifecycles, offline bundle and normalized diff | SCN-11/12/19/20; zero egress, separate lifecycle per version | Replay offline and compare two approved simulated builds |
| S7 / R2 scale/enterprise | Add selected scale, private-runner and enterprise features | Implement the approved energy, load, private-network, developer-client and governance capabilities and verify their individual workload and access boundaries. | runner/API/console; approved budgets/leases/deployment profile | Energy/load fixtures, private runner, scoped evidence assistant, selected SDK/read-only MCP clients, governance | SCN-10/14/15/16/22/24 and NFR-16; scope/lease/resource faults | Stop bounded load, revoke runner, inspect energy and cited explanation |

First implementable slice **after approval**: S0 followed immediately by S1 as a narrow end-to-end API/runner result. Avoid building broad navigation before a full charge and a failed assertion can be evidenced. R0 completion also requires S2; S0 alone is not a released platform.

## Scenario definitions

Repeat scenario families separately per released protocol edition, role and profile. Evidence must identify exact fixture/schema/engine/suite/target revisions, seed, clocks, source labels, request IDs, results, frame links, environment and reviewer. Integration tests use synthetic fixtures; external or physical work requires distinct target approval.

### SCN-01 — Complete a charge in the seeded environment

- Description: Verify that a new operator can use the provided virtual station and reference backend to complete a charging session. The result must include the configuration and correlated evidence needed to inspect that first test.

- Proposed release: R0.
- Given: New operator, generic AC/DC model, internal reference target, seed 41.
- When: Create station, connect/boot/heartbeat/status, authorize, start, meter, stop through UI and API.
- Then: One acknowledged transaction, ordered CALL/RESULT evidence, no external URL; capture snapshots.
- Negative/recovery checks: Rejected boot, missing ack, unplug/stop race and nondecreasing meter.
- Acceptance evidence slot: AC-01; owner QA plus relevant domain owner. Status: Not run.

### SCN-02 — Verify expected rejection and protocol-error results

- Description: Verify that a test can pass when it correctly expects a rejected authorization or protocol error. Unexpected acceptance, malformed responses and correlation errors must remain visible failures.

- Proposed release: R0.
- Given: Rejected synthetic token fixture, valid expected CALLERROR and invalid/unmatched-response fixtures.
- When: Execute negative authorization suite.
- Then: Case passes when rejection matches expectation; no transaction.
- Negative/recovery checks: Unexpected acceptance, invalid reference response, unmatched IDs, old connection epoch, duplicate/late CALLRESULT and CALLERROR mismatches must fail visibly without advancing transaction state.
- Acceptance evidence slot: AC-02; owner QA plus relevant domain owner. Status: Not run.

### SCN-03 — Author a suite and investigate a failed assertion

- Description: Verify that invalid suite definitions are rejected before publication and a valid suite can produce an explainable failed check. The user must be able to inspect expected and actual values and return to the same run context.

- Proposed release: R0.
- Given: Meter mismatch fixture and saved run-list filters.
- When: Validate/publish a typed suite revision, run it, open failed case, inspect expected/actual and frame, return.
- Then: Failed verdict with exact frame/schema/source links and preserved filters.
- Negative/recovery checks: Reject unknown step/assertion kinds, unsupported actions, invalid typed inputs and unbounded matrices before publication. Missing frame produces incomplete evidence, not a fabricated payload; all-required-skipped, zero required assertions and failed cleanup never yield Passed.
- Acceptance evidence slot: AC-03; owner QA plus relevant domain owner. Status: Not run.

### SCN-04 — Enforce workspace access and revoke permissions

- Description: Verify that records and actions stay within the user’s granted workspace, project and environment. Revocation must prevent new private access or side effects while public sample content remains available.

- Proposed release: R0.
- Given: Two workspaces, two projects/environments within one workspace, viewer/operator/admin/service identities and anonymous public visitor.
- When: Try foreign list/detail/frame/stream/export/action URLs; revoke identity and reuse connection.
- Then: No cross-scope data or mutation; revoked identity denied.
- Negative/recovery checks: Last-admin removal, expired invitation, guessed IDs, project/environment mismatch, and revocation between queue admission and side-effect dispatch. Public demo/content remains accessible anonymously but reveals no private resources.
- Acceptance evidence slot: AC-04; owner QA plus relevant domain owner. Status: Not run.

### SCN-05 — Block tests against unauthorized destinations

- Description: Verify that a test cannot contact a destination without current registration, approval and permission. Include changed endpoints and disallowed URLs returned by discovery or redirects.

- Proposed release: R0 internal; R1 external.
- Given: Seeded target and separately approved/disallowed endpoint fixtures.
- When: Attempt unapproved target; in R1 change endpoint, redirect and discovered callback URL.
- Then: No outbound traffic without current enrollment/role/destination policy.
- Negative/recovery checks: DNS address change, forbidden range, expired approval and redirect.
- Acceptance evidence slot: AC-05; owner QA plus relevant domain owner. Status: Not run.

### SCN-06 — Onboard a physical charger and manage its route

- Description: Verify that an assigned lab charger can use its approved reference or staging connection. Route changes, credential rotation and rollback must preserve a single command path and expose blocked or uncertain transitions.

- Proposed release: R1.
- Given: Assigned charger, bounded reference CSMS and approved staging CSMS, prior/new route revisions.
- When: Register and boot hardware directly against the assigned reference CSMS; separately review/apply/drain a staging route, capture session, rotate credential and rollback.
- Then: Exactly one upstream/physical command path; source and route revision visible.
- Negative/recovery checks: Unassigned device, equal-priority conflict, active-session drain timeout, ambiguous socket write, upstream outage and incomplete capture; blocked drain cannot migrate a live transaction.
- Acceptance evidence slot: AC-06; owner QA plus relevant domain owner. Status: Not run.

### SCN-07 — Onboard a roaming partner through CDR exchange

- Description: Verify a bilateral sandbox integration from version discovery and credentials to the selected modules, Session and final charge detail record. The result must identify incomplete steps and version-specific differences.

- Proposed release: R1 2.2.1; R2 2.1.1/2.3.0.
- Given: Version-specific CPO/eMSP fixtures, party identities, approved peer URLs.
- When: Discover versions/endpoints, exchange credentials, sync core modules, session and final CDR.
- Then: Each released version has end-to-end evidence, module role/direction, checkpoint and final record.
- Negative/recovery checks: Missing module, incompatible version, failed/ambiguous credential rotation, invalid records within a page, filter/next-link validation, changing page sets, failed window completion and duplicate/out-of-order updates. Legacy 2.1.1 fixtures do not require the 2.2+ endpoint role field.
- Acceptance evidence slot: AC-07; owner QA plus relevant domain owner. Status: Not run.

### SCN-08 — Distinguish command acceptance from its final outcome

- Description: Verify that the immediate response to a roaming command does not appear as final success. Correlate the callback, peer deadline and observed charging state, including missing or conflicting callbacks.

- Proposed release: R1; each released OCPI version.
- Given: Accepted/rejected/delayed command and callback fixtures with command-specific response URL, peer timeout and separately configured local budgets.
- When: Send, inspect immediate result, wait for callback under deadline.
- Then: Immediate acceptance distinct from final outcome; callback linked and deduped.
- Negative/recovery checks: No callback after the applicable peer deadline → Timed Out; local-budget exhaustion is labeled separately. Wrong peer denied; body with no callback-ID field still correlates via response URL; duplicates/conflicting/late callbacks cannot rewrite a terminal result or silently prove a charging session started.
- Acceptance evidence slot: AC-08; owner QA plus relevant domain owner. Status: Not run.

### SCN-09 — Cancel a run and recover interrupted work

- Description: Verify cancellation before and during execution, including a runner restart while cleanup is in progress. No new work may start after cancellation, and unresolved device state and capacity accounting must remain visible.

- Proposed release: R0.
- Given: Queued, running and active-charge fixtures; 30 s cleanup deadline.
- When: Cancel at each point, restart runner during stop, inspect lease and cleanup.
- Then: No new dispatch after cancel; Cancelled remains terminal; cleanup uncertainty visible; slot released.
- Negative/recovery checks: Lost stop ack, stale worker completion, queue expiry with no dispatch, cancel-vs-finish race, duplicate cancellation, permission/target revocation and emergency deny. Quarantined physical usage remains visible after logical capacity is released.
- Acceptance evidence slot: AC-09; owner QA plus relevant domain owner. Status: Not run.

### SCN-10 — Consume consistent results from automation clients

- Description: Verify that JSON, JUnit and local exit status describe the same run and release-gate result. Later clients, schedules and webhook delivery must preserve the result and authorization rules.

- Proposed release: R0 local machine output; R1 scheduled/CLI/webhook integration; R2 selected SDK/read-only MCP integration.
- Given: Scoped CI identity, commit ref and golden verdict fixtures.
- When: R0 creates/polls a local run and consumes JSON/JUnit plus process exit status; R1 repeats via CLI/scheduler and deduplicates webhook delivery; R2 selected SDK/read-only MCP clients prove equivalent API scopes and denial behavior without adding MCP actions.
- Then: Required failure/timeout/skip/infra error blocks gate with evidence; exports agree.
- Negative/recovery checks: R0 includes every domain verdict, missing required evidence and cleanup failure in machine mappings. R1 adds lost delivery, retry replay, schedule misfire and non-overlap; delivery failure cannot rewrite the stored test verdict.
- Acceptance evidence slot: AC-10; owner QA plus relevant domain owner. Status: Not run.

### SCN-11 — Sanitize a field trace and replay it offline

- Description: Verify that an authorized trace becomes a reproducible bundle without persisting raw sensitive data. Repeated offline playback must preserve correlation and produce no outbound test traffic.

- Proposed release: R2.
- Given: Authorized imported trace with canary secrets and strict network deny.
- When: Sanitize, bundle, play twice offline and compare.
- Then: Ordering/correlation retained, no secret, zero egress, deterministic normalized state.
- Negative/recovery checks: Malformed/oversized raw input discarded without disk/log persistence; only sanitized candidates may enter review quarantine; unsanitized export denied.
- Acceptance evidence slot: AC-11; owner QA plus relevant domain owner. Status: Not run.

### SCN-12 — Compare behavior between two approved CSMS builds

- Description: Verify that equivalent virtual-station inputs reveal meaningful differences between backend builds. Only declared variable fields may be normalized, and incomplete or nondeterministic comparisons must be labeled.

- Proposed release: R2.
- Given: Two approved CSMS builds driven only by virtual stations, same fixture/seed/controlled clock inputs and normalization revision; external timing limits declared.
- When: Run pair and inspect payload/state diff.
- Then: Dynamic IDs normalized only by declared rules; semantic change retained.
- Negative/recovery checks: Physical command fan-out and unavailable second target denied/incomplete.
- Acceptance evidence slot: AC-12; owner QA plus relevant domain owner. Status: Not run.

### SCN-13 — Reconcile transaction, Session and CDR records

- Description: Verify that linked charging and roaming records agree on energy, timing, tariff references and test totals. Duplicates, conflicting records and missing sources must produce an explainable result.

- Proposed release: R1 basic; R2 expanded versions.
- Given: Linked transaction, Session/CDR, tariff/currency/rounding fixtures.
- When: Compare energy, timestamps, tariff version, totals, tax, rounding and duplicate updates.
- Then: Named assertions explain all differences with cross-protocol sources.
- Negative/recovery checks: Tariff changed mid-session, energy unit error, identical repeated CDR, conflicting payload under the same CDR ID, selected credit-CDR linkage and missing source.
- Acceptance evidence slot: AC-13; owner QA plus relevant domain owner. Status: Not run.

### SCN-14 — Validate EV charging within site power limits

- Description: Verify that simulated vehicle arrivals and charging demand respect site and connector limits. Energy accounting and any selected protocol energy-control behavior must be checked against the declared fixture.

- Proposed release: R2.
- Given: Arrivals, SoC curves, site/connector capacities and reviewed profile.
- When: Advance logical clock, allocate power, integrate energy; exercise approved 2.1 flows.
- Then: Power limits and energy balance hold; unsupported flows blocked.
- Negative/recovery checks: Infeasible capacity, power/energy sign convention and unsupported profile.
- Acceptance evidence slot: AC-14; owner QA plus relevant domain owner. Status: Not run.

### SCN-15 — Restrict a private runner to its assigned jobs

- Description: Verify that an enrolled customer-network runner can execute only jobs covered by its current lease and scope. Expired, revoked or foreign assignments must not cause new work.

- Proposed release: R2.
- Given: Opted-in enrolled runner and job/target/environment scopes.
- When: Acquire/renew job lease, revoke/expire, attempt stale and foreign jobs.
- Then: No work outside lease/scope; loss yields partial evidence and Infrastructure Error.
- Negative/recovery checks: Network loss during action, credential expiry and old lease commit.
- Acceptance evidence slot: AC-15; owner QA plus relevant domain owner. Status: Not run.

### SCN-16 — Explain a failed check using read-only evidence

- Description: Verify that an assistant cites permitted evidence when explaining a failure and proposing a scenario change. Missing or malicious trace content must not grant more access or trigger actions.

- Proposed release: R2.
- Given: Failed run, foreign run ID and adversarial text inside synthetic frame.
- When: Ask for explanation and draft scenario suggestion.
- Then: Every factual claim cites authorized evidence; no mutation or execution.
- Negative/recovery checks: Missing frame and attempted instruction in payload never widen scope.
- Acceptance evidence slot: AC-16; owner QA plus relevant domain owner. Status: Not run.

### SCN-17 — Enforce limits, redact exports and expire evidence

- Description: Verify that admission limits, resource release, report access and retention work together. Sensitive values must remain absent from persisted exports, and expired or revoked artifacts must become inaccessible.

- Proposed release: R0; shared grants R1.
- Given: One remaining capacity slot, canary secrets, expiring data/grant.
- When: Race admission, cancel, export/download, revoke/expire, advance retention.
- Then: No oversubscription/secret leak; usage/release accurate; links invalid after revocation/expiry.
- Negative/recovery checks: Parser failure, full disk, foreign download, expired artifact cache, early policy shortening and restore after deletion; raw-wire schema verdict stays distinct from redacted-view validity.
- Acceptance evidence slot: AC-17; owner QA plus relevant domain owner. Status: Not run.

### SCN-18 — Handle API retries, pagination and operation access

- Description: Verify that request retries do not create duplicate logical runs and that paged results remain within their original scope. Include stale revisions, invalid cursors, operation polling and typed failure responses.

- Proposed release: R0.
- Given: Scoped identity, same/different request bodies and paged resources.
- When: Retry concurrent same-key create, conflict body, follow cursor, resume events.
- Then: One run/reservation; 409 for changed body; stable scoped pages; duplicate event deduped.
- Negative/recovery checks: Expired key, changed filter cursor, revoked identity, foreign operation polling, stale policy revision, malformed request/typed error, run-again new key versus same-key retry, and stream gap.
- Acceptance evidence slot: AC-18; owner QA plus relevant domain owner. Status: Not run.

### SCN-19 — Verify each selected OCPP version and device feature

- Description: Verify the charging lifecycle and selected device actions independently for each released edition or profile. Unsupported features, missing acknowledgments and profile-specific failures must not inherit another version’s passing evidence.

- Proposed release: R1 selected 1.6J optional actions and 2.0.1; R2 2.1; optional profile gates.
- Given: Pinned edition/schema, approved action/profile fixtures.
- When: Run full charge per 2.x version; test remote start/stop/reset/availability and selected device/profile subset.
- Then: Only tested profile rows accepted; rejected/timeout actions honest; native lifecycle correct.
- Negative/recovery checks: Unapproved profile blocked; local auth/reservation/firmware/diagnostics/smart-charging each separately reviewed.
- Acceptance evidence slot: AC-19; owner QA plus relevant domain owner. Status: Not run.

### SCN-20 — Qualify optional OCPI modules and hub routing

- Description: Verify a selected optional module or hub topology under its own version and role contract. A passing bilateral core test must not imply support for optional or proprietary behavior.

- Proposed release: R2.
- Given: Pinned version/role/topology and separately approved module fixture.
- When: Exercise allowed hub routing, ChargingProfiles/HubClientInfo if selected.
- Then: Independent module/direction evidence; bilateral claim does not imply hub/booking/payment support.
- Negative/recovery checks: Inapplicable 2.1.1 module, unknown custom extension and unsupported hub role.
- Acceptance evidence slot: AC-20; owner QA plus relevant domain owner. Status: Not run.

### SCN-21 — Show accurate health and restore retained state

- Description: Verify that health reflects the available observations and their age, independently from the user-interface stream. Restore checks must preserve deletion decisions and identify unavailable or incomplete operational data.

- Proposed release: R0 internal; R1 hosted.
- Given: No observation, fresh/aged observations, backup and redacted alert fixture.
- When: Observe Unknown, Healthy/Unavailable, Stale; disconnect UI stream; restore isolated backup.
- Then: Correct path health independent of stream; deleted data stays deleted after restore.
- Negative/recovery checks: Missing metrics, failed alert delivery, old tombstone and region-policy violation.
- Acceptance evidence slot: AC-21; owner QA plus relevant domain owner. Status: Not run.

### SCN-22 — Verify the selected enterprise deployment controls

- Description: Verify the identity, access, data-location, audit and entitlement controls of an explicitly selected enterprise profile. Missing or unapproved options must remain unavailable.

- Proposed release: R2.
- Given: Approved SSO/provisioning, residency, audit and entitlement profile.
- When: Provision/revoke user, execute test, export audit, inspect backup region and usage.
- Then: Only approved identity/region/entitlement behavior active; revocation enforced.
- Negative/recovery checks: Missing provider, wrong residency, unavailable entitlement and invented price/plan prohibited.
- Acceptance evidence slot: AC-22; owner QA plus relevant domain owner. Status: Not run.

### SCN-23 — Validate a request before an authorized playground send

- Description: Verify schema-based request composition and saved synthetic examples without live sends in R0. The later send capability must contact only a permitted counterpart and retain correlated response evidence.

- Proposed release: R0 offline; R1 live.
- Given: Pinned supported schema, valid and invalid synthetic action payload.
- When: Generate form, validate/save example; R1 send to approved counterpart.
- Then: R0 reports required-field errors without outbound test traffic and saves a valid synthetic example; R1 authorized invocation links response/callback.
- Negative/recovery checks: Unavailable schema, invalid field, forbidden target and callback timeout.
- Acceptance evidence slot: AC-23; owner QA plus relevant domain owner. Status: Not run.

### SCN-24 — Stop a bounded load test and measure recovery

- Description: Verify that a load plan respects its approved budget, responds to controlled faults and stops growth at a selected threshold. The report must show achieved load, latency, errors, resource usage and recovery.

- Proposed release: R2.
- Given: Explicit enrolled target, ramp/hold/cooldown/budget and controlled faults.
- When: Run bounded workload; inject delay/disconnect/reboot/duplicate/callback delay; cross stop threshold.
- Then: Growth stops on threshold; p50/p95/p99/errors/connections/reconnect/resources report wall time.
- Negative/recovery checks: Missing budget denied, quota race, runner resource cap and cleanup deadline.
- Acceptance evidence slot: AC-24; owner QA plus relevant domain owner. Status: Not run.

### SCN-25 — Navigate the public demo and accessible first-run workflow

- Description: Verify the visitor’s path from product information and a browser-only demo into an authorized first test. Include mobile layout, keyboard access, form errors, direct-link permissions and return navigation.

- Proposed release: R0.
- Given: Synthetic public demo, mobile/desktop and keyboard path; enquiry configured/unconfigured modes.
- When: Walk nav, version page, demo play/step/reset/failure/report, preserved sign-in intent and first run.
- Then: No account/live transport for demo; working next actions, truthful scope/forms and accessible statuses.
- Negative/recovery checks: Offline preview, form errors, denied deep link, reduced motion, stale stream and mobile frame return.
- Acceptance evidence slot: AC-25; owner QA plus relevant domain owner. Status: Not run.


## Expanded feature verification scenarios

These are proposed acceptance contracts for the expanded backlog. None has been executed as product runtime acceptance.

### SCN-26 — Investigate catalog-based fleet deployment and sites

- Description: Source/site/model provenance remains stable; accepted work survives browser closure; identities and quota are not duplicated.
- Proposed release: R1 inventory/catalog; R2 bulk.
- Given: Reviewed model/site/target revisions, scoped users and a bounded bulk request.
- When: Create/filter/map a fleet; pause, cancel and retry a partial deployment across restart.
- Then: Source/site/model provenance remains stable; accepted work survives browser closure; identities and quota are not duplicated.
- Negative/recovery checks: Foreign-site access, absent coordinates, unsupported model/version and ambiguous partial deployment are explicit.

### SCN-27 — Inspect sessions, authorization, diagnostics and test tariffs

- Description: Unknown is not zero; queued command is not observed success; tariff and evidence revisions reproduce the result.
- Proposed release: R1 basic; R2 qualified actions.
- Given: Versioned authorization/tariff/model fixtures and missing/late telemetry.
- When: Run accepted/rejected authorization cases and inspect session power, diagnostic/configuration views and cost evidence.
- Then: Unknown is not zero; queued command is not observed success; tariff and evidence revisions reproduce the result.
- Negative/recovery checks: Expired cache, concurrent token, unsupported action, missing meter/stop, cross-party tariff and denied physical command.

### SCN-28 — Publish compatible operations and revoke developer credentials

- Description: Published operation metadata is consistent; no secret is recoverable from listing; revoked authority stops new dispatch.
- Proposed release: R1.
- Given: Versioned operation manifest, two workspaces, token expiry/rotation and revoked membership.
- When: Generate discovery/contracts; authenticate, poll 202 operations and revoke a credential while a job is queued.
- Then: Published operation metadata is consistent; no secret is recoverable from listing; revoked authority stops new dispatch.
- Negative/recovery checks: Unknown version/operation, response loss, bad pagination, expired token, unavailable keyring and foreign resource.

### SCN-29 — Prove CLI and language client equivalence

- Description: Equivalent inputs yield the same scoped outcomes; typed errors, JSON output and exit status agree.
- Proposed release: R1 CLI; R2 SDK.
- Given: The same API fixture and principal in browser, CLI, Python and TypeScript clients.
- When: Discover operations, pass nested/JSON input, page results, watch/cancel/export and process failures.
- Then: Equivalent inputs yield the same scoped outcomes; typed errors, JSON output and exit status agree.
- Negative/recovery checks: No blanket retries on mutations; incompatible package/binary, piped output, duplicate requests and incomplete evidence.

### SCN-30 — Enforce MCP consent and confirmed write scope

- Description: Read grants hide and refuse writes; changed or revoked authority cannot dispatch; tool audit links to the operation.
- Proposed release: R2 read; R2 proposed write expansion.
- Given: Read-only and separately enabled write grants, selected workspace and bound confirmation.
- When: Discover/call read tools; forge a write under read scope; change a confirmed target; revoke an app.
- Then: Read grants hide and refuse writes; changed or revoked authority cannot dispatch; tool audit links to the operation.
- Negative/recovery checks: Expired confirmation, replay, wrong workspace, direct tool call and unapproved external/physical target.

### SCN-31 — Validate agent skill package provenance and workflows

- Description: Every command resolves to a released operation; skills contain no secrets and do not confer permission.
- Proposed release: R2.
- Given: Original skill pack, released CLI/API catalog and synthetic quickstart fixtures.
- When: Generate/install-instructions/upgrade metadata and execute the documented approved workflow against contract fixtures.
- Then: Every command resolves to a released operation; skills contain no secrets and do not confer permission.
- Negative/recovery checks: Stale skill/client version, malicious trace instructions, copied installers and references to unpublished operations.

### SCN-32 — Answer fleet questions from scoped evidence

- Description: Answers/charts have correct denominators and citations; missing data is No data; foreign/revoked context is excluded.
- Proposed release: R2.
- Given: Two workspaces, known/unknown metrics, saved conversation and bounded read model.
- When: Ask fleet/session questions, clarify an ambiguous time range, follow citations and resume after access revocation.
- Then: Answers/charts have correct denominators and citations; missing data is No data; foreign/revoked context is excluded.
- Negative/recovery checks: Unrestricted SQL, prompt injection, stale evidence, model/query failure, budget expiry and incomplete stream.

### SCN-33 — Confirm operator assistant actions individually

- Description: No action runs without matching authority/confirmation; changed state denies; uncertainty is not reported as success.
- Proposed release: R2 proposed write expansion.
- Given: Read-only investigation context, enabled action subset and a current target grant.
- When: Propose an action, inspect effects, confirm, then change state or revoke access before dispatch.
- Then: No action runs without matching authority/confirmation; changed state denies; uncertainty is not reported as success.
- Negative/recovery checks: Unconfirmed reset/unlock, wrong target, expired consent, unsafe cleanup and attempts to act through fleet chat.

### SCN-34 — Complete hosted account, workspace and privacy lifecycles

- Description: Role/scope, session revocation, last-admin and retention outcomes remain consistent across all entry points.
- Proposed release: R1 hosted.
- Given: Pinned self-hosted Keycloak configuration with qualified application integration, approved privacy/legal configuration and two-workspace memberships.
- When: Register/sign in through each approved email/password, Google and GitHub path without an invitation/manual approval, verify contact email and enter isolated workspace setup; invite/join an existing workspace, recover, revoke sessions/membership, change personal versus shared settings and request deletion/export.
- Then: Role/scope, session revocation, last-admin and retention outcomes remain consistent across all entry points. Administrators, including new workspace creators and promoted members, must enroll and satisfy MFA before administrative access through email/password, Google or GitHub. Other members may use optional MFA.
- Negative/recovery checks: Expired invite, email delivery failure, denied Google/GitHub consent, provider outage, missing/private/unverified email, duplicate-email account linking without proof, administrator MFA bypass through each login path, promotion with a previously non-MFA session, failed/cancelled enrollment or recovery, identity-service outage, restored identity/session consistency, cross-workspace enumeration, account deletion with shared records and analytics opt-out.

### SCN-35 — Reconcile service usage, subscription events and entitlements

- Description: Every unit/rounding step is explainable; events apply once; effective entitlements and invoice assumptions agree.
- Proposed release: R2 commercial.
- Given: Approved rates/units/provider fixtures and duplicate/late/reordered usage or subscription events.
- When: Estimate usage, process upgrade/cancel events and reconcile an invoice without taking a real payment.
- Then: Every unit/rounding step is explainable; events apply once; effective entitlements and invoice assumptions agree.
- Negative/recovery checks: Unconfigured checkout, duplicate event, missing measurement, downgrade over capacity and failed provider reconciliation.

### SCN-36 — Round-trip workflows and preserve per-case provenance

- Description: Only valid saved revisions execute; empty/incomplete cases cannot pass; latest run and historical cases remain separate.
- Proposed release: R1/R2 per qualified protocol.
- Given: Saved typed graph/file, licensed/original case catalog and historical case results.
- When: Edit/import/export, inject invalid graph/save conflict, run selected cases and review manual/inconclusive evidence.
- Then: Only valid saved revisions execute; empty/incomplete cases cannot pass; latest run and historical cases remain separate.
- Negative/recovery checks: Unlinked nodes, unbounded loops, unsupported actions, invalid variables, withdrawn confirmation and copied unlicensed cases.

### SCN-37 — Generate roaming data and track final delivery outcomes

- Description: Sample creation sends no traffic; accepted queue receipt is distinct from peer/final outcome; revisions and correlations are preserved.
- Proposed release: R1 delivery/core workflow; R2 generator/extensions.
- Given: Seeded sandbox party/version, completed peer handshake, callback/delivery fixtures and generated dataset budget.
- When: Generate sample objects, execute role-aware workflow, retry refused delivery and trace command through session/CDR.
- Then: Sample creation sends no traffic; accepted queue receipt is distinct from peer/final outcome; revisions and correlations are preserved.
- Negative/recovery checks: Wrong role/version, incomplete handshake, duplicate/conflicting callbacks, immutable CDR mutation and falsely official bookings.

### SCN-38 — Preserve command authority across proxy policy and cutover

- Description: Unknown/revoked devices stay denied; shadow commands cannot reach hardware; an active transaction cannot gain a second authority.
- Proposed release: R1 policy; R2 reviewed shadow/cutover.
- Given: Assigned lab device, two approved backend revisions, primary authority and reviewed fallback/shadow policy.
- When: Attempt unknown-device admission, revoke a credential, lose a backend, shadow and drain/cut over a session.
- Then: Unknown/revoked devices stay denied; shadow commands cannot reach hardware; an active transaction cannot gain a second authority.
- Negative/recovery checks: Implicit allow-on-outage, ambiguous send, blocked drain, unapproved destination and physical command duplication.

### SCN-39 — Publish a truthful complete customer portal

- Description: Every active CTA is usable, planned scope is labeled and only allowlisted customer content is published.
- Proposed release: R0 core; R1/R2 expanded content.
- Given: Approved page/client/coverage manifest, original content and configured or unconfigured destinations.
- When: Follow product/protocol/developer/resources/commercial paths on desktop/mobile and inspect examples and search results.
- Then: Every active CTA is usable, planned scope is labeled and only allowlisted customer content is published.
- Negative/recovery checks: Fake signup/book/payment success, copied assets/articles, broken version examples, private requirements and unsupported badges.

### SCN-40 — Separate extension state and energy control from observed effects

- Description: Verify that a proprietary booking transition or accepted power-limit request never becomes proof of an unobserved station outcome.
- Proposed release: R2 qualified optional capabilities.
- Given: Versioned extension/energy fixtures, assigned sandbox targets and conflicting/expired requests.
- When: Reserve/cancel/fulfill sample bookings and set/clear reviewed limits while injecting duplicate calls and missing meter observations.
- Then: The immutable operation, business state and observed charging/power evidence remain distinct and consistently correlated.
- Negative/recovery checks: Wrong party/profile, stale revision, grant revocation, no-show races, unsupported units and absent power data cannot pass.

## Acceptance evidence register

An AC is accepted only with actual machine/human evidence and named reviewer/date. All evidence below is pending. Synthetic sample report is not a passing artifact.

| ID | Scenario | Required artifact | Status / reviewer |
| --- | --- | --- | --- |
| AC-01 | SCN-01: Complete a charge in the seeded environment | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-02 | SCN-02: Verify expected rejection and protocol-error results | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-03 | SCN-03: Author a suite and investigate a failed assertion | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-04 | SCN-04: Enforce workspace access and revoke permissions | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-05 | SCN-05: Block tests against unauthorized destinations | R0 internal; R1 external: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-06 | SCN-06: Onboard a physical charger and manage its route | R1: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-07 | SCN-07: Onboard a roaming partner through CDR exchange | R1 2.2.1; R2 2.1.1/2.3.0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-08 | SCN-08: Distinguish command acceptance from its final outcome | R1; each released OCPI version: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-09 | SCN-09: Cancel a run and recover interrupted work | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-10 | SCN-10: Consume consistent results from automation clients | R0 local machine output; R1 integration; R2 selected clients: fixture manifest, JSON/JUnit/exit-status comparison, delivery status and evidence link | Not run / unassigned |
| AC-11 | SCN-11: Sanitize a field trace and replay it offline | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-12 | SCN-12: Compare behavior between two approved CSMS builds | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-13 | SCN-13: Reconcile transaction, Session and CDR records | R1 basic; R2 expanded versions: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-14 | SCN-14: Validate EV charging within site power limits | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-15 | SCN-15: Restrict a private runner to its assigned jobs | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-16 | SCN-16: Explain a failed check using read-only evidence | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-17 | SCN-17: Enforce limits, redact exports and expire evidence | R0; shared grants R1: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-18 | SCN-18: Handle API retries, pagination and operation access | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-19 | SCN-19: Verify each selected OCPP version and device feature | R1 selected 1.6J optional actions and 2.0.1; R2 2.1; optional profile gates: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-20 | SCN-20: Qualify optional OCPI modules and hub routing | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-21 | SCN-21: Show accurate health and restore retained state | R0 internal; R1 hosted: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-22 | SCN-22: Verify the selected enterprise deployment controls | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-23 | SCN-23: Validate a request before an authorized playground send | R0 offline; R1 live: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-24 | SCN-24: Stop a bounded load test and measure recovery | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-25 | SCN-25: Navigate the public demo and accessible first-run workflow | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-26 | SCN-26: Investigate catalog-based fleet deployment and sites | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-27 | SCN-27: Inspect sessions, authorization, diagnostics and test tariffs | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-28 | SCN-28: Publish compatible operations and revoke developer credentials | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-29 | SCN-29: Prove CLI and language client equivalence | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-30 | SCN-30: Enforce MCP consent and confirmed write scope | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-31 | SCN-31: Validate agent skill package provenance and workflows | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-32 | SCN-32: Answer fleet questions from scoped evidence | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-33 | SCN-33: Confirm operator assistant actions individually | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-34 | SCN-34: Complete hosted account, workspace and privacy lifecycles | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-35 | SCN-35: Reconcile service usage, subscription events and entitlements | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-36 | SCN-36: Round-trip workflows and preserve per-case provenance | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-37 | SCN-37: Generate roaming data and track final delivery outcomes | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-38 | SCN-38: Preserve command authority across proxy policy and cutover | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-39 | SCN-39: Publish a truthful complete customer portal | Versioned fixture, denial/recovery evidence, result/artifact and reviewer link | Not run / unassigned |
| AC-40 | SCN-40: Separate extension state and energy control from observed effects | Versioned extension/energy fixtures, negative results and observed effect evidence | Not run / unassigned |

## Required design walkthroughs

These are documentation walkthroughs only; operational validation awaits implementation.

| Walkthrough | Design path checked | Remaining proof |
| --- | --- | --- |
| First charge | WF-01 → FR-SIM-001/002/003 → SCN-01 → AC-01; seeded target avoids external setup | Pinned STD-01 and real transport/schema/lifecycle tests |
| Failed release assertion | WF-02 → FR-RUN-003/FR-OBS-001 → SCN-03 → AC-03; frame drill-in preserves context | UI/API golden failure and browser navigation evidence |
| Physical lab onboarding | WF-03 → FR-SIM-005/FR-RTR-001/002 → SCN-06 → AC-06; assignment/review/single-upstream safeguards | R1 target approval and staged hardware/rollback observation |
| Bilateral peer to CDR | WF-04 → FR-OCPI-001/002/003/005 → SCN-07/13 → AC-07/13; final callback separate | Resolved STD-05 pin and version-specific peer fixtures |
| Cancellation | WF-05 → FR-RUN-004 → SCN-09 → AC-09; cleanup is separate from cancelled verdict | Race/restart/timeout test and capacity release evidence |

## Verification and handover

Documentation checks: resolve local links/anchors, unique canonical IDs, no dangling references, every BR/FR mapped to scenario/AC/release, phase dependencies consistent, and nominated ownership present. Runtime release checks later: selected package-manager lint/typecheck/test/build, protocol integration and browser e2e at mobile/desktop with keyboard and form/permission failures. Review claims, redaction, original assets, excluded features and secret-free configuration. Commit/deploy requires separate authorization.

Record runtime evidence in AC rows; never change Not run to Passed based solely on document review. DEC-01/02/03/04/05/12 are readiness gates for R0 as applicable. Exact commands and results must be reported when an executable implementation exists.

## Release-completion and assertion-level review

A single AC row is a scenario family, not a waiver for all versions or negative branches. Store one child evidence record per released version/role/profile and required branch, with scenario step, expected/actual, fixture, assertion ID, source frame/policy result and reviewer. A family is complete only when every required child is evidenced. Requirement presence in a table alone does not establish semantic acceptance coverage.

| Release capability | Owning slice | Required acceptance family |
| --- | --- | --- |
| Workspace, project isolation, membership, internal target policy and limits | S0 | SCN-04, SCN-05, SCN-17, SCN-18 |
| Typed suites, charge framing, expected errors, cancellation and local machine output | S1 | SCN-01, SCN-02, SCN-03, SCN-09, R0 portion of SCN-10 |
| Public site/demo, onboarding/context, run-again, report and export | S2 | SCN-25, SCN-17, SCN-18 |
| R0 internal health and offline schema playground | S2 using S0/S1 contracts | R0 portions of SCN-21 and SCN-23 |
| R1 scheduler/CLI/webhooks and hosted recovery | S3 | R1 portions of SCN-10, SCN-18, SCN-21 |
| R1 lab/direct reference connection, staging route and 2.0.1 subset | S4 | SCN-06, SCN-19 |
| R1 bilateral 2.2.1 modules, command and reconciliation | S5 | SCN-07, SCN-08, SCN-13 |
| R2 later protocol editions, replay and comparison | S6 | Version-specific SCN-07, SCN-08, SCN-11, SCN-12, SCN-13, SCN-19, SCN-20 |
| R2 energy, private runner, assistant, selected SDK/MCP clients, governance and bounded load | S7 | R2 portion of SCN-10, SCN-14, SCN-15, SCN-16, SCN-22, SCN-24 |

Before product implementation, convert these contracts to executable schema/API fixtures and attach the relevant approved standard artifacts. Documentation/viewer tests validate navigation and consistency only; none may populate a runtime AC as Passed.

## Expanded package and acceptance ownership

[Development roadmap](96_development_roadmap.md) maps PC-01 through PC-17 onto the existing S0–S7 release slices. SCN-26 through SCN-40 cover added fleet/developer/AI/account/commercial/editor/delivery/proxy/extension contracts and remain Not run. The functional index and traceability matrix identify their exact owners and release qualifiers. Prototype and documentation tests cannot populate these runtime evidence slots as Passed. New R1/R2 packages need named reviewers, contract/schema fixtures and positive/denial/recovery evidence before release.

## Developer-specific verification checklist

The [developer delivery acceptance matrix](16_developer_delivery_contracts.md) expands client/tool verification into DX-01 through DX-24, mapped to existing FR/SCN/AC obligations. All DX cases are Not run; they are checklist labels, not new requirements or completed AC records. SDK/CLI/MCP parity requires the actual shared API, generated client artifacts and executed synthetic fixtures. Neither a documentation example nor a passing preview test establishes developer-tool implementation.

## Full-task planning and final completion gate

The [master plan](14_development_execution_plan.md) and [106-task closure register](21_complete_task_plan.md) now define current task subsets, remaining deliverables, dependencies and closure evidence across 12 execution waves. Full-product completion requires all original task conditions, every applicable child branch of these 40 SCN/AC families, all 24 DX cases and the 20 NFRs. Decisions, credentials, real device/provider tests and deferred hosted recovery remain visible until satisfied; a partial implementation or planning check cannot close them. This reconciliation does not change any Not run acceptance row. Assign evidence and reviewers at actual qualification, then update the canonical register with the exact accepted scope.

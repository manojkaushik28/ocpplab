# Delivery and acceptance register

Status: Proposed verification, **no runtime acceptance executed**. Owner: QA/release lead. SCN definitions and AC evidence records are canonical here. A product report is not certification. [Traceability](91_traceability.md) maps every FR and BR to these cases.

## Ordered implementation slices

Each row is independently reviewable. Paths are proposed ownership, not existing application files. Approve prerequisites and interface details before coding. Root verification commands are contracts until DEC-02 selects tooling.

| Slice / release | Owning paths / dependencies | Expected interface and fixture | Negative cases / verification | Demo steps |
| --- | --- | --- | --- | --- |
| S0 / R0 foundation | packages/contracts, apps/api, docs; DEC-01/02/04/05 | Scoped identities, environment/target seed, run/event contracts; two-workspace fixture | Contract validation, SCN-04/05/17/18; lint/typecheck/build/unit | Select seeded environment, show denied foreign record and approved internal target |
| S1 / R0 protocol vertical slice | packages/ocpp, apps/runner, packages/test-fixtures; S0 + STD-01 | Versioned suite and local OCPP-J reference connection; seed 41 full charge | SCN-01/02/03/09, NFR-07/09; protocol integration and restart | Connect → boot → authorize → meter → stop; show deterministic failed assertion and cleanup |
| S2 / R0 usable product | apps/website, apps/console, packages/ui; S1 evidence/API | Browser-only demo, onboarding, station detail, run results, export; own synthetic previews | SCN-25/17, NFR-04/06/14; browser desktop/mobile/keyboard and redaction | Public demo → safe sign-in intent → seed run → frame → return → printable report |
| S3 / R1 automation/operations | apps/api, apps/runner, integration adapters; accepted R0 | Versioned API/CLI, JUnit/JSON, webhooks, health/restore fixtures | SCN-10/18/21; CI gate mismatch and restore drill | Submit same run twice, show one run, fail gate and inspect evidence |
| S4 / R1 protocol/lab | packages/ocpp, apps/runner, reviewed route deployable; STD-02 + DEC-07 | 2.0.1 core/device subset, enrolled charger/route, single upstream | SCN-06/19; policy/timeout/drain/rollback evidence | Full 2.0.1 charge; assigned physical boot via reviewed staging route |
| S5 / R1 roaming | packages/ocpi, apps/api/runner/console; STD-05 + peer policy | CPO/eMSP 2.2.1 bilateral onboarding, core modules, callbacks, reconciliation | SCN-07/08/13; paging, duplicate, failed rotation and missing callback | Discover → credentials → modules → Session/CDR → reconciliation |
| S6 / R2 protocol and replay | protocol adapters, runner, fixtures; STD-03/04/06 + accepted prior slices | 2.1/remaining OCPI lifecycles, offline bundle and normalized diff | SCN-11/12/19/20; zero egress, separate lifecycle per version | Replay offline and compare two approved simulated builds |
| S7 / R2 scale/enterprise | runner/API/console; approved budgets/leases/deployment profile | Energy/load fixtures, private runner, scoped evidence assistant, governance | SCN-14/15/16/22/24 and NFR-16; scope/lease/resource faults | Stop bounded load, revoke runner, inspect energy and cited explanation |

First implementable slice **after approval**: S0 followed immediately by S1 as a narrow end-to-end API/runner result. Avoid building broad navigation before a full charge and a failed assertion can be evidenced. R0 completion also requires S2; S0 alone is not a released platform.

## Scenario definitions

Repeat scenario families separately per released protocol edition, role and profile. Evidence must identify exact fixture/schema/engine/suite/target revisions, seed, clocks, source labels, request IDs, results, frame links, environment and reviewer. Integration tests use synthetic fixtures; external or physical work requires distinct target approval.

### SCN-01 — First seeded charge

- Proposed release: R0.
- Given: New operator, generic AC/DC model, internal reference target, seed 41.
- When: Create station, connect/boot/heartbeat/status, authorize, start, meter, stop through UI and API.
- Then: One acknowledged transaction, ordered CALL/RESULT evidence, no external URL; capture snapshots.
- Negative/recovery checks: Rejected boot, missing ack, unplug/stop race and nondecreasing meter.
- Acceptance evidence slot: AC-01; owner QA plus relevant domain owner. Status: Not run.

### SCN-02 — Expected business rejection

- Proposed release: R0.
- Given: Rejected synthetic token fixture.
- When: Execute negative authorization suite.
- Then: Case passes when rejection matches expectation; no transaction.
- Negative/recovery checks: Unexpected acceptance or invalid reference response must fail visibly.
- Acceptance evidence slot: AC-02; owner QA plus relevant domain owner. Status: Not run.

### SCN-03 — Failed release assertion opens evidence

- Proposed release: R0.
- Given: Meter mismatch fixture and saved run-list filters.
- When: Run suite, open failed case, inspect expected/actual and frame, return.
- Then: Failed verdict with exact frame/schema/source links and preserved filters.
- Negative/recovery checks: Missing frame produces incomplete evidence, not a fabricated payload.
- Acceptance evidence slot: AC-03; owner QA plus relevant domain owner. Status: Not run.

### SCN-04 — Workspace isolation and revocation

- Proposed release: R0.
- Given: Two workspaces, viewer/operator/admin/service identities.
- When: Try foreign list/detail/frame/stream/export/action URLs; revoke identity and reuse connection.
- Then: No cross-scope data or mutation; revoked identity denied.
- Negative/recovery checks: Last-admin removal, expired invitation and guessed IDs.
- Acceptance evidence slot: AC-04; owner QA plus relevant domain owner. Status: Not run.

### SCN-05 — Authorized destination policy

- Proposed release: R0 internal; R1 external.
- Given: Seeded target and separately approved/disallowed endpoint fixtures.
- When: Attempt unapproved target; in R1 change endpoint, redirect and discovered callback URL.
- Then: No outbound traffic without current enrollment/role/destination policy.
- Negative/recovery checks: DNS address change, forbidden range, expired approval and redirect.
- Acceptance evidence slot: AC-05; owner QA plus relevant domain owner. Status: Not run.

### SCN-06 — Physical lab onboarding and route rollback

- Proposed release: R1.
- Given: Assigned charger, approved staging CSMS, prior/new route revisions.
- When: Register, review, apply/drain, boot, capture session, rotate credential and rollback.
- Then: Exactly one upstream/physical command path; source and route revision visible.
- Negative/recovery checks: Unassigned device, equal-priority conflict, upstream outage and incomplete capture.
- Acceptance evidence slot: AC-06; owner QA plus relevant domain owner. Status: Not run.

### SCN-07 — Bilateral onboarding to CDR

- Proposed release: R1 2.2.1; R2 2.1.1/2.3.0.
- Given: Version-specific CPO/eMSP fixtures, party identities, approved peer URLs.
- When: Discover versions/endpoints, exchange credentials, sync core modules, session and final CDR.
- Then: Each released version has end-to-end evidence, module role/direction, checkpoint and final record.
- Negative/recovery checks: Missing module, incompatible version, failed credential rotation, paging failure and duplicate/out-of-order update.
- Acceptance evidence slot: AC-07; owner QA plus relevant domain owner. Status: Not run.

### SCN-08 — Asynchronous command final result

- Proposed release: R1; each released OCPI version.
- Given: Accepted/rejected/delayed command and callback fixtures.
- When: Send, inspect immediate result, wait for callback under deadline.
- Then: Immediate acceptance distinct from final outcome; callback linked and deduped.
- Negative/recovery checks: No callback → Timed Out; wrong peer denied; late callback cannot rewrite terminal state.
- Acceptance evidence slot: AC-08; owner QA plus relevant domain owner. Status: Not run.

### SCN-09 — Cancellation and restart recovery

- Proposed release: R0.
- Given: Queued, running and active-charge fixtures; 30 s cleanup deadline.
- When: Cancel at each point, restart runner during stop, inspect lease and cleanup.
- Then: No new dispatch after cancel; Cancelled remains terminal; cleanup uncertainty visible; slot released.
- Negative/recovery checks: Lost stop ack, stale worker completion, cancel-vs-finish race and duplicate cancellation.
- Acceptance evidence slot: AC-09; owner QA plus relevant domain owner. Status: Not run.

### SCN-10 — CI gate and webhook interoperability

- Proposed release: R1.
- Given: Scoped CI identity, commit ref and golden verdict fixtures.
- When: Create/poll run via CLI/API, consume JSON/JUnit, dedupe repeated webhook.
- Then: Required failure/timeout/skip/infra error blocks gate with evidence; exports agree.
- Negative/recovery checks: Lost delivery, retry replay, schedule misfire and non-overlap.
- Acceptance evidence slot: AC-10; owner QA plus relevant domain owner. Status: Not run.

### SCN-11 — Sanitized offline replay

- Proposed release: R2.
- Given: Authorized imported trace with canary secrets and strict network deny.
- When: Sanitize, bundle, play twice offline and compare.
- Then: Ordering/correlation retained, no secret, zero egress, deterministic normalized state.
- Negative/recovery checks: Malformed/oversized input quarantined; unsanitized export denied.
- Acceptance evidence slot: AC-11; owner QA plus relevant domain owner. Status: Not run.

### SCN-12 — Differential CSMS comparison

- Proposed release: R2.
- Given: Two approved simulated builds, same fixture/seed/clock and normalization revision.
- When: Run pair and inspect payload/state diff.
- Then: Dynamic IDs normalized only by declared rules; semantic change retained.
- Negative/recovery checks: Physical command fan-out and unavailable second target denied/incomplete.
- Acceptance evidence slot: AC-12; owner QA plus relevant domain owner. Status: Not run.

### SCN-13 — Cross-protocol reconciliation

- Proposed release: R1 basic; R2 expanded versions.
- Given: Linked transaction, Session/CDR, tariff/currency/rounding fixtures.
- When: Compare energy, timestamps, tariff version, totals, tax, rounding and duplicate updates.
- Then: Named assertions explain all differences with cross-protocol sources.
- Negative/recovery checks: Tariff changed mid-session, energy unit error, duplicate final CDR and missing source.
- Acceptance evidence slot: AC-13; owner QA plus relevant domain owner. Status: Not run.

### SCN-14 — Site/EV energy model

- Proposed release: R2.
- Given: Arrivals, SoC curves, site/connector capacities and reviewed profile.
- When: Advance logical clock, allocate power, integrate energy; exercise approved 2.1 flows.
- Then: Power limits and energy balance hold; unsupported flows blocked.
- Negative/recovery checks: Infeasible capacity, power/energy sign convention and unsupported profile.
- Acceptance evidence slot: AC-14; owner QA plus relevant domain owner. Status: Not run.

### SCN-15 — Customer runner lease boundary

- Proposed release: R2.
- Given: Opted-in enrolled runner and job/target/environment scopes.
- When: Acquire/renew job lease, revoke/expire, attempt stale and foreign jobs.
- Then: No work outside lease/scope; loss yields partial evidence and Infrastructure Error.
- Negative/recovery checks: Network loss during action, credential expiry and old lease commit.
- Acceptance evidence slot: AC-15; owner QA plus relevant domain owner. Status: Not run.

### SCN-16 — Read-only evidence explanation

- Proposed release: R2.
- Given: Failed run, foreign run ID and adversarial text inside synthetic frame.
- When: Ask for explanation and draft scenario suggestion.
- Then: Every factual claim cites authorized evidence; no mutation or execution.
- Negative/recovery checks: Missing frame and attempted instruction in payload never widen scope.
- Acceptance evidence slot: AC-16; owner QA plus relevant domain owner. Status: Not run.

### SCN-17 — Quotas, redaction, exports and retention

- Proposed release: R0; shared grants R1.
- Given: One remaining capacity slot, canary secrets, expiring data/grant.
- When: Race admission, cancel, export/download, revoke/expire, advance retention.
- Then: No oversubscription/secret leak; usage/release accurate; links invalid after revocation/expiry.
- Negative/recovery checks: Parser failure, full disk, foreign download and expired artifact cache.
- Acceptance evidence slot: AC-17; owner QA plus relevant domain owner. Status: Not run.

### SCN-18 — API idempotency and pagination

- Proposed release: R0.
- Given: Scoped identity, same/different request bodies and paged resources.
- When: Retry concurrent same-key create, conflict body, follow cursor, resume events.
- Then: One run/reservation; 409 for changed body; stable scoped pages; duplicate event deduped.
- Negative/recovery checks: Expired key, changed filter cursor, revoked identity and stream gap.
- Acceptance evidence slot: AC-18; owner QA plus relevant domain owner. Status: Not run.

### SCN-19 — Version-specific OCPP profiles

- Proposed release: R1 selected 1.6J optional actions and 2.0.1; R2 2.1; optional profile gates.
- Given: Pinned edition/schema, approved action/profile fixtures.
- When: Run full charge per 2.x version; test remote start/stop/reset/availability and selected device/profile subset.
- Then: Only tested profile rows accepted; rejected/timeout actions honest; native lifecycle correct.
- Negative/recovery checks: Unapproved profile blocked; local auth/reservation/firmware/diagnostics/smart-charging each separately reviewed.
- Acceptance evidence slot: AC-19; owner QA plus relevant domain owner. Status: Not run.

### SCN-20 — OCPI optional/hub profile assessment

- Proposed release: R2.
- Given: Pinned version/role/topology and separately approved module fixture.
- When: Exercise allowed hub routing, ChargingProfiles/HubClientInfo if selected.
- Then: Independent module/direction evidence; bilateral claim does not imply hub/booking/payment support.
- Negative/recovery checks: Inapplicable 2.1.1 module, unknown custom extension and unsupported hub role.
- Acceptance evidence slot: AC-20; owner QA plus relevant domain owner. Status: Not run.

### SCN-21 — Health, alerts and restore

- Proposed release: R0 internal; R1 hosted.
- Given: No observation, fresh/aged observations, backup and redacted alert fixture.
- When: Observe Unknown, Healthy/Unavailable, Stale; disconnect UI stream; restore isolated backup.
- Then: Correct path health independent of stream; deleted data stays deleted after restore.
- Negative/recovery checks: Missing metrics, failed alert delivery, old tombstone and region-policy violation.
- Acceptance evidence slot: AC-21; owner QA plus relevant domain owner. Status: Not run.

### SCN-22 — Enterprise deployment profile

- Proposed release: R2.
- Given: Approved SSO/provisioning, residency, audit and entitlement profile.
- When: Provision/revoke user, execute test, export audit, inspect backup region and usage.
- Then: Only approved identity/region/entitlement behavior active; revocation enforced.
- Negative/recovery checks: Missing provider, wrong residency, unavailable entitlement and invented price/plan prohibited.
- Acceptance evidence slot: AC-22; owner QA plus relevant domain owner. Status: Not run.

### SCN-23 — Schema-driven playground

- Proposed release: R0 offline; R1 live.
- Given: Pinned supported schema, valid and invalid synthetic action payload.
- When: Generate form, validate/save example; R1 send to approved counterpart.
- Then: Required field errors unsent; allowed invocation links response/callback.
- Negative/recovery checks: Unavailable schema, invalid field, forbidden target and callback timeout.
- Acceptance evidence slot: AC-23; owner QA plus relevant domain owner. Status: Not run.

### SCN-24 — Load and resilience stop/recovery

- Proposed release: R2.
- Given: Explicit enrolled target, ramp/hold/cooldown/budget and controlled faults.
- When: Run bounded workload; inject delay/disconnect/reboot/duplicate/callback delay; cross stop threshold.
- Then: Growth stops on threshold; p50/p95/p99/errors/connections/reconnect/resources report wall time.
- Negative/recovery checks: Missing budget denied, quota race, runner resource cap and cleanup deadline.
- Acceptance evidence slot: AC-24; owner QA plus relevant domain owner. Status: Not run.

### SCN-25 — Website, accessible first run and report

- Proposed release: R0.
- Given: Synthetic public demo, mobile/desktop and keyboard path; enquiry configured/unconfigured modes.
- When: Walk nav, version page, demo play/step/reset/failure/report, preserved sign-in intent and first run.
- Then: No account/live transport for demo; working next actions, truthful scope/forms and accessible statuses.
- Negative/recovery checks: Offline preview, form errors, denied deep link, reduced motion, stale stream and mobile frame return.
- Acceptance evidence slot: AC-25; owner QA plus relevant domain owner. Status: Not run.

## Acceptance evidence register

An AC is accepted only with actual machine/human evidence and named reviewer/date. All evidence below is pending. Synthetic sample report is not a passing artifact.

| ID | Scenario | Required artifact | Status / reviewer |
| --- | --- | --- | --- |
| AC-01 | SCN-01: First seeded charge | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-02 | SCN-02: Expected business rejection | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-03 | SCN-03: Failed release assertion opens evidence | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-04 | SCN-04: Workspace isolation and revocation | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-05 | SCN-05: Authorized destination policy | R0 internal; R1 external: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-06 | SCN-06: Physical lab onboarding and route rollback | R1: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-07 | SCN-07: Bilateral onboarding to CDR | R1 2.2.1; R2 2.1.1/2.3.0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-08 | SCN-08: Asynchronous command final result | R1; each released OCPI version: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-09 | SCN-09: Cancellation and restart recovery | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-10 | SCN-10: CI gate and webhook interoperability | R1: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-11 | SCN-11: Sanitized offline replay | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-12 | SCN-12: Differential CSMS comparison | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-13 | SCN-13: Cross-protocol reconciliation | R1 basic; R2 expanded versions: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-14 | SCN-14: Site/EV energy model | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-15 | SCN-15: Customer runner lease boundary | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-16 | SCN-16: Read-only evidence explanation | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-17 | SCN-17: Quotas, redaction, exports and retention | R0; shared grants R1: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-18 | SCN-18: API idempotency and pagination | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-19 | SCN-19: Version-specific OCPP profiles | R1 selected 1.6J optional actions and 2.0.1; R2 2.1; optional profile gates: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-20 | SCN-20: OCPI optional/hub profile assessment | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-21 | SCN-21: Health, alerts and restore | R0 internal; R1 hosted: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-22 | SCN-22: Enterprise deployment profile | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-23 | SCN-23: Schema-driven playground | R0 offline; R1 live: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-24 | SCN-24: Load and resilience stop/recovery | R2: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |
| AC-25 | SCN-25: Website, accessible first run and report | R0: fixture manifest, test result, assertion/frame or policy evidence, review link | Not run / unassigned |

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

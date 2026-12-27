# Documentation readiness and handover

**Description:** This document summarizes the current documentation package, its validation results and the decisions required before product work can proceed. Use it as the handover note alongside the detailed findings register and implementation plan.

Reviewed 2026-12-22. Status: R0 scope, startup choices and UI/UX implementation plan approved; initial UI implemented, runtime release acceptance pending. The [substantive review register](97_substantive_review.md) is canonical for findings and per-document review coverage.

## Review outcome

All 27 pre-existing canonical Markdown documents and the viewer guide received a content/cross-document review against the supplied briefs. This pass found 21 issues/readiness gates: 18 corrected in the written contracts and three remain open. The initial structural checks were useful but did not establish semantic completeness or runtime correctness.

Corrections address public/member permissions, revocation at dispatch, health freshness, skipped/cleanup outcome aggregation, R0 delivery omissions, typed suite/API contracts, protocol framing/roles, OCPI callbacks/paging/CDRs, raw versus redacted evidence, import persistence, physical route drain, logical versus wall time, machine verdicts/webhook delivery and run-again behavior. Acceptance scenarios now describe the required negative branches and child evidence per version/role/profile.

## Package and repository state

The current catalogue contains 28 canonical Markdown documents, including the new substantive review, plus the supporting viewer guide. Stable product IDs remain 22 BRs, 40 FRs, 16 NFRs, 25 SCN/AC pairs, 12 decisions, six standards records and seven workflows. An ID map is design traceability, not proof that every branch has been executed.

The documentation was previously committed/pushed with the user's authorization, and the user separately requested the offline viewer. This review changes the draft documents and regenerates that viewer locally; it does not approve or implement the EV platform, create an external test connection, or perform a new commit/push. Existing runtime AC rows remain Not run.

## Verification

Run from the repository root:

```sh
python3 docs/_viewer/build.py
python3 docs/_viewer/build.py --check
python3 -m unittest discover -s docs/_viewer -p 'test_*.py'
node --check docs/_viewer/app.js
```

The builder checks embedded document links/fragments, canonical identifiers, BR/FR/scenario relationships and AC pairing. Regression checks cover safe rendering, canonical content inclusion and structural consistency. These tooling checks are separate from the substantive findings; their success must not turn a runtime AC into Passed. The public product website/API/runner does not yet exist, so application lint/typecheck/build/e2e results cannot be claimed.

## Remaining readiness gates

- RV-01 / DEC-03: acquire and approve the exact standard artifacts, schemas, errata, clauses and redistribution disposition, starting with STD-01 for R0.
- RV-02 / DEC-01/02/04/05/12: approve product scope, stack, identity, budgets/retention and named ownership. R0 resource/API/suite proposals need typed fixtures before their implementation.
- RV-21: qualify the exact later protocol/action/profile, physical-network, runner and enterprise boundaries before the affected R1/R2 slice; this does not block unrelated R0 review.

The first product work after those approvals is S0 foundation followed by S1 charge/evidence. R0 release also requires S2 usable console/site, offline Playground, internal Health and scoped reports. Pricing, plans, regions and SLAs remain pending. Proposed numerical defaults and owner roles have not been silently accepted by this review.

## Requirement wording revision

Following the user’s clarity review, every business requirement now has a distinct title, a standalone description, business value, intended outcome, owner, priority, proposed release, scope and acceptance criteria. Functional requirements and scenarios also have explicit descriptions; the supporting document introductions and planning tables use clear titles and descriptions. This is a wording and presentation revision, with stable IDs and existing proposed release boundaries retained.

The offline viewer was regenerated to display the new descriptions on its cards. Renamed heading links were updated and previous viewer fragments are preserved through validated aliases. Eleven tooling regression tests cover the record structure, navigation references, index/traceability consistency and legacy links; these remain documentation checks rather than runtime product acceptance.

## R0 scope approval

The user accepted DEC-01 on 2026-12-22. R0 scope is now approved as recorded in the decision log. The remaining startup questions cover stack, initial access, operating limits and whether to begin implementation; standards verification is engineering work. The earlier review describes the baseline before this approval and does not override the accepted scope.

## Perry toolchain direction

The user selected Perry on 2026-12-22. DEC-02 is partially accepted for that direction; it does not accept the earlier Next.js/Node.js proposal or silently select a database, package manager, UI target or version. The architecture records the remaining target choice and required functional compatibility checks. R0 scope stays approved, while identity, numerical limits and the instruction to begin application work are separate questions.

## Browser-first delivery approval

The user accepted the browser-first recommendation for R0 on 2026-12-22. The public site and console use browser delivery, with native desktop clients deferred. Perry remains selected; access mode, storage, limits and implementation-start authorization are separate startup decisions.

## Local identity approval

DEC-04 is accepted for local R0 seeded test identities. Admin, Engineer and Viewer map to the existing Administrator, Operator and Viewer roles. Hosted authentication remains required before remote access; this local-mode approval does not accept a provider or bypass resource authorization.

## Database approval

PostgreSQL was accepted by the user on 2026-12-22 as R0 persistent application storage. SQLite is not selected. Perry/client/server version compatibility and persistence verification remain engineering work; no hosting provider, ORM or paid database service is approved by this decision.

## Pilot limits approval

DEC-05 was accepted by the user on 2026-12-22 for the eight listed initial R0 settings: 10 online stations/workspace, 2 concurrent runs/workspace, 5 min/run, 30 s default step, 2 min queue wait, 30 s cleanup, 7-day evidence and 90-day audit retention. Other targets remain proposed. The next startup question is whether to begin implementation using the accepted scope, Perry/browser-first direction, local test identities, PostgreSQL and these defaults.

## UI/UX plan approval and implementation start

The user approved the concrete UI/UX plan on 2026-12-22 and authorized local development. The accepted baseline is in [UI/UX guidelines](93_ui_ux_guidelines.md). Earlier open-choice statements above describe their review date; the current decision log governs accepted R0 scope, Perry/browser-first/PostgreSQL, local identities and eight pilot values. Remaining gates cover exact standards artifacts, compiler/dependency compatibility and named release acceptance. Runtime acceptance and public support claims remain pending.

## Initial implementation status

The repository now contains a reviewable public website, shared design tokens, a Perry/WASM synthetic workflow and console UI examples. This supersedes the earlier documentation-only inventory. Native PostgreSQL compatibility passed; native HTTP and official OCPP artifact pinning remain open. UI/tooling verification is recorded in [implementation status](94_implementation_status.md), separately from product runtime AC acceptance.

## Complete public feature audit and expanded requirements

The latest user request expanded the review to all discovered public reference pages and linked developer documentation. [Inventory](12_reference_page_inventory.md) records 1,201 attempts, 238 developer operation references, 33 broken links and access-shell limits. [Audit](95_reference_feature_audit.md) maps 77 capability gaps without claiming authenticated verification. The updated baseline has 31 business requirements, 75 functional requirements across 13 domains and 40 runtime scenarios, all new AC slots unexecuted. Green supersedes indigo across viewer/site/console. Canonical index, reverse traceability and roadmap dependencies are checked together; reference counts/prices/credentials do not become our commitments.

## Complete development plan review — 2026-12-22

Reviewed the [execution plan](14_development_execution_plan.md), [106-task backlog](15_development_backlog.md) and 18-package roadmap against the actual repository and canonical requirements. The backlog contains 35 local R0, 42 R1 and 29 R2 tasks. A check of the authored Markdown confirmed complete coverage of 75 FRs, 31 BRs, 40 SCN/AC pairs and 20 NFRs, valid task dependencies, an acyclic graph and no R0 dependency on later/hosted work. All 40 runtime acceptance records remain Not run.

The review made OCPP 2.0.1 an explicit PC-18 stream and separately tracked optional 1.6J device-profile qualification. Physical 1.6J onboarding does not depend on implementing 2.0.1. CLI/catalog/editor fixture work does not require AWS or hosted Keycloak. The plan preserves the user-selected runtime, local-first scope, green design, seeded roles, limits and deferred AWS India/Keycloak choices. Relative sizes are planning labels, not promised dates or allocated staff.

The 41-document viewer rebuild and current-source check passed, all 11 existing viewer regression tests passed, JavaScript syntax checking passed, and Git whitespace validation passed. These are documentation checks; no new product service, protocol execution or runtime acceptance was delivered by this planning revision.

## Developer delivery follow-up review — 2026-12-22

Rechecked the SDK/CLI/MCP/agent-skills reference material and current source inventory. Added the [developer delivery contracts](16_developer_delivery_contracts.md), including current non-implementation, proposed client/command examples, credential/consent and fleet-chat behavior, and 24 unique Not run DX cases. Validated coverage of all eight FR-DEV and three FR-AI requirements, valid references into the unchanged 106-task backlog, and all 40 runtime AC records still Not run. Direct public retrieval failed for three reference pages; official search-index excerpts were used, with this limitation recorded in the contract document.

The 42-document viewer build/current-source checks, eleven existing viewer regression tests and Git whitespace check passed. These are documentation checks, not SDK/CLI/MCP/skill or AI implementation evidence. No product code, runtime scope, external target or write-tool capability was enabled.

## First native local foundation review — 2026-12-23 UTC

Native HTTP now responds under unchanged Perry 0.5.1665 after LLVM object-tool qualification; default Rust remains stable 1.78. An additional nightly toolchain supplies tested LLVM 23.1.8 object utilities. A loopback-only PostgreSQL-backed foundation implements local seeded sessions, scoped reads and transactional/idempotent station creation, with an actual browser station workflow. The original UI preview and native application remain distinct. Backend modules are excluded from the public browser asset allowlist.

Verification passed: ten native API/database integration cases; basic native WebSocket correlation/close/reconnect/invalid-frame checks; interpreted validator BootNotification positive/missing/additional-property checks; seven existing preview tests; six HTTP-boundary checks in the e2e command; 23 public routes/428 link-assets; TypeScript/build checks; eleven viewer tests; and whitespace validation. The viewer now includes nested canonical standards documentation and contains 43 documents. Browser checks covered real Engineer sign-in/create/reload/logout, Viewer read/denied-create, desktop and 390×844 containment, with no console errors. A Viewer-only form-rendering bug was fixed and rechecked.

The official OCPP 1.6 edition 2/April 2025 errata baseline is user-approved and pinned by archive and per-file checksums. Distribution review remains separate. DEV-001 is complete, eleven foundational tasks are in progress, and all forty complete runtime AC records remain Not run. Actual protocol execution, full run/evidence contracts and developer tools are unfinished. No cloud deployment, external device action, published package, Git push or agent-write expansion occurred.

## Local execution delivery verification — 2026-12-23 UTC

The local native slice now covers actual OCPP charging, immutable suites/run snapshots, expected rejection, redacted captures, assertions, queued cancellation/capacity/deadline and lease recovery, plus entitled audited JSON/JUnit reporting and the connected run/Playground UI. Eighteen native API/database integration tests pass, including exact metering evidence, export revocation/Viewer denial and XML escaping. Seven native adapter cases pass: correlation/duplicate suppression, CALLERROR, invalid response schema, timeout/reconnect epoch, outstanding-call capacity, oversized frame and peer disconnect. Seven preview tests, six HTTP checks, type checking and 428 local link/asset checks passed. The 44-document viewer has eleven passing regression tests.

Browser verification covered successful and failed actual runs, saved negative suite authoring, direct assertion-to-frame disclosure, valid/invalid offline schema checks, restart persistence, report action visibility and a 390-pixel run layout without page overflow. Browser automation stalled while waiting for a JUnit download event; a completed browser download is not claimed. Native HTTP tests verify both report bodies, attachment forwarding, permissions and gates. Full release scenarios remain pending. No SDK/CLI/MCP/skills/fleet chat, hosted identity, cloud setup or later protocol acceptance is inferred.

## Operational screens, retention and local CLI review — 2026-12-23 UTC

The final native API/CLI integration suite has 24 passing cases. New checks cover scoped trace filters and correlation/latency, bound cursors, health Unknown/fresh/Stale and alert deduplication, immediate expiry before physical cleanup, scoped seven-day evidence/90-day audit purge, scheduled cleanup without browser activity, preserved historical outcome with a blocked current evidence gate, and rejection of unobserved energy assertions. The native Perry CLI is checked for default Viewer context, denied writes, idempotent create, successful and failed run gates, JUnit output, a watch deadline that leaves queued work intact, and explicit authorized cancellation. These are partial local runtime checks, not the separate complete DX acceptance matrix or full release scenarios.

Browser verification passed for actual health/worker freshness, stale protocol observations, MeterValues/direction filtering, correlated request drill-down, automatic frame disclosure, return-to-trace filter preservation and approved retention values/maintenance visibility. Settings and trace search had no page-level overflow at 390 pixels; temporary viewport overrides were reset. No browser console errors were observed. This increment did not repeat the previously stalled browser download-event check; native HTTP tests continue to verify report bodies and permissions.

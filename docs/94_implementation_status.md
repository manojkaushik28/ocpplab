# Implementation status and verification evidence

**Description:** This document records what EV Lab actually delivers, the checks performed and the remaining release gates. It distinguishes the public synthetic preview, the working local native platform and the broader planned product.

Status: Local charging execution slice implemented 2026-12-23 UTC. Full R0 acceptance remains pending. No cloud deployment, external charger connection, package publication or new Git push is included.

## Current source delivery — 2026-12-29

The [fleet recovery check](planning/evidence/dev091-fleet-browser-recovery.json)
passed 32 controlled cases and a Chrome workflow with real MFA. One original
request created one job. The operator recovered its ID after an interrupted
response, refreshed after a failed read and confirmed the paused state before
stopping the job. The worker was off. PostgreSQL confirmed three stopped items
and zero stations or runs.

The [native Boot diagnostic](planning/evidence/dev046-boot-observation.json)
compiled with 362 imports. The assessed session received HTTP 202, then failed
before Ready with `RuntimeEvidenceUnavailable`. The timeout-only observer
produced no record. Command execution, Finish and journal retrieval remain open
for this workflow.

## Previous source delivery — 2026-12-28

[Native fleet deployment](planning/evidence/dev091-native-fleet-mfa.json)
passed eight checkpoints on the local-v1.32 binary with real MFA. The worker
created three virtual stations under one job despite an original-key replay.
All three remained `NeverConnected`. The test verified zero runs and zero
online reservations.

[Schedule recovery](planning/evidence/dev039-schedule-recovery.json) passed
29 controlled cases and a real-MFA browser workflow on local-v1.33 under Node
test tooling. A station outage left the list readable. After two interrupted
responses, the operator recovered one schedule and confirmed it disabled at
revision 2. The scheduler was off and no run was admitted.

[SDK observation recovery](planning/evidence/dev078-observation-recovery.json)
passed 18 Python and 20 TypeScript controls, plus five clean package checks.
Both clients reject late watch results. Python can stop cooperatively with
`cancel_event` and TypeScript accepts an abort signal. Server cancellation
requires a separate request.

The local-v1.30 release candidate with 117 operations and schema 52 introduced the opt-in local trace
validation workflow. Browser-only envelope review remains the default; raw NDJSON
is processed only after explicit local consent and baseline selection. Persistence
contains only the sanitized envelope, allowlisted fields and limited schema report.
All four new operations are excluded from MCP even with API grants; no model,
third-party validator, live effect or certification is introduced.

[Integrated evidence](planning/evidence/local-trace-validation-integration.json)
records separate nativeHTTP13, retainedPG23, migration21, real-MFA clients12,
actual113-born credential continuity10 and final V5 browser10 mandatory checkpoints.
The old credential keeps original access through the same owned issuer/DB/API port
upgrade51→52 but cannot inherit new operations. The browser covers keyboard review,
375px/reduced-motion, explicit raw submission, synthetic307 denial/recovery,
current export denial, sanitized export and deletion/tombstone privacy boundaries.
Actual200percent zoom for this mounted validation workflow remainsNotRun; historical
component zoom checks do not replace it. Full AT/contrast, OS-egress/storage,
every-client/lifecycle and release acceptance remain open.

The local portal on port 8787 serves the updated [EV Lab interface](93_ui_ux_guidelines.md) for the wordmark, navigation, account pages and light and dark themes. Keycloak displays EV Lab on its sign-in page. The normal real-account installation
remains **local-v1.28 /95 operations /schema49**, with its configuration and data
preserved. The [disposable upgrade](planning/evidence/dev088-normal-credential-continuity.json)
passed ten checkpoints for a station reader issued by that executable. It retained
its original permission through schema 049→054 and native catalog 95→133. Trace
access required a separate grant. Both credentials were revoked. The native v6
idle session reached Ready and passed Finish and journal retrieval. The separate
GetVariables attempt stopped at Boot before dispatch. Current task counts are
**10 Done, 58 Partial, 36 Not started and 2 Deferred**. Follow the
[local validation user guide](95_local_trace_validation_workflow.md) for exact
operations, grants, limits, review and recovery.

The combined source build has **133 operations in local-v1.33 and schema 54**.
The [session history filter](planning/evidence/dev049-session-run-filter.json)
was verified in development with an actual virtual charging run, PostgreSQL and
Chrome. The native upgrade proof used the preceding local-v1.32 build.
The [private history and fleet deployment checks](planning/evidence/local-history-fleet-integration.json)
passed in disposable PostgreSQL and development-session fixtures. The new policy
setup uses the approved 30-day retention and 50 jobs per person per environment
per 30-day window. Fleet creation reserves identities and creates virtual
configurations. Actual charger connections have their own run lifecycle.

## Historical component checkpoint — 2026-12-27

The [device journal contract](planning/evidence/dev046-journal-contract.json) and [read service](planning/evidence/dev046-journal-service.json) are integrated in source but are not mounted in the running application. The journal has its own read permission. Missing, expired or unverifiable evidence returns an error rather than an empty successful document. The contract passes 129 focused checks; the service passes 33 controlled checks and TypeScript.

The current public reader passes ten actual PostgreSQL checks separately under [Node](planning/evidence/dev046-public-journal-postgresql.json) and [Perry](planning/evidence/dev046-public-journal-native.json), over four genuine Node-authored workflows. The checks cover original evidence fingerprints, current access denial, expiry and both purge-lock orders. They qualify the reader; the current native actor, control timing and real IAM remain open.

The [journal viewer](planning/evidence/dev046-journal-ui.json) passes 56 controlled DOM checks. Finite synthetic Chrome/AX checks found no defect in the tested keyboard paging, private-state clearing, 320/390-pixel layouts, actual 200-percent zoom, dark desktop and reduced-motion behavior. Full accessibility, real HTTP/current-IAM, viewer mounting, client release and the final combined installation remain pending.

The [original-action replay candidate](planning/evidence/dev046-original-action-replay.json) now passes all 20 actual PostgreSQL/socket checkpoints and 28 exact denial checks. Its narrow replay-callback correction retains the deterministic missing-completion error without changing unknown storage errors or commit uncertainty. Eighteen closures prove Complete cleanup and online release; two deliberate missing-source cases retain uncertainty and held slots. All 40 physical peers close, and no result is sealed. The earlier 14/20 and 15/20 failures remain preserved. Capacity, effect-stop races, native timing, real IAM and canonical promotion remain open. Separately, [24 native passive-observer mechanics checks](planning/evidence/dev046-native-await-mechanics.json) pass; they establish no control-performance improvement.

The normal real-account application runs **local-v1.28 / 95 operations / schema049**. It delivers the selected OCPP 1.6J and five-action internal OCPP 2.0.1 workflows, retained journal, tenant onboarding and current developer tools. OCPP 2.0.1 is limited to BootNotification, Heartbeat, Authorize, StatusNotification and TransactionEvent on owned local targets. Native Perry remains the API and runner runtime; MCP remains read-only. Full protocol conformance, physical interoperability and whole-release acceptance are open.

The latest inactive source integrates [original-actor stop seals](planning/evidence/dev046-original-new-work-barrier.json), [private transaction history](planning/evidence/dev046-transaction-history.json), a [delivery-order correction](planning/evidence/dev046-attempt-order.json) and a [closed journal payload boundary](planning/evidence/dev046-journal-payload.json) and [capture-metadata composition](planning/evidence/dev046-journal-frames.json). The corrected actual Node/PostgreSQL run passes10 checks across four genuine authored workflows: Normal, active Unplug and offline replay derive Passed; the unended transaction remains Blocked. It verifies whole original core/attempt rosters, creation versus delivery epoch, current read/export/human-expiry denial, no reconstruction after source loss and both exact-backend purge-lock orders. The independent37 stop-boundary,64 history,72 ordering,29 private-view/composition,56 service,281 result,71 payload and84 frame checks retain their distinct scopes; they are not a cumulative release count.

The original issuing-store/factory/supervisor test passes14 scoped actual PostgreSQL/socket checkpoints across11 original actors, including five committed late-acknowledgement boundaries, Ready and synchronized Pending stop, the fixed cleanup window (29960ms observed after close), creator/seed loss and5100ms of post-stop inactivity. Physical closure and persisted source/cleanup/capacity facts are independently checked. The single appended test-only three-scalar observer recovers every original ownership body unchanged. The copied older evaluator is explicitly excluded from result sealing. Command/Step dispatch, controller/finalization/recovery/retirement, native/current-IAM and normal activation remain open. Earlier failed fixtures and the separate Pending causal diagnostic remain preserved.

The separate [original-cap action and acknowledged-lease candidate](planning/evidence/dev046-original-action-overlap.json) passes six actual Node/PostgreSQL/socket checkpoints in 47.181 seconds. It executes one authored Plug during a pending healthy renewal and blocks a committed GetVariables admission before actor entry when the next renewal acknowledgement is lost. Both peers close, while cleanup remains uncertain and the online reservation stays held. The original 30-second lease and all action budgets are unchanged. This ignored candidate has not been promoted; complete replay/capacity/effect matrices, native action qualification and public activation remain pending.

Native four-control timing still fails the first SetVariables under its original3-second budget. The serializer experiment passes a faithful native89-case harness and24 helper controls; its uninstrumented native timing run fails a memory/API guard, while a separate diagnostic completes62400 checks close to the unchanged memory limit without reproducing that failure. No robust performance win is established and product serializer/hash/freeze code is unchanged. The [fresh-account prepared SELECT candidate](planning/evidence/dev046-current-account-prepared.json) passes 11 actual PostgreSQL leaf checks separately under Node and native Perry, with fresh parameters, account revocation, SHARE locking and scoped lifetime intact. Its exact two-product delta is now inactive canonical source after63 permanent and unchanged focused regressions/TypeScript; whole-runtime owner/source/final-tail PostgreSQL and control timing remain open. The current driver remains unchanged. The [native reader mechanics calibration](planning/evidence/dev046-native-reader-calibration.json) passes20 exact Node-matched cases on the frozen history source, with no product transforms. It is synthetic mechanics rather than retained-row proof. The separate [native retained-reader checkpoint](planning/evidence/dev046-native-retained-history.json) now passes ten actual Perry/PostgreSQL checks over four Node-authored workflows, including permission/expiry denial, missing originals and both exact purge-lock orders. That frozen V2 graph excludes the later CurrentAccount and journal leaves and performs no native actor execution. Public journal/API/client/UI integration, real IAM/current combined-source qualification and the final source-only fresh installation remain pending. Current accounting remains **10 Done,54 Partial,40 Not started and2 Deferred**. No owner decision blocks this local engineering.

The separately approved [device-control specification](specs/ocpp201_device_controls.md) covers Reset, ChangeAvailability, GetVariables and SetVariables. Its private retained factory now composes the actual authority, identity, source, connection, effect, Step and cleanup adapters around one original actor. [Retained Step persistence](planning/evidence/dev046-retained-steps.json) is wired, and [actual PostgreSQL local Steps](planning/evidence/dev046-retained-local-steps-postgres.json) retain Plug Applied followed by a separately admitted Plug Unchanged with exact inventories. The fixed 30-second active Step limit and original five-minute run and 30-second cleanup limits remain unchanged.

[Four native Perry/PostgreSQL/owned-socket cases](planning/evidence/dev046-retained-runtime-native.json) pass on a pinned graph: Ready/close, the two local Plug outcomes, real common cleanup with RuntimeCleanup/online release, and a current-member Viewer denial before traffic. The identity registry is controlled; membership/account/policy SQL and the protocol/socket/storage path are actual. This graph predates the later Session-pass optimization. It proves these finite cases, not all controls, real OIDC, a completed device test or a Passed result. [Combined retained cleanup](planning/evidence/dev046-retained-terminal-combined.json) also preserves common Running/Pending until independent final evaluation.

The [compact drain reader](planning/evidence/dev046-compact-drain-canonical-postgres.json) verifies the original allocation/source bijection and private tuple commitments. The [batched source reader](planning/evidence/dev046-source-batch-canonical-postgres.json) retains independent snapshots, same-client locks and fresh final checks. The [entry-boundary fix](planning/evidence/dev046-entry-payload-boundary.json) accepts valid64KiB bodies without incorrectly counting their metadata envelope; corrupt, oversized or missing bodies still fail. The [shared evidence ledger](planning/evidence/dev046-evidence-volume.json) charges all34 existing profile writer families against one original16MiB logical budget. These device proposals remain outside the normal migrator.

**Retained control latency is resolved for the scoped Node/PostgreSQL fixture.** The [pinned canonical four-control test](planning/evidence/dev046-four-controls-canonical-postgres.json) passes under the original3-second RPC limit: Set applied, Get independently read Accepted/true, Availability applied, and Reset produced an observed epoch2 Boot/Status with setting/availability preserved and complete old/new close. Its entire LiveAuthorityPort/admissions/catalog are explicitly controlled; original run/member/source SQL, sockets and retained adapters are actual. [The initial two named prepared SELECTs](planning/evidence/dev046-prepared-selects.json) and [the creator/reservation SELECT](planning/evidence/dev046-reservation-prepared.json) reuse parsed/planned SQL only; every call still binds fresh parameters, executes current reads and retains locks, clocks and all original-owner/final checks. The earlier Reset block came from inconsistent test adapter wiring; exact coverage now checks all seven current-authority consumers. Earlier failures remain separate historical evidence.

[Offline Meter](planning/evidence/dev046-offline-meter.json) queues one original Updated core while genuinely disconnected, with no send, Prepared attempt, new wire or capture. A [private reply-completion barrier](planning/evidence/dev046-reply-guard.json) fixes the causal BeginCharging status-pointer race while retaining every original guard and deadline. Actual PostgreSQL Normal charging and active Unplug pass on pinned graphs. The [offline historical-source proof](planning/evidence/dev046-offline-source-proof.json) now rejects missing prior producer requests and Detached bodies; six actual source-loss/authority/cursor negatives pass. The [Reconnect reader correction](planning/evidence/dev046-reconnect-reader.json) distinguishes old entry-history attempts from actual successor-epoch coordinator work. Earlier [read-only timing evidence](planning/evidence/dev046-replay-critical-path.json) records Written→TimedOut under the unchanged3-second deadline. A later [current retained replay qualification](planning/evidence/dev046-current-offline-replay.json) now passes both Normal and OfflineReplay on Node/PostgreSQL (2/2,37.356 seconds): the original queued900Wh Updated core crosses epoch1→2 with its Meter producer and Reconnect coordinator, original Prepared/Written/ACK attempt, then Ended seq2/900Wh, complete cleanup and reservation release. The earlier Pending offline Meter outcome remains immutable; the later Reconnect outcome proves delivery. These unassessed workflows do not prove an authored result gate, native replay or real IAM.

Full native controls still time out first SetVariables with actual membership/account/policy SQL and a controlled opaque registry. Both distinct-owner negatives now complete their before-wire denial and cleanup. A subsequent isolated two-query optimization does not remove that native timeout. The [equivalent-source Node comparison](planning/evidence/dev046-node-native-comparison.json) now passes all four replies/effects, independent state/Get, exact40-frame/10-wire inventory, original epoch closure/common cleanup and both owner denials. Its131 application files are byte-identical to the failing historical native graph; membership/account SQL is actual and only the opaque registry/admission/catalog are controlled. This isolates a runtime-stack timing contrast, not a Node product substitution or current combined-source/native acceptance. [Native Pool reuse](planning/evidence/dev046-native-pool.json) passes finite Node/Perry checks; lost parsed-plan reuse is not the demonstrated cause. Separately, the [reply-close fix](planning/evidence/dev046-reply-close-race.json) preserves only genuine written, correlated, validated/captured replies before the original deadline; the [fractional budget fix](planning/evidence/dev046-terminal-fractional-budget.json) preserves the exact original cleanup deadline. Different binaries and source graphs are not a combined native release claim.

The [current combined scope checkpoint](planning/evidence/dev046-current-scope-checkpoint.json) adds fresh authority/request fusion, an explicit factory-owned assessed Session operation and a bounded same-client protocol Step pass. It retains current owner, source, identity, final-hook and deadline checks. The later bound-current composition keeps execution and original identity verification in one same-client transaction. Its fresh137-source Node/PostgreSQL graph passes all four controls and both owner denials (3/3 cases,27.702 seconds), including exact40-frame/10-wire inventory and complete closure. The same native Perry graph passes both owner denials but still times out on the first SetVariables (submit3562 milliseconds); later controls were not run. Native timing remains open and no timeout was raised.

[Authored device comparisons and complete results](specs/ocpp201_device_results.md) have a separate specification. The [assessed-admission seam](planning/evidence/dev046-assessed-admission.json) now passes full proposed DDL and nine actual queued-admission checks with all birth/immutability/volume guards intact. It seals the full request/plan/source sibling before any dispatch, retains SourceSeal@1, captures the exact new operation, supports exact retries and refuses reconstruction after plan-body loss. Membership/account SQL is actual; catalog/opaque registry remain controlled. The [immutable plan create/list/get services](planning/evidence/dev046-plan-resources.json) also pass19controlled/9canonical PostgreSQL checks, preserving current exact operations, titles/descriptions, source-loss handling and Viewer/foreign-scope isolation. Both components are canonical but inactive, and prove no actor execution, native/real-OIDC result or Passed gate. The [integrated result components](planning/evidence/dev046-assessed-results-integration.json) now include concrete historical semantic readers, current-version case checkpoints, every-family inventory, independently derived results and guarded reads/exports. The historical 159-product-module Node/PostgreSQL graph, qualified before the later source-owned run-guard change, passes11scoped checks: authored Plug/Authorize/Get, derived and independently verified assessment,197original source rows/16frames/4comparisons, exact export entitlement/audit, actual concurrent purge lock, missing-body denial without reconstruction and seven-day expiry. The separate historical 141-source control graph passes all four controls and both owner denials (3/3,26.302 seconds); its native build succeeds but first SetVariables still times out; later controls are not run. The separate native assessed run reaches its unchanged derived-result assertion and fails; a separate native diagnostic confirms actual GetVariables TimedOut/Unavailable/Pending, current Blocked/InfrastructureError and two Unconfirmed comparisons despite all four retained frame-stage observations. Cleanup and source are Complete. This is a control-timing failure; the original result guard correctly refuses Passed. These finite checks do not cover native assessed results, real OIDC/new HTTP/worker/client/UI activation, creator-authority loss, queued no-execution or broader mismatch/recovery/transaction branches. Device API/catalog/normal migrations remain inactive.


The existing [source-only fresh-install checkpoint](planning/evidence/dev045-fresh-install.json) covers dependency install, private generation, cold native/browser builds, signup/verification/recovery, tenant/protocol/client/audit and restart for its earlier graph. A final fresh Main installation will follow the integrated device increment. [Installed SDK artifacts](planning/evidence/dev041-installed-sdk.json), [exact-operation selection](planning/evidence/dev036-operation-selection-activation.json), [journal delivery](88_ocpp201_journal_projection_contract.md), [Team accessibility](planning/evidence/dev033-team-accessibility.json), [documentation viewer](planning/evidence/dev033-docs-viewer.json) and [public contrast/copy](planning/evidence/dev029-public-css-activation.json) retain separate scoped evidence. Their overlapping tests and different binaries are not a cumulative release total.

The [authored result viewer](planning/evidence/dev046-result-ui.json) is implemented as an unmounted component. Its 56 controlled checks cover six result states, comparison titles and descriptions, expected and actual values, report inspection, stale responses and private-data clearing after access changes, including detached screens. Global TypeScript checks pass. A first native Chrome check found lost focus during Loading; the canonical fix now focuses a labelled status before disabling controls. A later browser check found disclosure/focus loss during reference paging; the canonical fix preserves disclosure choices and local paging focus. Finite browser verification now passes on the unmounted component, including separate table/motion follow-ups described below. API wiring, real expiry signals and full accessibility acceptance remain pending; the component is not yet visible in the normal platform.

The [queue maintenance candidate](planning/evidence/dev046-queued-maintenance.json) passes 18 actual PostgreSQL checks and 79 separate controlled checks. Cancellation and expiry preserve original causes, validate that execution never began, release the queued reservation and record Blocked / NotExecuted without claiming complete device cleanup. Actual lock waits, late permission loss, missing source bodies and uncertain commit handling pass. Synthetic original birth ages test the SQL cutoff; this is not a two-minute wall-time soak. Native qualification and worker lease/recovery integration remain pending.

The register remains **106 tasks: 10 Done, 54 Partial, 40 Not started and 2 Deferred**. No owner decision blocks the current approved local work. Google/GitHub/SMTP and live-model credentials, physical/external targets, additional protocol selections, commercial/publication decisions and explicitly deferred AWS hosting retain their own configuration or scope boundaries. The normal API/CLI/site and protected configurations are preserved during isolated qualification.

The [native timing investigation](planning/evidence/dev046-current-native-critical-path.json) now includes a projection-only comparison. All four controls and both owner denials pass on Node (3/3 cases). Native Perry still times out on the first SetVariables; the other three controls are not run. Both owner denials pass with actual cleanup. This candidate is not activated, and the three-second RPC budget is unchanged.

Detailed chronological checkpoints below preserve what was true for each recorded source/build/date. Their older counts, versions and then-pending decisions are historical; this current checkpoint takes precedence.

The [private registry candidate](planning/evidence/dev046-private-registry.json) passes 15 actual Node/PostgreSQL checks in an ignored graph. Concurrent starts share one original factory execution; three authored cases use current dispatcher authority, and independent results retain 197 source rows, 16 frames and 4 comparisons. Early completion, an ACKed active transaction and cancellation derive Blocked results with actual cleanup and released reservations. This does not implement the automatic worker loop, native registry or production IAM, and does not activate the four device actions.

The [source-owned run guard](planning/evidence/dev046-source-owned-run-guard.json) now batches fresh source, admission and creator facts through the original transaction object. It preserves the original source context, cleanup/source-scope wrappers and both authority passes. Its inactive canonical implementation passes 127 controlled checks, 274 result-component checks and 20 actual PostgreSQL checks, including source-before-creator locking and changes across an awaited boundary. The broader controlled SQL fixtures pass after a test-only compatibility correction, with their original assertions and initial failure logs preserved. The [new combined comparison](planning/evidence/dev046-source-owned-controls.json) passes all four controls and both owner denials on Node/PostgreSQL (3/3). The native binary compiles and passes its denial smoke, but actual native checks remain 2/3: first SetVariables times out under the original three-second limit, so GetVariables, ChangeAvailability and Reset are NotRun. Both owner denials pass. Earlier assessed workflow results remain historical evidence.

The [unmounted result component](planning/evidence/dev046-result-ui.json) passes 56 controlled checks and finite actual Chrome checks for reference/comparison paging, focus, all six result states, stale-response clearing, native 200% zoom and inspected 390 × 672 dark / 320 × 672 light layouts. The two earlier focus/disclosure defects were corrected and retested. A separate finite follow-up verifies 390/320px table and disclosure keyboard reach, separate actual 200% data-cell access, and browser reduce emulation. Full assistive-technology, rendered contrast, OS motion and combined 320px-plus-200% acceptance remain open, as do the API mount and automatic expiry-signal integration.

The earlier [actor-free ownership checkpoint](planning/evidence/dev046-original-worker-ownership.json) remains separate. The later [original factory/cleanup composition](planning/evidence/dev046-cleanup-ownership-candidate.json) now has seven inactive canonical product files, 45 controlled cases, 28 import/path guards and 14 actual PostgreSQL/owned-actor cases. It binds one acknowledged original claim to one actual factory, seals startup before close, and preserves a genuine 29,960ms cleanup window without extending expired ownership. Late acquisition, lock waits, source loss and uncertain commit cannot return a traffic handle or release unconfirmed slots. Three earlier fixture frontier/settlement failures are retained alongside the source-derived passing round. Native supervision, automatic controller/registry integration, creator-loss result finalization, retirement and recovery remain open.

The [queued-result reader](planning/evidence/dev046-queued-result-reader.json) now has inactive canonical source with 140 controlled and 39 actual PostgreSQL checks. Cancelled, timed-out, failed and infrastructure-error queues return NotExecuted only after independent original-source and no-execution proof. Ledger/private-row locks and a mandatory separate namespace guard serialize the read cut. The permanent 140-case tests, adapted 45 service/parser checks, affected 19 plan checks and global TypeScript pass. Native, claimed-before-first-execution recovery and public activation remain open.

The earlier [private factory lifetime checkpoint](planning/evidence/dev046-original-factory-lifetime.json) retains 21 controlled and seven actual PostgreSQL/owned-socket checks. Its original claim/factory boundary is included in the later inactive canonical composition above; its historical result is not a second qualification of the combined graph. Cause preservation is separately corrected in inactive canonical source, without implying qualification of every worker path.

The [diagnostic boundary](planning/evidence/dev046-diagnostic-boundaries.json) now has four inactive canonical product files with 45 controlled reader checks, eight actual Node socket/runtime checks and a separate nine-case retained PostgreSQL qualification with eight fresh assessments. Natural Info/Ignored observations remain informational; natural Blocking/Rejected observations block assessment without becoming positive capture, response or effect proof. The retained test uses the real writer, selected validator, ledger, inventory cut, semantic evaluation and current member/account SQL. It verifies private-source loss, exact export denial and both reader/purge lock orders. Its declared claim/cleanup and opaque-registry adapters do not qualify the new worker supervisor or real OIDC.

The [shared-runner isolation checkpoint](planning/evidence/dev046-shared-worker-isolation.json) now has three canonical source changes and permanent tests: 25 pure cases and 18 current canonical Node/PostgreSQL cases pass. Separate earlier full-import Node18 and native Perry18 checks retain their own source graphs. The native graph uses a physical source tree with exactly two deny-auth import substitutions and four entry-only path/import changes. Device markers are excluded from legacy claim/recovery/reconciliation while still counting toward shared capacity. The 102 default regression tests and production TypeScript also pass. Synthetic rows and a controlled five-action dispatch sink are explicit limitations. No device actor, current IAM, public device operation or normal runner activation is qualified by this test.

The [callback-scoped timing profile](planning/evidence/dev046-source-owned-profile.json) collected valid Node and Perry traces, but the Perry control still timed out. An equal-work freeze optimization experiment did not improve inclusive work consistently and was not promoted. The native three-second control failure remains a release blocker.

The [private normalized evidence view](planning/evidence/dev046-normalized-evidence.json) now has four inactive canonical source changes. Its 28 view checks, 56 service checks, 281 existing result checks and production TypeScript pass. A new combined PostgreSQL graph passes 13 checkpoints with 11 real admissions in 33.164 seconds: original Plug facts, natural diagnostics, private-view/public-whitelist coupling, access expiry inside the original loader and both private-purge lock orders. Opaque identity/catalog/claim/cleanup fixture seams remain explicit. The view omits full transaction/attempt/connection/effect histories and is not a complete public journal.

The [retention component](planning/evidence/dev046-device-retention.json) has inactive canonical source, 75 controlled cases and seven census checks. In the combined database test, all 16 guarded deletion statements run; expired executed and never-executed admissions remove 28 and 4 actual rows while 34 retained-table/shared-definition hashes and volume accounting stay unchanged. Some families are genuinely empty, so this does not claim positive deletion from every family. Unexpired data stays intact; expired reads stay metadata-only and reports deny without audit. Fixture-only eight-day ages test the real database predicate, not a seven-day wall-time soak. Normal sweeper integration remains open.

Native device timing, the actor stop barrier/controller, full journal delivery and final device fresh-install verification remain open. The normal local stack and its artifacts remain unchanged and healthy.

The [first-cause correction](planning/evidence/dev046-first-cause-candidate.json) passes 319 controlled checks and ten actual PostgreSQL/owned-socket checkpoints. Later cancellation preserves the original stored failure reason and microsecond timestamp in cleanup, terminal headers and result cuts; a forged cancellation override is rejected. Four source files and the updated result schema proposal are canonical but inactive. The original worker/cleanup composition remains separately qualified rather than inferred from these checks.

The [cleanup-ownership candidate](planning/evidence/dev046-cleanup-ownership-candidate.json) passes 45 controlled checks. Its first actual PostgreSQL round completed six checkpoints, including a real 29,955ms observation of the unchanged 30-second cleanup window, then failed the lock-delay assertion. The fixture may have sampled the supervisor-stop frontier before the original blocked termination callback settled. Two separate diagnostic graphs preserve the distinction between original-promise settlement and successful closure. The latest verifies Ready, Pending with an independently retained Uncertain cleanup, and another actual 29,961ms normal window, then stops because its fixture incorrectly expects successful closure after the original owner expires; the actual close reports CLEANUP_UNCERTAIN. Per-case expectations are being derived from the product source. All failed graphs are preserved; no full cleanup, quarantine, worker or native pass is claimed.

The [public admission receipt contract](planning/evidence/dev046-public-admission-contract.json) passes 48 pure checks and production TypeScript. It validates the existing initialization and queued/not-ready receipt shapes, separates assessed from exploratory admissions, and rejects private/accessor/foreign fields. It remains unmounted. Actual PostgreSQL initialization/assessed-admission coupling is observed in the Ready checkpoint of a separate diagnostic; that diagnostic later fails, so no integrated worker pass follows. HTTP/client/current-access integration remains pending. The standard 102-test suite, 95-operation generated catalog checks and documentation checks pass; normal native binaries, site artifact and ready API remain unchanged.

The separate [diagnostic-boundary candidates](planning/evidence/dev046-diagnostic-boundaries.json) pass 45 controlled private-reader checks and eight actual owned-socket/runtime callback checks. They classify retained Info/Ignored and Blocking/Rejected metadata without creating positive captures, acknowledgements or effects, and preserve actual Received/Written transport observations. The runtime tests use volatile fixture ports; actual retained PostgreSQL composition, native and current identity qualification are pending. Both corrections remain ignored candidates.

## Working public website and synthetic preview

The public website has Home, Product, Protocols, OCPP 1.6J scope, Demo, Sample Report, Developers, selected customer documentation, FAQ and local access. The generated public routes use the owner-selected codex-neutral@1 tokens, shared typography, forms, tables, badges, alerts and light/dark themes. The homepage preview synchronizes station status, session metrics and illustrative messages through a Perry/WASM workflow. Play/Pause, Step, Reset, failure inspection and reduced-motion controls work.

Public `/demo/workspace/*` screens remain synthetic. Their example station configurations use browser session storage; sample runs and frames are bundled original fixtures. The public Playground checks JSON/envelope shape only. It has no private API or live protocol access. Enquiry delivery, booking and hosted registration are not fabricated.

## Working native local platform

Perry 0.5.1665 is the native API and runner compiler/runtime. PostgreSQL stores scoped stations, immutable suite revisions, admitted run snapshots, idempotency, leases, assertions, redacted frames and audit. The actual browser login/private Overview, Stations, Suites, Runs, Traces, Health, Settings and Playground use this API. Unsupported private sections remain unavailable.

Local development identities are Admin/Administrator, Engineer/Operator and Viewer. Host/Origin/loopback checks, bounded JSON input, HttpOnly/SameSite sessions and current membership/role enforcement apply server-side. Operator cancellation is owner-scoped; Administrator cancellation is environment-scoped. Foreign records return Not found. Development cookie sessions and process-local list cursors have bounded lifetimes and are invalidated by restart. PostgreSQL event checkpoints and trace-search snapshots survive restart, retain their own one-hour lifetime and recheck current scope/authority. These development policies are distinct from hosted identity policy.

The local runner negotiates `ocpp1.6` over a private loopback WebSocket between a virtual station and its run-owned reference CSMS. Implemented actions are BootNotification, Heartbeat, StatusNotification, Authorize, StartTransaction, MeterValues and StopTransaction. Accepted/pending/rejected registration and accepted/invalid/blocked authorization are original configurable reference fixtures. A correct expected rejection can pass without starting a transaction. This is a selected internal action subset, not complete OCPP conformance or physical interoperability.

Run creation snapshots station/model/target/suite, engine/baseline/policy revisions, seed and budgets before dispatch. Workspace locking bounds active work to two runs; one station cannot have overlapping admitted runs. Queued cancellation and queue expiry terminalize without transport. Active execution checks current authority/cancellation/lease before new calls and attempts run-owned cleanup. Expired leases become InfrastructureError with uncertain cleanup and a blocked gate; uncertain actions are not automatically replayed.

Each assertion stores expected/actual and an evidence reference. The energy mismatch links to its exact MeterValues CALL. Structured identifier/credential-like fields are redacted before durable frame storage. Execution outcome, cleanup and gate remain distinct. Failed assertions, incomplete cleanup or infrastructure failure cannot produce a passing gate. Full error-path redaction and recovery acceptance remain unfinished. Fixed-policy retention is now enforced; complete operational acceptance remains pending.

Entitled local users can download audited redacted JSON/JUnit reports. The original local fixture explicitly grants Admin/Engineer export access; Viewer is not granted. Revocation is checked per request. JUnit escapes user content and includes a required gate case so failed, pending, cancelled or incomplete work cannot look successful to CI. Expired evidence now returns Gone and scheduled cleanup removes payloads. Public sharing remains unfinished.

The private Playground validates RPC envelopes and pinned action schemas through the local API without sending a protocol message. The approved 56 source schemas are checksum-verified at API startup and never copied into public assets. Normative document/schema redistribution review remains separate.

See [the local execution guide](17_local_execution_delivery.md) for the actual API, examples, limits and remaining contracts.

## Build and local operations

`npm run standards:fetch` verifies the approved archive/artifacts into ignored local storage. `npm run dev:local` verifies/starts only this project's isolated PostgreSQL cluster, applies checksum-tracked migrations, builds native/browser assets, checks readiness and starts loopback services. `--no-build` explicitly uses existing build output. Ctrl-C stops application processes; database shutdown remains explicit. Tests use a separate synthetic test database. The helper checks the cluster data directory before any change.

TypeScript compiles the semantic browser DOM host, Perry compiles the synthetic state engine to WASM and native services to machine code. Python provides build and local development hosting/forwarding only. Node is development tooling and a controlled test peer, not a product backend. Public assets use an explicit browser-module allowlist; emitted API/data/auth modules and internal documentation are excluded.

The earlier HTTP listener blocker was caused by incomplete wrapper preparation with missing/old LLVM object tools. Modern LLVM 23.1.8 tools resolved it without changing Perry or the default Rust 1.78 toolchain. The native builder rejects incomplete wrapper warnings and records compiler/tool/binary manifests. Early WebSocket cleanup testing exposed immediate socket destruction discarding close frames; orderly closing is now used and the real lifecycle completes. Broader abrupt-loss fault qualification remains pending.

## Verification evidence

- Native API/PostgreSQL integration tests cover HTTP/auth/scope, persistence, concurrent retries/conflicts, pagination, real charging/evidence, failed gates, expected rejection, queue cancellation/deadlines/capacity and interrupted-job recovery.
- Native OCPP qualification covers unmatched/duplicate responses, CALLERROR, invalid response schemas, timeout/reconnect epochs, the outstanding-call bound, oversized-frame rejection and peer disconnect. Node supplies only the controlled test peer.
- The preview HTTP/WASM suite checks route refresh, publication boundaries, Host rejection, unavailable routes and deterministic synthetic workflow behavior. Static link checks, type checking and viewer regression checks remain separate evidence.
- Browser checks created an actual charging run, observed six passing checks with 20 captured frames, expanded its real MeterValues payload, saved/executed an energy-mismatch suite and observed Failed / Complete cleanup / Blocked gate. Valid and missing-required Playground payloads were checked. The run detail fit a 390-pixel viewport without page-level horizontal overflow. No console errors were observed in those checks.

The retained browser-review records are original local examples. Test invocation rows are removed only from the isolated test database. The complete 40 release acceptance scenarios remain Not run until every required positive, negative and recovery condition is executed. These checks do not establish complete WCAG conformance, hosted readiness or release completion.

## Remaining development

Local R0 still needs the complete suite/assertion/model/fixture contracts, service identities and broader control/event/discovery APIs, runtime policy editing, comprehensive active cancellation/recovery, external alert delivery, complete operational/report acceptance and tested clean onboarding and complete release acceptance.

The native Perry CLI, scoped developer credentials, local Python/TypeScript clients, managed skills and read-only MCP now cover the implemented local catalog. Full developer OAuth/keyring/distribution, Google ADK chat/history, broader protocol/fleet/roaming and release acceptance remain unfinished. See [current delivery](20_developer_and_fleet_delivery.md) and the [106-task backlog](15_development_backlog.md). Google/GitHub and external SMTP activation await user configuration; AWS setup remains deferred.

Earlier charging-slice evidence comprised 18 native API/database tests, seven native protocol cases, seven preview tests, six HTTP checks and eleven viewer regressions. A browser download event could not be verified after automation timed out; report contents/headers and permission behavior are verified by the native HTTP tests. Full R0 and all developer-client acceptance remain pending.

## Local operations and CLI increment

The [operations and CLI guide](18_local_operations_and_cli.md) records current behavior: scoped correlated trace search with filter-bound cursors, actual worker/path freshness, deduplicated local problem-run alerts, immediate evidence expiry, fixed-policy scoped scheduled cleanup, historical-outcome preservation and the native command-line client. Settings exposes approved values read-only; runtime editing and external alert delivery remain pending. New guard checks reject energy assertions without metered evidence and prevent missing assertion evidence from yielding a current passing gate. The expanded native integration suite covers these behaviors, including CLI 0/1/2 exits and non-cancelling watch timeout; complete release/DX acceptance remains pending.

Current native verification: 24 API/CLI integration cases pass. Trace/health/settings browser flows and responsive checks passed. The initial CLI is local-only and is not the full released developer toolchain; all full release/DX records retain their pending status.

## Real identity and tenant onboarding increment

The user explicitly requested the previously approved real tenant/entity onboarding and Google/GitHub account features instead of more demo-only increments. Local account implementation is now prioritized independently of AWS. The normal application path uses Keycloak; developer fixtures require an explicit mode. See [identity implementation and activation](19_identity_and_tenant_onboarding.md).

Implemented: official Keycloak browser adapter with PKCE, native introspection/UserInfo validation, stable issuer/subject accounts, verified-email admission, MFA-protected organization/workspace creation, dynamic private tenant routes, account-security handoff, workspace switching, recipient-bound invitations, membership revisions/removal and last-Administrator protection. Starter lab resources support actual protocol execution within the new tenant. Google and GitHub broker configurations exist but remain disabled without the user's OAuth app credentials; real provider acceptance is pending.

Local qualification passes real password login, non-admin admission without mandatory MFA, creator OTP enrollment, tenant creation/retry conflict, cross-tenant denial, actual station/run/report in the created workspace, invitation/role/revocation boundaries, last-Administrator protection and session logout. Public registration, actual email verification, password setup and password recovery also pass. Browser review confirmed real sign-in/registration entry, truthful provider availability, no console errors and no page overflow at 390 pixels. Four real Keycloak integration cases pass, alongside 24 native API/CLI, seven preview/HTTP/WASM and eleven viewer regression cases. These aggregate cases contain multiple assertions and do not substitute for full release scenarios. The 24 existing native API/CLI regressions also pass after requiring explicit fixture authentication. Full SCN-34 and the full project remain incomplete.

Optional non-administrator MFA is a persistent account preference at `/account`. Enabling or disabling it requires MFA; once enabled, weak-assurance API and dispatch access are denied. Administrators retain mandatory MFA regardless of this personal preference.

## Developer and fleet increment

Scoped show-once credentials with expiry/rotation/revocation and frozen operation grants, generated catalog/OpenAPI/parity records, local Python/TypeScript clients, catalog-wide native CLI calls, managed agent skills and read-only MCP are implemented. Immutable model/suite revisions, private sites, station metadata/archiving, bounded waits, session evidence, actual analytics, durable run-event polling and leased non-overlapping schedules are also implemented. [Delivery details and tested boundaries](20_developer_and_fleet_delivery.md) supersede older unimplemented statements for those subsets. Full developer OAuth/keyring/distribution, advanced fleet/protocol/roaming and full release acceptance remain pending. The user-selected Google ADK JavaScript worker and private insight job/UI path now pass native loopback-provider checks; live configured models and complete AI acceptance remain open.

Browser testing found and corrected the full-page OIDC handoff loop with a server-held-token, HttpOnly application session. It verified real MFA entry, model/site creation, station site/tags, and a six-check/20-frame passing run in an isolated review tenant. Download event automation stalled; no new browser-download success is claimed.


## Google ADK JavaScript native qualification

The user explicitly selected the official JavaScript SDK. The initial unbundled layout failed; bundling the browser distribution without minification and preserving names now passes a real ADK agent/session/runner test in a native Perry binary. The [reproducible qualification](../scripts/qualification/adk-native/README.md) and [pinned evidence](planning/evidence/adk-js-native-compatibility.json) establish offline orchestration on local macOS ARM64. No Python/Node product-service exception is needed for this path. The Python experiment is superseded and disconnected. The native worker, three HTTP adapter shapes, scoped evidence jobs and private Fleet insight UI are implemented; twelve native worker/API checks pass. Live provider/model quality and complete AI/accessibility/release acceptance remain open. No owner credentials or workspace evidence were sent to a hosted model.

## Full-product planning reconciliation

The user requested planning all work before further feature changes. The [master execution plan](14_development_execution_plan.md) and [complete closure checklist](21_complete_task_plan.md) now cover every original task across 12 dependency-ordered waves. At the planning-only review, the source record contained 1 bounded task Done, 56 Partial, 47 Not started and 2 Deferred. These conservative full-task states supersede stale backlog labels; they do not measure effort or imply that working local capabilities are absent. Every task has explicit remaining work and a closure test, with all 31 BRs, 75 FRs, 40 SCN/AC families and 20 NFRs still mapped. This planning update performs no new runtime qualification or AC/DX status promotion.

## W1 run integrity and recovery development

Implemented sealed capture/check inventories and scoped RPC-pair completeness, consistent current gates in lists/details/reports/analytics, truthful transaction cleanup after assertion or acknowledgement persistence failure, bounded inbound frame queues, no queued handler effects after closure and preserved cancellation-before-send reasons. New native cases qualify active cancellation/revocation/process loss and immutable snapshot/concurrent/response-loss admission. DEV-020 is now Done for its bounded engineering deliverable; current register counts are 2 Done, 55 Partial, 47 Not started and 2 Deferred. All whole release/AC/DX acceptance remains pending. See [delivery and limitations](22_local_foundation_integrity.md).

Final verification for this W1 increment passed 30 native API/CLI tests, nine native protocol cases and seven real Keycloak integration cases. A fresh-source qualification on the current macOS host passed locked install/typecheck/standards/native API/native CLI/browser/link/plan/viewer/regression checks, an actual fresh native listener/shutdown, failed-source site preservation, missing-tool guidance and recovered build. The existing application was refreshed after verifying no active runs; migration 015 is applied. Detailed hashes/commands and same-host limitations are in the linked engineering evidence record.

## DEV-002 native transport closure — 2026-12-24

Closed the bounded native transport task with 35 client cases, 11 native-server checks, the original smoke fixture and 30 API/7 identity regressions. Implemented pre-admission protocol checks, explicit local handshake deadlines, immutable outbound byte snapshots, immediate closed/binary fencing and bounded forced close. A source/version-checked generated ws package alias guards the reproduced empty-buffer forced-close failure without editing installed dependencies. New snapshots identify engine @3 and transport @2. Current register counts are 3 Done, 54 Partial, 47 Not started and 2 Deferred; full release/AC/DX acceptance remains pending. See [scope and evidence](23_native_transport_qualification.md). DEV-003 is next under the user-requested one-task-at-a-time sequence.

## DEV-003 persistence/runtime closure — 2026-12-24

Closed the bounded task with 13 qualification groups in a separate disposable PostgreSQL cluster: serialized migrations, rollback/checksum/interruption recovery, per-connection directory guards, native exact values, two-process writes/admission, idle connection and statement-timeout recovery, pinned validation, sustained resources and restart persistence. The bounded run recorded 1,610 reads plus 1,610 validations without errors, read p95 20.513 ms and approximately 165.4 MiB combined API peak RSS. Thirty API and seven identity regressions pass. These are not the full ten-minute reference NFR or release acceptance. Current task counts are 4 Done, 53 Partial, 47 Not started and 2 Deferred. [Task evidence and limits](24_persistence_runtime_qualification.md). DEV-004 is next.

## DEV-004 approved baseline engineering closure — 2026-12-24

Completed the approved local OCPP 1.6J baseline review without altering the original approved manifest. The supplemental inventory pins all 64 archive files, including the excluded SOAP WSDLs; maps 28 schema pairs and all seven implemented lifecycle actions to core payload/behavior clauses and document digests; records schema IDs and numbered errata inventories; and separates local original-file use from excluded public redistribution. Corrected the stale candidate-only register and Boot-only validator description.

Added repeatable native artifact/errata qualification and a publication guard applied before website replacement. Twenty-two native checks, eight artifact/provenance/publication fault tests, six real HTTP boundary tests, website type/build and public-route checks pass. Current ReferenceState SecurityError before registration matches JSON erratum 3.10; the review records no defect for that recommendation. Complete profile semantics, other tasks, AC/SCN and whole-release acceptance remain pending.

Evidence and scope: [baseline engineering review](25_ocpp16_baseline_review.md), [machine-readable inventory](standards/ocpp16-local-review.json) and [qualification result](planning/evidence/dev004-standards.json). Current accounting is **5 Done, 52 Partial, 47 Not started, 2 Deferred**. DEV-005 is next. No new owner decision is required for this local task; D02 still applies before redistribution and later version pins. No providers, AI runtime exception, AWS, external/physical execution, publication or Git push was activated.

## DEV-005 specification-first tooling closure — 2026-12-24

Prepared the [task implementation brief](tasks/DEV-005_local_tooling.md) before coding and linked it from the task register. Added a read-only mode-aware prerequisite command, optional non-secret settings example, owned web/native build locks, sealed browser inventories, staged native metadata, verified no-build startup and interrupted-publication recovery. Local service settings now support isolated database/identity/mail ports and validated Compose namespaces, refuse foreign ownership, bind managed API startup to its owned database, check both application readiness endpoints and handle SIGINT/SIGTERM or either child failing. The restart drill reproduced and fixed a false port conflict caused by TIME_WAIT.

[The clean qualification result](planning/evidence/dev005-local-tooling.json) passed 39 tooling steps from a fresh 200-file snapshot without old outputs/credentials. Thirty source tests, 30 native API/CLI tests and seven real Keycloak tests passed. It tested actual killed compiles/publication, artifact tampering before service startup, normal real-account/explicit fixture modes, occupied-port refusal, failed-child shutdown and database/container stop/restart. Its own services are stopped; data/volumes are retained for inspection. Source inputs remained unchanged during qualification.

The [developer guide](26_local_tooling_and_recovery.md) records prerequisites, modes, ports/namespaces, protected provider setup and recovery. At this historical DEV-005 checkpoint, states were **6 Done, 51 Partial, 47 Not started, 2 Deferred**, and DEV-006 was next. All 106 individual specifications were subsequently created before further feature code; current implementation states are in the live task register. Fresh OS and other platform distributions, full NFR/SCN/AC/DX acceptance, external providers, complete AI qualification and AWS remain separate. No new owner decision, global tool installation, publication or Git push occurred.

DEV-005 final persistence evidence verifies a committed application canary, unchanged PostgreSQL system identifier and unchanged synthetic Keycloak user ID after explicit database/container stop and restart. The final 39-step/200-file result supersedes the preliminary 37-step run.

## All-task specification checkpoint and ADK JavaScript selection — 2026-12-24

Created and reviewed specifications for all 106 original tasks before further feature implementation. Every task has a unique linked brief with title/description, original scope, task-specific interface/data/invariant, shared behavior, UI applicability, authorization, failure/recovery, acceptance and explicit dependencies/gates. Five specification regression checks and the full plan/viewer checks pass. [Specification checkpoint](planning/evidence/all-task-specifications.json) preserves the phase boundary; implementation states remain 6 Done/51 Partial/47 Not started/2 Deferred. The user then directed implementation of the full backlog in dependency order, not another stop after one task.

The user explicitly selected https://github.com/google/adk-js. D01 now tracks native Perry compatibility of the JavaScript SDK; the historical Python worker is superseded/disconnected and no Python exception was approved. Credentials and previously deferred AWS work retain their own gates. Next work is the scoped API/event foundation defined in DEV-006.

## DEV-006 contract closure and DEV-007 lifecycle checkpoint — 2026-12-24

[Scoped contracts and replay](27_control_contracts_and_replay.md) records local DEV-006 closure: all 35 released operations have shared typed schemas/statuses, durable actor/filter-bound replay, explicit retention gaps, finite SSE resume and operation monitoring. Five targeted tests, 30 existing native tests, seven real Keycloak tests and four environment lifecycle checkpoint tests pass. Full release acceptance remains pending.

DEV-007 now provides human Administrator project/environment lifecycle, separate transactional seeds, console scope switching, revision conflicts and archive/restore guards. It remains Partial pending comprehensive all-resource indirect-reference/revocation/fault checks and interactive accessibility review. The specification checkpoint's 6/51/47/2 counts are historical; the live task register now has 7 Done, 50 Partial, 47 Not started and 2 Deferred.

## Native ADK JavaScript insight delivery — 2026-12-24

[Current delivery](28_native_adk_js_fleet_insight.md) records the private job/UI path and native worker. Six worker and six end-to-end API tests pass: three provider HTTP shapes, size/redirect/timeout/error boundaries, an actual failed charging run, redaction, same-environment foreign-workspace sentinels, private turns, citations, No data, cancellation, current-membership revocation, capacity, archival guards, expiry and worker-loss restart without duplicate calls. The early native fetch handle leak is corrected with response abort and one-turn termination. The existing disabled owner configuration is preserved. DEV-096/097 stay Partial pending live configured-model, broader feature and complete acceptance obligations. No blanket runtime exception or new credential request is needed.

Browser review additionally corrected the preview server allowlist for Fleet insight by deriving screen routes from shared navigation. Seven HTTP boundary/route cases, all 36 unit cases, eleven viewer cases and public-link checks pass. The real-account application is refreshed and ready on port 8787; its development login remains unavailable. Isolated browser review confirmed the disabled insight state, labelled lifecycle forms, environment switching and no document overflow at normal/390px widths. Full configured-answer UI/accessibility acceptance stays open.

## DEV-007 backend isolation and lifecycle qualification — 2026-12-24

[Current qualification](29_workspace_isolation_qualification.md) records scoped project detail, compatible environment metadata, Location links, original transactional seeds and new schedule/credential composite storage enforcement. Across four scopes in two workspaces, foreign direct/indirect references and revoked memberships fail without mutation, including revocation during admission-lock waiting. Actual internal charging evidence supplies scoped reports/session projections. A crash in the disposable PostgreSQL cluster rolls back an interrupted seed; retries, committed data and event checkpoints survive recovery. The running application cluster is not used for fault injection.

The repeatable suite passes 101 tests: seven disposable isolation/recovery cases, four lifecycle cases, five replay cases, 30 native API cases, eight real Keycloak cases, 36 unit/HTTP cases and eleven viewer cases. Keyboard review observed field-error focus, project-to-environment creation, rename, archive, parent restoration guards and success focus. Labelled forms fit normal/mobile widths. An actual 200% zoom check could not execute because the native browser driver stopped responding; it is Not run. DEV-007 remains Partial solely for that remaining check, and all full release acceptance registers remain unchanged.

## DEV-008 authority lifecycle checkpoint — 2026-12-24

Implemented current membership/account revisions at dispatch, permanent developer-grant revocation on role/access/MFA-policy transitions, exact machine dispatch scope/ceiling, read-only Keycloak owner-status checks, logout that cannot be undone by refresh, membership-bound invitation acceptance and serialized last-Administrator guards. Added dedicated real-identity tests for queued/active authorization loss and owned transaction cleanup, schedule admission and read-only ADK job interruption. See [qualification scope and evidence](30_authority_lifecycle_qualification.md).

The 121-test qualification and two isolated legacy-upgrade cases passed. DEV-008 remains Partial for interactive team/credential accessibility. DEV-007’s actual 200% browser zoom check remains Not run. Task counts stay 7 Done/50 Partial/47 Not started/2 Deferred; complete release SCN/AC/DX acceptance, external provider/SMTP activation and deployment remain pending.

## DEV-009 internal target checkpoint — 2026-12-24

Sealed scoped target definitions and immutable revisions now bind admission and normal dispatch. Unsupported definitions and queued substitution are denied; native HTTP redirects cannot redirect a WebSocket handshake. Target detail is in the local-v1.4 API/CLI/client catalog, with old machine grants frozen. [129 engineering tests passed](31_internal_target_policy.md); interactive target-choice accessibility remains pending. Automatic continuation proceeds to DEV-010 without repeating blanket approval.

## DEV-010 workload reservation checkpoint — 2026-12-24

Durable queued/executing/online reservations now accompany run transitions, enforce two executing and ten online reservations, preserve bounded uncertain-owner quarantine and expose scoped operational time/peaks. [137 engineering tests passed](32_workload_capacity_and_usage.md), including real scheduled/API competition and owned-worker SIGKILL recovery. Interactive capacity-panel accessibility remains pending. Continue automatically to DEV-011 job/outbox recovery.

## DEV-011 bounded technical closure — 2026-12-24

Closed local durable job/fence/metadata-outbox recovery after [148 engineering tests](33_durable_job_and_outbox_recovery.md), including actual process/database failure boundaries and pre/post-wait expiry denial. Current task counts are 8 Done, 49 Partial, 47 Not started and 2 Deferred. Pending UI checks stay with their owning tasks and full SCN/AC/DX acceptance remains open. Automatic continuation proceeds to DEV-012 evidence redaction.

## Selected wire adapter and provenance — DEV-015

Closed the bounded seven-action native adapter scope with 189 regression tests and 106 wire checks, including 59 selected-action cases. Captures retain original validation schema IDs/hashes, RPC-envelope scope and per-connection capture-attempt ordinals; new metadata gaps cannot pass. Legacy verdicts/times remain unchanged with unavailable provenance. Focused run/trace keyboard/mobile review is recorded. See [delivery and evidence](37_wire_adapter_provenance.md). Counts are 10 Done, 47 Partial, 47 Not started and 2 Deferred. Continue automatically to DEV-016; whole release and shared accessibility checks remain open.

## Owner-requested Codex-inspired neutral UI

Updated shared website/platform tokens and the offline viewer to codex-neutral@1: off-white/white surfaces, charcoal text and primary actions, soft gray selected rows, neutral dark mode and line icons. The platform sidebar now has New station/Search evidence, grouped existing navigation and bottom account access; mobile section navigation/account access remain available. Updated the canonical UI/UX baseline and generated task briefs. Build, 37-route/879-link checks, 45 unit tests, eleven viewer tests and twenty source-token contrast pairs passed. [UI change evidence](planning/evidence/codex-neutral-ui.json) records limits: rendered desktop/mobile/dark visual review was blocked by declined local-origin browser permission; actual zoom and full rendered accessibility remain pending. The running native backend is the qualified DEV-015 build; DEV-016 source work is in progress.

## Isolated internal reference fixtures — DEV-016

Implemented immutable suite-owned accepted/rejected/error/delay profiles, deterministic synthetic clocks, scoped admission seals, atomic business-state rejection and retained fenced observations. Friendly suite controls and run-state disclosures are built. [201 engineering tests, 89 reference checks and 106 wire checks passed](38_internal_reference_fixtures.md). Rendered UI review remains pending after declined local-origin browser access; DEV-016 stays Partial. Counts remain 10 Done, 47 Partial, 47 Not started and 2 Deferred. Continue automatically to DEV-017 observed connection/readiness and heartbeat behavior.

## Current connection readiness and heartbeat — DEV-017

Implemented original accepted-boot readiness tied to run/epoch/lease/freshness, immediate cancellation exclusion, idle live-socket detection, serialized real-time heartbeat maintenance and safe bounded pre-authorization reconnect. Legacy connection labels remain original without inferred readiness. Local-v1.6 retains explicit older clients. [213 regression tests and 203 native checks passed](39_station_connection_observations.md), including the real sixty-second interval. Rendered UI review stays pending; task counts remain 10 Done, 47 Partial, 47 Not started and 2 Deferred. Continue automatically to DEV-018 charging lifecycle/session evidence.

## DEV-024 stable trace investigation checkpoint

Implemented bounded PostgreSQL search snapshots that freeze committed matching frame identities, preserve exact scope/filter/page/authority binding, survive restart and expose retention gaps. Live/Pause uses opaque per-run event checkpoints; source and related-request links preserve exact saved-page context. Bounded service requests and an independent same-origin loading watchdog provide explicit recovery. Approved focused desktop/mobile/theme/keyboard/access/expiry/outage review passed, including corrected initialization retry caching and refresh focus.

The [trace investigation contract](45_trace_investigation_contract.md) records 325 engineering tests and 266 standalone native checks. Full rendered accessibility, actual browser zoom and whole-release acceptance remain open. Continue automatically to DEV-025 independent health observations; external delivery stays disabled under D11.

## DEV-025 independent local health checkpoint

Implemented versioned, scoped health snapshots with independent API/database, actual worker, current station and original retained reference-response observations. Current readiness requires the original accepted boot, owner/epoch, live lease and freshness. A recently valid response is separate from an explicitly closed connection. Stale preserves its last retained signal; source outages show neutral historical observations, with explicit retry and current-access removal/recovery. Local problem history preserves the original cause and separate cleanup/recovery without duplicate or invented deliveries.

The [internal health contract](46_internal_health_contract.md) records 346 engineering tests and 266 standalone native checks. Approved focused desktop/mobile/theme/keyboard/source-link/unknown/stale/active/closed/outage/access review passed. Operational delivery adapter/routing/retry/receipts remain deferred under D11; full rendered/release acceptance remains open. Continue automatically to DEV-026 coherent report manifests and downloads.

## DEV-026 coherent inspection and report checkpoint

Implemented one-observation run/frame inspection, shared versioned source manifests, separate wire/recording completeness and passing qualification, bounded partial artifacts and entitled audited JSON/JUnit preparation. Browser downloads have complete-body budgets, source/format checks, explicit failure/retry and accurate download-request status. Focused approved rendered review verified actual parsed files, complete failed evidence, wrong-source/interrupted body refusal, current export denial, expiry, original-frame unavailability and mobile/themes/focus.

The [report contract](47_report_manifest_and_delivery_contract.md) records 368 engineering tests and 266 standalone native checks. Whole SCN-17/AC-17, actual zoom and full rendered/release acceptance remain open. Continue automatically to the [offline form contract](48_offline_playground_contract.md); the signed-in playground will distinguish all pinned offline schemas from the separately executable local subset.

## DEV-027 private offline playground checkpoint

Implemented private checksum-derived forms/examples for 28 request schemas, bounded safe nested diagnostics, explicit field/JSON synchronization and reusable versioned synthetic example files. No protocol dispatch or raw normative publication was added. [The offline contract](48_offline_playground_contract.md) records 130 affected-boundary tests and focused approved actual-save/import/error/outage/access/mobile review; this is separate from the historical DEV-026 full regression. Whole SCN-23/AC-23, actual zoom and complete rendered acceptance remain open. Continue automatically to [signed-in workflow and reviewed repeats](49_signed_in_workflow_and_rerun_contract.md).

## DEV-028 signed-in workflow checkpoint

Implemented exact-station preparation, reviewed repeats from actual original admitted inputs, current source eligibility, safe scoped sign-in return and account-specific onboarding drafts. Cross-tab email activation recovery requires a fresh validated browser session. [The workflow contract](49_signed_in_workflow_and_rerun_contract.md) records 124 affected tests and isolated real-account email/MFA/tenant/station/charging/repeat/source/session/mobile evidence. Two explicit admissions yield two Passed executions with new epochs; review navigation does not execute. Full registration/recovery/enrollment/environment-switch/outage/accessibility/zoom/release acceptance remains open. Continue automatically to DEV-029.

## DEV-029 public product and developer entry checkpoint

Six current-product guides, four dedicated developer-tool pages, scoped API/first-run/troubleshooting/changelog guidance and honest local/synthetic/planned labels now use the shared neutral system. [The public website contract](50_public_product_website_contract.md) records 72 tests, actual HTTP links/fragments/publication probes and both published SDK examples executed against a real native API/Keycloak tenant. Focused rendered desktop/mobile/theme/keyboard review fixed 320px header overflow. Complete accessibility/zoom, later content/delivery and whole release/publication acceptance remain open. Continue automatically to DEV-030.

## DEV-030 isolated preview checkpoint

[The isolated preview contract](51_isolated_public_preview_contract.md) now covers pending disabled initialization, immediate load failure and late success recovery, priority pause, static reduced-motion/manual controls and coherent synthetic findings. 74 affected tests passed, including the actual compiled WASM with transports denied and nine controlled shipped-bridge cases inside one unittest. Isolated browser completion/failure/report/dialog/reset/pause/320px and owned asset-outage recovery passed. No same-origin private request was observed. Full cross-origin browser network, actual browser motion preference, assistive technology/contrast/zoom and whole release acceptance remain open. Continue automatically to DEV-031 with external delivery activation still deferred.

## DEV-031 bounded local enquiry checkpoint

[The enquiry contract](52_enquiry_delivery_contract.md) implements default-unconfigured contact/demo/plan pages, strict public validation, a protected fixed local callback, real receipts and bounded durable exact-key retry metadata without stored contact content. 161 affected tests cover actual receiver/database faults, rejection/timeout/redirect/privacy/rate/restart and unchanged private identity/charging boundaries. Isolated browser validation, uncertain receipt recovery, focus, 320px/themes, outage/restart and final-binary acceptance passed. D11 external provider/routing/credentials, complete rendered pending/availability-focus/accessibility/zoom and whole release acceptance remain open. Continue automatically to DEV-032.

## DEV-032 tested local customer guidance checkpoint

[The customer setup contract](53_customer_local_onboarding_contract.md) now has an allowlisted setup guide and scoped npm 10.8.2 recovery without global tool changes. 68 test executions pass from a clean source/dependency/runtime snapshot with independent actual application services. The same publicly registered account completes local verification/recovery/MFA, organization/station/Passed and deliberate Failed runs, exact source/report inspection and restart recovery with unchanged old evidence and a distinct passing new epoch. Focused 320px/copy/keyboard/theme guide review passed. Interactive browser enrollment, complete accessibility/zoom and whole release acceptance remain open. Continue automatically to DEV-033.

## DEV-033 operational UI checkpoint

The [screen/state matrix](planning/ui_state_matrix.json) records actual desktop/mobile role views, light/dark sampling, native Passed/Failed details, read outages and exact-key station/enquiry recovery. Shared forms lock submitted drafts while pending and retain original input on uncertainty, restoring useful focus on retry. Viewer direct station creation is read-only, code and tables have named keyboard regions, intermediate public-header overflow is fixed, and light secondary text uses #666666. [103 affected tests](planning/evidence/dev033-ui-states.json) passed. Actual browser zoom, screen reader, motion preference, remaining account/state interactions and narrow pointer evidence navigation stay open.

## DEV-034 local runtime recovery checkpoint

Managed coordinators now expose actual ownership status, explicit stop and guarded orphan recovery through `local:status` and `local:stop`. They retain data and refuse unrecorded/changed/foreign processes. [Nine real recovery drills and 77 tests](planning/evidence/dev034-local-runtime.json) passed, including actual dump/isolated restore. Destructive reset, live restore, identity backup and complete release acceptance stay open. Existing running coordinators are not adopted.

## DEV-036 developer discovery checkpoint

All 37 local operations now have reviewed UI/tool/documentation dispositions in generated parity and OpenAPI. `npm run clients:check` detects stale output without rewriting it. A shared supported-revision list fixes rejection of advertised local-v1.14. [116 affected tests](planning/evidence/dev036-client-discovery.json) passed with exact native API/CLI/catalog equality and scoped client regressions. Whole operation/client parity and hosted distribution remain open.

## DEV-035 measured local reference checkpoint

[The pinned ten-minute workload](planning/evidence/dev035-native-workload.json) completed 1,229 passing charges with no reported error or observed quota overshoot. Admission p95 was 29.459 ms and control-read p95 43.630 ms. Capture-to-API timing is separate from browser display. Its binary predates the DEV-036 compatibility fix; it is a historical checkpoint. The [12-scenario/14-NFR release matrix](planning/r0_release_matrix.json) keeps all incomplete prerequisites, actual accessibility/display checks and final-artifact/reviewer acceptance open. No whole R0 acceptance is recorded.

## DEV-037 local developer sign-in checkpoint

[The developer credential contract](58_developer_login_and_keyring_contract.md) now implements verified/MFA account consent, bounded exact-loopback S256 authorization, one-use current-authority exchange, connected-app self-revocation and context-bound native macOS encrypted storage. Explicit CI credentials bypass OS lookup; fixture access requires an explicit selector. Actual native tests exercise login, wrong-state refusal, storage/use/status/logout, denial/timeout and store-failure cleanup without reading the owner login keychain.

165 regression tests, six native OS-store and six native pipe cases passed. Focused rendered consent details/denial/terminal/mobile/theme/keyboard review passed. Full interactive approval/locked-store/accessibility/additional OS/release acceptance remain open; counts stay 10 Done/48 Partial/46 Not started/2 Deferred. Continue automatically to [DEV-038 CLI input/output](59_discoverable_cli_contract.md).

## DEV-038 current-host native CLI checkpoint

[The CLI input/output contract](59_discoverable_cli_contract.md) now implements account-free exact catalog/help, bounded UTF-8 regular-file/stdin with a five-second EOF deadline, generic catalog input validation before authentication and human/default JSON presentation. Human output includes item tables and up-front gate/cleanup/evidence qualification; terminal controls and credential fields/patterns are neutralized. Original admission keys, typed API errors, 0/1/2 gates, explicit cancellation and XML remain intact.

138 affected regression tests passed, including twelve new actual native CLI cases. D12 installers/additional OS and complete every-operation/client/release acceptance remain open. Counts stay 10 Done/48 Partial/46 Not started/2 Deferred. Continue automatically to [CI trigger and schedule recovery](60_ci_trigger_and_schedule_recovery_contract.md).

## DEV-039 CI identity and schedule recovery checkpoint

[The CI/schedule contract](60_ci_trigger_and_schedule_recovery_contract.md) now implements caller-supplied commit/execution provenance, durable cross-key one-run admission and canonical conflicts with a bounded retained identity ledger. Native CLI, actual TypeScript/Python clients and the provider-neutral CI helper accept the same contract. Signed-in run details identify supplied provenance without claiming provider verification.

Scheduled admission commits its tick link with the run; recovery preserves original ticks after stale/competing/killed workers, interrupted finalization, grant loss and storage failure. Missed intervals do not catch up in a burst and overlap stays skipped. 193 affected tests passed, including sixteen owned real-account/native cases and an observed lock-wait expiry. Full rendered/client/SCN/AC/release acceptance remains open. Counts stay 10 Done/48 Partial/46 Not started/2 Deferred. Continue automatically to [signed result delivery](61_result_webhook_delivery_contract.md), with D11 external activation still deferred.

## DEV-040 local signed-result delivery checkpoint

[The delivery contract](61_result_webhook_delivery_contract.md) now implements owner-approved local aliases, human Administrator/MFA subscriptions with narrow current read grants, stable minimal signed events and bounded fenced attempts. Exact event history, current-revision replacement, independent acknowledgement/uncertainty and 90-day payload purge with identity tombstones remain separate from actual run verdicts. Protected configuration starts disabled and never selects a sample receiver.

211 affected regression tests and eight native signature cases passed, including eighteen owned real-account/native/receiver/SQLite/fault cases. Focused desktop/mobile/theme/keyboard/configuration review corrected the screen hierarchy and preserves remaining pointer/session/AT/zoom/motion/submission limitations. D11 external acceptance and full release remain open. Counts are 10 Done/49 Partial/45 Not started/2 Deferred; continue automatically to [developer reference and guidance](63_generated_developer_reference_contract.md). The separate owner-authorized low-cost Haiku preset remains disabled without an API key.

## DEV-041 and DEV-042 bounded checkpoints

The [generated developer reference](63_generated_developer_reference_contract.md) passed 89 affected tests and focused search/disclosure/deep-link/mobile/theme review. The [workflow graph and draft contract](64_visual_workflow_authoring_contract.md) passed 184 affected tests and actual immutable publication, stale-parent conflict, delayed-load, invalid-JSON and tab-recovery browser checks. Server-synchronized collaborative drafts and complete client/accessibility/release acceptance remain open.

## DEV-043 original case and human-review checkpoint

The [case/review contract](65_original_case_catalog_and_review_contract.md) implements three original local workflows, exact immutable case/definition/source binding, human-only independent MFA review, append-only conflict/idempotency history and withdrawal. Current API, list/history, JSON/JUnit, CLI and SDK gates distinguish automated execution from required human confirmation. A signed terminal delivery remains its original observation after later review changes current inspection.

296 affected test executions and focused actual browser catalog/save/run/repeat/review/withdrawal/error/focus/mobile/theme observations passed. The normal local app was refreshed to catalog local-v1.19, 39 operations and migration 040, with existing workspace/member/station/run counts and protected configuration retained. Broader case/module coverage and complete SCN-36/AC-36/client/accessibility/zoom/motion/release acceptance remain open.

The [OCPP 2.0.1 candidate](66_ocpp201_independent_baseline_contract.md) is inventoried locally with 128 draft-06 schemas; exact baseline selection, complete review and runtime work remain pending. The [next inventory contract](67_source_separated_inventory_contract.md) is prepared before filtering/paging implementation. Current accounting is 10 Done, 51 Partial, 43 Not started and 2 Deferred. The low-cost assistant preset remains disabled without a configured key; Google/GitHub/SMTP and deferred hosting retain their own setup boundaries.

## DEV-044 preparation and DEV-047 inventory checkpoints

The [independent 2.0.1 preparation](66_ocpp201_independent_baseline_contract.md) passed 101 read-only artifact/publication/source/viewer checks and a fresh disposable official-download drill. Exact owner baseline selection and complete behavior review remain pending. No 2.0.1 validator, adapter or support claim is enabled.

The [source-separated inventory](67_source_separated_inventory_contract.md) adds actual scoped search/filters, stable paging, source availability, saved topology and separate connection/unknown fault observations. 225 affected tests and focused actual browser paging/detail return/native outage/retry/history/delayed response/320px/theme/focus checks passed. The normal app is refreshed to local-v1.20 with 40 operations and unchanged migration 040, retaining existing records and protected configuration.

Physical/proxy adapters, fault telemetry and complete client/accessibility/cursor aging/SCN/AC/release/performance acceptance remain open. Counts remain 10 Done, 51 Partial, 43 Not started and 2 Deferred. Independent site/map lifecycle work is next while the model-key setup and exact 2.0.1 baseline decision are pending.

## DEV-048 site lifecycle and private location checkpoint

[203 affected tests](planning/evidence/dev048-site-lifecycle.json) and [focused browser observations](planning/evidence/dev048-sites-browser.json) qualify revision-checked site editing/coordinate removal, guarded archive/restore, explicit atomic station assignment, private human favorites and source-aware filtered/paged offline map/list/clusters. A Viewer may change their own favorites without receiving operational write access; service credentials receive no favorite state. Original command receipts never overwrite later changes.

The [guarded normal refresh](planning/evidence/dev048-local-refresh.json) applied migration 041 and started catalog local-v1.21 with 43 operations, preserving existing records and protected configuration. Full address/time-zone modeling, managed physical sources, verified parties/partner publication, any activated map/geocoder, cursor aging/pressure and complete SCN-26/AC-26/client/accessibility/release/performance acceptance remain open. The next [DEV-049 contract](69_session_history_and_measurement_contract.md) is prepared before session/measurement changes.

## DEV-049 retained sessions and original measurement checkpoint

[238 affected tests](planning/evidence/dev049-session-history.json) and [focused actual browser checks](planning/evidence/dev049-sessions-browser.json) qualify original attempt paging/detail, decimal acknowledged energy and supported measured power, separate source clocks, explicit null gaps/cost, a shared scatter/table/JSON projection and entitled audited export. Original native capture observed two transactions in one run, fractional kWh, 3.7 kW and known zero W; its custom capture drill retains a blocked run gate. Current authority and export loss during observed source waits return no evidence.

The [normal refresh](planning/evidence/dev049-local-refresh.json) is ready on local-v1.22 with 46 operations and unchanged migration 041, preserving records/configuration. Broader operational-state/source filtering, physical/proxy sessions, production power authoring beyond the current energy-only suite editor, actual cursor aging/capacity and complete SCN-27/AC-27/client/accessibility/release/performance acceptance remain open. DEV-050's [original catalog contract](70_original_model_catalog_and_prefill_contract.md) is prepared first and stays within the approved local 1.6 role.

## DEV-050 original simulator catalog checkpoint

The [original catalog contract](70_original_model_catalog_and_prefill_contract.md) is implemented for three project-authored AC/DC/custom templates, finite filters, source claims, an original connector diagram, explicit immutable provenance and exact saved-revision station handoff. Customization saves an authored definition without catalog binding. Repeated command keys resolve one original revision; selecting a template never dispatches charging.

[236 affected tests](planning/evidence/dev050-model-catalog.json) and [focused actual browser checks](planning/evidence/dev050-models-browser.json) passed. The [normal refresh](planning/evidence/dev050-local-refresh.json) applied migration 042 and started local-v1.23 with 49 operations while retaining original model rows, admitted snapshots, record counts and protected configuration. Additional protocol/role baselines, external OEM inventory/media, broader catalog rollout and complete client/accessibility/SCN/AC/release/performance acceptance remain open. Next is the prepared [station investigation contract](71_station_investigation_contract.md); D03 command activation remains separate.

## DEV-051 station investigation checkpoint

The [read-only investigation contract](71_station_investigation_contract.md) is implemented for current virtual configurations. It separates saved/labelled normalized model metadata from actual connection observations, bounds newest-run history while showing the exact metadata count, reuses canonical current/recorded gates, removes expired log links and preserves exact session/log navigation. Incompatible models never fall back. Viewer/read-only grant inspection has no admission link; current exact authority is checked after source waits.

[269 affected tests](planning/evidence/dev051-station-investigation.json), [actual focused browser review](planning/evidence/dev051-investigation-browser.json) and [guarded refresh](planning/evidence/dev051-local-refresh.json) passed. Normal local-v1.24 exposes 50 operations with unchanged migration 042 and preserved records/configuration. Extra commands remain unavailable under D03; device diagnostics/firmware/certificates/configuration properties/continuous telemetry and full FR-FLT-006/SCN-27/AC-27/client/accessibility/release/performance acceptance remain open. The next [synthetic authorization contract](72_synthetic_authorization_catalog_contract.md) and initial approved-source findings are prepared; they do not expand runtime behavior.

## Synthetic authorization and independent parallel review checkpoint

DEV-052 delivers scoped immutable StationTest catalogs, strict synthetic aliases, exact sealed run selection, derived expiry and actual second-start ConcurrentTx rejection while preserving the original active transaction. The optional run cache records remote observations. `local-suite@4` fixture resets have a fenced immutable journal; missing proof blocks gates and actual retention removes observations. No physical local-list, ClearCache or offline cache-hit charging capability is claimed. Catalog local-v1.25 advertises 56 reviewed operations, including six new catalog/state operations, generated SDK/CLI reference and read-only MCP coverage.

401 affected unittest cases and 89 separate native reference checks pass on the pinned checkpoint. Focused actual browser validation, lost committed-save receipt/reload/exact resolution, revision/source recovery, selected v4 Passed/Complete/Passed execution, exact repeat preparation and Viewer inspection pass. The public mobile-header tab-order defect is fixed and checked at actual Chrome 200% zoom. Private 390px checks remain Not run because the viewport override did not apply. Full task/client/AT/contrast/zoom/motion/SCN/AC/release acceptance remains open.

Guarded normal refresh applied migration 043 while retaining original model/suite/target rows, admitted run snapshots, application counts and protected configuration. See [authorization contract and receipts](72_synthetic_authorization_catalog_contract.md). [DEV-053 tariff/cost specification](73_test_tariff_cost_contract.md) now records the separately qualified local subset. [Read-only 2.0.1 behavior preparation](74_ocpp201_behavior_review_preparation.md) identifies gaps and Not-run fixtures; The owner selected D02 and the five internal D03 actions; native validator/adapter integration and qualification remain pending. Credentials/provider/hosted deployment gates are unchanged.

## DEV-053 local tariff and retained-session cost checkpoint

Original StationTest tariff/association revisions, append-only retirement, exact synthetic cost arithmetic and explicit retrospective retained-session preview/sealing/export are implemented. Seventeen operations advance the catalog to local-v1.26 / 73 operations; migration 044 preserves original application records. The [frozen qualification](planning/evidence/dev053-test-tariffs.json) passes 432 affected tests, plus 1,745 separate native arithmetic and 89 native reference checks. Real-account developer parity and focused actual browser recovery/Viewer/mobile/200% evidence remain separately scoped. The [normal app refresh](planning/evidence/dev053-local-refresh.json) preserved original resources, admitted snapshots and protected configuration.

DEV-053 stays Partial: physical/proxy/roaming/additional protocol sources, live party/imported tariffs, broader price rules, every role/state/client and complete accessibility/performance/release acceptance are open. No billing/payment or physical charging price claim is made. Continue automatically to the already selected OCPP 2.0.1 baseline validator and five-action internal lifecycle; schema feasibility alone is not protocol support.

## DEV-044 independent native validator checkpoint

The selected OCPP 2.0.1 baseline now has tracked original source guards, separate clean build-only dependencies, private deterministic generated code and a typed guarded native validator. The [checkpoint](planning/evidence/dev044-native-validator.json) passes 167 tests plus 1,844 separate native schema checks across 128 originals. It verifies 151 artifacts, actual cold-start refusal, fail-closed recheck/recovery, explicit protocol/baseline/action context, safe first-keyword diagnostics and exact Unicode byte bounds. The actual private marker survives minification/bundling and publication is refused.

This qualifies the independent validator build. The API adapter and five-action execution remain Not run; the normal app stays the DEV-053 OCPP 1.6J subset. General draft-06 compatibility, full protocol/certification, arbitrary transformed-content detection, hostile-filesystem races and full release acceptance are not established. See [validation contract](75_ocpp201_native_validation_contract.md) and the [48-case lifecycle implementation contract](76_ocpp201_internal_lifecycle_contract.md). Both owner selections are recorded; no further decision blocks this local scope.

## DEV-045 isolated native storage and execution checkpoint

The [combined 30-method checkpoint](planning/evidence/dev045-storage-execution.json)
qualifies the actual owned socket → redacted frame capture → PostgreSQL event/
attempt journal → immutable startup/step checkpoints → evidence-backed authored
comparison path. It includes negative Boot/Authorize with zero events, offline
periodic replay, refusal to resume killed workers, source/authority/expiry loss,
cleanup failure replay and the actual retention sweep function. Private event,
attempt, step, comparison and reconstruction material is purged while metadata
and required source counts remain. Unexpired/running sources survive, leftovers
after a tombstone are found, and failed deletion rolls back.

Separate scoped checkpoints record 39 native transport methods, 31 lifecycle
methods/53 scenarios, 14 resource-store methods, 15 admission methods and
16 station-store methods. The [control-component evidence](planning/evidence/dev045-control-resources.json)
records those native PostgreSQL fixtures separately. These
are different pinned fixtures/builds and are not summed into a whole-product
acceptance count. Qualified station storage and prepared console modules remain separate
from HTTP/client/browser qualification.

DEV-045 stays Partial. Shared queue/lease/worker termination, independent current
read/result/export gates, explicit 201 routes and generated developer clients,
mounted console and frozen product/browser/release acceptance remain pending.
The normal application remains DEV-053, local-v1.26 and migration 044; its API,
CLI/site artifacts and all six protected configuration files were verified
unchanged. No OCPP 2.0.1 platform capability, external endpoint, physical support
or later action profile is advertised.


## DEV-045 selected five-action local platform checkpoint

The approved BootNotification, Heartbeat, Authorize, StatusNotification and TransactionEvent subset now runs in the normal **local** platform through independent OCPP 2.0.1 resources, admission, worker, retained proof and console screens. The selected baseline remains Edition 4 plus November 2026 errata and appendices v1.5. Native Perry remains the API/runner runtime. This is internal five-action qualification, with full protocol support, certification and physical/external interoperability still open.

Separate checkpoints include [HTTP22 capability/reconnect](planning/evidence/dev045-http-capability.json), [real-account client parity11](planning/evidence/dev045-developer-parity.json), [audited HTTP26](planning/evidence/dev045-http-audit.json), [focused real-MCP audit1](planning/evidence/dev045-mcp-audit.json) and [actual browser/proxy review](planning/evidence/dev045-proxy-ui-regression.json). Their overlapping methods and differing binaries are not a cumulative total. The current export API records an audit only for committed, entitled, source-verified report preparation, including retry/rollback checks. MCP remains read-only.

The [normal refresh](planning/evidence/dev045-local-refresh.json) activated local-v1.27/94 operations and migrations 001–049, retaining existing records and seven protected configurations. Open [the local app](http://127.0.0.1:8787/login); existing real accounts remain available. Google/GitHub and external SMTP can be configured later. Model access remains disabled without a configured key, and AWS deployment remains deferred.

DEV-045 stays **Partial**. Richer sealed event/attempt/comparison inspection, fresh source/Main/start qualification, remaining lifecycle/high-water/profile/recovery checks, full accessibility/client/SCN/AC/release acceptance and broader backlog work remain. The [selected private bootstrap](local_selected_standards_bootstrap.md) repairs missing-cache preparation while preserving an intact current validator; its focused tests and actual generation checks are scoped separately from a complete fresh installation. Current accounting remains **10 Done, 53 Partial, 41 Not started and 2 Deferred**.

The later [console follow-up](planning/evidence/dev045-console-followup.json) labels retained outage gates explicitly stale, updates twenty mounted-operation dispositions and publishes the exact internal five-action scope. Nineteen controlled UI groups and seventeen asset-HTTP methods pass; the changed labels remain browser Not run. The site was refreshed atomically with API/CLI, database and protected configurations retained.

The [selected-bootstrap evidence](planning/evidence/dev045-selected-bootstrap.json) records seventeen controlled tests and two independent minimal-source eight-step runs, including the declared npm 10.8.2 repeat. Actual exact downloads, locked private generation, intact-cache reuse and corrupt-cache refusal pass without changing the normal private validator. These fixtures do not qualify full fresh-checkout dependencies, native Main compilation or account/database/application startup.

## Current device-action and offline-trace work

The normal application remains local-v1.28, 95 operations and schema 049. DEV-046 remains Partial. The inactive original-action candidate passes its isolated 20-case replay/body-loss matrix; capacity and device-effect matrices, real IAM journal integration, native control recovery and final activation remain separate work. In the latest [native attachment test](planning/evidence/dev046-await-attachment.json), the first SetVariables command timed out, the following three controls were Not run, and both owner-denial cases passed. The observer collected a balanced local cohort; this establishes neither whole-RPC attribution nor a performance improvement.

DEV-088 is now Partial. Its canonical [envelope importer, sanitized-bundle decoder and deterministic fold](specs/trace_import_replay.md) pass 87 controlled Node cases under transport/timer tripwires, with focused strict TypeScript checks. Its separate unmounted viewer passes 22 controlled DOM cases and finite actual mobile/keyboard checks. A durable native test compiles the canonical contract and passes 53 finite Perry cases including technical input/depth/node limits. The bundle omits all bodies and keeps correlation gaps and declared clock limitations explicit. API, persistence, mounting, exhaustive native/browser/assistive-technology acceptance, actual operating-system egress observation and full task acceptance remain open. See the [scoped evidence](planning/evidence/dev088-envelope-foundation.json).

That checkpoint recorded **10 Done, 55 Partial, 39 Not started and 2 Deferred**. These component checks do not make the project release ready. Independent preparation continues in parallel; shared native/database qualifications and integration remain coordinated.

The latest isolated device-journal integration passes nine real-current-IAM checkpoints, including membership/owner revocation and source expiry. Its earlier six-of-nine failure remains historical with the exact failed sub-call unknown. A separate prepared-entry candidate passes twenty actual PostgreSQL correctness conditions with independent cleanup; it has no native performance qualification or canonical promotion. Normal operation count remains 95 while journal HTTP/client/console integration is prepared separately. See the [IAM evidence](planning/evidence/dev046-real-iam-journal.json) and [prepared-entry evidence](planning/evidence/dev046-entry-prepared-correctness.json).

## Local-v1.33 delivery

The [current register](planning/tasks.json) contains **10 Done, 58 Partial,
36 Not started and 2 Deferred**. The preserved installation runs local-v1.28,
95 operations and schema 049. The isolated local-v1.33 build has 133 operations
and schema 054.

[Private history recovery](implementation/DEV-098-recovery.md) passed with
a disposable Keycloak MFA administrator and native Perry. Chrome recovered
interrupted draft and admission receipts and verified deletion with one
job charged. The [replay comparison and public guide search](planning/evidence/dev088-dev106-browser-delivery.json)
passed separate browser checks.

The [current device startup](planning/evidence/dev046-native-current-boot.json)
timed out before Ready. One allocation and four frame records were present.
GetVariables, Finish and journal retrieval remain unverified on this build.

## Local-v1.34 station and report workflow

The [current browser check](planning/evidence/dev017-dev018-dev023-station-report.json)
started at **Create virtual station** in a disposable MFA workspace.
After a failed model read, **Retry saved revisions** recovered the station
draft. A lost creation response required **Retry original configuration**.
The server received the same body and key twice and retained one station.

From station details, **Start test run** opened the original configuration.
**Refresh results** showed the completed internal run with 20 frames, a
passing gate and completed cleanup. Chrome downloaded JSON and JUnit
sequentially. Both reports matched the original run. The 200% zoom check
covered the configuration, detail, run and report layouts.

The [session guide and fleet retry update](planning/evidence/dev091-dev106-fleet-guides.json)
added a searchable guide and a review of failed deployment identities.
The fleet retry tests exercised controlled transaction ports.

# OCPP 2.0.1 console authoring and results contract

**Description:** DEV-045's console delivery and remaining acceptance contract for selecting exact version-qualified resources, admitting a local run and investigating TransactionEvent evidence. It maps the existing screens to the separate OCPP 2.0.1 profile without translating existing 1.6 resources or inventing results from internal runtime state.

**Status: Partial — separate console integrated; focused public/private browser phases observed; remaining UI acceptance is open.** The local five-action subset has independent native/API/client checkpoints. Browser observations apply only to their pinned builds, not automatically to the latest normal build. The [public](planning/evidence/dev045-public-ui.json), [private pre-fix](planning/evidence/dev045-private-ui.json) and [proxy regression](planning/evidence/dev045-proxy-ui-regression.json) reports record actual actions and limitations. They do not establish full accessibility, all UI acceptance, physical capability or certification.

The [current normal refresh receipt](planning/evidence/dev045-local-refresh.json) records migration 049, preserved legacy counts, unchanged protected configurations, zero active runs and zero unreleased online reservations. Its API/CLI/site hashes match the current local artifacts at this review. This is a read-only comparison of a recorded refresh receipt and files, not a new runtime or browser test. That activation used the export wording described below; the subsequent console follow-up is recorded separately.

Read alongside the [lifecycle contract](76_ocpp201_internal_lifecycle_contract.md), [admission/evidence contract](77_ocpp201_admission_and_evidence_contract.md), [UI baseline](93_ui_ux_guidelines.md) and [operational accessibility contract](54_operational_accessibility_contract.md). Runtime types in `packages/contracts/ocpp201_runtime.ts` describe internal ports and ephemeral observations, not an authorized public result DTO. The resource/capability/counts/frame/report contracts now supply the implemented screens. Root owns API/schema/migration/catalog changes; the richer event-core/attempt and assertion-value projections below remain future dependencies.

The later final journal build has [18 actual browser observation groups](planning/evidence/dev045-journal-ui.json): normal/reconnect/unended/negative/failed originals, access404, source503, source410 with removal of parent frames/report action, explicit recovery, natural keyboard/focus retention across actual background expiry, Viewer,390px/light/dark/reduced-motion and actual200% zoom. The latest report-request wording and actual save were observed. Its [paired normal activation](planning/evidence/dev045-journal-activation.json) is separate from the historical browser phases below. Full screen-reader/contrast/role/state/release acceptance remains open.

## Evidence phases and the first normal activation

| Phase | Exact site/API basis | Scope actually observed |
| --- | --- | --- |
| Public browser | Site `79d1efc2260c35ece449f4b5ce57c403f3c68d36db65f91784e794f0b9b30fab`; asset-only preview with private API disabled | Homepage keyboard/menu, docs navigation, 94-operation reference search and If-Match disclosure; actual Chrome 200%; genuine 390 × 672 responsive viewport; reduced-motion static fallback and restoration. |
| Private browser before proxy fix | Site `f69381b55517fdb250cbfdcaa875c8cf8cb99abf9c514d59ae9c5c01a7b9b9d7`; API `900ca7be55b76a860c74ac7863db9f22bacef55908f35294598a2137bd394fde` | Disposable Operator original model/suite/station creation, real completed run/current gate/checks/frames/download; Viewer read restrictions; controlled API outage; dark/light, actual 200% and genuine 390 × 672. Rebind exposed a real preview-proxy If-Match omission. |
| Private focused proxy regression | Same `f693…` site and `900ca7…` API; corrected proxy `7d44dfdc94a552223b6493e31deae5e2c7eb3ddd0a38ba512e143af155755908` | Fresh Incognito disposable fixture: deliberate station rebind revision 1 → 2, completed run, archive revision 2 → 3 and omission from active inventory; revoked export removes protected observations, explicit restored-access recovery; expired source blocks current gate while preserving recorded outcome; natural keyboard frame/provenance/JSON regions. |
| Later audit/backend and current refresh | Normal API `e536f3634d46c2f99cbcbcde44bfca8ffb75263701bbf6184aaa4e9db5b0d237`; CLI `83416e5a3f78c360ddad61a16bcf7906b044eaad634de9d879002cc5c60294e4`; site `a864fd32746d31ee4ee561167999f228c1f003f1e7b9eaa396abc9eb5c13be29` | Separate native HTTP/PostgreSQL audit checkpoint: 26/26 methods, 53.905 seconds; exact successful audit rows, denial/expiry/source-loss non-commits, serialization retry and final-denial rollback. Normal-refresh receipt/file hashes verified read-only. The latest browser copy and normal refreshed UI have **not** been re-observed in a browser. |

The audit checkpoint is recorded in `.local/dev045-http/qualified-audit26/report.json` and `audit-boundary-summary.json`. Its 26 methods are a later rerun/extension, not 26 additional browser cases or an additive total with earlier checkpoints. The [real-account developer parity](planning/evidence/dev045-developer-parity.json) checkpoint is separate from development-human browser fixtures and originally used the `900ca7…` API; do not transfer it to a changed binary without its own evidence.

Earlier browser UI text claimed an export was audited, but source review subsequently found no audit insert on that build. Those browser reports prove the visible text and a real download, not audit persistence. The later backend now records a request-scoped export audit transactionally and the later UI says **“Report download requested. The service recorded this export.”** It also says to check the browser for download completion. A browser may block or defer the file after the service response, so UI confirmation must not claim a file was saved. The wording in historical `a864…` was source/build checked only; the final journal browser report linked above observes the current requested/service-recorded/check-browser wording and actual download.

The observed outage message explicitly labelled the prior result stale and retained its inventory, but the retained panel still called its old Passed gate “Current evidence gate.” That observed build had a presentation issue; the later source correction is recorded below and still needs a rendered browser retest. Native screenshot evidence was emitted inline only; local screenshot export was unavailable through the documented native API. No local screenshot files or numerical contrast measurements are claimed.

## Scope and capability source

The already selected protocol is `OCPP 2.0.1`, baseline `ocpp201-ed4-errata-2026-11-app15`, profile `local-ocpp201-internal@1`. The approved ordinary actions are BootNotification, Heartbeat, Authorize, StatusNotification and TransactionEvent. The profile uses one owned virtual station/internal CSMS, EVSE 1/connector 1. Other schema-known actions, optional profiles, external targets, physical equipment and hosted access do not become selectable.

The UI needs a server-issued version-qualified capability observation with evaluation time, source availability, exact baseline/profile, compatible resource kinds, supported authoring format and executable action subset. A scalar version label or the presence of an installed validator is insufficient. Existing unrelated `supportsSessionHistory` or `supportsTestTariffs` flags do not grant those features to every protocol.

Before the integrated subset is qualified, do not add an enabled 2.0.1 execution option, template/run action or public support claim. If an existing qualified read surface exposes prepared metadata, label it “Prepared · execution unavailable” with its reason. Do not turn unavailable discovery into an empty/zero inventory or fall back to 1.6. After qualification, offer only the exact available triple; the baseline/profile are read-only consequences of the selected compatible definition, not editable free-text values. Missing, stale, unrecognized or mismatched context blocks submission.

Historical 1.6 rows keep their original labels, schemas and seals. Historical unknown context displays “Version context unavailable”; deriving it from an action name or response shape is prohibited. Public previews remain separately labelled synthetic examples. Neither the homepage animation nor a sample run becomes new 2.0.1 evidence.

## Implemented console boundary and current limits

`apps/console/ocpp201_workspace.ts` exports a pure workspace screen and an explicit
mount/dispose binding for separate station and run sections. Existing
`ocpp201_models.ts` / `ocpp201_suites.ts` supply separate immutable authoring.
Root owns shell/routes/assets, API capability generation and actual activation.
The new module does not call legacy station, session, cost, case or trace APIs.

Actual mounts require the server's `local-ocpp201-capability@1` observation from
the scoped environment response: exact protocol/baseline/profile and workspace /
environment; original model/suite formats; five approved action names; available
source and internal subset qualification; evaluation time with a 30-second
validity; runner availability; exact current allowed 201 operations and independent
201 export entitlement. A stale/unavailable/mismatched observation never becomes
an empty inventory or a legacy fallback. Each write refreshes that observation
even within its validity period, checks its exact operation and retains the
server's final authorization. Disposal aborts the in-flight request and prevents
a post-refresh mutation from starting after the old screen disappears. Existing
authoring context types retain optional capability only for dormant controlled
fixtures; real mounts always supply and verify the capability.

Station list/detail use the compact connection source/state/time/qualification
DTO. Creation, deliberate rebind and archive retain exact scoped body, key and
quoted If-Match when required. Conflicts never adopt a newer station revision
without an explicit review action. Pending recovery accepts only closed original
request shapes and scoped 201 paths; it cannot restore credentials, another
origin or a legacy endpoint. Storage failure blocks dispatch. Transport errors,
ambiguous responses and malformed success retain the original identity through
reload; only recognized typed rollback rejection releases a new draft.

Run list rows explicitly remain NotEvaluated metadata. Detail leads with current
versus recorded gate, outcome, cleanup, source/capture labels, nullable delivery
and coverage counts, and stable check statuses/reasons. The current 21-operation
API does **not** expose full safe event-core/attempt journal DTOs or assertion
expected/observed/source-reference panels, so these remain pending. The first UI
shows original frame tables and optional redacted JSON/provenance, and the
independently entitled audited JSON report. It does not rebuild journal semantics
from frame arrival order or interpret missing counts as zero.

The actual admission body is `{stationId, suiteRevisionId, seed}`. The service
seals current station bindings at admission; it has no station-revision review
precondition. The UI states that limitation and does not promise a stale-review
409 or an exact revision lock from preflight GET. Revision-bound human admission
review would require a separate server-contract change and qualification.
Cancellation response confirmation remains distinct from completed cleanup.

The suite's “Check draft locally” action uses only the shared typed control
parser. It makes no API call and produces no server validation or execution
claim. There is no collection `/validate` endpoint in these 21 operations. The
editor deliberately limits serialized saves/checks to 16 KiB and retained draft
text to 32 KiB, which is narrower than the API's 64 KiB request-body limit; its
copy names those separate limits. Source and lifecycle admission still belong to
the service. Expanded editor size and full journal panels are future work.

Viewer screens omit author/admit controls and cannot resolve a write. Source or
grant denial removes protected lists/details/choice labels while retaining safe
original draft/request context. Failed refreshes label prior observations/counts
stale and offer an exact retry; no first-row choice is substituted for an
unresolved saved reference. The focused Node checks pass 18 test groups / 41 controlled scenarios, including
exact If-Match recovery, missing receipt-ID uncertainty, storage/scope denial,
null counts, missing epoch refusal and disposal during a capability wait. These
are pure rendering/request tests and controlled DOM fixtures, not a browser.
This source is not an accessibility or release claim;
focused browser observations now exist only for the phases above. The remaining real-identity/browser, width/theme/state matrix, screen-reader, rendered contrast and exact uncertain-write checks still require separate qualification.

## Delivered surfaces and deferred projections

Private routes retain `/w/:workspace/e/:environment`; API requests retain the matching scoped base. Existing 1.6 screens remain their own branch. The implementation uses a separate 201 workspace, not an in-place version relabel of the old station/suite/run editors.

| Surface | Current implementation | Remaining boundary |
| --- | --- | --- |
| Shell and entry | Root `apps/console/client.ts`, `scripts/pages.py` and build integration mount the independent `/ocpp201` section only from exact scoped server capability. `/ocpp201/models` and `/ocpp201/suites` are separate links. | Latest normal refresh and corrected export text need browser observation; no physical/external capability follows. |
| Immutable models | `apps/console/ocpp201_models.ts`: original model form, exact immutable revisions, review/revise controls, scoped draft/receipt retention and Viewer inspection. | Browser covered create/review, not revised-family save, stale parent or uncertain receipt reload. |
| Immutable suites | `apps/console/ocpp201_suites.ts`: original bounded JSON editor, local typed check, save/review/revise and exact format/profile. | Browser covered default local check/save, not hostile import, revise or delayed-response races. No server collection validate endpoint exists. |
| Station list/detail | `apps/console/ocpp201_workspace.ts`: explicit exact model/target choices, compact connection observations, create/rebind/archive and retained If-Match. | Successful rebind/archive observed after proxy correction; stale-revision conflict and exact uncertain reload/replay remain browser Not run. |
| Runs/results | Same independent module: admission, recorded NotEvaluated list, current gate/check/count detail, original frames and report action. | Actual completed and expired cases observed; richer safe journals and assertion expected/observed/source-reference DTOs are not exposed. |
| Frame/provenance inspection | Named original redacted frame table/JSON regions with exact source labels and optional provenance. | Keyboard region/disclosure traversal observed; complete query/paging/expiry/return-focus matrix remains open. No reconstruction of an event journal from arrival order. |
| Legacy session/cost | 201 result copy explicitly says session history and retrospective cost are unavailable. Existing legacy projection stays separate. | UI visible boundary observed; broader 1.6 history/cost regression is backend/client evidence, not closed by these browser actions. |
| Generated docs and clients | Root-owned 94-operation catalog, schemas, developer clients and report serialization; public reference search/header contract observed. | Client parity, current backend audit proof and browser rendering remain distinct checkpoints. |

## Resource authoring and revision handoff

Models and suites show a short title, description, immutable revision ID and exact version context before expandable source details. Declared power/topology remain simulator metadata; physical capability stays Unverified. Each 2.0.1 resource starts from its own original definition and exact selected profile. Revising a 1.6 family cannot change its protocol in place. A protocol change creates a separate family with an explicit new draft; it does not silently copy incompatible fields.

A station prefill must fetch the exact requested model revision in the same workspace/environment. A missing, retired, unauthorized or incompatible revision leaves the selection unresolved and create disabled. It never selects the first available model/target. A model query refresh clears a now-unverified selection; the user's intended revision remains visible as unresolved text. Station mutable metadata updates use their current revision precondition; immutable resource revisions retain the exact parent and fingerprint. Existing stations/runs keep their references when a newer model/suite revision is saved.

The initial 2.0.1 suite editor is a bounded JSON editor containing title/description, exact format/version context, fixture and ordered original actions/assertions. A structured editor leading with these sections remains future work. Its action vocabulary must come from the approved authoring contract, not the full 128-schema inventory. Explain which operation causes a new logical event and which merely retries or reconnects. Show fixed transaction start/stop settings, whole-Wh generator limits, logical clock seed and bounded identity/boot schedules as authored or read-only fields according to the actual schema. Do not expose cache reset/offline starts or other excluded behavior from the 1.6 editor.

Import validates the discriminator before adopting a draft. Reject a 1.6 graph on the 2.0.1 path with an actionable error; do not rename StartTransaction/MeterValues/StopTransaction into TransactionEvent. Preview/validation is non-persisting and never starts a socket. A successful validation is labelled as validation, not execution or publication. Saving creates a confirmed immutable revision and fixture seal; “latest” is not a substitute for the exact returned revision.

Keep a draft scoped to principal/workspace/environment/resource kind/protocol/format. Late review/validation responses cannot replace a newer draft, selection or query. Role loss or scope change stops writing and removes protected observations; a stored draft never grants authority.

## Admission, conflict and uncertain writes

Admission presents one compact review block: station and current revision; exact model, target, suite and fixture revisions/fingerprints; protocol/baseline/profile; seed and chosen input case; fixed timing/journal limits; virtual source; and the declared local action subset. Original fixture identity aliases are permitted labels; raw generated tokens are not form inputs. Current compatibility/authority is checked by the server before admission and again at dispatch; the UI does not calculate its own authorization verdict.

Only a compatible qualified triple enables Run. Mixed resources, stale station revision, unavailable selected source, archived configuration, unsupported authoring format or denied authority block it with field-specific recovery. A 409 preserves the user's draft and expected revision; “Load current revision” is an explicit review action. Do not auto-rebase, select a different target or retry against a newer parent.

For every new immutable save and run admission, retain the original method/resource, exact serialized body and idempotency key before dispatch, scoped to the principal and environment. On transport status 0 or an unresolved 5xx, lock editing/replacement and display “Outcome unconfirmed · resolve original request.” Reload restores that same request identity. Resolution replays only the exact original request; it cannot apply a changed body or mint a new key. Replayed historical receipts do not establish current resource availability: refresh the actual scoped resource after resolving them.

Only recognized typed validation/revision-conflict rejections with proven rollback can return to editing with explicit field errors; untyped 4xx, 408/429, idempotency conflict, unknown state conflict and malformed success remain uncertain. A generic 4xx is not proof of no commit; a new deliberate mutation gets a new request identity only after the old outcome is known. If draft/receipt retention fails before dispatch, block the mutation and explain recovery. If storage fails after an uncertain dispatch, retain its identity in memory and do not offer a competing write. MFA expiry/sign-in return must preserve safe local pending context without serializing credentials. Current authority can still refuse resolution; it is not bypassed by possession of a key.

Queued/admitted means the durable run exists, not that boot, registration or charging succeeded. A response-uncertain admission must not duplicate the run when the page reloads. Cancel requests also retain their own receipt semantics; “Cancellation requested” is distinct from terminal execution and verified cleanup.

## Run detail and transaction-event evidence

Lead with the original run title and a compact protocol/baseline/profile/source strip. Place execution, current evidence gate, original recorded gate, cleanup and capture completeness in separate labelled values. Do not hide a blocked gate behind a green schema badge. Then show current required-check statuses and reasons from the actual DTO. Expected/observed values and exact assertion-source links require the future safe projection; do not invent them in the initial UI. Original sealed definition/fixture/validator manifest/build hashes belong in collapsed reproducibility inspectors, after the operational answer.

For 2.0.1 use three connected, independently sourced views:

| View | Required meaning |
| --- | --- |
| Lifecycle summary | Registration eligibility, connector occupancy, authorization permission, local transaction state and logical energy register are separate observations. Include evaluated/source times and explicit Unknown, rather than a generic “Connected/Charging” boolean. |
| Logical event journal | Safe transaction alias, immutable core ID, Started/Updated/Ended, seqNo, original event time/trigger, conditional identity/topology state and source meter samples. Missing sequence or conflicting same-sequence content is a semantic/completeness finding, not a new accepted event. |
| Delivery attempts | Each core's attempt alias/ordinal, connection epoch, offline flag, prepared/written/acknowledged/RPC-rejected/timed-out/unconfirmed outcome, response permission and original capture links. Retries retain the core and seqNo; they are not additional generated events or additional energy. |

The internal contract's `Ocpp201EventCore` and `Ocpp201EventAttempt` are useful source semantics, but their appearance here requires a scoped safe server projection. The UI must not publish raw `frame`, message/token/transaction identifiers from `Ocpp201WireObservation`, invoke private reconstruction material or reconstruct missing state from neighboring events. Safe aliases/correlation references are server-owned and run-scoped; retaining a selected alias does not reveal its raw identity.

Schema validation, RPC result, business permission and semantic evidence are independent. An ordinary rejected authorization/Started decision can arrive as CALLRESULT and can be the expected outcome of a negative test. It is not automatically a transport failure or an overall passing run. A schema-valid, acknowledged TransactionEvent can still have a blocking semantic gap, impossible transition or decreasing register. RPC-rejected/timed-out/unconfirmed delivery cannot become acknowledged because a later event exists. Render the server's policy-qualified assertion/gate rather than inferring one from the final row.

A local Ended state, Ended written, and Ended acknowledged remain distinct. Worker loss preserves interrupted/uncertain evidence and does not imply transaction resumption. Closing the socket or disposing the worker is cleanup, not an acknowledged transaction end. Cleanup Complete cannot repair an incomplete event history, missing reply or required failed assertion. Late/duplicate/cross-epoch replies retain their original classification and cannot satisfy another attempt.

Wall capture time, monotonic elapsed/deadline observations and logical event time are explicitly labelled. Do not subtract mixed domains to display latency/duration, sort event cores by response-arrival time, derive power from energy or turn missing samples into zero. Display only server-qualified exact measurement values and original units/context. The initial whole-Wh generator is a bounded test profile, not a normative schema restriction or physical meter claim.

## Traces, inspection and 1.6-only projections

Trace results show protocol/context alongside action, explicit role/direction, epoch, original capture ordinal and exact validation reference. Schema verdicts apply to volatile original wire data before redaction; displayed redacted JSON is not revalidated as the original. Payload-schema validation, RPC-error-envelope validation and unsupported/ignored frames have distinct labels. Safe static diagnostics and schema-owned paths may be shown; raw opaque errors, private files and generated normative bodies are excluded.

Protocol/baseline filtering requires an API/schema/cursor change first. Until available, do not send invented parameters or perform a partial client-side version search while displaying the server's unfiltered total. Preserve exact snapshot membership, page/query context, retention gaps and original run/frame anchors. New commits show an explicit “Show new evidence” action while the user inspects/selects existing rows; no focus-stealing stream updates.

For a selected 2.0.1 run/station, show “Session history and retrospective test cost are unavailable for this protocol. Inspect TransactionEvent evidence.” Keep null/Unknown values distinct from zero and “no matching retained 1.6 attempts.” The current session ID construction and acknowledged 1.6 endpoint/cost basis cannot be reused for 2.0.1. Hide the inapplicable tariff association/preview/seal controls and do not call legacy cost endpoints for the new protocol. Retain valid historical 1.6 views and explicit entitled exports. An environment-wide list must label its implemented 1.6 denominator rather than imply coverage of every version.

## Shared interaction, roles and accessibility

Reuse `codex-neutral@1`: neutral primary actions, selected rows, light/dark surfaces, system typography, compact 20px panel headings, 24px desktop/16px mobile padding and existing form/table components. Green means an actual semantic success only, with text; amber/red include text. Do not add a protocol-specific palette or duplicate shell. Long IDs/hashes wrap within cards; wide JSON/tables scroll in named keyboard-focusable regions. Optional original JSON inspectors begin collapsed.

| State | Required behavior |
| --- | --- |
| Loading/refresh | Stable headings/controls; mark prior observation stale and announce loading. Disable dependent submission until exact choices resolve. |
| Empty | Explain the successful scoped query and next permitted action. No records differs from unknown/unavailable source or unsupported projection. |
| Invalid/conflict | Preserve draft, target errors with linked summary and inline labels; show current versus expected revision without auto-replacement. |
| Unavailable/stale | Retain permitted old rows with their query/evaluation time and explicit stale label; exact Retry replaces them only on success. Do not display stale gates as current. |
| Denied/revoked/expired | Remove protected observations where required; retain safe request context, explain sign-in/access/retention recovery and disable writes/exports. |
| Pending/uncertain | Announce actual stage; lock competing mutation, retain exact original receipt identity, offer only its authorized resolution. |
| Confirmed success | Name the saved revision or admitted run. Move focus to the success status/heading after deliberate actions; do not claim protocol completion from creation. |

Viewer inspects permitted definitions, run checks and evidence without author/run/cancel/seal controls. Writers receive only server-authorized operations; export requires current explicit entitlement, independently of read. Administrator status does not permit an external target, unselected action or inaccessible environment. Service identities, human access/MFA and current role changes follow existing authority rules; UI visibility never substitutes for enforcement.

Natural Tab/Shift+Tab order follows visible controls and expanded content. Selection changes announce relevant compatibility errors without losing focus; node moves restore focus to the moved node; frame links focus the target capture and preserve return context. Use polite status updates for deliberate progress and alert/error summaries for blocking failures, avoiding an announcement for every frame. Narrow layouts use the existing section selector and one-column review/editor; no fixed sidebar or offscreen action dependency.

Qualify 320/390/768/1440 CSS-pixel layouts separately from actual browser 200% zoom. Verify actual applied width/zoom; a failed viewport override is Not run. Check both themes, keyboard scroll regions, visible focus/control/text contrast, screen-reader names/announcements, reduced-motion entry and preference changes. No essential state or sequence depends on animation; do not autoplay a private live workflow. Browser/token arithmetic/source tests are separate evidence, not full WCAG conformance.

## Remaining root-owned DTO dependencies

The capability/resource/admission/current-result/frame/report contracts are implemented. The following semantic groups describe richer or remaining work; they are not newly committed field names or endpoints:

1. A version-qualified capability/source observation and closed resource definition discriminators, including exact authoring format, resource IDs/revisions/fingerprints, compatibility reasons, topology and mutable station revision preconditions.
2. A discriminated admitted run snapshot carrying the sealed model/target/suite/fixture, owner receipt, validator build/manifest/schema policy, fixed profile settings and logical seed. Current authorization/verification results must be separated from original snapshot facts; private authority/reconstruction material is excluded.
3. A safe reference/lifecycle/event-core/attempt projection with independent registration, permission, semantic findings, delivery/correlation, completeness/truncation/retention/source observations, clock meanings and links. Root must define per-run bounds/paging and whole-result versus loaded-page counts.
4. Additive protocol-qualified frame/trace/report/client schemas and opaque cursor rules. Existing schema validation reference kinds and old rows must retain their meaning. Safe unknown-type/malformed-frame observations need explicit presentation data without pretending an absent action schema passed.
5. Explicit unsupported session/cost availability and denominators for new-version selections; current 1.6-only DTOs remain unchanged. Current source failures and revoked export authority need typed errors, not a forged empty success.
6. Exact mutation/precondition/idempotency conflict and outcome-resolution behavior for new resource formats. Any new typed rejection branch must explicitly guarantee rollback before the UI may unlock its retained request. Generic 4xx status alone remains insufficient; browser lifetime/reload cases remain open.

Backend engine completion alone does not settle these DTOs. Freeze the shared projection/schema and generated-client contract centrally before disjoint UI implementation. No user decision is inferred as pending from these routine integration dependencies; ask the owner only if scope changes beyond the recorded local profile.

## Implementation and acceptance order

1. Freeze root-owned discriminated resource/admission/evidence contracts and current qualification/capability gating. Add source/DTO tests preventing mixed-version admission and legacy relabelling.
2. Implement shared version-context display and exact model/target/station handoff, then the separate suite editor/import and scoped draft/uncertain-request retention. Keep new execution controls unavailable until the qualification gate is satisfied.
3. Implement run admission and result/event/attempt panels against safe fixture DTOs, then integrate real isolated native/API evidence. Add station/trace/report parity and explicit session/cost unavailability.
4. Freeze the complete build before qualification. Record native/API/schema/client checks and actual rendered checks separately; do not edit source during an observed browser run. Only the qualified exact subset enters active discovery/public claims.

The table records **focused browser coverage**, not whole-case acceptance. “Partial” means the named observations exist on their pinned historical build while other required subcases remain open. Controlled Node, native HTTP and real-account client cases do not close a browser subcase. Existing DEV-053 browser results do not automatically qualify 201.

| Case | Browser evidence and remaining acceptance |
| --- | --- |
| UI201-01 Capability source — Partial | Qualified exact labels and natural capability expiry disabling writes were observed. Absent/unknown/malformed/foreign capability and source changes during a wait remain browser Not run. |
| UI201-02 Resource identity — Partial | Exact explicit model/target/suite selections and original revisions observed. Missing prefill, mixed/foreign revisions and delayed choice replacement remain browser Not run. |
| UI201-03 Separate authoring — Partial | Original model create and default suite local typed check/save observed; check text explicitly denied server validation or execution. Legacy graph/unknown format rejection and delayed review protection remain browser Not run. |
| UI201-04 Immutable/current authority — Partial | Immutable first saves, Viewer read restrictions, corrected station If-Match rebind and archive observed. Revised model/suite family save, stale-parent/station conflict and authority change during a write remain browser Not run. |
| UI201-05 Uncertain receipts — Not run in browser | Actual commit followed by owned receipt loss, reload and exact same-body/key resolution for save/admission/rebind/archive are still required. Controlled recovery/storage tests are separate evidence. |
| UI201-06 Original/current results — Partial | Queued/Unknown then Passed/current verified result, checks/cleanup and later Expired/Blocked with original recorded Passed retained observed. Current `a864…` browser/report parity and all source-loss cases remain open. |
| UI201-07 Event versus attempts — Not exposed / Not run | Initial UI exposes qualified counts and original frames, not full core/attempt journal DTOs. No rendered seqNo/retry/attempt history qualification is claimed. |
| UI201-08 Negative/semantic boundaries — Not run in browser | Expected negative Boot/Auth, RPC/schema/semantic/missing-ack/late-reply results need their own rendered cases. Native/API proof is separate. |
| UI201-09 Interruption/cleanup — Partial | Normal completed cleanup and Unknown/Expired derived counts observed. Interrupted worker, rejected cleanup and local Ended versus written/acknowledged Ended still need rendered evidence. |
| UI201-10 Trace/provenance — Partial | Original frame inventory, TransactionEvent rows, named frame/provenance/JSON natural keyboard traversal observed. Complete exact query membership, paging, source-gap, expiry and return-focus matrix remains open. |
| UI201-11 Legacy session/cost — Partial | New-version explicit session/cost unavailability observed and source avoids legacy calls. Complete historical 1.6 UI cost/history regression and denominators remain separate work. |
| UI201-12 Sources/roles/exports — Partial | Empty inventories, controlled API outage retaining explicit stale inventory, Viewer controls, real download, revoked grant removal and explicit restored-access recovery observed; expired source hides evidence/export actions. Direct expired payload HTTP410 was not exercised in browser. Old retained Passed panel still uses a current label beneath stale notice. Latest export wording is browser Not run; audit persistence has separate native/PG proof. |
| UI201-13 Interaction/accessibility — Partial | Genuine 390 × 672 and actual Chrome200%, both private themes, selected natural keyboard regions/menu and public reduced-motion static fallback observed. 320/768/1440 width matrix, every authoring/pending/error state, private preference change, numerical rendered contrast and a screen-reader application remain Not run. No full WCAG claim. |

Next UI acceptance order: (1) observe the current normal `a864…` export copy and fresh result on an owned qualified fixture; (2) exact commit/receipt-loss/reload resolution plus revised-family and stale-revision conflicts; (3) negative/interrupted/source-race rendered cases; (4) browser-verify the corrected stale panel labels; (5) complete the explicit viewport/theme/keyboard/screen-reader/contrast/reduced-motion state matrix. Full journal panels require the missing safe DTO contract before implementation.

Qualification records must pin actual source, API/site binaries, fixture DTO revisions, role and environment, actions observed, applied widths/zoom and cleanup. Failed/unsupported browser controls remain Not run. No complete release, certification, physical or full accessibility claim follows from this preparation.


## Subsequent stale-observation and public-copy follow-up

The [console follow-up](planning/evidence/dev045-console-followup.json) corrects the outage presentation issue: retained gate/check/evaluation labels now say **previously observed / stale** before a refresh wait, on source failure and after capability expiry. A capability-only refresh cannot freshen the retained run. Only an accepted fresh result restores current labels; access denial removes protected observations and payload expiry clears the result. Original recorded outcomes remain unchanged.

All **19 controlled UI groups** pass, covering the original 41 scenarios plus one added transition scenario spanning wait, outage, capability-only refresh, successful re-evaluation, capability expiry, denial/recovery and payload expiry. These are controlled DOM/Node observations, not browser interaction. The candidate also passes strict TypeScript, seventeen actual asset-HTTP methods, four proxy methods and client/reference discovery checks. Its 145-asset publication guard passes.

The follow-up site `d0d819e540a66b85f02db57cc4769e17fb83f28fdf935159eead70f26367d55c` was promoted atomically with the prior site retained, unchanged API/CLI and all seven protected configurations unchanged. Exact public five-action scope, API next steps, local setup and changelog copy were refreshed. Live local coverage and API readiness responded successfully. **At that historical follow-up, rendered review of those labels/copy was Not run**. The later final journal browser report linked at the top records its own observed build; historical observations above retain their original scope.

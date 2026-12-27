# OCPP 2.0.1 console availability and isolation

**Description:** The current scoped observation that enables the separate local
console, its resource and evidence boundaries, and the isolated build used to
verify it without replacing the normal application.

**Status: Partial. The approved five-action internal subset is active in the local
real-account platform.** Current capability/bootstrap, real developer clients and
mounted console behavior have separately scoped HTTP, identity and browser
evidence. The [local refresh receipt](planning/evidence/dev045-local-refresh.json)
records preserved data/configuration and migration 049. Full task and release
acceptance remain open.

## Current scoped availability

The existing environment detail may return an optional `ocpp201` observation in
`local-ocpp201-capability@1`. Old clients and old grants retain their original
operation ceilings; discovery cannot add a grant. The observation contains the
exact approved protocol/baseline/profile, workspace/environment IDs, evaluation
time, 30-second refresh interval, source availability/reason, five selected action
names, compatible original model/suite formats, runner state, current permitted
operation IDs and a separate entitled 201 JSON-export flag.

`InternalFiveActionSubset` describes the selected local subset. It does not mean
full protocol coverage, certification, external targets or physical equipment.
Missing, mismatched, stale or unavailable observations block the new console.
Legacy boolean flags and the legacy `canExport` field cannot enable it.

The server checks membership, current human or credential authority, frozen
credential operation/capability ceilings, export entitlement, selected private
validator, original internal target and installed migrations. Source checks and
external identity waits are followed by current access/expiry checks. All new
operational calls independently enforce their exact current operation again.

## Independent private screens

The new private sections are `/ocpp201`, `/ocpp201/models` and
`/ocpp201/suites` beneath the existing workspace/environment UI prefix. They use
the shared `codex-neutral@1` tokens and shell. They do not load or map legacy
station inventory before resolving their own capability.

Models and suites use their original immutable 201 formats. The editor retains
its explicitly narrower 16 KiB limit. Its draft-check action performs local
typed validation and says so; no nonexistent suite-validation API is called.
Saving and revising remain separately authorized server actions.

Station operations retain exact resource, method, body, idempotency key and
quoted `If-Match` on uncertain responses. Identity is immutable. Current
revision conflicts require explicit review; they never cause automatic mutation
retries or an invented successful result.

Run admission uses current station bindings at the atomic server admission.
The UI must not promise a revision-bound review precondition that the three-field
admission API does not accept. Lists show recorded metadata with
`NotEvaluated`; details show independently evaluated retained proof. Recorded
outcome, current gate, cleanup, source, capture, delivery and required comparison
coverage stay separate. Unknown/null values do not become zero.

The currently available detail and frame DTOs support summaries, check statuses,
original redacted frames and entitled JSON reports. They do not expose the full
safe event-core/attempt journal or every expected/observed comparison reference.
Those richer views remain pending their own projection contract. Closing a
socket never manufactures an Ended event. 201 screens do not call legacy session,
cost, tariff, trace or investigation projections as substitutes.

## Verification and activation

Each binding disposes pending observations when its screen/scope changes.
Loading, empty, unavailable, retry, conflict, expired evidence and Viewer states
are explicit. Fresh capability and exact operation checks precede actions;
current server checks remain authoritative.

Build the candidate site under an owned `.local/` qualification directory and
serve it with a disposable API/database. Preserve the normal site, binary,
database and protected provider configuration. Verify desktop/mobile, both
themes, keyboard focus, actual 200-percent zoom and reduced-motion behavior on
that frozen candidate. Native API, real-account client parity, rendered behavior
and complete release acceptance remain separate results.

## Observed scoped HTTP capability checkpoint

The [DEV-045 HTTP capability report](planning/evidence/dev045-http-capability.json) records **22/22 methods passed in 49.393 seconds**, **587 observed HTTP requests** and **560 explicitly asserted requests**. Its final binary and 15 scoped source hashes are preserved with the private read-only `checkpoint22` snapshot. This later batch reruns the earlier HTTP cases; its count is not cumulative with the earlier 18 methods or the pure capability/UI fixtures.

Actual environment detail exposed the selected baseline/profile, exact workspace/environment, five actions, 30-second observation interval, available source, runner state, authorized operation IDs and separate export entitlement. Development human Viewer observations omitted operational writes and the unentitled report operation. An environment created through the actual API received its independent internal 201 target and available scoped capability; the old target route returned 404 for that target. These checks establish native HTTP capability/bootstrap behavior, not browser rendering or real OAuth/service-credential ceilings.

The same HTTP batch exercised an actual legacy session/cost chain, a 201 transaction retaining one Boot and one logical transaction across two epochs before a final 1,500 Wh register and passing current proof, and a disconnected unended transaction remaining blocked without an invented Ended event. Fourteen observed PostgreSQL serialization conflicts were recovered by bounded full-read retries; no dependency-failure HTTP response leaked, and the intended missing-source report refusal remained a 503.

An earlier disposable setup failed for lack of filesystem space before any test or HTTP request. Its separate `final22-startup` outcome marks its copied migration inventory as unqualified and preserves cleanup evidence. It contributes no passing tests. The later passing fixture applied migrations 001–049, excluded normal API/database/preview services, then stopped and removed only its owned data. Normal DEV-053/local-v1.26/migration 044 remained unchanged. Real credential/consent and genuine developer-client parity, desktop/mobile themes, keyboard/focus, actual zoom, reduced motion, rendered console states and complete release acceptance remain separate pending observations.


## Later mounted console and local activation

The [public browser review](planning/evidence/dev045-public-ui.json), [private console review](planning/evidence/dev045-private-ui.json) and [proxy regression](planning/evidence/dev045-proxy-ui-regression.json) are separate frozen phases. Actual Chrome observations include 390-pixel layouts, light/dark themes, keyboard focus, actual 200-percent zoom, public reduced-motion fallback, model/suite/station/run authoring, source-backed Passed results, redacted frames and one verified JSON download. The initial station rebind failed because the development proxy omitted `If-Match`; correcting the forwarding/header boundary was followed by actual rebind revision 1→2 and archive 2→3. Export revocation/recovery, stale outage observations and expired evidence were also reviewed. These finite observations do not establish a full assistive-technology, contrast, every-role/state or release matrix.

The [guarded local refresh](planning/evidence/dev045-local-refresh.json) then backed up the normal database, applied migrations 045–049 and activated the qualified API/CLI/site. Existing models, stations, suites, runs, frames, checks and environments retained their counts. Only one selected internal target per existing environment was added. All seven protected configuration hashes remained unchanged. Readiness and real-account authentication boundaries were checked; no synthetic 201 run was inserted into the normal database. The resulting local catalog is local-v1.27 with 94 operations.

The full event-core/attempt journal and authored expected/actual projection remain under their own [contract](88_ocpp201_journal_projection_contract.md). Fresh source installation is a separate [bootstrap contract](local_selected_standards_bootstrap.md); existing-workspace activation is not a fresh-install qualification.

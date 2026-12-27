# OCPP 2.0.1 station resources and binding lifecycle

**Description:** Define a separate, explicitly versioned station resource for
the approved local OCPP 2.0.1 profile. Operators can create a virtual station,
inspect its original model and internal target bindings, and deliberately rebind
or archive it without reinterpreting legacy station data or changing identity.

**Status: Inactive implementation contract.** No route, operation catalog,
developer grant, migration or normal database is activated by this document.
The initial metadata module passes 11 pure authoring/DTO/loader-boundary tests.
The additional public connection projection has 23 controlled proof/read-path
checks and targeted strict TypeScript checking. These are Node pure tests, not native/PostgreSQL
qualification. Actual database concurrency,
API, client, execution and release acceptance remain **Not run** until separately
recorded. This extends [the control contract](79_ocpp201_control_and_journal_contract.md).

## Resource boundary

Use the existing scoped `evlab.stations` table. Filter station discovery and
lookup by joining the bound model with exact protocol `OCPP 2.0.1`; a legacy
station or foreign environment ID is not returned through this resource family.
Reuse the saved 201 model and internal-target loaders. No field or route name
converts an existing 1.6 binding into an approved 201 binding.

The resource format is `local-ocpp201-station-resource@1`. Its original DTO
contains server UUID `id`, immutable `identity`, current `revision`, direct
`modelRevisionId` and `targetRevisionId`, creation/archive timestamps and exact
protocol, selected baseline and profile. The source is `Simulated`; physical
capability remains `Unverified`. Identity is the current display title until a
separately specified display-name field exists.

The metadata/admission/mutation-receipt projection reports `NeverConnected` only
for a pristine, active row with no connection provenance, and `Unknown`
otherwise. Public list/get reads independently enrich the same four connection
properties: `source`, `state`, `observedAt` and `qualification`. No additional
connection field or physical capability claim is introduced. The known state
set is `NeverConnected`, `Connecting`, `Connected`, `BootPending`, `BootRejected`,
`Ready`, `Disconnected` and `Unknown`; qualification is `Unverified` or
`ObservedInternal`. This projection never calls the legacy readiness function.

A public observation must resolve the exact selected protocol/baseline/profile,
admitted engine/transport, current station identity and model/target bindings,
immutable model/target/suite resources, and original execution fingerprint.
Reads share-lock the owning run before loading proof. The latest durable step
receipt must match its saved fingerprint, authored step, epoch and frame
membership. A controller snapshot alone does not prove protocol delivery.
Active states also require the current run fence, live lease and bounded run
deadline, matching executing reservation, observed reservation quality and an
unreleased owned online connection. Archived, rebound, invalid-source,
expired-owner and stale observations become `Unknown`/`Unverified`.

`Connecting` is a fenced intent and stays `Unverified`. A committed connected
receipt can establish `Connected` without inventing registration. Boot states
require unique original scoped Station `Written` request / `Received` normal
response pairs, exact admitted schema/build/manifest provenance and original
response timestamps. Pending and Rejected remain ordinary observed registration
outcomes. `Ready` requires the latest normal Accepted Boot of the same sealed
run, corroborating receipt registration, and a later acknowledged connector
status in the **current epoch**. A Boot may belong to an earlier epoch of that
same run; reconnect does not fabricate a second Boot. Without a new current-epoch
status acknowledgment, reconnect is at most `Connected`.

Heartbeat and Boot dates remain their original response capture dates. The
freshness ceiling derives from the latest qualifying original Boot/Heartbeat
source date plus `max(60, 2 × interval + 30)` seconds; projection time, connector
status and transaction events do not extend that ceiling. Required source
aliases, epochs, directions, roles, stages and correlations must agree. Current
scope and source/operation checks are repeated after source reads, and the final
station read compares the current run, epoch, state, original observation and
freshness timestamps, bindings and station revision against the loaded proof. A
replaced owner or changed observation becomes Unknown rather than returning the
previous owner's green or closed state. That final query's wall clock reevaluates
freshness and lease after those waits.

An explicit disconnect step with a fingerprint-verified disconnected receipt
can establish historical `Disconnected`. Resolved cleanup may also establish it
only from the producer's explicit closed observation, the same bound execution,
observed online reservation and ordered connected/released/cleanup timestamps,
with cleanup Complete and phase Finished. The historical reservation retains
its owned fence when a terminal run clears its fence. An uncertain recovery or
reconciliation cannot prove closure. TransactionEvent Ended and terminal run
state alone never imply disconnect, and a completed run never stays Ready.
Expired private frame/checkpoint payloads are not read to derive fresh states;
when retained metadata cannot independently supply the required receipt proof,
the current projection conservatively returns Unknown, including after purge.

The public read-side implementation and controlled checks are preparation only.
Actual producer/worker fencing, PostgreSQL races, API/schema/client responses,
private UI rendering and end-to-end connection qualification remain **Not run**
for this addition until root records their independent qualification.

## Closed authoring and deliberate changes

| Action | Input and behavior |
| --- | --- |
| Create | Exactly `{identity, modelRevisionId, targetRevisionId}`. Identity is 1–64 bounded station-identity characters beginning with a letter or digit. Both revisions must resolve to available, scoped 201 definitions. The server allocates the UUID. |
| List/get | Scoped original 201 rows only. List defaults to active rows and returns at most 200, with matched/returned/truncated counts labelled as a protocol-filtered denominator. Detail may explicitly include an archived row. |
| Rebind | Exactly `{modelRevisionId, targetRevisionId}` plus a separately supplied required expected station revision. Identity is never accepted as a rebind field. Both new bindings are resolved before effects. |
| Archive | No request body. A separately supplied expected station revision is required; archiving retains the original identity and bindings. This first interface has no implicit restore/delete. |

The eventual route supplies the expected revision from its reviewed If-Match
contract; helpers receive an integer argument. The body therefore stays closed.
A stale expected revision fails before mutation. Binding changes increment the
shared station revision and clear old connection provenance to `Unknown`, rather
than preserving an earlier `Ready` label as proof of the new binding.

## Current authority, shared ownership and idempotency

All public-facing resource helpers require a route-owned `Resource201Gate`.
Writes use the existing `write`, `idempotent` and `audit` helpers. Their shared
workspace lock and current scope verification remain in force. The versioned
operation gate is checked inside the lock, before effects and again before
returning, including an idempotent replay. Reads similarly verify current scope
and the operation/source gate before and after loading their result.

Rebind/archive lock the station and refuse any associated `Queued` or `Running`
run, regardless of protocol. They also preserve unresolved online reservations;
they do not free capacity, rewrite a run or close another owner's resources.
The shared table, identity uniqueness and workload/reservation controls remain
the actual global accounting source. There is no uncounted per-protocol table.

Same-key identical writes resolve the original receipt without repeating the
mutation or audit. Changed request bodies conflict. Before returning an original
station receipt, its current station revision/bindings and saved source are
checked again. If later mutation made that receipt stale, return
`STATION_REVISION_CONFLICT`; preserve the original receipt and key. Recovery is
to inspect that original receipt and GET the current station before making a
deliberate new request, never silently invent a replacement key or re-execute
the earlier action. An unavailable binding/source or lost operation grant is
denied even when a matching receipt exists.

The returned idempotent result remains the original mutation receipt, including
its original unverified connection projection. GET is the source for later
observations. An explicit fresh rebind increments revision and resets derived
connection fields even when the selected approved binding IDs are unchanged;
same-key replay does neither. Archiving an already archived row through a new
request is refused; the original archive receipt remains replayable while its
current source/revision still agrees.

`loadStation201(client, scope, id, includeArchived=false)` is transaction-neutral:
it does not BEGIN/COMMIT, authorize a caller, write data or invoke the gate. Run
admission must call it under its own current write/gate checks and independently
load/verify the bound model and target. This avoids nested transactions.

## Acceptance and explicit pending scope

Initial pure tests cover exact input shapes, non-coercing values, immutable
identity, bounded revisions, safe versioned DTO projection and no database effect
on rejected input or a missing mandatory gate. Strict TypeScript checking must
pass for the inactive module. These checks do not establish database fencing.

Actual isolated PostgreSQL acceptance must later cover create/replay/conflicting
races; current scope/source/grant changes while waiting and after loading a
receipt; stale revisions; mixed/foreign bindings; queued/running and unresolved
reservation refusal; shared identity uniqueness; atomic mutation/audit/receipt
rollback; archive/rebind provenance reset; and unchanged original 1.6 resources.
Subsequent route, generated-client, UI, real-account and execution tests remain
separate. No physical station capability or hosted activation is established.

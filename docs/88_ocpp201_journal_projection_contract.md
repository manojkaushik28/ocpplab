# OCPP 2.0.1 retained journal and comparison evidence

**Description:** An explicit, bounded read of a completed run's original logical
event cores, delivery-attempt observations and authored comparison evidence. It
lets an authorized reader trace an expected result to its actual retained source
without exposing reconstructed wire identities or changing the meaning of the
existing run detail and report documents.

**Status: Partial — the retained journal is implemented, qualified for the recorded
local subset and active on local-v1.28 /95 operations, including22 explicit201
operations.** Separate [native/database12](planning/evidence/dev045-journal-native.json),
[mountedHTTP34](planning/evidence/dev045-journal-http.json),
[real-account developer9](planning/evidence/dev045-journal-developer.json),
[final browser18 observation groups](planning/evidence/dev045-journal-ui.json) and
[fresh-install checkpoints](planning/evidence/dev045-fresh-install.json) record
their exact scope. The [paired normal activation](planning/evidence/dev045-journal-activation.json)
preserved existing records/configuration. These overlapping groups do not close
the complete task or release. Existing credentials keep their frozen ceilings. The
[control/journal contract](79_ocpp201_control_and_journal_contract.md),
[HTTP/client contract](85_ocpp201_http_and_client_contract.md) and
[console capability contract](87_ocpp201_console_capability_contract.md) retain
their recorded scope. Live-prefix mode and additional profiles remain separate.

## Operation and version boundary

The released operation is **`runs201.journal`**, capability **read**, at:

`GET /v1/workspaces/{workspaceId}/environments/{environmentId}/ocpp201/runs/{id}/journal`

This operation produces **local-v1.28 /95 operations**, with22 explicit201
operations. The request has no body, query filters, cursor,
mutation or idempotency key. It returns one complete bounded document.

A frozen v1.27 credential, rotated credential or pending consent retains its
original operation ceiling and does not gain `runs201.journal`. Scope `read`,
`runs201.get`, `runs201.frames` and `runs201.report` do not substitute for its exact
grant. New consent must name the additional operation. The existing v1.27 detail,
frame and report responses remain unchanged; do not append private journal or
comparison payloads to them as an implicit expansion of their grants.

The initial operation is not an export operation and does not add a journal to
the existing report. A future report/export composition needs its own explicit
contract and authority review. Existing report entitlement remains independent.
Read-only MCP may expose this operation after actual grant/client qualification;
mutation MCP tools remain disabled.

## Capability compatibility and loader limits

The integrated candidate uses `local-v1.28` / 95 operations. Environment reads negotiate
`local-ocpp201-capability@2` only when `X-EVLab-API-Revision` is exactly
`local-v1.28`. It retains the original field meanings and allows at most 22 exact
operations. Missing or earlier supported revision headers retain the v1 format,
its 21-operation bound and exclusion of `runs201.journal`. New console requests
send the reviewed revision explicitly; unknown revisions remain 406. Negotiation
never enlarges frozen credential scopes or operation ceilings. The combined new
response schema accepts both closed versions; an old SDK can keep requesting its
original format with its original header.

The real loader reports `loadFailure: 'SourceLimit'` only on its private outer
`Terminal201Loaded` value when the existing count/byte preflight rejects the
source. Its exact terminal gate `input.source` remains unchanged. The journal
service maps that observed cause to `OCPP201_JOURNAL_LIMIT`; missing source is
not guessed to be a limit. No outer loader cause is exposed as private payload.

## Available source and initial proof rule

The first implementation serves **terminal whole-inventory proof only**. Before
projecting payloads, the server must load the original retained sources through
`terminalInput201`, evaluate them through `evaluateOcpp201Terminal`, and require:

- Exact workspace, environment, run, selected protocol/baseline/profile and
  original immutable model/target/suite/validator bindings.
- Available, complete retained source; verified source integrity; a verified
  terminal seal and whole source inventory; matching metadata/payload
  fingerprints; and no overflow or omitted required member.
- Each stored comparison payload and its original reference set matching the
  independent evaluation at its authored checkpoint.

This is a source-integrity prerequisite, **not a requirement that the run passed**.
A failed comparison, an active unended transaction or an uncertain delivery can
remain useful evidence when its complete original source is independently
verified. Keep recorded outcome, current gate, capture completeness, delivery
state and comparison outcome separate. Never label an unacknowledged event as
accepted merely because its core exists.

An active run, terminal aggregate counts, a latest checkpoint or a controller's
`complete` flag do not establish this proof. Initial live reads return the explicit
nonterminal error below. A future live **proven-prefix** mode requires a separate
contract and qualification: an exact committed checkpoint, cumulative membership
and fingerprints, no later/unclassified source represented as part of that
prefix, authority/retention checks at the observation boundary, and a clear
statement that the transaction and run are still incomplete. No live-prefix
capability is claimed by this document.

## Closed original response

Use `format: local-ocpp201-journal-document@1`. Every object is closed: unknown
keys, coercion, malformed aliases, inconsistent duplicate IDs, nonfinite numbers
or unexpected source fields make the document unavailable. Build an explicit
allowlist projection; never serialize an arbitrary database `payload` or snapshot.

| Top-level field | Allowed content |
| --- | --- |
| `format` | Exact document format above. |
| `protocol`, `baselineId`, `profile` | Exact selected 201 context used by the existing independent run contracts. |
| `scope` | Exactly `workspaceId`, `environmentId`, `runId`; no account/authority fields. |
| `evaluatedAt` | Server UTC evaluation timestamp, milliseconds. |
| `proof` | Exactly `mode: TerminalWholeInventory`, `policy: local-ocpp201-result-gate@1`, `sourceIntegrity: Verified`, `wholeInventoryVerified: true`, `sourceFingerprint`, `terminalFingerprint`, `inventoryFingerprint`. Fingerprints are the verified original SHA-256 values. |
| `result` | The existing allowlisted `local-ocpp201-run-result@1` projection, including recorded/current distinction and explicit capture/delivery/comparison state. It does not authorize this operation by itself. |
| `cores` | Ordered core wrappers described below. |
| `attempts` | Ordered attempt-record wrappers described below. |
| `comparisons` | Authored-plan order, with the closed comparison projection below. |
| `protocolQualification` | Exact `InternalFiveActionSubset`; never certification, physical capability or full protocol support. |

Do not add raw frames, the full admitted suite/fixture, model configuration,
private validator source, normative schema bodies or private reconstruction
material to this document. Frame bodies remain on their independently authorized
existing endpoint. A source reference is not permission to fetch another endpoint.

### Logical event cores

Each wrapper has exactly **`coreId`, `fingerprint`, `core`**. `coreId` must equal
both original metadata and `core.id`; `fingerprint` must verify the exact original
normalized core. `core` allows only the following existing safe-core fields:

| Field | Type and meaning |
| --- | --- |
| `format` | `local-ocpp201-event-core@1`. |
| `id` | Original run-owned `event-N` logical identifier. |
| `transactionAlias` | Original `tx-N` logical alias, not a wire transaction ID. |
| `eventType` | `Started`, `Updated` or `Ended`. |
| `seqNo` | Integer 0–255, continuous within the original transaction history. |
| `timestamp` | Original logical event time; canonical UTC milliseconds. |
| `triggerReason` | The original local generator's validated reason, not arbitrary text. |
| `chargingState` | `EVConnected`, `Charging` or `SuspendedEV`. |
| `identityAlias` | A validated alias in the original admitted synthetic identity fixture, or null where allowed by the core type. |
| `stoppedReason` | Validated local stop reason, or null where allowed. |
| `samples` | At most two closed sample objects: `timestamp`, integer `energyWh` 0–1,000,000,000, and `context` (`Transaction.Begin`, `Sample.Periodic`, `Transaction.End`). |

Retain the existing per-event conditional rules in `safeCore201`: Started's
begin sample and identity; Updated's charging-change/no-sample or periodic-sample
shape; Ended's original begin sample, end sample, identity and matching stop
reason. Validate transaction membership, sequencing and whole-register semantics
against the qualified source, not just these field types.

The original local generator reasons are currently `Authorized`,
`CablePluggedIn`, `ChargingStateChanged`, `MeterValuePeriodic`, `StopAuthorized`,
`EVDeparted` and `Deauthorized`; allowed stop reasons are `Local`,
`EVDisconnected`, `DeAuthorized` or null on the corresponding core types. These
are original implementation allowlists, not a publication of normative schemas.

Samples are the simulated whole-Wh register basis. Do not relabel them as measured
physical energy, infer a price, use a 1.6 numeric transaction projection, or turn
missing values into zero. The Wh/kWh wire encoding is not reconstructed here.

### Delivery-attempt observations

Each wrapper has exactly **`recordId`, `fingerprint`, `attempt`**. The original
record ID is `event-N:ordinal:outcome`, with scope implicit in the document.
`fingerprint` verifies the original normalized payload and metadata/payload
pointer. `attempt` allows exactly:

`coreId`, `attemptAlias`, `ordinal`, `epoch`, `offline`, `wallTimestamp`,
`logicalTimestamp`, `outcome`, `responsePermission`, `sourceFrameSequence`.

`sourceFrameSequence` is always present in the public DTO, using null for the
normalized absence. It is an original decimal-string capture identity, never a
raw RPC ID. No source reference is invented to fill a missing recording.

- `coreId` identifies an included core; `attemptAlias` is the original logical
  `attempt-N` alias. Ordinal is 1–3. Connection epoch is the original positive
  integer accepted by the qualified persisted source; frame references must
  agree with its `ocpp201:N` capture epoch.
- Persisted attempt epoch is bounded to 1–1,000,000 by the current normalizer;
  a referenced capture must independently satisfy the existing six-digit
  `ocpp201:N` frame-epoch bound. Do not silently widen that capture contract.
- `offline` is the recorded flag for this intent. It may change false→true
  between retry intents; it does not rewrite the immutable core.
- Outcome is exactly `Prepared`, `Written`, `Acknowledged`, `RpcRejected`,
  `TimedOut` or `Unconfirmed`. Permission is `Accepted`, `Rejected` or `Unknown`;
  non-Acknowledged records retain `Unknown`.
- Prepared/TimedOut/Unconfirmed have null source-frame references. A verified
  production Written/Acknowledged/RpcRejected reference must resolve to the
  original same-run TransactionEvent capture, correct direction/type/stage,
  admitted validator receipt and corresponding core/attempt correlation.
- A committed Prepared consumes the local dispatch-intent ordinal. It is not
  evidence of a completed socket write. Written requires its actual write
  proof; Acknowledged is not equivalent to business permission Accepted.

Preserve at most three intent ordinals and at most Prepared + Written + one
terminal outcome per ordinal. An unconfirmed prewrite intent can have fewer
records. Do not collapse attempt records into a fabricated success, merge
separate intents, reuse an RPC identity, replace the transaction on reconnect,
or emit an Ended event for cleanup.

Wall and logical timestamps retain different meanings. Neither is an exported
monotonic clock, and their difference does not establish network latency,
physical duration, billable time or a deadline measurement.

### Authored comparisons and references

Each comparison has exactly:

`checkId`, `title`, `description`, `afterStep`, `stepId`, `subject`, `required`,
`expected`, `fingerprint`, `recorded`, `current`, `refs`, `diagnostics`.

- Identity/title/description/subject/expected/required and authored step mapping
  must match the original sealed suite assertion and stored comparison payload.
  Titles are bounded to 100 characters, descriptions to 500, and IDs to the
  existing 32-character original label rules. Render supplied text as text.
- `afterStep` is 0–31; `stepId` resolves that exact original authored step.
  `required` is true in this initial format. Subject is one of the existing typed
  local comparison subjects, not an arbitrary expression or executable query.
- `expected` is the validated subject-specific string, boolean or integer.
  `recorded` and `current` each contain exactly `status`, `reason`, `actual`.
  Status is Passed/Failed/Inconclusive; reason is a bounded original safe code
  or null; actual is the original typed scalar or null. Null remains unknown,
  never zero, false, a guessed registration status or a reconstructed value.
- `fingerprint` verifies the original full stored comparison payload.
  `current` comes from independent `evaluateOcpp201Assertion` evaluation using
  the exact authored checkpoint/source, not from copying expected into actual.
  Whole-proof verification must establish that the stored payload and reference
  set agree with that evaluation; an inconsistency refuses this document.
- Each reference is exactly `kind`, `id`, `fingerprint`. Kind is `Checkpoint`,
  `Fixture`, `Frame`, `EventCore` or `EventAttempt`. It must resolve to the exact
  owned source and fingerprint used by that comparison. `Fixture` currently
  identifies `admitted-suite` and its original suite fingerprint; it is not a
  wire credential. Do not return the fixture body or private seed.
- `diagnostics` has exactly nullable `queuedCount` and `disposedCount`. These are
  original evidence observations, not inferred delivery or pricing outcomes.

Current and recorded actual/status are expected to agree when this initial
whole-proof projection is available. The separate fields preserve their meaning
and prevent stored claims from masquerading as a fresh evaluation. Changed or
unavailable evidence does not become a fresh successful comparison.

## Ordering, membership and bounds

Use numeric logical core order (`event-9` before `event-10`). Group attempts by
that core order, ordinal, then Prepared/Written/terminal-outcome order. Preserve
comparisons in authored assertion order and reference sets in deterministic
kind/ID order. This is display ordering, not a claim of global cross-connection
commit time. Never sort global IDs as small numeric values via unsafe coercion.

Use the existing qualified source bounds: at most **256 cores**, **2 samples per
core**, **2,304 attempt records**, **32 comparisons**, **32 checkpoints** and
**4,096 original frames** used internally for proof. The terminal unique
inventory is at most **8,192 source members**; a comparison reference set is at
most 8,192. References shared between comparisons remain each comparison's own
original references and may repeat across those sets. Do not invent a smaller
global-reference rule that the stored contract does not impose.

Both loading/proof and the serialized public document are bounded to **16 MiB**,
with explicit structural depth/node bounds consistent with the qualified
terminal evaluator. Maximum individual counts do not promise their Cartesian
product fits the byte budget. Reject overflow, unknown fields or missing members;
do not truncate arrays and call them complete. Pagination is not part of this
increment and would need its own source-consistent snapshot/cursor contract.

Common encodings remain explicit: fingerprints are 64 lowercase hexadecimal
characters; event/transaction/attempt identifiers use the existing positive
six-digit-suffix logical patterns, while actual included core membership is
bounded to 256. Authored identity aliases follow the original 48-character
synthetic-label rule. Capture sequences remain positive decimal strings of at
most 19 digits, no greater than 9,223,372,036,854,775,807; do not convert them to
JavaScript numbers. Checkpoint IDs resolve only `step-0` through `step-31` and the
fixture reference ID is exactly `admitted-suite`. UTC timestamps use the existing
canonical millisecond encoding. Structural depth is at most 32 and the terminal
proof node budget is at most 300,000; projection must remain within that bounded
source and its separately checked serialized response limit.

Comparison scalar types follow the existing subject: registration uses
Unknown/Accepted/Pending/Rejected; authorized, transaction-active and interrupted
use booleans; event/acknowledged/queued counts are integers 0–256; energy-wh is an
integer 0–1,000,000,000. Actual may be null. Diagnostic queued/disposed counts are
nullable integers 0–256. None permits coercion or a monetary quantity.

## Authority, retention and errors

Reuse the established current-operation authority checks for the new exact ID.
Acquire workspace/current scope and original run locks in the reviewed order,
load a consistent source, and recheck current scope, exact grant, owner/role,
credential expiry and source expiry before commit. Construct evidence scope with
exactly its three keys; authenticated scope extras must not enter it. Bounded
full-read transaction retry for SQL40001 may repeat this read/its checks; it does
not retry cancellation, admission or any other mutation.

Historical reads use immutable admitted revisions. Today's station rebind or
archive does not replace the original binding, and no private seed is needed.
A missing required immutable source or payload is unavailable and cannot be
regenerated from metadata, a cached response or reconstructed wire identities.
The actual source retention deadline applies before asynchronous purge. If it
passes during the request, discard the payload document and return 410.

| Condition | Initial response |
| --- | --- |
| Valid retained terminal whole proof, including a proven failed/blocked run | 200, complete allowlisted document. |
| Missing/invalid account or exact operation authority | Existing 401/403 contract; no payload. |
| Foreign scope, legacy ID or wrong selected protocol/baseline/profile | Scoped 404. |
| Queued/Running run | 409 `OCPP201_JOURNAL_NOT_TERMINAL`; no journal arrays. |
| Source expired before or during the read | 410 `EVIDENCE_EXPIRED`; no journal arrays or cached payload replay. |
| Missing/corrupt/unproven required payload, seal, inventory or comparison reference | 503 `OCPP201_JOURNAL_SOURCE_UNAVAILABLE`. |
| Bounded source/response cannot be projected completely | 503 `OCPP201_JOURNAL_LIMIT`. |
| Malformed ID, unexpected query/body or unsupported future mode | Existing bounded validation error; no dispatch or source mutation. |

Do not turn unavailable/expired into a successful empty journal. A true verified
zero-event negative run may return empty core/attempt arrays with its verified
comparison evidence and whole-inventory proof. Existing run detail remains the
separate metadata/current-result fallback when this new document is unavailable.

## Implementation order and acceptance

1. Review this field allowlist against the stored normalizers, original
   comparison payload and terminal loader. Add closed original DTO schemas and
   pure projection tests before API mounting. Do not expose arbitrary objects.
2. Build a shared read-only source/projection adapter from the trusted terminal
   loader and pure evaluator. Avoid copying the private dataset-builder logic
   without checking exact checkpoint membership, typed source scope and
   independent comparison reevaluation. Make no protocol calls or seed reads.
3. Add the new exact operation/grant and v1.28 catalog/client provenance,
   UI/CLI/SDK/read-only-MCP dispositions and explicit consent coverage. Existing
   v1.27 ceilings and canonical responses must remain unchanged. The current
   capability DTO bounds allowedOperations to 21: its next compatibility design
   must be reviewed before advertising a 22nd operation. A legacy boolean/read
   scope or an unrecognized capability format cannot enable the journal panel.
4. Qualify actual native/Pg reads: normal and negative-zero-event runs, ordinary
   failed comparisons, unended transactions, retries/reconnect epochs, source
   loss/corruption, count/byte boundaries, expiry during waits, purge, restart,
   membership/grant/owner loss, frozen/rotated/pending-consent denial and exact
   journal-only access without implicitly requiring unrelated read grants.
5. Regenerate developer artifacts and exercise genuine Python/TypeScript/native
   CLI calls and actual MCP tools/list + tools/call. Do not expand write-MCP
   scope or replace historical v1.27 evidence with a new claim.
6. Add the console journal/comparison view only for the exact new permission.
   Show logical core histories, intent/outcome rows, authored titles/descriptions,
   expected/actual/status and links to original source refs. A link requiring
   runs201.frames remains separately permission-controlled. Include loading,
   nonterminal, empty-verified, forbidden, expired, incomplete-source and retry
   states, keyboard/focus, mobile/zoom, contrast and reduced-motion checks.

The implementation order above has recorded finite native, HTTP, real-account
client, browser and fresh-install results linked at the top. Earlier HTTP22 and
real-account11 checkpoints remain historical prerequisites; they are not reused
as proof of this reader. Full boundary/timing/role/accessibility/release coverage
remains open. Live-prefix mode, new exports, external/physical devices, other
actions/profiles/protocols and hosted activation retain their separate scope.

## Concrete source review and remaining proof work

- `packages/contracts/ocpp201_runtime.ts` already defines the safe logical core,
  sample and attempt fields. `Ocpp201IdentityPort` contains the separate private
  reconstruction methods and must not be invoked by the new reader.
- `apps/api/ocpp201_journal.ts` exports `safeCore201` and `safeAttempt201`, verifies
  metadata/payload fingerprints, normalizes optional sourceFrameSequence to null,
  and binds provided Written/Acknowledged/RpcRejected pointers. These normalizers
  can support a projection; a generic JSON passthrough cannot replace them.
- `apps/api/ocpp201_result_store.ts` loads the original terminal sources and
  immutable admitted revisions without today's mutable station binding. Its
  expired fast path omits private child payloads. Its scope is now explicitly
  closed, following the observed real native scope-regression fix.
- `apps/api/ocpp201_assertions.ts` retains full authored title/description,
  expected/actual, source references and queued/disposed diagnostics in the
  stored `Assertion201Result`. `apps/api/ocpp201_result_gate.ts` independently
  verifies those payloads/ref sets, but its current public checks projection
  includes only check ID and recorded/current statuses/reason. That summary is
  insufficient to manufacture the new authored/full-evidence view.
- Existing source arrays and reference rows do not by themselves establish a
  public safe projection, live-prefix completeness, independent access policy,
  privacy bound or renderable source link. Those are the concrete missing
  qualifications this contract requires before activation.


## Observed integration checkpoints

The [native service checkpoint](planning/evidence/dev045-journal-native.json) passes twelve methods using actual PostgreSQL, twenty actual owned workers and independently compared retained originals. Its explicit real-DB fixture gate is separate from central real-account authority. The [mounted HTTP checkpoint](planning/evidence/dev045-journal-http.json) passes thirty-four methods on candidate local-v1.28/95 operations, including original journal responses, v1/v2 negotiation, Viewer reads, missing/expired/live/foreign cases and clock-only retention crossing during an actual workspace lock wait. These overlapping checks are not a cumulative total.

The mounted UI uses an explicit Load action and no automatic journal read, separate current capability, logical versus wall clocks, original expected/actual values, local display windows over the complete bounded document and disposal on selection/access/scope changes. Eighteen controlled journal groups and twenty controlled workspace groups pass. Real-account clients, actual browser behavior and complete fresh source/Main/start qualification remain in progress; current normal activation retains its earlier qualified build until their checkpoint.

## Separate device-control journal integration

The active journal above applies to the five-action profile. It does not grant access to, or normalize sources from, `local-ocpp201-device-controls@1`. The latter remains inactive under DEV-046 and has a separate [control contract](specs/ocpp201_device_controls.md) and [result contract](specs/ocpp201_device_results.md).

For device controls, first produce a private typed evidence view inside the original retained-result transaction. Reuse the actual semantic normalizers at the points where they have proved frame provenance, command/Step facts, static diagnostics and terminal cleanup. Preserve the existing source inventory, original cut, output ledger, recorded-versus-reevaluated comparisons, selected-validator checks and all current-access/expiry/final tails. A stored Complete assessment is not a generic permission to serialize every source row. The private view conveys no current authority and accepts no caller-supplied approval callback.

The first private view must name its coverage explicitly. Logical core/attempt history now has typed normalization and exact whole-inventory matching for the four qualified local workflows described below. Connection and effect histories remain omitted until separately integrated; an omitted category must never appear as a verified empty history. Collect only already proven facts, with original safe references and distinct response, effect, delivery and cleanup meanings. Diagnostic bodies have no captured timestamp: do not invent one or relabel storage time. No raw RPC identity, private seed, original authority, unrestricted payload or reconstructed source may escape. Use the existing source/case/reference and 16MiB bounds; a failed or oversized projection is unavailable, not truncated evidence.

A later public projection needs its own closed DTO, exact operation, capability version, frozen credential/consent behavior and actual HTTP/client tests. Existing `runs201.journal` grants are not widened implicitly. Build the public document before releasing original locks, retain final checks after waits and discard private arrays on source/access/expiry failure. Native retained-source qualification, current IAM, mounted UI and a source-only fresh install of the final integrated graph remain separate gates. The [private view](planning/evidence/dev046-normalized-evidence.json) has inactive canonical source, 28 view and 56 service checks and a separate actual retained PostgreSQL checkpoint (13 cases). That checkpoint proves the stated Plug/diagnostic/cleanup subset and public-field exclusion, not full transaction history or a closed per-action public frame projection. It is not a public feature.


The newer [private history checkpoint](planning/evidence/dev046-transaction-history.json) passes ten actual Node/PostgreSQL checks across Normal, active Unplug, unended and offline-replay authored workflows, using the same locked current-gated retained loader. It preserves original core creation epoch separately from delivery epoch and requires the complete original core/attempt roster. The delivery-order correction uses original sequence and attempt ordinal rather than inventory identifier order. Current permission/expiry/source-loss and concurrent purge cases pass without adding private fields to the public result/report. This advances the private transaction subset only; native readers, closed public journal DTO/operation, clients and mounted UI remain pending. The unmounted per-action payload leaf passes71 pure privacy/limit checks. Its [closed capture-metadata composition](planning/evidence/dev046-journal-frames.json) passes84 pure cases and an additional composition test using four actual selected semantic-normalizer frames in the29-case controlled private suite. No source proof, current authority, public document, native retained read or actual PostgreSQL projection is supplied by these leaves.

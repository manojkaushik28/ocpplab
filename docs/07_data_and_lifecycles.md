# Data model and lifecycle rules

**Description:** This document defines the main records, ownership boundaries, state transitions and time and unit conventions used by the platform. It explains how runs, connections, transactions, credentials and evidence are created, updated, recovered and retained.

Status: Draft. Owner: Data/API lead. State names are internal domain states, not substitutes for version-specific wire enumerations. Protocol adapters map these states to the approved edition. Every nonpublic entity carries organization/workspace, project and environment scope where applicable; immutable IDs never confer access.

## Conceptual entities and ownership

| Owner | Entities and relationships | Invariant |
| --- | --- | --- |
| Workspace | Organization → Workspace → Project → Environment; Membership, Invitation, ServiceIdentity | Role/scope derived from authenticated membership; no cross-environment implicit rights |
| Target policy | TargetRevision, CredentialReference, DeviceAssignment | Endpoint/credential scope revision pinned in run; no plaintext secret in domain records |
| Simulation | ModelRevision → Station → EVSE → Connector; Site/FleetTemplate/EV fixture | Physical/simulated source explicit; native protocol identity retained separately |
| Execution | SuiteRevision, FixtureRevision → RunSnapshot → Case → Assertion; JobLease | Snapshot immutable; one current lease epoch; terminal verdict not mutable |
| Evidence | ConnectionEpoch → Frame; Transaction; RoamingExchange; CorrelationEdge | OCPP unique message ID scoped to connection, not globally unique |
| Routing | RouteRevision, Review, Apply/Drain operation | A station connection has exactly one applied upstream revision |
| Roaming | PartnerRevision, CredentialLifecycle, ModuleRecord, AsyncCommand, Reconciliation | Party/country/version/module/role are part of record identity |
| Operations | AuditEvent, UsageLedger, CapacityReservation, RetentionPolicy, ExportGrant, HealthObservation | Append-only audit/usage changes; derived indexes rebuildable |

## Time, units and ordering

Store UTC RFC3339 timestamps; retain source timestamp, capture timestamp and monotonic sequence separately. Connection-epoch plus monotonic sequence determines wire/capture order within a connection; wall capture time is an observation, not a tie-breaker that may reorder frames. Across connections show capture-time order with deterministic ID ties and an explicit absence of causal ordering. Source timestamps may be delayed or out of order. Logical simulation time drives fixture progression; network timeouts, leases, latency, quotas and station/routing time use monotonic wall time. Record clock mapping and seed in snapshots. Timestamp skew never silently reorders already committed evidence.

Store electrical measurements with explicit unit/phase/context and decimal precision: Wh internally for energy, W for power, V/A for voltage/current; display kWh only with explicit conversion. Preserve native sample alongside normalized value. Monetary test totals use decimal values, currency and fixture-specific rounding stage/mode, not floating-point binary arithmetic. Meter rollover/reset requires an explicit fixture event; unexplained decreases fail reconciliation.

## State transition register

| Lifecycle | Start and allowed transitions | Terminal / recovery and missing acknowledgments |
| --- | --- | --- |
| Charger connection | Created → Connecting → TransportConnected → BootPending → Ready; pending boot stays BootPending under bounded retry; disconnect → Reconnecting → Connecting | Rejected boot → BootRejected; retry only after settings/fixture review. Exhausted deadline → Failed. Stop/drain → Closed. Restart creates new connection epoch; no invented boot ack |
| Connector | Unknown → Available → Preparing → Charging → Finishing → Available; supported suspend states may occur from Charging; fault/availability overlays explicit | Faulted/Unavailable prevent new start. Disconnect makes observed state Stale/Unknown; reconciliation/acknowledged status restores known state. Internal labels map independently per protocol version |
| Charging transaction | None → Authorizing → Authorized → StartPending → Active → StopPending → Ended | Rejected authorization → Denied. Missing start/stop ack → Uncertain → Reconciling; correlate native ID before retry. Recovery may end as Aborted/Unresolved, never fabricate a completed session. Ended is immutable; late evidence appended |
| Scenario run | Draft config → Queued → Running; Running → Cancelling → Cancelled | Passed/Failed/Skipped/Timed Out/Cancelled/Infrastructure Error terminal. Deadline wins according to event sequence below. Restart: queued durable job may resume; active abandoned lease reconciled then Infrastructure Error unless checkpoint is proven safe. Cleanup has separate state |
| Cleanup | NotNeeded or Pending → Running → Completed | TimedOut/Failed/Uncertain record unsafe residual state. A cancelled run remains Cancelled; cleanup result is independent. Logical capacity may be released while affected physical device is quarantined |
| Partner credential | Unconfigured → BootstrapReady → Exchanging → Active → Rotating → Active | Failure → ExchangeFailed/RotationFailed with last-confirmed credential reference. Revoke/expiry → Revoked/Expired terminal for that credential generation; enrollment creates a new generation. No secret value in evidence |
| Async OCPI command | Created → Sending → TransportAcknowledged → AcceptedAwaitingCallback → Completed | Immediate rejection → Rejected; network ambiguity → Uncertain; absent callback → Timed Out; final failure → Failed. Duplicate callback deduped; late callback retained but terminal verdict unchanged |
| Route revision | Draft → InReview → Approved → Applying → Active → Draining → Retired | Rejected/ApplyFailed preserve old active route if still authorized. Rollback applies a previously approved revision through drain/reconnect and fresh policy check; credentials never copied out of secret references |

```mermaid
stateDiagram-v2
  [*] --> Queued
  Queued --> Running: lease acquired
  Queued --> TimedOut: admission-to-dispatch deadline
  Queued --> Skipped: no applicable cases
  Queued --> Cancelled: cancel before dispatch
  Running --> Passed: required checks pass
  Running --> Failed: assertion mismatch
  Running --> Skipped: no required applicable case completed
  Running --> TimedOut: wall deadline
  Running --> InfrastructureError: execution dependency failure
  Running --> Cancelling: accepted cancel
  Cancelling --> Cancelled: bounded cleanup recorded
```

Skipped is produced by pre-execution applicability selection or per-case dependency skips. No selected cases means run Skipped. Aggregate policy: before terminalization, admitted cancel yields Cancelled; otherwise expired run deadline yields Timed Out; otherwise infrastructure failure yields Infrastructure Error; otherwise assertion failures yield Failed; any required case unexpectedly skipped blocks Passed and yields Skipped with a reason. No executed required assertions means Skipped, never vacuous success. Passed requires at least one executed required assertion, all required applicable checks Passed, complete required evidence, and successful/NotNeeded cleanup. Cleanup failure without a previously fixed cancellation/deadline outcome yields Infrastructure Error. Optional skips are reported and do not override an otherwise valid result. Terminalization uses an atomic state/version check and event sequence. A late cancel cannot rewrite a completed run; cancellation acknowledged first cannot be rewritten as Passed by a late response. Cases preserve individual results regardless of aggregate outcome.

## Persistence, deletion and retention

Commit scope/state/outbox atomically; redact before persistent frame storage. Persist suite/fixture/target/schema/engine versions, seed, selected limits, trigger and source labels in the run snapshot. Run assertions store expected/actual typed values and evidence IDs; exports include completeness and retention expiry.

Proposed retention defaults and deletion windows are canonical in NFR-13. Retention expiry or authorized deletion tombstones the run, invalidates links/grants and removes frames, artifacts, derived indexes and cached excerpts. Audit retains minimal actor/action/resource IDs without private payload. Legal hold is not an assumed feature; enterprise hold policy requires approval. Backup expiry bounds residual data; restore reapplies tombstones before serving requests. Unsanitized imported bytes are processed only in bounded volatile memory and discarded; only sanitized candidate bundles may be quarantined for review, with a proposed 24 h expiry. No raw upload or failed parser buffer is persisted to disk, logs or crash dumps. Published sample data is synthetic and separately versioned.

## Scope and evidence invariants

Organization owns workspaces; each project belongs to one workspace and each environment to one project. The API can omit projectId from its URL only when it derives and verifies the unique parent project from environmentId. Workspace-level membership operations do not silently inherit an environment-scoped service credential. Foreign project/environment mismatches fail before reading or changing a record.

Validate original frames in volatile memory against the pinned wire schema before redaction. Persist only the schema verdict and redacted diagnostic paths/values together with the redaction-policy revision. A redacted payload may intentionally differ from the wire schema; do not relabel validation of that transformed view as validation of original traffic. Exports identify original-wire verdict versus optional post-redaction validation separately.

Retention for completed run snapshots, frames and reports starts at run terminalization; evidence received later inherits that run expiry. Audit retention starts at event capture. Sanitized import candidates expire from upload completion. A shorter policy explicitly identifies affected existing resources, is administrator-audited and invalidates associated exports; no undocumented perpetual artifact retention. Tombstones survive at least the maximum backup lifetime so restore cannot revive expired data. These are proposed semantics under DEC-05, not a legal retention commitment.

## Selected persistence engine

The user approved PostgreSQL for R0 on 2026-12-22. It owns durable application records and the atomic run-admission/reservation/outbox transaction described by the architecture. Database and client versions, migrations and functional concurrency/recovery evidence must be pinned in the implementation slice. Export blobs can use the separately scoped local evidence-object interface.

## Expanded entity and lifecycle proposals

| Entity family | Parent/scope and invariant | Lifecycle / evidence requirement |
| --- | --- | --- |
| Site/model/deployment job | Workspace/environment; immutable model/target revision; source-separated inventory | Per-item job identity, admission, pause/cancel/retry and actual connection observations; no browser-only durable claim |
| Session/meter/tariff | Station/connector/party and run where present | Decimal units, time-series gaps, effective tariff revision and unknown cost; no production revenue/settlement inference |
| Developer credential/grant/app | Principal plus explicit workspace/resource scopes | Shown-once secret, policy expiry, rotation/revocation, current permission before dispatch and no plaintext client fallback |
| Workflow/case/catalog | Workspace, schema/artifact/license revision | Canvas/file semantic identity, saved revision, immutable run/case provenance and independent manual review/withdrawal |
| Roaming dataset/delivery | Party/peer/version and object revision | Synthetic tags/dependencies, no implicit publication, attempt history and local/peer/final outcome separation |
| Conversation/answer | Owner and selected workspace/environment | Reauthorize every turn/citation; redact before persistence/model delivery, bounded retention and incomplete streaming state |
| Usage/subscription/entitlement | Approved commercial grouping and effective policy; no implied workspace membership | Idempotent event ledger, units/rate revisions, reconciliation and independently observed provider state |
| Optional booking/energy request | Explicit extension/profile and sandbox/assigned target | Versioned reservation transitions or input limits, conflict/expiry and observed session/power evidence separate from acknowledgment |

These are migration design inputs for the affected packages, not tables already created or implied normative schemas. Preserve existing workspace → project → environment verification and immutable run snapshots. Account deletion cannot silently remove another member's shared resources. Billing or consent revocation does not erase required evidence without the selected retention/deletion policy.

## Opt-in local trace payload lifecycle

The owner-approved extension uses migration052 after the existing envelope
migration051. A validated import atomically creates the original envelope,
immutable allowlisted fields and a bounded selected-schema report. Its separate
principal/workspace/environment/operation/key family binds the canonical safe
product and pinned provenance; no raw body, raw fingerprint or second raw copy
is retained. Metadata and original keys resolve content-free tombstones after
delete/expiry and cannot recreate removed content.

Envelope review and payload review remain separate. Payload review acknowledges
both layers and advances the shared parent revision; an earlier envelope-only
review does not promote projected fields. Existing parent deletion and seven-day
evidence cleanup cascade to projection/report content. Current authority and
DB-clock content availability are checked through commit and return; audit
retention remains90 days. Declared clocks, source authenticity, device effects
and test acceptance never become proven merely through payload-schema validity.

See [the scoped workflow](95_local_trace_validation_workflow.md) and
[the detailed contract](specs/local_trace_payload_validation.md). Actual fresh52,
49→52 and51→52 migrations preserve legacy rows/receipts and copied053 failure
rolls back completely; this is disposable-database evidence, not normal activation.

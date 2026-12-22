# Data ownership and lifecycles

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

Store UTC RFC3339 timestamps; retain source timestamp, capture timestamp and monotonic sequence separately. Capture time determines ingestion ordering within a connection; source timestamps may be delayed or out of order. Logical simulation time drives fixture progression; network timeouts, leases, latency, quotas and station/routing time use monotonic wall time. Record clock mapping and seed in snapshots. Timestamp skew never silently reorders already committed evidence.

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
  Queued --> Cancelled: cancel before dispatch
  Running --> Passed: required checks pass
  Running --> Failed: assertion mismatch
  Running --> TimedOut: wall deadline
  Running --> InfrastructureError: execution dependency failure
  Running --> Cancelling: accepted cancel
  Cancelling --> Cancelled: bounded cleanup recorded
```

Skipped is produced by pre-execution applicability selection or per-case dependency skips. No selected cases means run Skipped. Aggregate policy: before terminalization, admitted cancel yields Cancelled; otherwise expired run deadline yields Timed Out; otherwise infrastructure failure yields Infrastructure Error; otherwise assertion failures yield Failed; all selected required checks pass yields Passed. Terminalization uses an atomic state/version check and event sequence. A late cancel cannot rewrite a completed run; cancellation acknowledged first cannot be rewritten as Passed by a late response. Cases preserve individual results regardless of aggregate outcome.

## Persistence, deletion and retention

Commit scope/state/outbox atomically; redact before persistent frame storage. Persist suite/fixture/target/schema/engine versions, seed, selected limits, trigger and source labels in the run snapshot. Run assertions store expected/actual typed values and evidence IDs; exports include completeness and retention expiry.

Proposed retention defaults and deletion windows are canonical in NFR-13. Retention expiry or authorized deletion tombstones the run, invalidates links/grants and removes frames, artifacts, derived indexes and cached excerpts. Audit retains minimal actor/action/resource IDs without private payload. Legal hold is not an assumed feature; enterprise hold policy requires approval. Backup expiry bounds residual data; restore reapplies tombstones before serving requests. Private imported traces are quarantined until sanitized, with a proposed 24 h upload expiry. Published sample data is synthetic and separately versioned.

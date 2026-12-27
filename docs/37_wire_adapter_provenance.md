# OCPP 1.6J adapter and original validation provenance

**Description:** DEV-015 implements the seven selected local OCPP actions with bounded RPC handling, original payload validation, connection-scoped capture order and explicit recovery evidence. It distinguishes schema validity, business outcomes, capture completeness and delivery uncertainty.

Status: **189 regression tests and 106 wire checks passed**. [Source/build evidence](planning/evidence/dev015-wire-adapter.json) and [focused consuming-screen review](planning/evidence/dev015-provenance-ui-review.json) record scope and limitations.

Qualification command: `python3 scripts/qualify_adapter.py`. The task register and linked evidence record the actual completed checks; this document alone does not accept a release.

## Selected behavior and pinned artifacts

The native adapter exchanges BootNotification, Heartbeat, StatusNotification, Authorize, StartTransaction, MeterValues and StopTransaction. Both charge-point and central-system roles execute under Perry against owned loopback fixtures. Every approved local schema is verified against the selected OCPP 1.6 edition 2 / April 2025 artifact manifest before validation. Later errata are not selected automatically.

The 56 cached schemas provide offline validation for 28 action pairs. That inventory does not imply live behavioral support for every action. A known action outside the seven-action subset receives NotSupported; an unknown action receives NotImplemented. Official schema bodies remain outside public browser assets and generated documentation.

Invalid values, types, missing required properties and extra properties retain separate safe fault categories. The original OCPP 1.6 wire spelling is `OccurenceConstraintViolation`. Business rejection may be a schema-valid normal reply or CALLERROR. An empty MeterValues array remains schema-valid because the approved artifact does not set a minimum array length; this does not fabricate an energy observation.

## Provenance and capture order

Transport revision `local-ocpp16-transport@3` records `captureOrdinal` within each connection epoch. This orders capture attempts. It is distinct from database row sequence, payload timestamps, socket delivery and counterpart execution. An outbound stored frame records intent and cannot establish delivery by itself.

Each capture includes `local-ocpp16-validation@2`, baseline identity and a validation kind. Payload-schema references contain the exact schema ID, cached relative path and artifact SHA256. CALLERROR identifies RPC-envelope validation with null payload schema fields. An unknown action identifies the absence of an action schema. `schemaFaultCode` describes the original invalid payload while the evidence policy omits unsafe body material.

API frames, bidirectional trace correlation, JSON exports and the native CLI expose the same metadata. Existing run/trace views label payload validation and error-envelope validation separately. A database sequence must never be presented as reconstructed network order.

Migration 029 adds nullable legacy fields without rewriting verdicts, timestamps or content. Missing historic provenance is explicitly LegacyUnavailable. New transport-revision runs with missing capture metadata or ordinal holes cannot satisfy the current complete-evidence gate. Duplicate ordinals and inconsistent stored shapes are rejected.

## Shutdown and recovery

Closing a connection rejects pending waits. Bounded capture draining waits for in-flight sink work and queued messages before evidence finalization. A drain timeout remains an explicit blocking condition. It cannot convert an uncertain command into a successful result.

Reconnect creates a fresh epoch. Tests deliberately issue a new command after closure, preserve the previous unanswered command and reject a stale response ID. The adapter does not automatically replay an uncertain side effect. Capture failures, malformed frames, capacity limits, cancellation and lease loss retain the existing bounded recovery contracts.

## Verification boundary

The selected-action matrix contains 59 cases: seven actions in both roles, positive/invalid request/invalid response/business outcomes, explicit reconnect, required/value faults, accepted empty arrays, duplicate starts, unsupported actions and delayed capture closure. Six database/API cases cover original schema metadata, connection reset, reports/CLI/traces, missing/invalid provenance, offline validation and legacy migration. The complete 35-case transport client matrix, eleven server checks and WebSocket smoke fixture remain separate recorded results.

Qualification also runs affected model, privacy, retention, job, capacity, identity, isolation, client and documentation regressions. All database mutations and transport peers are owned disposable fixtures. No application database receives fault injection.

These checks cover the pinned local macOS ARM64 stack. They do not establish TLS, external or physical charger interoperability, certification or whole SCN/AC/DX release acceptance. Existing accessibility carry-forward remains recorded independently.

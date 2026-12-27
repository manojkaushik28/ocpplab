# OCPP 2.0.1 control resources and durable event journals

**Description:** DEV-045's concrete server integration contract for original
model/suite definitions, explicit version-scoped operations, admitted run seals,
safe event persistence and retained evidence. It extends the shared workspace
store without reinterpreting legacy clients or 1.6 resources.

**Status: Partial — the selected five-action service and retained journal are
active in the real-account local application on schema049/local-v1.28.** Shared
worker, HTTP, generated clients and rendered journal checks have separate finite
evidence in the [journal contract](88_ocpp201_journal_projection_contract.md),
[fresh installation](planning/evidence/dev045-fresh-install.json) and
[normal activation](planning/evidence/dev045-journal-activation.json). The
[30-method storage checkpoint](planning/evidence/dev045-storage-execution.json)
is historical and did not activate the application by itself.
The [native validator](75_ocpp201_native_validation_contract.md),
[lifecycle rules](76_ocpp201_internal_lifecycle_contract.md), [integration ports](77_ocpp201_admission_and_evidence_contract.md)
and [console plan](78_ocpp201_console_and_results_contract.md) have separate scope.
The approved four device actions use a [separate implementation contract](specs/ocpp201_device_controls.md)
and receipt; they do not expand this five-action profile.

## Explicit version-scoped operations

Use the environment prefix `/v1/workspaces/{workspaceId}/environments/{environmentId}/ocpp201/`.
Separate operation families `models201`, `stations201`, `suites201` and `runs201`
provide the new version's definitions and results. Internal target discovery and
selected-payload validation also have explicit 201 operations. Each operation is
catalogued with closed original DTOs, exact current authority and a reviewed
UI/CLI/SDK/MCP disposition. New writes require the new operation grants; an old
frozen credential does not silently gain protocol execution.

Existing operation IDs and canonical 1.6 request bodies remain unchanged. Their
model, target, station, suite and run queries continue to select legacy/1.6 data;
a new-version ID does not enter a 1.6 executor or receive a fabricated 1.6 DTO.
New readers select the explicit 201 baseline. Shared workspace capacity and
retention count all relevant resources, with protocol-filtered counts labelled
separately from whole-environment quotas.

Reuse the scoped model/station/suite/run tables and their global workload and
fence controls. Give new definitions distinct identities, formats and protocol
values. Do not create an independent uncounted queue or bypass the existing
workspace concurrency, station ownership, run/step/cleanup and retention limits.

## Original definitions and admission

The first model format records title/description, kind, declared power/connector,
bounded vendor/model/firmware metadata and exactly EVSE1/connector1. It explicitly
pins `OCPP 2.0.1`, the selected baseline and `local-ocpp201-internal@1`. Those
declarations do not establish physical capability. Revisions have immutable
family/parent/fingerprint provenance and require the current parent.

The suite format is separate from `local-suite@4`. It records a title,
description, exact protocol/baseline/profile, the closed reference fixture and
1–32 typed local steps. It carries stable required assertion IDs, titles,
descriptions, step references, subjects and expected values. At least one
required assertion is selected. Assertions inspect actual retained event/wire
and lifecycle observations; no success is inferred from configuration alone.
The initial control format does not import a 1.6 graph, original-case claim,
authorization-catalog selection or CI/schedule contract implicitly.

Admission accepts exact saved station and suite revision IDs plus the bounded
seed. It verifies matching model, internal target, suite, fixture, validator and
profile before sockets; seals them with current authority and workload policy;
and commits the admitted run and private identity material atomically. Same-key
replay resolves that original admission and cannot change protocol/revisions.
Changing a binding or losing authority before dispatch blocks it. Required
assertion identity and actual evidence references remain immutable.

## Safe journal and private reconstruction material

The controller receives a mandatory durable event journal. Logical event cores
are immutable and commit before delivery. Attempts append prepared/written/
acknowledged/rejected/timeout observations with stable logical attempt identity;
they never rewrite an earlier core. Duplicate identical journal writes resolve
the original, while a conflicting body fails closed. Current lease/authority,
run phase and cleanup deadline are checked after acquiring the database fence.

Keep event and attempt metadata separate from private evidence payloads. Metadata
contains scope/run, logical identity, type/sequence, immutable fingerprint and
recording identity. Payloads contain sample quantities, logical timestamps and
delivery detail. Neither includes raw wire tokens, RPC IDs or transaction IDs.
An internal run-owned private seed reconstructs synthetic wire identifiers. It
is never part of public run snapshots, developer outputs, logs or exports.

The seed and private payloads are denied at source expiry and purged by the
actual retention worker. Permitted metadata cannot regenerate a removed private
payload. Replayed admission/journal receipts do not duplicate private contents.
Source reads, detail and export all recheck current scope, evidence authority and
retention. Missing source payload is unavailable, not an empty or zero event.

## Evidence and result integration

The owned execution bridge opens only a currently fenced, explicitly sealed
201 run whose original model, target, suite, station and validator still match.
It reads private reconstruction material inside that fence and refuses an
already-started wire/journal source; restarting the bridge never resumes a
transaction. Before each step and socket dispatch it rechecks current authority
and the exact admitted source. Steps execute once in authored order. A step
receipt contains the safe lifecycle observation and committed frame/core
references, never raw wire identities or private reconstruction material.
Disconnect/reconnect uses the same independent reference state and increasing
connection epochs. Logical advances use the controller's periodic schedule.
Closing the bridge drains capture and closes owned sockets; it never invents an
Ended event. Cleanup has one absolute monotonic budget of at most 30 seconds;
repeated calls replay the same completion or failure. Pending storage callbacks
check that deadline before and after their source work. Deadline expiry remains
uncertain even if owned work subsequently settles. Full result evaluation, lease renewal, capacity and terminal commit
remain the shared worker's responsibility. The bridge alone does not activate
an API operation or establish a passing run gate. Its integrated acceptance is
recorded only by the separate actual native/PG/socket checkpoints, not by the
bridge class or this specification alone.

Add narrow version-qualified frame constraints: the selected 201 baseline,
validation revision/schema identity, role/epoch/order and admitted validator
build must agree. Keep the original 1.6 constraint branch and historical rows
unchanged. Original validation precedes redaction; malformed or invalid content
is omitted rather than echoed. Raw internal callback data is ephemeral.

Recording completeness, RPC delivery, business acceptance, profile semantics,
required assertions, cleanup and the final run gate are separate observations.
No negative test response becomes an infrastructure error merely because it is
not Accepted. No passing assertion substitutes for missing source frames or an
unconfirmed transaction end. A worker loss preserves interruption and uncertain
outcome; it does not resume protocol execution automatically.

Version-specific run/event/trace/report DTOs use safe aliases and original
references. Keep old numeric transaction/reference-state DTOs on the old route.
Existing 1.6 session and cost projections remain explicitly unavailable for 201.
The generated developer catalog and UI capability become active only after the
integrated native/API/client/retention/recovery/browser checkpoint passes.

## Required integration acceptance

Check immutable/stale-parent/idempotent/conflicting definitions; foreign/mixed
version and old-grant denial before traffic; actual fenced journal durability and
failure; source authority lost during waits; raw-identity non-disclosure; expiry,
payload purge and restart; worker interruption and no replay; exact assertion/
frame/core reference integrity; preserved original rows/receipts/legacy behavior;
real-account developer parity; and the doc78 loading/recovery/accessibility
states. Recorded component checks retain the narrow scope of their linked
evidence; remaining integrated checks stay Not run. The doc76
lifecycle matrix, full release acceptance and external/physical/hosted gates also
remain independently applicable.

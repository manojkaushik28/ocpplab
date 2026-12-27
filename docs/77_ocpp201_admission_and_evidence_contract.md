# OCPP 2.0.1 admission, execution and evidence integration

**Description:** DEV-045 implementation boundaries for connecting the qualified
independent validator to a separate local station, internal counterpart and
version-qualified platform resources. It defines the shared interfaces before
parallel transport and lifecycle work, and prevents earlier 1.6 resources from
being relabelled as 2.0.1.

**Status: Implementation starting; platform admission, protocol execution and
all full lifecycle acceptance remain Not run.** The independent validator has
its own [167-test / 1,844-schema checkpoint](planning/evidence/dev044-native-validator.json).
The owner selected the exact baseline and the five internal actions already;
no repeated selection approval is required. Read the complete behavioral and
48-case acceptance rules in the [lifecycle contract](76_ocpp201_internal_lifecycle_contract.md).

## Parallel implementation and qualification order

1. Freeze original shared transport, clock, observation and journal interfaces.
   Implement the new peer/internal counterpart and the separate transaction
   state machine in disjoint files. Existing 1.6 modules stay on their current
   dispatch path.
2. Qualify actual owned native sockets and the selected schemas together in
   isolated fixtures. Record negotiation, compression/fragmentation, request
   correlation, registration, authorization, event sequences, retries, reconnect,
   cancellation and interrupted/uncertain outcomes. A generic WebSocket probe
   cannot fill an OCPP lifecycle case.
3. Add separate immutable model, target, fixture and suite definitions plus a
   discriminated admitted snapshot. Add narrowly versioned storage/capture
   constraints and current dispatch checks. Preserve all older rows, seals,
   receipts, DTOs and current result gates.
4. Integrate API/worker/editor/evidence/client projections and qualify a frozen
   product build. Only then advertise the exact executable subset. The normal
   app remains the qualified DEV-053 implementation until that checkpoint.

## Initial execution profile

Use `local-ocpp201-internal@1` with one owned virtual station, internal CSMS,
EVSE 1 and connector 1. The only ordinary request actions are BootNotification,
Heartbeat, Authorize, StatusNotification and TransactionEvent. Schema knowledge
of the other 59 action pairs grants no execution authority.

Keep the timing, registration, identity, transaction start/stop, offline delivery
and limits specified in doc76. The transport receives an explicitly provided
monotonic clock; qualify the actual Perry clock source before asserting timeout
behavior. Logical fixture time advances only the simulated schedule. Host clock
changes and physical-network timing are outside this local profile.

The first owned metering generator uses whole nonnegative Wh registers from
0 through 1,000,000,000 Wh. It can encode those exact fixture readings as Wh or
kWh with multiplier 0. Reject unsupported fractional-Wh authoring before
dispatch; do not round it. This narrows the original local generator, rather
than asserting that the normative numeric schema forbids fractional registers.
Injected schema-valid values and semantic/profile failures remain distinct.
Periodic samples use the selected five-second logical interval and the bounded
256-event journal. No power, phase, signed, clock-aligned or billing behavior is
introduced. DEV-053 cost projection remains the existing 1.6-only contract.

## Transport and observation boundary

The peer wraps an already owned socket and explicit role, station identity,
connection epoch, baseline and validator. URL text and payload shape never
select a protocol. The internal endpoint factory owns loopback binding and
subprotocol negotiation; it cannot accept a caller-supplied external target.

Serialize one outstanding CALL per direction, retain the global eight-request
ceiling and bound any local waiting queue. Original deadline/authority checks
apply before actual dispatch; queueing does not refresh the deadline. Fresh
attempt IDs are unique across this run's connections. Late, duplicate, unknown,
cross-direction or ambiguous replies cannot satisfy another request.

Observation callbacks distinguish an outbound write from an inbound receipt,
RPC success from business rejection and original schema validity from profile
semantics. Callbacks receive raw data only ephemerally inside the owned runtime;
they never log it automatically. Failed recording/lease/authority checks produce
an explicit incomplete source, rather than an invented successful capture.
Malformed and unknown-type handling follows doc76, including bounded diagnostics
and the errata's whole-message ignore rule.

## Transaction core and persistence boundary

The lifecycle controller owns registration, plug/authorization state, one active
transaction, sequence numbers, logical meter samples and the unacknowledged
event queue. The counterpart owns its independent accepted registration,
authorization decisions and observed transaction state. Neither reads the other's
private state to substitute for a missing wire response.

Persist an immutable logical event core before attempting delivery. A retry
keeps event type, original sequence/time, transaction identity and meter samples;
only the permitted delivery fields, including an offline flag transition, may
change. A durably Prepared dispatch intent consumes one of the three bounded attempt ordinals, including an ambiguous pre-write socket loss. A known-offline queue consumes none; its later retry uses the next ordinal. Record each actual write and acknowledgment separately. Do not mark a queued
or socket-written event acknowledged. A storage failure cannot silently drop an
event or permit a replacement transaction.

The production persistence port is mandatory. An in-memory fixture is identified
as such and cannot establish database durability. Store safe logical aliases,
immutable event data and correlation proofs; raw typed token/message/transaction
identities do not become public or durable evidence payloads. The central
integration must define any private reconstruction material explicitly and keep
it outside public DTOs/exports. Source redaction happens after original-wire
validation and before durable projections.

A worker loss terminalizes the original run as interrupted, preserving intent
and uncertainty. This first profile does not automatically resume a transaction
after a worker restart. Cleanup closes actual owned resources within the existing
budget. An Ended event needs a proved permitted semantic cause; process disposal
does not establish an acknowledged transaction end.

## Version-qualified platform admission

New definitions require an explicit protocol/baseline/profile and compatible
topology. Use new resource identities and revisions; never edit or reinterpret
seeded 1.6 definitions. A suite's steps/assertions must target the selected
version's states and events. A 1.6 StartTransaction/MeterValues/StopTransaction
graph cannot be translated by renaming its actions.

Admission seals the exact model/target/suite/fixture revisions, owner selections,
validator build/manifest/schema hashes, profile settings, logical clock seed,
typed identity policy and event-journal revision. Dispatch rechecks current
workspace/station/target authority and the selected validator's anchored source
at the documented lifecycle boundary. Rechecked source failure remains closed
until a successful source recheck; restoring a file alone grants no authority.

Additive storage constraints discriminate the old and new validation contexts.
Keep original 1.6 provenance immutable. New evidence must carry actual protocol,
baseline, role, epoch, original validation reference, recording completeness,
delivery/acknowledgment, semantic assertion and cleanup observations separately.
Existing 1.6-only session/cost projections explicitly remain unavailable for the
new protocol until independently implemented.

## Acceptance and capability gate

The doc76 lifecycle matrix remains authoritative and Not run until backed by
actual source-pinned native observations. Add integration tests for foreign or
mixed resource/version refusal before sockets, preserved legacy receipts/rows,
current-authority loss, source changes, capture redaction/gaps, journal failure,
worker loss, result/client parity and safe UI states. API discovery and public
claims remain unchanged until the exact integrated subset passes. Full protocol
support, certification, optional device profiles, physical/external/hosted access
and full release/accessibility acceptance remain separate.

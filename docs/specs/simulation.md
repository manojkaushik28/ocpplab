# Station simulation and reference CSMS

Status: Draft. Proposed owner: Simulation engineer. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## R0 charge interaction

This sequence is the intended 1.6J slice, subject to STD-01 verification. Each request/response pair has a connection-scoped message ID. Status and heartbeat surround the transaction; logical timing is separate from transport deadlines.

```mermaid
sequenceDiagram
  participant UI as Operator console
  participant API as Control API
  participant S as Virtual station
  participant C as Reference CSMS
  UI->>API: Start versioned seeded suite
  API->>S: Scoped run snapshot and lease
  S->>C: BootNotification CALL
  C-->>S: CALLRESULT Accepted
  S->>C: Heartbeat and StatusNotification
  C-->>S: Correlated responses
  S->>C: Authorize CALL
  C-->>S: CALLRESULT Accepted
  S->>C: StartTransaction CALL
  C-->>S: CALLRESULT native transaction ID
  S->>C: MeterValues CALL
  C-->>S: CALLRESULT
  S->>C: StopTransaction CALL
  C-->>S: CALLRESULT
  S-->>API: Assertions and correlated evidence
  API-->>UI: Terminal verdict and cleanup state
```

## FR-SIM-001 — Version station models and fleet topology

- Release / business need: R0 single; R2 fleet; [BR-02](../00_business_requirements.md#br-02--validate-station-behavior-repeatably).
- Prerequisites and inputs: Operator; generic AC/DC or immutable custom model, station ID, connectors, electrical limits, firmware metadata.
- Rules and success behavior: Map site → station → EVSE → connector in the domain; use explicit version adapters for 1.6 connector IDs. Validate unique identities, units and model limits before deployment. Bulk R2 deployment uses a bounded fleet template.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Invalid topology or capacity has field-level validation; no transport starts.
- Data effects: Model revisions, station records and deployment snapshot.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-01 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a valid profile and internal target, when created, then the station is visibly simulated and its model revision is retained.

## FR-SIM-002 — Connect and boot a virtual station

- Release / business need: R0 1.6J; R1 2.0.1; R2 2.1; [BR-02](../00_business_requirements.md#br-02--validate-station-behavior-repeatably).
- Prerequisites and inputs: Operator; assigned station, approved target, protocol adapter, boot fixture and timing.
- Rules and success behavior: Negotiate the selected transport/subprotocol, correlate CALL IDs per connection and apply accepted, pending and rejected boot outcomes from the pinned edition. Heartbeat/status use logical time; connection deadlines use wall time.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing ack times out visibly; reconnect uses bounded backoff and new connection epoch, never inventing acceptance.
- Data effects: Connection, boot state, heartbeat and frames.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-01 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an accepted boot fixture, when connected, then evidence shows boot request/response and the station becomes ready only after acceptance.

## FR-SIM-003 — Complete a version-specific charge

- Release / business need: R0 1.6J; R1/R2 2.x; [BR-01](../00_business_requirements.md#br-01--reach-a-first-test-result-quickly).
- Prerequisites and inputs: Ready station; plug/token fixture, connector, starting meter and duration.
- Rules and success behavior: Exercise plug/unplug, accepted and rejected authorization, local start/stop and periodic metering. R0 uses Authorize, StartTransaction, MeterValues and StopTransaction; 2.x uses independently reviewed TransactionEvent behavior. Rejected authorization must not create a transaction.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: A missing start/stop response leaves an explicit uncertain/reconciling state and bounded recovery; never silently duplicate a transaction.
- Data effects: Transaction, connector state, meter samples, linked frames.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-01 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given the seeded accepted token, when charge completes, then exactly one transaction has nondecreasing meter values and an acknowledged stop.

## FR-SIM-004 — Configure the reference CSMS

- Release / business need: R0; [BR-02](../00_business_requirements.md#br-02--validate-station-behavior-repeatably).
- Prerequisites and inputs: Operator; supported action and synthetic response/timing fixture.
- Rules and success behavior: Expose station/session state and configurable accepted/rejected/error/delay outcomes within declared coverage. Remote start/stop, reset and availability enter R1 after separate action review. Unsupported actions return a protocol-appropriate error, not success.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Schema-invalid response fixture is rejected before activation; deterministic delay may cause expected timeout.
- Data effects: Fixture revision, response events and reference state.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-02 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a rejected authorization fixture, when run, then the negative assertion passes and no charging transaction is created.

## FR-SIM-005 — Register and inspect physical lab hardware

- Release / business need: R1; [BR-06](../00_business_requirements.md#br-06--validate-physical-lab-devices-safely).
- Prerequisites and inputs: Assigned lab operator; enrolled station identity, staging environment and approved route.
- Rules and success behavior: Label physical source on inventory, detail and every evidence view. Permit state-changing actions only on assigned devices in authorized environments; record operator and action intent.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unassigned hardware action denied; offline hardware remains disconnected/unknown rather than simulated healthy.
- Data effects: Lab assignment, connection and action audit.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-06 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given assigned hardware, when it boots through staging, then its physical identity and upstream evidence are linked without duplicate commands.

## FR-SIM-006 — Evaluate optional station profiles

- Release / business need: R1/R2 subject to profile approval; [BR-02](../00_business_requirements.md#br-02--validate-station-behavior-repeatably).
- Prerequisites and inputs: Protocol lead approval; version, direction, action and profile-specific synthetic fixtures.
- Rules and success behavior: Review reservations, local auth/list, device configuration, diagnostics, firmware lifecycle, reset, availability and smart charging separately for each version. Pending profiles cannot be selected as supported.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unsupported profile blocked with coverage explanation; interrupted firmware/diagnostics show recoverable status and no implied device success.
- Data effects: Profile coverage rows and version-specific state evidence.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-19 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an unapproved smart-charging profile, when selected, then execution is blocked and the interface links planned coverage.

## FR-SIM-007 — Simulate site energy and EV arrivals

- Release / business need: R2; [BR-16](../00_business_requirements.md#br-16--evaluate-site-energy-behavior).
- Prerequisites and inputs: Operator; arrivals, state of charge, capacities, charging curves and site limits.
- Rules and success behavior: Use bounded logical-time steps; allocate power within site and connector limits and integrate energy with declared units. OCPP 2.1 bidirectional/DER flows require individually reviewed standards-linked fixtures.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Infeasible configuration fails validation; unsupported energy flows are not approximated as verified protocol behavior.
- Data effects: Site timeline, EV state and energy samples.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-14 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given simultaneous EV arrivals, when site demand exceeds its limit, then allocation respects limits and energy accounting remains consistent.

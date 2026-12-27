# Virtual stations, charging sessions and lab devices

**Description:** This specification defines how virtual station models connect, boot, authorize and complete charging sessions against a declared test backend. It also defines the later physical-lab and energy-model capabilities and the version boundaries that apply to them.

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

## FR-SIM-001 — Station models, connectors and fleet templates

- Description: Let an operator define a virtual station from a generic AC or DC profile or a versioned custom model. Validate its identity, topology, electrical limits and firmware metadata before creating it; later fleet templates use the same bounded model.

- Release / business need: R0 single; R2 fleet; [BR-02](../00_business_requirements.md#br-02--repeatable-charging-station-validation).
- Prerequisites and inputs: Operator; generic AC/DC or immutable custom model, station ID, connectors, electrical limits, firmware metadata.
- Rules and success behavior: Map site → station → EVSE → connector in the domain; use explicit version adapters for 1.6 connector IDs. Validate unique identities, units and model limits before deployment. Bulk R2 deployment uses a bounded fleet template.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Invalid topology or capacity has field-level validation; no transport starts.
- Data effects: Model revisions, station records and deployment snapshot.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-01 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a valid profile and internal target, when created, then the station is visibly simulated and its model revision is retained.

## FR-SIM-002 — Station connection, boot and heartbeat

- Description: Connect a virtual station to an approved counterpart using its selected OCPP version. Show transport and boot progress, process heartbeat and status behavior and expose rejected connections, missing responses and bounded reconnect attempts.

- Release / business need: R0 1.6J; R1 2.0.1; R2 2.1; [BR-02](../00_business_requirements.md#br-02--repeatable-charging-station-validation).
- Prerequisites and inputs: Operator; assigned station, approved target, protocol adapter, boot fixture and timing.
- Rules and success behavior: Negotiate the selected transport/subprotocol, correlate CALL IDs per connection and apply accepted, pending and rejected boot outcomes from the pinned edition. Fixture event progression uses logical time only for the internal simulated counterpart. Heartbeats and reconnect/transport deadlines on external or physical paths use wall time and the negotiated protocol interval; no accelerated physical traffic.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing ack times out visibly; reconnect uses bounded backoff and new connection epoch, never inventing acceptance.
- Data effects: Connection, boot state, heartbeat and frames.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-01 for 1.6J and SCN-19 for selected 2.x editions in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an accepted boot fixture, when connected, then evidence shows boot request/response and the station becomes ready only after acceptance.

## FR-SIM-003 — Charging session lifecycle and metering

- Description: Run a complete station charging session from plug and authorization through start, meter updates and stop. Keep connector state, native transaction identity and protocol evidence consistent, including rejected authorization and uncertain start or stop outcomes.

- Release / business need: R0 1.6J; R1/R2 2.x; [BR-01](../00_business_requirements.md#br-01--self-service-test-onboarding).
- Prerequisites and inputs: Ready station; plug/token fixture, connector, starting meter and duration.
- Rules and success behavior: Exercise plug/unplug, accepted and rejected authorization, local start/stop and periodic metering. R0 uses Authorize, StartTransaction, MeterValues and StopTransaction; 2.x uses independently reviewed TransactionEvent behavior. Rejected authorization must not create a transaction.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: A missing start/stop response leaves an explicit uncertain/reconciling state and bounded recovery; never silently duplicate a transaction.
- Data effects: Transaction, connector state, meter samples, linked frames.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-01 for 1.6J and SCN-19 for selected 2.x editions in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given the seeded accepted token, when charge completes, then exactly one transaction has nondecreasing meter values and an acknowledged stop.

## FR-SIM-004 — Reference CSMS response configuration

- Description: Provide an internal test backend with a declared set of supported responses and visible station and session state. Let operators select repeatable accepted, rejected, protocol-error and delayed outcomes for testing the station and scenario engine.

- Release / business need: R0; [BR-02](../00_business_requirements.md#br-02--repeatable-charging-station-validation).
- Prerequisites and inputs: Operator; supported action and synthetic response/timing fixture.
- Rules and success behavior: Expose station/session state and configurable accepted/rejected/error/delay outcomes within declared coverage. Remote start/stop, reset and availability enter R1 after separate action review. Unsupported actions return a protocol-appropriate error, not success.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Schema-invalid response fixture is rejected before activation; deterministic delay may cause expected timeout.
- Data effects: Fixture revision, response events and reference state.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-02 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a rejected authorization fixture, when run, then the negative assertion passes and no charging transaction is created.

## FR-SIM-005 — Physical lab charger registration and testing

- Description: Register and assign real lab chargers and allow them to use an approved reference or staging backend. Label their records as physical and restrict commands to the assigned devices, environments and operators.

- Release / business need: R1; [BR-06](../00_business_requirements.md#br-06--physical-lab-charger-validation).
- Prerequisites and inputs: Assigned lab operator; enrolled station identity, staging environment and either its assigned reference-CSMS connection or an approved staging route.
- Rules and success behavior: Allow enrolled R1 hardware to connect directly to the bounded reference CSMS or through the separately reviewed pass-through to a staging CSMS; neither path is available in R0. Label physical source on inventory, detail and every evidence view. Permit state-changing actions only on assigned devices in authorized environments; record operator and action intent.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unassigned hardware action denied; offline hardware remains disconnected/unknown rather than simulated healthy.
- Data effects: Lab assignment, connection and action audit.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-06 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given assigned hardware, when it boots through staging, then its physical identity and upstream evidence are linked without duplicate commands.

## FR-SIM-006 — Version-specific device and charging features

- Description: Enable device management, authorization, reservation, diagnostics, firmware and smart-charging features only for the OCPP versions and profiles that have been selected and reviewed. Show unsupported features clearly and retain version-specific evidence for accepted behavior.

- Release / business need: R1/R2 subject to profile approval; [BR-02](../00_business_requirements.md#br-02--repeatable-charging-station-validation).
- Prerequisites and inputs: Protocol lead approval; version, direction, action and profile-specific synthetic fixtures.
- Rules and success behavior: Review reservations, local auth/list, device configuration, diagnostics, firmware lifecycle, reset, availability and smart charging separately for each version. Pending profiles cannot be selected as supported.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unsupported profile blocked with coverage explanation; interrupted firmware/diagnostics show recoverable status and no implied device success.
- Data effects: Profile coverage rows and version-specific state evidence.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-19 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an unapproved smart-charging profile, when selected, then execution is blocked and the interface links planned coverage.

## FR-SIM-007 — EV arrival, state of charge and site power sharing

- Description: Model arriving vehicles, their battery state and charging demand within a simulated site. Allocate power within site and connector limits, track energy over time and use only the reviewed protocol energy-control functions.

- Release / business need: R2; [BR-16](../00_business_requirements.md#br-16--site-and-ev-energy-simulation).
- Prerequisites and inputs: Operator; arrivals, state of charge, capacities, charging curves and site limits.
- Rules and success behavior: Use bounded logical-time steps; allocate power within site and connector limits and integrate energy with declared units. OCPP 2.1 bidirectional/DER flows require individually reviewed standards-linked fixtures.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Infeasible configuration fails validation; unsupported energy flows are not approximated as verified protocol behavior.
- Data effects: Site timeline, EV state and energy samples.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-14 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given simultaneous EV arrivals, when site demand exceeds its limit, then allocation respects limits and energy accounting remains consistent.

## OCPP framing and version boundary

The R0 adapter must distinguish CALL, CALLRESULT and CALLERROR; correlate a response to the pending request by connection epoch and message ID before updating state. Record unsolicited, duplicate, malformed and late responses as diagnostics; never match an old epoch's ID to a new connection. A protocol error is not a successful business response. Synthetic negative fixtures must include a valid expected CALLERROR and unmatched/duplicate response IDs as well as accepted/rejected business payloads. Bound inbound frame size and in-flight requests under the selected engine profile; exact values require DEC-05 before execution.

Internal EVSE/connector entities do not imply identical wire topology across editions. The 1.6J adapter has an explicit station-scoped connector-ID mapping; 2.x retains its own EVSE/connector identifiers and transaction event sequence rules. Selected mappings, reconnect recovery and pending/rejected boot traffic restrictions must be reviewed against the pinned normative artifacts. A selected charge/action subset is not a claim to the complete standardized Core certification profile.

## Expanded fleet/model and energy contracts

[Fleet management](fleet_management.md) supplies model provenance, source-separated site/inventory views, bounded durable deployment jobs, detailed command state and synthetic authorization/tariff behavior. Runtime diagnostics expose sanitized reason classes and observed stages, never secrets or unscoped infrastructure logs. [Energy/extensions](energy_and_extensions.md) specifies qualified input-limit and observed-power experiments. These do not promote R2 capacity or optional smart-charging/Plug & Charge profiles into R0 support.

# OCPI roaming and reconciliation

Status: Draft. Proposed owner: CPO/eMSP integration owner. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## Onboarding and asynchronous outcome

The sequence shows product workflow boundaries, not a normative wire transcript. Exact method/role and credential exchange details come from the pinned edition. Module sync must complete before onboarding acceptance review.

```mermaid
sequenceDiagram
  participant I as Integrator
  participant P as Platform sandbox peer
  participant R as Approved remote sandbox peer
  I->>P: Select version, party and role
  P->>R: Discover versions and endpoints
  R-->>P: Offered version/module interfaces
  P-->>I: Review destinations and role contract
  I->>P: Approve enrolled peer configuration
  P->>R: Credentials exchange using secret references
  R-->>P: Exchange outcome
  P->>R: Sync supported core modules
  R-->>P: Paged records and protocol status
  I->>P: Execute permitted async command
  P->>R: Command and approved callback destination
  R-->>P: Immediate acceptance or rejection
  alt Callback within deadline
    R->>P: Final command outcome
    P-->>I: Final result and linked evidence
  else Missing callback
    P-->>I: Timed Out; preserve immediate response
  end
```

## FR-OCPI-001 — Discover and enroll bilateral peers

- Release / business need: R1 2.2.1; R2 2.1.1/2.3.0; [BR-07](../00_business_requirements.md#br-07--approve-roaming-partners-with-evidence).
- Prerequisites and inputs: Administrator enrollment; sandbox country/party identity, CPO/eMSP role, version and allowed endpoints.
- Rules and success behavior: Discover versions then version-specific endpoints. Record role and sender/receiver mapping per selected edition, not inferred from HTTP method. Approve returned endpoint destinations before use; bootstrap credentials via secret references.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Incompatible version, missing required module or disallowed discovered URL blocks onboarding.
- Data effects: Peer revision, discovery evidence and module-role contract.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-07 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given compatible sandbox peers, when discovered, then negotiated version and module directions are visible before credential exchange.

## FR-OCPI-002 — Rotate and revoke partner credentials

- Release / business need: R1; [BR-07](../00_business_requirements.md#br-07--approve-roaming-partners-with-evidence).
- Prerequisites and inputs: Administrator; peer, scoped bootstrap/active credential references and rotation policy.
- Rules and success behavior: Track bootstrap, exchange, active, rotating and revoked states. Activate new credential after confirmed exchange; bound overlap and revoke old reference. Recheck outbound requests/callbacks against peer policy.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Failed rotation retains last confirmed state until rollback/expiry; revoked credential cannot access modules.
- Data effects: Credential lifecycle events and redacted peer evidence.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-07 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given rotation failure, when retried, then no secret appears in frames and active/revoked state is unambiguous.

## FR-OCPI-003 — Synchronize core module data

- Release / business need: R1 2.2.1; R2 other versions; [BR-07](../00_business_requirements.md#br-07--approve-roaming-partners-with-evidence).
- Prerequisites and inputs: Integration operator; selected peer/module, sender/receiver role, pagination and incremental watermark.
- Rules and success behavior: Validate Locations/EVSEs/Connectors, Tokens, Tariffs, Sessions and CDRs with edition-specific schemas and business rules. Support pull paging and supported push directions, bounded retries and deduplication; advance watermark only after durable page application.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: OCPI response status and HTTP status evaluated separately; page failure retains prior watermark; conflicting updates surfaced for reconciliation.
- Data effects: Versioned module records, source timestamps, exchange IDs and sync checkpoints.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-07 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given duplicate and out-of-order session updates, when synchronized, then no duplicate final CDR is created and conflict evidence is retained.

## FR-OCPI-004 — Track asynchronous command results

- Release / business need: R1; [BR-07](../00_business_requirements.md#br-07--approve-roaming-partners-with-evidence).
- Prerequisites and inputs: Operator; approved peer, permitted command, response URL and deadline.
- Rules and success behavior: Record transport acknowledgment, immediate command acceptance and final callback as separate outcomes. Bind callback to peer/command and allowlisted destination. Dedupe callback IDs and preserve late evidence without rewriting terminal timeout.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Immediate acceptance is not final success; no callback → Timed Out; rejected callback identity denied.
- Data effects: Command state, request/callback frames and final outcome.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-08 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given immediate acceptance but no callback, when deadline expires, then the final outcome is Timed Out and the initial response remains visible.

## FR-OCPI-005 — Reconcile charger sessions and CDRs

- Release / business need: R1 basic; R2 expanded; [BR-15](../00_business_requirements.md#br-15--reconcile-charging-and-roaming-outcomes).
- Prerequisites and inputs: QA; linked OCPP transaction, Session, CDR, tariff revision, currency and rounding policy.
- Rules and success behavior: Compare energy conversion, timestamps, final state, tariff periods, decimal totals/tax and duplicate updates. Use decimal minor-unit rounding per fixture/currency; preserve tariff version applied at session time. No payments or settlement performed.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing source, energy mismatch or inconsistent totals fails a named assertion rather than inventing balanced values.
- Data effects: Cross-protocol correlation graph and reconciliation assertions.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-13 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a duplicated CDR and changed tariff revision, when reconciled, then duplicate suppression and tariff mismatch have explicit evidence.

## FR-OCPI-006 — Evaluate hub and optional modules

- Release / business need: R2 subject to profile approval; [BR-07](../00_business_requirements.md#br-07--approve-roaming-partners-with-evidence).
- Prerequisites and inputs: Protocol lead; topology, version and separately approved module profile.
- Rules and success behavior: Assess hub routing identities, HubClientInfo and ChargingProfiles by version. 2.3.0 separately packaged Bookings/Payments and edition-specific Invoice Reconciliation require independent scope decisions. None is implied by core version selection.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unknown optional modules reported unsupported; no automatic payment or booking traffic.
- Data effects: Profile assessment, module coverage and topology fixture.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-20 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a bilateral core-only peer, when a hub or booking capability is requested, then planned/inapplicable status is shown and no unsupported request is sent.

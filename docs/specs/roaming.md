# OCPI partner onboarding and roaming validation

**Description:** This specification defines sandbox CPO and eMSP partner setup, credential management, data synchronization and asynchronous commands. It explains how roaming records and charging evidence are reconciled under an explicitly selected OCPI version and module set.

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

## FR-OCPI-001 — Roaming peer discovery and registration

- Description: Set up a bilateral sandbox partner for a selected CPO or eMSP role and OCPI version. Discover the partner’s supported interfaces, approve the returned destinations and record the agreed version and module responsibilities before registration proceeds.

- Release / business need: R1 2.2.1; R2 2.1.1/2.3.0; [BR-07](../00_business_requirements.md#br-07--roaming-partner-onboarding).
- Prerequisites and inputs: Administrator enrollment; sandbox country/party identity, CPO/eMSP role, version and allowed endpoints.
- Rules and success behavior: Discover versions then version-specific endpoints. Record role and sender/receiver mapping per selected edition, not inferred from HTTP method. Approve returned endpoint destinations before use; bootstrap credentials via secret references.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Incompatible version, missing required module or disallowed discovered URL blocks onboarding.
- Data effects: Peer revision, discovery evidence and module-role contract.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-07 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given compatible sandbox peers, when discovered, then negotiated version and module directions are visible before credential exchange.

## FR-OCPI-002 — Partner credential rotation and revocation

- Description: Manage partner credentials through initial exchange, active use, rotation and revocation without exposing secret values. Show the last confirmed generation and any exchange uncertainty so a failed rotation cannot silently appear successful.

- Release / business need: R1; [BR-07](../00_business_requirements.md#br-07--roaming-partner-onboarding).
- Prerequisites and inputs: Administrator; peer, scoped bootstrap/active credential references and rotation policy.
- Rules and success behavior: Track bootstrap, exchange, active, rotating and revoked states. Activate new credential after confirmed exchange; bound overlap and revoke old reference. Recheck outbound requests/callbacks against peer policy.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Failed rotation retains last confirmed state until rollback/expiry; revoked credential cannot access modules.
- Data effects: Credential lifecycle events and redacted peer evidence.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-07 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given rotation failure, when retried, then no secret appears in frames and active/revoked state is unambiguous.

## FR-OCPI-003 — Roaming module synchronization

- Description: Exchange the selected location, token, tariff, session and charge-detail data with an approved peer. Respect version-specific module direction, pagination and update rules, and make incomplete synchronization, duplicates and conflicting records visible.

- Release / business need: R1 2.2.1; R2 other versions; [BR-07](../00_business_requirements.md#br-07--roaming-partner-onboarding).
- Prerequisites and inputs: Integration operator; selected peer/module, sender/receiver role, pagination and incremental watermark.
- Rules and success behavior: Validate Locations/EVSEs/Connectors, Tokens, Tariffs, Sessions and CDRs with edition-specific schemas and business rules. Support pull paging and supported push directions, bounded retries and deduplication; checkpoint each applied page for retry, but advance the completed synchronization window only after every page and any invalid-record handling is durably accounted for. A failed page cannot move the successful window past missing records.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: OCPI response status and HTTP status evaluated separately; page failure retains prior watermark; conflicting updates surfaced for reconciliation.
- Data effects: Versioned module records, source timestamps, exchange IDs and sync checkpoints.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-07 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given duplicate and out-of-order session updates, when synchronized, then imported records are deduplicated by peer/version/module/native identity, older updates do not overwrite newer state, and conflicting records retain evidence.

## FR-OCPI-004 — Asynchronous roaming command tracking

- Description: Track a roaming command from its initial request through the peer’s immediate response and later callback. Keep peer acceptance, final command result, local timeout and independently observed charging state separate and correlated.

- Release / business need: R1; [BR-07](../00_business_requirements.md#br-07--roaming-partner-onboarding).
- Prerequisites and inputs: Operator; approved peer, permitted command, response URL and deadline.
- Rules and success behavior: Record transport acknowledgment, immediate command acceptance and final callback as separate outcomes. Bind callback to peer/command and allowlisted destination. Correlate a callback using the command-specific response URL and authenticated peer; do not require an invented callback-ID field in the OCPI body. Dedupe repeated results by internal command identity plus recorded result, flag conflicting repeats and preserve late evidence without rewriting terminal timeout.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Immediate acceptance is not final success; no callback → Timed Out; rejected callback identity denied.
- Data effects: Command state, request/callback frames and final outcome.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-08 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given immediate acceptance but no callback, when deadline expires, then the final outcome is Timed Out and the initial response remains visible.

## FR-OCPI-005 — Transaction, Session and CDR reconciliation

- Description: Compare a linked charger transaction, OCPI Session and charge detail record using their energy, timestamps, tariff references and test totals. Report differences as named assertions and retain the source records needed to explain rounding, duplicates or corrections.

- Release / business need: R1 basic; R2 expanded; [BR-15](../00_business_requirements.md#br-15--charging-and-roaming-record-reconciliation).
- Prerequisites and inputs: QA; linked OCPP transaction, Session, CDR, tariff revision, currency and rounding policy.
- Rules and success behavior: Compare energy conversion, timestamps, final state, tariff periods, decimal totals/tax and duplicate updates. Use decimal minor-unit rounding per fixture/currency; preserve tariff version applied at session time. No payments or settlement performed.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing source, energy mismatch or inconsistent totals fails a named assertion rather than inventing balanced values.
- Data effects: Cross-protocol correlation graph and reconciliation assertions.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-13 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a duplicated CDR and changed tariff revision, when reconciled, then duplicate suppression and tariff mismatch have explicit evidence.

## FR-OCPI-006 — Hub topology and optional module qualification

- Description: Assess hub routing and optional OCPI modules separately from the bilateral core integration. Enable a topology or module only after its version, role, interface and required fixtures have been selected and reviewed.

- Release / business need: R2 subject to profile approval; [BR-07](../00_business_requirements.md#br-07--roaming-partner-onboarding).
- Prerequisites and inputs: Protocol lead; topology, version and separately approved module profile.
- Rules and success behavior: Assess hub routing identities, HubClientInfo and ChargingProfiles by version. 2.3.0 separately packaged Bookings/Payments and edition-specific Invoice Reconciliation require independent scope decisions. None is implied by core version selection.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unknown optional modules reported unsupported; no automatic payment or booking traffic.
- Data effects: Profile assessment, module coverage and topology fixture.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-20 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a bilateral core-only peer, when a hub or booking capability is requested, then planned/inapplicable status is shown and no unsupported request is sent.

## Edition-specific synchronization and command contract

For 2.2.1, implement bounded offset/limit paging, preserve filters in next links and use the specified inclusive `date_from` / exclusive `date_to` boundaries. Validate every returned next URL under destination policy. Persist valid objects and diagnostics for invalid ones without silently declaring a complete window; rerun/reconcile a changing page set with a bounded retry budget. Keep this OCPI offset model separate from the platform API's cursor pagination. [Official transport/pagination contract](https://github.com/ocpi/ocpi/blob/release-2.2.1-bugfixes/transport_and_format.asciidoc).

A 2.2.1 command's immediate response includes a peer-declared timeout in seconds. Record it separately from the local step/run deadline; callbacks use the unique response URL rather than a required callback ID in the result body. The final command result is still distinct from independently observed Session/energy state. Do not re-send a physical command merely because a callback is missing. [Official Commands contract](https://github.com/ocpi/ocpi/blob/release-2.2.1-bugfixes/mod_commands.asciidoc).

An identical repeated CDR does not create a second imported record. A different payload with the same native CDR identity is a conflict, not a mutable update. For the 2.2.1 profile, corrections use its separate credit-CDR mechanism where selected; no settlement is performed. Maintain original tariff/time/energy references. [Official CDR lifecycle](https://github.com/ocpi/ocpi/blob/release-2.2.1-bugfixes/mod_cdrs.asciidoc). The 2.1.1/2.3.0 adapters need independent field/lifecycle review; do not project this contract blindly across versions.

Credential generations retain peer identity and the exact version-specific authorization-header encoding rule. Bootstrap credentials permit only the selected edition's discovery/registration flow, not normal module access. Failed/ambiguous rotation exposes both the last confirmed local generation and peer-confirmation uncertainty; revocation blocks new work. An R2 assistant or comparison feature must not gain credential/target rights from roaming evidence.

## FR-OCPI-007 — Deterministic roaming dataset generation

- Description: Generate bounded, clearly synthetic roaming data with valid relationships for selected party roles and protocol versions.

- Release / business need: R2; [BR-24](../00_business_requirements.md#br-24--catalog-based-fleet-deployment-and-lifecycle-control).
- Prerequisites and inputs: Party/version, seed, bounded per-module counts, preset and selected local sandbox.
- Rules and success behavior: Generate dependent Locations/EVSEs/Connectors/Tokens/Tariffs/Sessions/CDRs in dependency order; same seed/input revisions yield repeatable identities. Mark every generated object and permit safe preview/clear. Generation never implicitly publishes to a partner or overwrites captured data.
- Permission: Administrator-approved dataset generation; permitted readers can preview.
- Failure and recovery: Invalid edition/dependency/count fails before commit; conflicts with non-sample records are refused; partial generation is recoverable and labeled.
- Data effects: Dataset manifest, generated object references, seed/revision and audit.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-37 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Repeated input is idempotent; unrelated live/captured rows survive clear; zero outbound partner requests occur without a separate authorized publication.

## FR-OCPI-008 — Roaming delivery queues and resubmission evidence

- Description: Expose the delivery state of published roaming objects without confusing queue acceptance with peer acceptance or session outcome.

- Release / business need: R1; [BR-07](../00_business_requirements.md#br-07--roaming-partner-onboarding).
- Prerequisites and inputs: Authorized peer operation, object/revision, delivery destination, idempotency and retry policy.
- Rules and success behavior: Track queued/sending/retrying/accepted/refused/expired states with attempt/correlation/next-try metadata and independent run verdict. Provide filtered history, exact-revision retry, reviewed rebuild-from-current-data and cancellation semantics; preserve accepted delivery evidence even when queues empty.
- Permission: Roaming operator may inspect; approved publisher/admin may retry or cancel within peer policy.
- Failure and recovery: Conflicting duplicates or refusal remain visible; a retry cannot mutate an immutable CDR or redirect to an unapproved endpoint.
- Data effects: Delivery/attempt states, object revision, peer responses and audit.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-37 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: A 202/local queue receipt is not peer success; repeated requests deduplicate; resubmitting a changed object is a new explicit reviewed revision.

## FR-OCPI-009 — Role-aware roaming workflows and optional extensions

- Description: Author and run bounded roaming workflows whose steps, callbacks and data dependencies match the selected role, edition and explicitly enabled extension.

- Release / business need: R1 core; R2 optional profiles/extensions; [BR-07](../00_business_requirements.md#br-07--roaming-partner-onboarding).
- Prerequisites and inputs: Peer role/version, saved workflow/fixture, allowed operations and authorization reference where that edition supports it.
- Rules and success behavior: Offer push/pull/command/wait-session/wait-result/check-CDR steps with version-specific correlation and typed variables. Disable incompatible templates and distinguish immediate command acceptance from final result/session/CDR. Hub modules, charging profiles and any booking extension need their own namespace, artifact and capability contract.
- Permission: Authorized operator with peer/target grant; confirmation shows actual outbound steps and budget.
- Failure and recovery: Unfinished handshake, wrong role, missing correlation or timeout produces explicit nonpassing state; legacy versions cannot borrow later fields.
- Data effects: Workflow/run/step revisions, callbacks, session/CDR links and capability flags.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-37 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Role/version filtering is enforced server-side; command acceptance alone cannot pass end-to-end checks; proprietary bookings never appear as an official OCPI module.

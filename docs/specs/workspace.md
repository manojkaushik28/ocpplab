# Workspace and environments

Status: Draft. Proposed owner: Workspace administrator. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-WS-001 — Seed and isolate workspaces

- Release / business need: R0; [BR-04](../00_business_requirements.md#br-04--protect-each-teams-test-assets).
- Prerequisites and inputs: Authenticated membership; organization/project/environment selection.
- Rules and success behavior: Scope every database query, stream, artifact and object-store key to server-derived membership. Seed one synthetic project, environment and internal target per workspace.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Deny foreign IDs with a non-enumerating response; no partial mutation.
- Data effects: Membership, environment and audit records.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-04 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given two workspaces, when a foreign run or export URL is used, then access is denied and no data leaks.

## FR-WS-002 — Manage membership and service identities

- Release / business need: R0; [BR-04](../00_business_requirements.md#br-04--protect-each-teams-test-assets).
- Prerequisites and inputs: Administrator; invitation email, role, scope or API credential request.
- Rules and success behavior: Invitation is single-use and expires after proposed 72 h. Only administrators change roles; prevent removal of the last administrator. Service credentials have explicit scope, expiry and revocation.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Expired invitation or revoked identity cannot access UI/API/streams.
- Data effects: Invitation, membership and credential reference; auditable changes.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-04 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a revoked service identity, when it requests a run or export, then it is denied even through an existing session.

## FR-WS-003 — Enroll approved targets

- Release / business need: R0 internal; R1 external; [BR-05](../00_business_requirements.md#br-05--keep-test-traffic-within-authorized-boundaries).
- Prerequisites and inputs: Administrator enrollment; protocol, endpoint, environment, owner and credential reference.
- Rules and success behavior: Internal seeded target requires no external credentials. External enrollment records authorization attestation and allowed destination; operator cannot self-approve. Validate destination at dispatch and connection time under security policy.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unapproved, expired, changed or disallowed target is rejected before any traffic.
- Data effects: Immutable target revisions and approval audit.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-05 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an approved target whose endpoint changes, when execution is requested, then fresh approval is required.

## FR-WS-004 — Enforce quotas, retention and exports

- Release / business need: R0; [BR-11](../00_business_requirements.md#br-11--bound-cost-and-resource-consumption).
- Prerequisites and inputs: Administrator policy; duration, stations, storage, retention and export scope.
- Rules and success behavior: Reserve capacity atomically before queue admission; meter wall-clock online/routing seconds and peak concurrency. Warn at proposed 80%; reject at 100%; release reservations after bounded cleanup. Apply retention to blobs and indexes.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Quota race admits no excess work; failed export exposes no unsigned or foreign object.
- Data effects: Usage ledger, reservations, retention policy and scoped artifact.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-17 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given simultaneous requests for one remaining slot, when admitted, then only one runs and cancellation releases its slot.

## FR-WS-005 — Evaluate enterprise deployment entitlements

- Release / business need: R2; [BR-22](../00_business_requirements.md#br-22--serve-enterprise-governance-needs).
- Prerequisites and inputs: Approved deployment profile; SSO/provisioning, residency, audit and entitlement configuration.
- Rules and success behavior: Offer private runners and dedicated environments only for approved profiles; enforce region and identity lifecycle consistently. Display usage units independently from unapproved prices.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing identity/region policy blocks profile activation; no fabricated pricing or SLA.
- Data effects: Deployment profile, entitlement revision and admin audit.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-22 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a selected residency boundary, when an export or backup is created, then it stays in the approved boundary.

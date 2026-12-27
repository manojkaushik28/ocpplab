# Workspace and environment management

**Description:** This specification defines workspace setup, member and service access, approved test destinations and resource controls. It explains how teams share the platform while preserving their project and environment boundaries.

Status: Draft. Proposed owner: Workspace administrator. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-WS-001 — Workspace creation and data isolation

- Description: Provide a workspace with a project, test environment and internal reference target so a team can begin testing. Enforce the same organization, project and environment boundaries for every record, search result, event stream and stored artifact.

- Release / business need: R0; [BR-04](../00_business_requirements.md#br-04--workspace-and-project-access-control).
- Prerequisites and inputs: Authenticated membership; organization/project/environment selection.
- Rules and success behavior: Scope every database query, stream, artifact and object-store key to server-derived membership. Seed one synthetic project, environment and internal target per workspace.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Deny foreign IDs with a non-enumerating response; no partial mutation.
- Data effects: Membership, environment and audit records.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-04 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given two workspaces, when a foreign run or export URL is used, then access is denied and no data leaks.

## FR-WS-002 — Member invitations, roles and service identities

- Description: Allow administrators to invite members, assign scoped roles and manage identities used by automation. Expired invitations and revoked access must stop further use, and a workspace must retain at least one administrator.

- Release / business need: R0; [BR-04](../00_business_requirements.md#br-04--workspace-and-project-access-control).
- Prerequisites and inputs: Administrator; invitation email, role, scope or API credential request.
- Rules and success behavior: Invitation acceptance is single-use and recipient/membership-revision bound; retry never reapplies an old role. Local links retain their existing seven-day expiry and display the server expiry; the 72-hour hosted policy remains proposed. Only administrators change roles; serialize changes to prevent removal of the last active administrator. Service credentials have explicit scope, role ceiling, expiry, generation and durable revocation. Membership/access or MFA-policy changes revoke existing grants, and remove/restore cannot revive admitted work. Recheck session/owner assurance and exact scope before new dispatch; preserve bounded run-owned cleanup.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Expired invitation or revoked identity cannot access UI/API/streams.
- Data effects: Invitation, membership and credential reference; auditable changes.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-04 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a revoked service identity, when it requests a run or export, then it is denied even through an existing session.

## FR-WS-003 — Test target registration and approval

- Description: Maintain a register of the systems that a workspace is allowed to test. Store approved destination and credential references as versioned configuration, and block execution when that configuration is missing, changed, expired or no longer authorized.

- Release / business need: R0 internal; R1 external; [BR-05](../00_business_requirements.md#br-05--authorized-test-execution).
- Prerequisites and inputs: Administrator enrollment; protocol, endpoint, environment, owner and credential reference.
- Rules and success behavior: Internal seeded target requires no external credentials. External enrollment records authorization attestation and allowed destination; operator cannot self-approve. Validate destination at dispatch and connection time under security policy.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unapproved, expired, changed or disallowed target is rejected before any traffic.
- Data effects: Immutable target revisions and approval audit.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-05 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an approved target whose endpoint changes, when execution is requested, then fresh approval is required.

## FR-WS-004 — Usage limits, retention and export controls

- Description: Apply the workspace’s approved capacity and storage limits before admitting work and continue accounting for usage during execution. Show approaching limits, release reservations after bounded cleanup and apply the selected retention and export policy.

- Release / business need: R0; [BR-11](../00_business_requirements.md#br-11--usage-limits-and-cost-visibility).
- Prerequisites and inputs: Administrator policy; duration, stations, storage, retention and export scope.
- Rules and success behavior: Reserve capacity atomically before queue admission; meter wall-clock online/routing seconds and peak concurrency. Warn at proposed 80%; reject at 100%; release reservations after bounded cleanup. Apply retention to blobs and indexes.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Quota race admits no excess work; failed export exposes no unsigned or foreign object.
- Data effects: Usage ledger, reservations, retention policy and scoped artifact.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-17 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given simultaneous requests for one remaining slot, when admitted, then only one runs and cancellation releases its slot.

## FR-WS-005 — Enterprise deployment and access policies

- Description: Apply the access, deployment, data-location and entitlement controls selected for an enterprise profile. Keep unsupported or unapproved options unavailable rather than presenting a proposed enterprise feature as delivered.

- Release / business need: R2; [BR-22](../00_business_requirements.md#br-22--enterprise-deployment-and-governance).
- Prerequisites and inputs: Approved deployment profile; SSO/provisioning, residency, audit and entitlement configuration.
- Rules and success behavior: Offer private runners and dedicated environments only for approved profiles; enforce region and identity lifecycle consistently. Display usage units independently from unapproved prices.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing identity/region policy blocks profile activation; no fabricated pricing or SLA.
- Data effects: Deployment profile, entitlement revision and admin audit.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-22 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a selected residency boundary, when an export or backup is created, then it stays in the approved boundary.

### Local workload reservation contract

Local R0 reserves a station when a run is queued, then acquires executing capacity under the workspace lock before Running. Queueing does not consume one of the two concurrently executing slots. Online capacity is acquired before opening the owned transport, with a maximum of ten concurrent online reservations per workspace. Terminal execution releases its executing slot once; confirmed transport closure releases online capacity. Uncertain ownership remains visible and conservatively reserved through the existing 30-second cleanup bound before reconciliation. Operational durations are observations for the local lab; no commercial rate, invoice or proposed warning threshold is activated. Existing five-minute run, 30-second step, two-minute queue, seven-day evidence and 90-day audit policies remain in force.

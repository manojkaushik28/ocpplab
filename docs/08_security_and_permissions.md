# Security, roles and access control

**Description:** This document defines who may read data, configure a workspace and execute tests, including the extra controls for physical devices and external destinations. It also specifies credential handling, redaction, audit and revocation behavior needed to keep test activity within its approved scope.

Status: Draft. Owner: Security/platform lead. Product tests are limited to explicitly authorized engineering environments. No external charging or roaming test connection is in R0. Public-site enquiry delivery, if explicitly configured, is a separate destination-limited service integration; default is unconfigured. Standard TLS, identity, secret storage and session libraries must be selected through DEC-02/04; secrets never enter code, fixtures, logs or build caches.

## RBAC and scope

The base roles are Viewer, Operator and Administrator. Operator includes scoped Viewer reads; Administrator includes scoped Operator rights. “Editor” is not an additional role. Public website/demo/enquiry reads require no workspace role; their endpoint-specific validation/rate limits still apply. Roles are cumulative only where shown. Every grant is bounded by workspace/project/environment and API credential scope. Administrator does not bypass target/device approval. Viewer export requires an explicit export entitlement; the table indicates eligibility. Lab Operator and Performance Operator are additive assigned roles, not automatically granted to every Operator.

| Action | Viewer | Operator | Administrator | Lab Operator | Performance Operator | Service identity |
| --- | --- | --- | --- | --- | --- | --- |
| Read scoped stations/runs/frames | Yes | Yes | Yes | Assigned scope | Assigned scope | Explicit read scope |
| Export/share redacted evidence | With entitlement | With entitlement | With entitlement | Assigned + entitlement | Assigned + entitlement | Explicit export scope |
| Edit suites/models/synthetic examples | No | Yes | Yes | With Operator | With Operator | Explicit edit scope |
| Run/cancel simulated checks | No | Yes; own/team policy | Yes | With Operator | With Operator | Explicit run/cancel scope |
| Enroll/approve targets; manage credentials | No | No | Yes | Draft request only | Draft request only | Not by default |
| Register lab assignment / approve route | No | No | Yes; independent review | Draft own assigned routes | No | Not by default |
| Apply route / command physical device | No | No | Only with Lab Operator assignment | Yes, assigned + approved | No | Explicit lab grant only, R1 review |
| Start load experiment | No | No | Only with Performance assignment | No | Yes, approved budget | Explicit performance grant only |
| Invite/change roles/limits/retention | No | No | Yes | No | No | Not by default |
| Read-only assistant evidence access | Same readable evidence | Same | Same | Assigned | Assigned | Explicit read scope |

Operators may cancel their runs; administrators may cancel any run in scope; team-wide cancellation is a proposed explicit permission. Route author cannot approve their own external route change. API and UI enforce the same policy; hiding a button is not enforcement. Direct record links, event subscriptions, search results and download URLs reauthorize. Revocation closes or rechecks active streams within NFR-05. Record deny audit without revealing foreign metadata.

## Target authorization and egress

Enrollment records owner attestation, test purpose, environment, destination scheme/host/port/IP policy, protocol/version, credential reference, validity and approval. Any destination or credential-scope change creates a new revision requiring review. Public demo never takes an arbitrary endpoint. Offline replay has no send adapter and denied network access. Reference CSMS uses internal-only routing.

External execution permits only approved HTTPS/WSS destinations with established TLS validation. Revalidate resolved destination at connection and reconnect, and after discovery. Deny loopback, link-local, metadata and private ranges by default; opted-in private runners may allow exact approved lab ranges without granting general network access. Prevent DNS rebinding by binding approved address checks to connection. Disable redirects for control/protocol requests; a redirect is a visible policy error. OCPI-discovered URLs and callback destinations are separate approved resources; never trust peer-provided URLs automatically.

Review endpoint and credential rotation, route drain/rollback, and upstream outage before R1. No duplicate physical command replay or differential fan-out. Unknown physical state quarantines device from further action until reconciled. All jobs need wall deadlines, rate/concurrency budgets, cancellation and bounded cleanup.

## Identity, redaction and audit

R0 local access mode was approved by the user on 2026-12-22: seeded Admin, Engineer and Viewer identities. Admin/Engineer are interface labels for Administrator/Operator in the existing RBAC matrix. Development identities must be unavailable outside explicit local mode; all server-side record/action permissions still apply. Real registration and hosted identity are deferred until remote access is introduced.

Use provider-backed sessions for hosted deployment; local seeded identities must be visibly development-only and refused in hosted mode. Service credentials are scoped, expiring, revocable and stored only as references. Secrets are resolved at the authorized transport boundary; runner lease cannot widen credential scope. TLS/private-key handling uses established libraries and platform stores.

Redact authorization headers, bearer/OCPI credentials, token/idTag identifiers, cookies, signed URLs and sensitive vendor fields before durable storage. Use consistent synthetic aliases within a run for correlation, avoiding plain hashes of low-entropy identifiers. Default exports include no raw credential or customer identity. When payload cannot be safely parsed/redacted, store safe metadata and a gap marker; block raw export. Keep raw imported bytes volatile; quarantine only sanitized candidates with bounded access and expiry. Audit invitation/role changes, target/credential revisions, route review/apply, execution/cancel, exports/grants, retention changes, runner enrollment and denial events. Audit includes actor/service identity, scope, resource/revision, request ID, timestamp and result; no secrets.

## Threats and verification

| Threat | Control and required evidence |
| --- | --- |
| Foreign record/stream/export access | Server scope derivation and two-workspace SCN-04/17 |
| Arbitrary destination or malicious discovery URL | Deny-default target policy, no redirects, dispatch-time validation; SCN-05 |
| Run flood or runaway suite | Atomic reservation, budget checks, lease fencing and stop thresholds; SCN-17/24 |
| Secret in raw frames/error messages | Canary redaction, parser failure closed, scoped exports; SCN-17 |
| Duplicate command after timeout | Operation correlation, uncertainty state, no blind physical retries; SCN-06/09 |
| Untrusted trace instructions influencing assistant | Treat evidence as data, read-only tools and scoped citations; SCN-16 |
| Stolen/expired runner lease | Short-lived identity, job/target scope, fencing and revocation; SCN-15 |

Security review is a release gate for external traffic and hosted identity; it is not a certification claim or permission to test unrelated systems.

## Dispatch, revocation and quota recovery

Recheck membership/service scope, environment, target revision/approval, device assignment and lease immediately before each side-effecting dispatch, not only at admission or reconnect. A revoked target or identity stops new steps and enters bounded cleanup; the active run records the policy interruption separately from any observed business assertion. Existing read streams reauthorize within NFR-05; mutations do not inherit that 60-second cache allowance.

Cancellation admission authorizes cleanup for that run's already-owned resources, not arbitrary device actions. Cleanup after revocation uses a narrowly scoped service cleanup grant with the same target/device boundary and deadline; an explicit target emergency deny blocks even cleanup traffic and leaves the physical state quarantined. Releasing a logical concurrency reservation does not mark a still-open physical connection safe or erase ongoing station/routing usage. Resource accounting follows observation until closure/reconciliation and cannot create a second command owner.

The hosted routing service may reach only its explicitly configured staging network allowlist. The R2 private runner may reach only its separately enrolled customer lab ranges. This distinction permits assigned R1 lab hardware without implicitly enabling general private-network scanning or requiring an R2 customer runner.

## Expanded developer, AI and hosted boundaries

The [developer specification](specs/developer_tools.md) separates current role permissions, credential scope, OAuth consent and per-action confirmation. Read-only MCP and fleet chat cannot invoke writes even through direct API/tool calls. Proposed agent writes require explicit enabled operation sets, canonical target/input/revision binding, expiry, audit and dispatch-time rechecks. Documentation, skills, imported frames and model output cannot grant authority. Existing lab/external policies continue to apply independently.

Hosted account sessions, developer tokens, connected apps and credential stores use established provider/library interfaces. Do not copy non-expiring reference tokens, weaker transport settings or inconsistent revocation promises. TLS validation and existing deny-default egress remain enabled. Any protocol compatibility assessment involving an insecure legacy profile must be separately confined and reviewed; this documentation does not weaken live protections.

Read-only AI queries use reviewed constrained interfaces and current tenant scopes, not arbitrary generated SQL or broad database credentials. Third-party model/map/billing/notification integrations require data-purpose and destination review. Generated datasets stay synthetic and unpublished until a separate authorized action. Subscription entitlements never imply membership, and personally owned account deletion is distinct from shared-workspace retention.

## First hosted identity operating model

The user selected self-hosted authentication on 2026-12-22. Keycloak was selected by the user on 2026-12-22. Integrate through supported OpenID Connect interfaces; exact version and integration qualification remain open. The identity service owns registration, authentication, verification/recovery and identity-session lifecycle. The Perry control API remains responsible for current workspace membership, permissions and resource authorization. Identity-service administrator access is separate from workspace administration. Before hosting, assign responsibility for secure configuration, updates, monitoring, recovery delivery, signing-key rotation and tested backup/restore; verify revocation and tenant isolation through SCN-34 and the existing access scenarios. This choice changes no local R0 privileges and is not an implementation or deployment claim.

## Approved launch sign-in methods

The first hosted release supports email/password plus Google and GitHub through self-hosted Keycloak, selected by the user on 2026-12-22. Use supported broker flows, fixed registered callbacks, minimal identity/email scopes and protected provider credentials. Keep upstream provider tokens out of the browser application, protocol logs and evidence exports. Public registration requires verified contact email; a provider display name, email match or organization label does not grant workspace membership. Missing or unverified provider email requires a supported verification path before onboarding completes. Link an existing account only through a supported flow proving control; do not silently merge by email. A provider outage or denied consent produces a recoverable error without switching identities or bypassing authentication. Administrator MFA is required and other-member MFA is optional, approved on 2026-12-22. Session policy and MFA methods/recovery remain open; a social sign-in alone is not evidence of a second factor.

## Required administrator MFA

The approved hosted policy requires MFA for administrators and permits voluntary enrollment for other members. New workspace creators must complete enrollment and satisfy the policy before administrative access; granting an administrator role must not expose privileged operations through an earlier non-MFA session. Enforce the same requirement after email/password, Google and GitHub sign-in through supported Keycloak flows and validated authentication context. Workspace authorization remains in Perry and rechecks current permissions independently. Failed or cancelled enrollment leaves administrative access unavailable. Recovery must restore access through the supported reviewed flow without creating an unrestricted bypass. Exact factor and recovery policy is still open; no silent trust of upstream social-provider MFA is approved. Verify the complete policy in SCN-34 before hosted release.

## Local authority lifecycle

Queued/active work captures membership and account assurance at admission. Monotonic revisions prevent removal/restoration or an MFA preference toggle from reviving that authorization. Membership transitions revoke existing developer grants in the workspace; MFA-policy transitions revoke that account’s grants across workspaces. Fresh grants require a human MFA session. Exact generation, expiry, operation, role ceiling and workspace/environment are checked before new machine dispatch.

A dedicated Keycloak client with realm `view-users` read permission checks only the exact service-credential owner on each request/dispatch. It cannot write users and holds no master/bootstrap credentials. Observed disabled/deleted/unverified owners cause durable credential revocation; transient status failures fail closed without revoking valid grants. There is no positive owner-status cache. Commands already sent cannot be recalled. See [the detailed lifecycle and limitations](30_authority_lifecycle_qualification.md).

## Explicit local trace-processing permission

Raw trace processing requires a separate per-submission consent and selected
approved baseline. Its dedicated authenticated reader accepts only the local
deployment and an actual loopback socket, never a claimed Host/Forwarded header.
The current operation is checked before raw admission and again in the scoped
transaction; raw text is excluded from request/idempotency snapshots, logs,
audit bodies and persisted content. Only the server constructs validation results.

| Exact operation | Current permission | Content boundary |
| --- | --- | --- |
| `traceImports.validateCreate` | Operator/Administrator plus explicit consent | Transient local input; sanitized product committed atomically |
| `traceImports.projection` | Scoped read; Viewer needs both reviews | Selected fields and original bounded payload-check report |
| `traceImports.reviewProjection` | Operator/Administrator, explicit acknowledgement and current quoted revision | Both review layers; no validation/effect acceptance implied |
| `traceImports.exportProjection` | Exact export scope and current export entitlement; both reviews | Safe fields/report only |

Credentials with old-only operation ceilings do not inherit these operations.
The current-MFA SDK evidence uses genuinely issued exact ceilings; actual
pre-upgrade credential birth continuity remains separately tracked. All four new
operations are excluded from MCP discovery/calls even when an API credential
names them. Fleet-chat evidence selection does not ingest these tables. The
confirmed MCP-write decision remains independent and unselected. Client redirects
must be denied for this sensitive path; no raw input may follow a redirect to a
third-party destination.

Manual trace credentials retain a conservative DB-clock expiry receipt sampled
before each original grant query. The same wall/monotonic elapsed checks run at
the existing transaction tails, including after acknowledged COMMIT. Invalid,
expired or regressing receipts deny content with a fixed access error; a later
read cannot revive an earlier receipt. This supplements rather than caches or
replaces current generation, exact operation, membership, owner and export-grant
checks. An acknowledged commit is not reported as rolled back merely because
the subsequent authority tail withholds the response. See the separately scoped
[expiry evidence](planning/evidence/trace-credential-expiry.json); actual native
HTTP now proves the selected real-MFA projection-read post-COMMIT expiry tail.
The original transaction was already idle while its final ReadyForQuery response
was held across actual DB-clock expiry; the API withheld projection/report with403.
This does not prove natural row-lock tails, write-expiry paths, all IAM lifecycle
cases or device execution. The earlier setup-only failed attempt remains separate.

The raw-validation SDK operation must reject remote base URLs before credential
lookup, body serialization or dispatch, even if the URL uses HTTPS. Other
operations' remote-HTTPS support does not grant raw local-processing permission.
Exact loopback destination admission and redirect refusal are independent guards.

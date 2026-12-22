# Security and permissions

Status: Draft. Owner: Security/platform lead. Product tests are limited to explicitly authorized engineering environments. No external connection is in R0. Standard TLS, identity, secret storage and session libraries must be selected through DEC-02/04; secrets never enter code, fixtures, logs or build caches.

## RBAC and scope

Roles are cumulative only where shown. Every grant is bounded by workspace/project/environment and API credential scope. Administrator does not bypass target/device approval. Viewer export requires an explicit export entitlement; the table indicates eligibility. Lab Operator and Performance Operator are additive assigned roles, not automatically granted to every Operator.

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

Use provider-backed sessions for hosted deployment; local seeded identities must be visibly development-only and refused in hosted mode. Service credentials are scoped, expiring, revocable and stored only as references. Secrets are resolved at the authorized transport boundary; runner lease cannot widen credential scope. TLS/private-key handling uses established libraries and platform stores.

Redact authorization headers, bearer/OCPI credentials, token/idTag identifiers, cookies, signed URLs and sensitive vendor fields before durable storage. Use consistent synthetic aliases within a run for correlation, avoiding plain hashes of low-entropy identifiers. Default exports include no raw credential or customer identity. When payload cannot be safely parsed/redacted, store safe metadata and a gap marker; block raw export. Quarantine uploads separately with bounded access. Audit invitation/role changes, target/credential revisions, route review/apply, execution/cancel, exports/grants, retention changes, runner enrollment and denial events. Audit includes actor/service identity, scope, resource/revision, request ID, timestamp and result; no secrets.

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

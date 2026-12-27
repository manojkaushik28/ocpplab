# Deployment, monitoring and recovery

**Description:** This document describes the proposed local, staging, hosted and private-runner arrangements and how operators should monitor and recover them. It covers operational health, interrupted work, backups, route rollback and the evidence required before a release is operated.

Status: Single-server Docker Compose is approved for the first hosted release; runbooks remain proposed, not operational claims. Owner: Platform operations. Exact commands await runtime qualification and the implementation slice. Nothing in this document authorizes deployment.

## Topologies

| Environment | Proposed topology and constraints |
| --- | --- |
| Local R0 | Website/console/API/runner + reference CSMS + local database/evidence volume; synthetic seed; external test-protocol egress denied. Optional configured enquiry delivery is a separately allowlisted service integration; otherwise unconfigured. Development identities visibly local-only |
| Staging R1 | Separate identity and data boundary, durable jobs/store, object artifacts, observability; allow only explicitly enrolled lab targets and devices |
| First hosted release / R1 | User-selected Docker Compose on one server; self-hosted Keycloak, scoped application services and durable data; tenant isolation and tested off-host recovery required. Maintenance or server failure can cause downtime; no high-availability, SLA or region claim |
| Later hosted / R2 | Review scaling or multiple hosts separately; preserve tenant isolation, approved identity/region/backup/retention and existing target boundaries; production charging operations excluded |
| Private runner R2 | Opted-in lab network, outbound scoped polling, job leases, approved target ranges and bounded resources; centralized redacted evidence policy |

## Health and alert contract

Track API admission/read errors, queue delay/depth, lease expiry, worker heartbeat, open connections, schema errors, evidence gaps/redaction blocks, storage capacity, quota reservations and credential/route failures. Charger, CSMS and roaming paths have independent Unknown/fresh/Stale semantics from FR-OBS-002. Proposed alerts: storage >80%, no runner heartbeat >60 s with active jobs, oldest queued run >60 s (before the proposed 120 s queue expiry), any redaction failure or evidence gap; tune during pilot. Include workspace/run/target references without secrets. Operational alerts route only to configured approved channels; no actual messaging is authorized by this plan.

## Recovery runbooks

| Trigger | Contain and diagnose | Recover and verify |
| --- | --- | --- |
| API/runner restart | Stop new dispatch, identify stale leases and in-flight side effects | Fence old lease, reconcile transaction/device, mark partial run honestly, run SCN-09; never silently replay physical commands |
| Upstream CSMS outage | Stop accepting route changes into bad destination; retain last-seen time and redacted error | Bounded reconnect, current target-policy check, new connection epoch; verify boot and one command path before readiness |
| Cancel/cleanup timeout | Stop new steps, quarantine uncertain physical station, retain cleanup evidence | Operator reconciles session; release logical reservation with audit; SCN-09 verifies separate cleanup verdict |
| OCPI callback/sync failure | Keep last confirmed credential and sync checkpoint; distinguish HTTP/protocol/final callback errors | Bounded retry of safe sync, dedupe callback/page; never mark accepted async command complete without outcome |
| Storage saturation/redaction failure | Reject new capture-heavy work; fail closed for private payload, mark evidence incomplete | Restore capacity or parser; reconcile reserved usage; replay golden canary and gap tests before resuming |
| Credential rotation/revocation | Revoke access, pause affected new actions, record credential generation | Enroll/review new reference, drain/reconnect where required, verify no old secret in logs and old identity denied |
| Bad route revision | Block further apply, record active connection/revision and policy validity | Approve rollback to permitted prior revision, drain/reconnect; inspect single-upstream trace and audit |
| Lost private runner | Expire/fence lease and stop admission to runner | Re-enroll only if needed, reconcile uncertain action, mark Infrastructure Error and partial evidence; no unrelated job reassignment that repeats side effects |

## Backup, deployment and rollback

Use versioned migrations with preflight compatibility, backup and rollback plan. Restore to isolated staging, reapply deletion tombstones, verify tenant/credential boundaries, then run seeded charge and failed-assertion suite before serving. Preserve schema/engine/suite revisions for old evidence. Application rollback must remain compatible with migrated data; unsafe reverse migrations use restore rather than silent destructive downgrade. Standards updates require new pinned artifacts and regression review; no auto-update of schemas in running suites.

Hosted backup/restore targets are NFR-10; retention expiry is NFR-13. Drill records restore point, elapsed time, recovered artifacts, tombstones and isolation tests. Rollout uses synthetic reference smoke checks before enrolling a staging target. An operator must be able to disable external execution and drain routes without losing evidence queries.

## Release checklist

Before a release: approved scope/decisions, pinned tools/standards/licenses, working placeholder environment config, database migration/seed/recovery docs, passing required acceptance and NFR evidence, redaction/isolation/egress review, browser accessibility check, truthful public coverage, and named operational owner. Deliver exact root commands and machine results in implementation completion report. No service install, commit or deploy is performed in this documentation phase.

## Expanded operational readiness

Before releasing an affected expansion, add runbooks and observed alerts for developer credential/grant revocation, generated-client compatibility, bulk admission/partial retry, roaming delivery retry/refusal, dataset purge, conversation privacy and token budgets, usage/provider-event reconciliation and optional reservation/energy expiry. Every runbook identifies scope, last confirmed state, safe retry versus ambiguous external effects, recovery deadline and evidence owner. Reference timings/hosting/scale figures are not operational commitments. The roadmap does not authorize deployment, send notifications or provision a paid provider.

## Self-hosted identity readiness

The first hosted release uses self-hosted Keycloak, selected by the user on 2026-12-22. Pin and qualify the service version; infrastructure remains a separate choice. Before remote access, document ownership and runbooks for identity-service availability, secure configuration, security updates, recovery email delivery, signing-key rotation, database backup and isolated restore verification. During an identity outage, authentication and protected requests follow the established session/verification policy and never fall back to local seeded users. Recovery must preserve account mappings and current workspace authorization without reviving revoked access. Include identity-service outage and restore evidence in SCN-34. No identity service is currently deployed.

## Social sign-in launch prerequisites

Configure separate Google and GitHub provider applications with approved public callback URLs and environment-specific secret references before the first hosted release. Maintain rotation, provider-outage and disabled-provider runbooks, and verify both provider paths alongside email/password in SCN-34. Registering provider applications, supplying credentials and publishing callback domains are still prerequisites; no application or credential is provisioned by these documentation changes. Never show an unconfigured provider button as a successful authentication path.

## Administrator MFA readiness

Before hosted release, verify required MFA for administrators, including new workspace creators, across email/password, Google and GitHub. Confirm voluntary enrollment for other members, promotion from an existing non-MFA session, failed enrollment, recovery and support escalation. Maintain an accountable recovery runbook with audited scope; recovery must not silently waive the administrator MFA policy. Specific factors and recovery configuration remain to be qualified. Record SCN-34 evidence; these requirements do not claim an existing deployment.

## Approved first hosted deployment model

The user selected Docker Compose on one server on 2026-12-22. Plan separate services for the public site/console delivery, Perry control API and runner, self-hosted Keycloak, persistence and the internal reference CSMS as required by the qualified implementation. Keep durable volumes and application/identity access credentials scoped to their respective services. Internal databases and reference protocol services are not public endpoints. AWS in India is selected for later hosting; account/server identification, compute service, exact region, server sizing and exact service/image versions are deferred while local R0 proceeds; qualify native Perry binaries and dependencies on the deployment target before creating a release claim. The Python preview server is development tooling, not the hosted control service.

A single server is a shared failure domain: maintenance, host loss or resource exhaustion can interrupt all co-located services. Do not describe this topology as automatic failover or high availability. Configure restart/health behavior and resource budgets, and test recovery without silently replaying interrupted protocol actions. Preserve the existing run/lease reconciliation rules. Google/GitHub authentication, recovery email and backup destinations remain external dependencies with their own approved configuration.

Store recoverable backups outside the application server; a same-host volume or snapshot alone is not server-loss recovery evidence. Restore into an isolated environment and verify application/identity mappings, revoked access, deletion tombstones and evidence consistency before hosted acceptance. NFR-10 recovery targets remain proposed until approved and measured; the topology choice does not accept them automatically. Include identity configuration, durable data, required secret/key references and artifact availability in the recovery plan without placing secrets in documentation. Later multi-server or Kubernetes delivery requires a separate reviewed plan. No production Compose manifest or hosted service exists yet.

## Existing infrastructure sourcing preference

The user selected existing infrastructure on 2026-12-22. The user subsequently identified AWS as the provider; account/server identification is pending and no inventory or compatibility check has established a suitable host. Once identified, review supported container/runtime architecture, available resources, service isolation, durable storage, ingress/DNS/TLS, approved egress, off-host recovery and operational ownership for the selected single-server model. The user subsequently selected India for future hosting; exact AWS region, compute service and available capacity remain unselected. No server has been accessed or modified by this decision.

## AWS provider selection and remaining setup

The user selected AWS on 2026-12-22 within the existing-infrastructure preference. Keep the approved one-server Docker Compose model; EC2 versus Lightsail or another existing eligible host has not been selected. Identify the intended account/server and region before preparing environment-specific deployment configuration. Choose server architecture and capacity from qualified Perry/container support and measured combined application, Keycloak and database requirements, not an assumed instance size.

The user selected India as the future hosting geography and deferred exact AWS-region selection until later. When hosted planning resumes, choose an eligible Indian AWS region using initial-user location, service availability and applicable data-location requirements; AWS recommends selecting an EC2 region close to customers or suited to those requirements. Off-host backup location and any regional transfer/data-residency effects need separate review. [AWS region guidance](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/using-regions-availability-zones.html).

AWS selection is not approval to create an instance, enable a region, purchase services or configure live DNS/identity callbacks. No AWS service inventory, instance or deployment has been verified in this repository.

## Hosting deferred while local R0 proceeds

The user explicitly deferred cloud setup on 2026-12-22 and selected India as the geography for later AWS hosting. Do not resume hosting-provider, instance, exact-region or cloud-credential questions as local blockers. Use loopback-only local development and the accepted seeded identity boundary. Hosted Keycloak and external social-provider setup remain future release prerequisites; current previews do not become authenticated services by this deferral. No AWS access, provisioning, DNS publication or hosted deployment is required for the next local slice.

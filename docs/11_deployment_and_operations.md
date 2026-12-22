# Deployment and operations

Status: Proposed runbooks, not operational claims. Owner: Platform operations. Exact commands await DEC-02 and the first implementation slice. Nothing in this document authorizes deployment.

## Topologies

| Environment | Proposed topology and constraints |
| --- | --- |
| Local R0 | Website/console/API/runner + reference CSMS + local database/evidence volume; synthetic seed; external egress denied. Development identities visibly local-only |
| Staging R1 | Separate identity and data boundary, durable jobs/store, object artifacts, observability; allow only explicitly enrolled lab targets and devices |
| Hosted R1/R2 | Tenant isolation with approved identity/region/backup/retention; no default SLA or region claim; production charging operations excluded |
| Private runner R2 | Opted-in lab network, outbound scoped polling, job leases, approved target ranges and bounded resources; centralized redacted evidence policy |

## Health and alert contract

Track API admission/read errors, queue delay/depth, lease expiry, worker heartbeat, open connections, schema errors, evidence gaps/redaction blocks, storage capacity, quota reservations and credential/route failures. Charger, CSMS and roaming paths have independent Unknown/fresh/Stale semantics from FR-OBS-002. Proposed alerts: storage >80%, no runner heartbeat >60 s with active jobs, oldest queued run >2 min, any redaction failure or evidence gap; tune during pilot. Include workspace/run/target references without secrets. Operational alerts route only to configured approved channels; no actual messaging is authorized by this plan.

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

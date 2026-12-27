# Local charging execution: delivered behavior and remaining work

**Description:** This guide explains the implemented native local charging workflow, its API and browser entry points, the evidence actually captured and the limits of the current delivery. It is the handover for the first executable charging slice, not a complete R0 release declaration.

Status: Implemented local slice, 2026-12-23 UTC. Perry 0.5.1665 remains the product API/runner runtime; PostgreSQL stores application data. All full release acceptance records remain pending their complete scenarios.

## Use the local workflow

1. Run `npm run standards:fetch`, then `npm run dev:local` from the repository root after installing the prerequisites in the [README](../README.md).
2. Open `http://127.0.0.1:8787/login`, sign in through local Keycloak, and select your organization/workspace. Follow [real account onboarding](19_identity_and_tenant_onboarding.md). Engineer/Admin seed choices are available only when explicitly running `npm run dev:fixtures`; they do not create customer accounts.
3. Create a virtual station. Open Test runs and select that station and the seeded `local-charge@1` suite.
4. Start the run. Its configuration is persisted before execution; refreshing or closing the browser does not create another job.
5. Refresh the result. The default lifecycle records six assertions and 20 actual WebSocket frames. Execution, cleanup and the gate are shown separately.
6. Select an assertion's frame link to inspect its supporting payload. Sensitive identifier fields are redacted before durable storage.

The public `/demo/workspace/*` remains a separate synthetic fixture. The normal local stack enables authenticated private `/w/{workspace}/e/{environment}/*` screens. The pilot prefix belongs only to explicit development fixtures.

## Implemented control API

All resources below are prefixed by `/v1/workspaces/{workspace}/environments/{environment}` and require current membership. Foreign scopes return Not found. Mutations require Operator or Administrator; an Operator can cancel their own runs, an Administrator can cancel any run in scope.

| Method and suffix | Current behavior |
| --- | --- |
| GET / POST `stations` | Scoped paginated reads and idempotent configuration creation |
| GET `stations/{id}` | Persisted configuration and last connection observation |
| GET / POST `suites` | Scoped paginated revisions; immutable validated JSON workflow creation |
| GET / POST `runs` | Scoped paginated history; durable idempotent run admission |
| GET `runs/{id}` | Snapshot, execution/cleanup/gate and per-check expected/actual/evidence reference |
| GET `runs/{id}/frames` | Ordered, run-scoped redacted captures with epoch, direction and schema verdict |
| GET `runs/{id}/report?format=json` | Entitled, audited redacted report; use format=junit for XML that blocks incomplete or nonpassing gates |
| POST `runs/{id}/cancel` | Empty JSON object; queued cancellation or active cancellation request |
| POST `protocol/validate` | Offline envelope and pinned schema check; no transport, storage or remote schema retrieval |

Creation requires `Idempotency-Key`. Same canonical body/key/principal/scope within 24 hours returns the original resource; conflicting reuse fails. Station ownership prevents overlapping admitted runs on one station. Collection cursors bind principal, workspace, environment and collection, expire after one local hour and do not survive restart. Run/suite timestamps preserve PostgreSQL precision in cursor state. The initial run picker shows loaded stations and the first 200 suite revisions; a complete searchable picker remains UI work.

## Workflow format and negative checks

The current original format supports at most 32 ordered steps: `connect`, `heartbeat`, `authorize`, `local-start`, `meter`, `assert-energy`, `local-stop`. Meter/assertion values are integer Wh. Unknown fields, invalid ordering, decreasing registers and unsupported steps fail validation. Full typed variables, waits, matrices and additional assertion types are not yet delivered.

```json
{
  "name": "Energy mismatch",
  "steps": [
    {"kind": "connect"},
    {"kind": "authorize"},
    {"kind": "local-start"},
    {"kind": "meter", "value": 123},
    {"kind": "assert-energy", "value": 150},
    {"kind": "local-stop"}
  ]
}
```

This suite produces Failed with expected 150 / observed 123, points to the exact outgoing MeterValues CALL and blocks the gate. Cleanup still closes the transaction/connection.

An optional `reference` selects `bootStatus` (Accepted/Pending/Rejected) and `authorizeStatus` (Accepted/Invalid/Blocked). `connect` and `authorize` may declare `expect`; default is Accepted. A correctly expected rejection can pass without starting a transaction. Steps after an expected registration/authorization rejection are rejected at publication.

```json
{
  "name": "Expected invalid authorization",
  "reference": {"authorizeStatus": "Invalid"},
  "steps": [
    {"kind": "connect"},
    {"kind": "authorize", "expect": "Invalid"}
  ]
}
```

## Execution and evidence boundaries

Each run owns a private loopback reference listener, unguessable connection path and one virtual station. `ocpp1.6` is negotiated. Only the seven selected actions execute; supported schema names do not grant other actions. Normal calls are sequential. The approved frame cap is 64 KiB and the outstanding-call safety cap is eight; the step default remains 30 seconds. Payload nesting/item bounds are defensive implementation checks, not a promised fleet capacity.

The approved local schema artifacts are checked by digest at API startup. Interpreted validation uses jsonschema 1.5.0 with no dynamic code generation or remote retrieval. The browser private Playground calls this validator; the public fixture does not gain access to private APIs or copied normative schemas.

Run admission snapshots station/model/target/suite, engine/baseline/policy revisions, the approved archive checksum, seed and limits. The current fixture has fixed energy inputs; the retained seed does not yet introduce randomized behavior. Captured timestamps use wall time and message IDs/epochs are unique, so reproducible outcomes do not mean byte-identical trace files.

The PostgreSQL workspace lock serializes claim/capacity accounting. At most two runs execute per workspace. A queued run expires after two minutes; execution and cleanup are configured with separate five-minute/30-second budgets; complete wall-deadline fault qualification remains pending. Per-run reference connections make the current online count no greater than admitted running work; a general persistent ten-station pool is not delivered. Membership, cancellation and lease are rechecked before new calls. Cleanup uses only the run-owned internal counterpart. Worker leases renew every five seconds with a 30-second expiry; those are local implementation settings, not hosted policy selections.

Expired leases terminalize as InfrastructureError / Uncertain cleanup / Blocked gate and mark station observation Unknown. The worker does not replay uncertain commands after restart. Queued cancellation finishes without transport; active cancellation stops subsequent steps and attempts bounded cleanup. Comprehensive abrupt socket, storage-failure, active cancellation and recovery testing remains a release gate.

Frames carry schema validity before redaction; outbound records are stored before the send attempt, inbound records before completing their pending action. A missing response or failed evidence write cannot produce a passing action. Unmatched/duplicate/late response diagnostics do not resolve pending calls. Current redaction removes structured identifier/credential-like fields; full canary/error-path redaction acceptance is unfinished. Exports require a separate active grant. The original local fixture explicitly grants Admin and Engineer; Viewer has no default export grant. Revocation applies on the next export request and does not remove ordinary authorized read access. JSON/JUnit reports are audited and downloaded as attachments, with XML escaping and a final required gate case. Incomplete evidence or nonpassing execution/cleanup makes the exported gate Blocked. Public sharing remains unavailable.

## Verification and remaining release work

The executable checks are [native API integration tests](../tests/native_api_test.py) and [native adapter qualification](../tests/ocpp_native.mjs). The latter uses Node only as a controlled test peer, never as the product backend. Native positive charging, failed energy, expected rejected/pending registration, invalid authorization, duplicate admission, queue cancellation, capacity/deadline, lease recovery, scope and validator cases have explicit test paths. This is partial evidence for SCN-01/02/03/04/09/17/18/19/23; it does not pass those entire scenarios.

Remaining R0 work includes service identities, complete models/fixture revisions, the full suite/assertion contract, event/outbox/discovery contracts, runtime policy configuration, comprehensive active cancellation/recovery, complete operational/report acceptance, alert delivery and full release acceptance. Current fixed-policy retention, trace search, health and the initial native CLI are described in [local operations](18_local_operations_and_cli.md). The broader [106-task backlog](15_development_backlog.md) also retains developer tools, hosted access, additional protocols/roaming/fleet and optional AI/commercial work. No package publication, cloud deployment or Git push is part of this delivery.

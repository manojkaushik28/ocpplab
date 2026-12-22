# Control API, playground and runners

Status: Draft. Proposed owner: Platform/API owner. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-API-001 — Expose one permissioned versioned API

- Release / business need: R0; [BR-09](../00_business_requirements.md#br-09--automate-routine-release-checks).
- Prerequisites and inputs: Authenticated UI/CLI/service identity; versioned request and selected environment.
- Rules and success behavior: All control actions use /v1 contracts, shared permission checks, typed errors and stable pagination. Cursor binds filters/scope; stream replay cursor preserves event order. API/event contract is canonical below.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Invalid cursor/schema returns typed error; older unsupported version fails explicitly.
- Data effects: Request correlation, audit and versioned events.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-18 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given the same scoped identity, when calling UI or API, then permissions, quotas and outcomes agree.

## FR-API-002 — Validate playground requests

- Release / business need: R0 offline; R1 send; [BR-20](../00_business_requirements.md#br-20--compose-protocol-examples-efficiently).
- Prerequisites and inputs: Editor/operator; protocol/version/action and synthetic payload.
- Rules and success behavior: Generate forms only from pinned supported schemas. Validate offline before any send; save reusable synthetic examples. Send requires target permission and limits and links response plus async callback where applicable.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Invalid payload stays unsent; unsupported schema cannot be presented as validated.
- Data effects: Example revision, validation diagnostics and linked invocation.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-23 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a required field is missing, when validated, then a field-specific error appears and no network request occurs.

## FR-API-003 — Deliver CLI, SDK and webhook integrations

- Release / business need: R1 CLI/webhooks; R2 SDK/MCP; [BR-09](../00_business_requirements.md#br-09--automate-routine-release-checks).
- Prerequisites and inputs: Scoped service identity; API version, webhook endpoint and delivery secret reference.
- Rules and success behavior: CLI submits/polls/cancels/exports through same API. TypeScript/Python SDKs are later options. Webhooks use established signing libraries, event ID, replay-window checks, bounded retries and per-endpoint policy. Read-only MCP inherits evidence scopes.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Duplicate delivery deduped by event ID; failed delivery never changes the underlying verdict.
- Data effects: Delivery attempts, integration version and CI machine result.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-10 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given repeated webhook delivery, when consumed, then one event effect occurs and failed delivery remains inspectable.

## FR-API-004 — Enroll customer-network runners

- Release / business need: R2; [BR-17](../00_business_requirements.md#br-17--test-within-a-customer-network).
- Prerequisites and inputs: Administrator; opted-in runner, environment, target scope and capacity.
- Rules and success behavior: Use outbound authenticated job polling, short-lived lease, credential references and job/environment constraints. Lease renewal precedes new steps; revocation stops admission and bounded cleanup follows. No arbitrary shell jobs in scenario format.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Lost/expired lease cannot start actions; abandoned work becomes Infrastructure Error with partial evidence.
- Data effects: Runner enrollment, lease epochs and auditable execution.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-15 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a job for a different environment, when polled, then the runner cannot acquire or execute it.

## FR-API-005 — Bound load and resilience experiments

- Release / business need: R2; [BR-19](../00_business_requirements.md#br-19--assess-scale-and-recovery-predictably).
- Prerequisites and inputs: Performance operator with approved target and explicit run budget; ramp/hold/cooldown, concurrency, stop rules.
- Rules and success behavior: Enforce connections/duration/event-rate/resource ceilings; fixtures support delayed response, disconnect, reboot, duplicate event and callback delay. Measure p50/p95/p99, errors, achieved connections, reconnect and CPU/memory; use network wall time for latency.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Threshold breach halts growth and starts cooldown/cleanup; admission refuses unspecified budget.
- Data effects: Load plan, wall/logical clocks, resource series and recovery report.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-24 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given error ratio exceeds its threshold, when observed, then new connections stop within the control interval and recovery evidence remains.
## Control API contract proposal

The API owner maintains this contract; domain specs own behavior. Publish OpenAPI/event schemas only after stack approval. `/v1/workspaces/{workspaceId}/environments/{environmentId}` is the scope prefix. Client-supplied IDs never establish permission.

| Method/resource suffix | Contract and relevant FR |
| --- | --- |
| GET /targets, /stations, /runs, /frames | Filtered keyset pagination; default 50, maximum 200; opaque cursor bound to scope/filter/sort. Stable createdAt+ID ordering |
| POST /stations | Model revision, identity, connector configuration and target reference; 201 resource; offline validation first |
| POST /stations/{id}/connections | Operator starts approved connection; 202 operation reference; no raw credential in request |
| POST /runs | Suite revision, target revision, fixture revision, seed, inputs and limits; required Idempotency-Key; 202 plus run URL |
| GET /runs/{id} | Snapshot, stable verdict, cases, evidence completeness and cleanup state |
| POST /runs/{id}/cancel | Reason; 202 while cancelling; repeated cancel returns current operation; already terminal returns unchanged terminal state |
| GET /runs/{id}/events | Authorized event stream; event cursor supports resume; gap requires snapshot refresh; every reconnect checks membership |
| POST /runs/{id}/exports | JSON/JUnit/human format and allowed redaction policy; 202 export operation |
| GET /exports/{id}/download | Reauthorize and check retention/grant; short-lived delivery bounded to current scope |
| POST /playground/validate | Schema identity and payload; offline diagnostics; no target traffic |
| POST /playground/invocations | R1 only; validated payload and approved target, bounded deadline |

Errors use `{error:{code,message,fieldErrors,retryable,requestId}}`; no credential, internal stack or foreign existence detail. Codes include VALIDATION_FAILED (400), UNAUTHENTICATED (401), ACCESS_DENIED/NOT_FOUND (403/404 according to non-enumeration policy), IDEMPOTENCY_CONFLICT/STATE_CONFLICT (409), QUOTA_EXCEEDED (429 with Retry-After when meaningful), DEPENDENCY_UNAVAILABLE (503). Target denied is a control error, not a protocol frame. Validation verdict, business outcome and run verdict remain separate.

Idempotency scope is principal+workspace+environment+operation+key. Reserve atomically; record canonical body fingerprint and resource ID. Proposed retention 24 h; replay rechecks current permissions. After expiry the client must use a new key and explicitly decide whether to start new work. Response-loss recovery polls the original resource; physical side effects never rely on exactly-once network delivery.

Events use `{eventId,type,version,workspaceId,environmentId,runId,sequence,capturedAt,payload}`. Types include run.queued, run.started, case.finished, frame.captured, run.cancelling, run.finished, cleanup.finished and evidence.gap. Sequence orders a run; no global order is promised. Deliver at least once; consumers dedupe eventId. Proposed webhook timeout 10 s; capped backoff retries for 24 h; dead-letter status visible. Retry transport only under destination policy, never re-execute the run because webhook delivery failed.

Future CLI commands: `lab run create`, `lab run watch`, `lab run cancel`, `lab run export`. SDK/MCP choices remain pending. MCP starts read-only; any future action tool requires a new approved scope and inherits API permissions and limits.

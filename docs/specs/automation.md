# Control API, developer tools and private runners

**Description:** This specification defines the shared control interface used by the console and automation clients, together with the protocol playground and later private-runner and load capabilities. It explains request handling, result delivery, permissions and workload boundaries.

Status: Draft. Proposed owner: Platform/API owner. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-API-001 — Versioned control API and consistent permissions

- Description: Provide one versioned control interface for the console and automation clients. Use consistent resource scopes, permissions, pagination, operation status and typed errors so changing the client does not change what an identity is allowed to do.

- Release / business need: R0; [BR-09](../00_business_requirements.md#br-09--automated-testing-and-ci-integration).
- Prerequisites and inputs: Authenticated UI/CLI/service identity; versioned request and selected environment.
- Rules and success behavior: All control actions use /v1 contracts, shared permission checks, typed errors and stable pagination. Cursor binds filters/scope; stream replay cursor preserves event order. API/event contract is canonical below.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Invalid cursor/schema returns typed error; older unsupported version fails explicitly.
- Data effects: Request correlation, audit and versioned events.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-18 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given the same scoped identity, when calling UI or API, then permissions, quotas and outcomes agree.

## FR-API-002 — Schema-based protocol request playground

- Description: Generate a request form for a supported protocol version and action, validate its input and allow a synthetic example to be saved. A live invocation requires the later approved send capability and must link its response or callback to the original request.

- Release / business need: R0 offline; R1 send; [BR-20](../00_business_requirements.md#br-20--protocol-request-validation-and-playground).
- Prerequisites and inputs: Operator; protocol/version/action and synthetic payload.
- Rules and success behavior: Generate forms only from pinned supported schemas. Validate offline before any send; save reusable synthetic examples. Send requires target permission and limits and links response plus async callback where applicable.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Invalid payload stays unsent; unsupported schema cannot be presented as validated.
- Data effects: Example revision, validation diagnostics and linked invocation.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-23 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a required field is missing, when validated, then a field-specific error appears and no network request occurs.

## FR-API-003 — CLI, SDK, webhook and read-only MCP integration

- Description: Provide the selected developer clients and result-delivery integrations over the shared control API. Preserve permission and quota rules across clients, make notification retries inspectable and keep read-only MCP access limited to permitted evidence.

- Release / business need: R1 CLI/webhooks; R2 SDK/MCP; [BR-09](../00_business_requirements.md#br-09--automated-testing-and-ci-integration).
- Prerequisites and inputs: Scoped service identity; API version, webhook endpoint and delivery secret reference.
- Rules and success behavior: CLI submits/polls/cancels/exports through same API. TypeScript/Python SDKs are later options. Webhooks use established signing libraries, event ID, replay-window checks, bounded retries and per-endpoint policy. Read-only MCP inherits evidence scopes.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Duplicate delivery deduped by event ID; failed delivery never changes the underlying verdict.
- Data effects: Delivery attempts, integration version and CI machine result.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-10 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given repeated webhook delivery, when consumed, then one event effect occurs and failed delivery remains inspectable.

## FR-API-004 — Private runner registration and job leases

- Description: Enroll a runner in an opted-in customer test network and assign it only authorized, bounded jobs. Use expiring leases and scoped credential references so revocation, lost connectivity or a stale worker cannot start unrelated work.

- Release / business need: R2; [BR-17](../00_business_requirements.md#br-17--private-network-test-execution).
- Prerequisites and inputs: Administrator; opted-in runner, environment, target scope and capacity.
- Rules and success behavior: Use outbound authenticated job polling, short-lived lease, credential references and job/environment constraints. Lease renewal precedes new steps; revocation stops admission and bounded cleanup follows. No arbitrary shell jobs in scenario format.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Lost/expired lease cannot start actions; abandoned work becomes Infrastructure Error with partial evidence.
- Data effects: Runner enrollment, lease epochs and auditable execution.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-15 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a job for a different environment, when polled, then the runner cannot acquire or execute it.

## FR-API-005 — Bounded load generation and resilience experiments

- Description: Execute an approved ramp, hold and cooldown plan against an enrolled test target within explicit resource and runtime limits. Apply controlled fault fixtures, measure achieved load and recovery and stop growth when the selected threshold is exceeded.

- Release / business need: R2; [BR-19](../00_business_requirements.md#br-19--load-and-resilience-testing).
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
| POST /protocol/validate | Schema identity and payload; offline diagnostics; no target traffic |
| POST /playground/invocations | R1 only; validated payload and approved target, bounded deadline |

Errors use `{error:{code,message,fieldErrors,retryable,requestId}}`; no credential, internal stack or foreign existence detail. Codes include VALIDATION_FAILED (400), UNAUTHENTICATED (401), ACCESS_DENIED/NOT_FOUND (403/404 according to non-enumeration policy), IDEMPOTENCY_CONFLICT/STATE_CONFLICT (409), QUOTA_EXCEEDED (429 with Retry-After when meaningful), DEPENDENCY_UNAVAILABLE (503). Target denied is a control error, not a protocol frame. Validation verdict, business outcome and run verdict remain separate.

Idempotency scope is principal+workspace+environment+operation+key. Reserve atomically; record canonical body fingerprint and resource ID. Proposed retention 24 h; replay rechecks current permissions. After expiry the client must use a new key and explicitly decide whether to start new work. Response-loss recovery polls the original resource; physical side effects never rely on exactly-once network delivery.

Events use `{eventId,type,version,workspaceId,environmentId,runId,sequence,capturedAt,payload}`. Types include run.queued, run.started, case.finished, frame.captured, run.cancelling, run.finished, cleanup.finished and evidence.gap. Sequence orders a run; no global order is promised. Deliver at least once; consumers dedupe eventId. Proposed webhook timeout 10 s; capped backoff retries for 24 h; dead-letter status visible. Retry transport only under destination policy, never re-execute the run because webhook delivery failed.

Future CLI commands: `lab run create`, `lab run watch`, `lab run cancel`, `lab run export`. SDK/MCP choices remain pending. MCP starts read-only; any future action tool requires a new approved scope and inherits API permissions and limits.

## Resource discovery and mutation contract completion

The environment prefix above is canonical for environment-owned records. Its parent project is derived/verified as specified in the data model. Workspace membership/environment setup endpoints use `/v1/workspaces/{workspaceId}` and explicit workspace-admin authorization; an environment service credential cannot manage members. These remain proposed resource contracts, with machine schemas/OpenAPI to be pinned by the owning slice before coding.

| Scope / method / resource | Release / behavior |
| --- | --- |
| Workspace GET /projects, /environments; POST /projects, /environments | R0; list only granted resources; administrator creates project-owned environment with bounded seed operation |
| Workspace GET/POST /invitations; POST /invitations/{id}/revoke; PATCH /members/{id}; POST /service-identities; POST /service-identities/{id}/revoke | R0; administrator only; single-use invitation/last-admin/revocation rules; local mode can display a local invitation without claiming email delivery |
| Environment GET /models, /fixtures, /suites; GET /stations/{id}, /targets/{id}, /frames/{id} | R0; canonical detail/revision discovery for configuration and evidence screens |
| Environment POST /models, /models/{id}/revisions, /suites; POST /suites/{id}/revisions; POST /suites/{id}/publish | R0; Operator authors immutable typed revisions; validation prevents unbounded or unsupported steps |
| Environment POST /stations/{id}/actions, /stations/{id}/disconnect; GET /operations/{id} | R0 actions permit only selected bounded local station controls, not arbitrary raw sends; disconnect uses owned-resource cleanup; poll operation with Pending/Running/Succeeded/Failed/TimedOut state and linked result/error |
| Environment GET /health, /usage, /audit; PATCH /policies/limits, /policies/retention | R0 internal observations; policy mutation administrator-only, audit permissions scoped |
| Environment POST /examples; GET /examples | R0; save/list synthetic validated playground examples; no live invocation |
| Environment POST /targets/revisions and /targets/{id}/approve; POST /devices and /assignments | R1 external/lab enrollment; immutable destination review and assigned lab identity; R0 internal target is seeded only |
| Public GET /site/config; POST /enquiries | R0 only if configured; outside workspace API, exposes approved public metadata; server validates bounded input and reports actual delivery or unconfigured state |

Accepted asynchronous mutations return a run/resource or operation reference; include Location and requestId so clients recover after response loss. GET of a foreign operation/frame/resource is non-enumerating NOT_FOUND (404); an authenticated user lacking an action on a known visible resource receives ACCESS_DENIED (403). No raw credential crosses these contracts. Policy and role changes use an expected revision and reject stale updates with STATE_CONFLICT; all side-effecting creates require an operation-scoped idempotency key.

Run export JSON carries formatVersion, runId, snapshot, outcome, required-case results, evidenceCompleteness, cleanup outcome, gate status/revision and artifact references. A required gate exits 0 only for a complete Passed result with successful/NotNeeded cleanup, 1 for a known failing/nonpassing result and 2 when a complete authorized result cannot be obtained. JUnit mappings are described in the sample report; JSON preserves all domain states. Notification delivery is a separate status. R0 can use API polling/local machine output without the R1 CLI, scheduler or webhook service.

The publication slice supplies typed schemas and representative request/response examples for this surface, including all declared errors, operation polling and cancellation races. Interface naming proposals do not select runtime libraries or imply that these endpoints exist.

## Detailed developer-client contracts

FR-API-001/003 remain the shared control/integration umbrellas. [Developer tools](developer_tools.md) now owns detailed operation discovery, expiring credentials/keyring access, Python/TypeScript SDKs, CLI schema/output, read-only MCP, separately proposed confirmed writes and original skill packaging. CLI remains R1; SDK/read-only MCP/skills remain R2. The proposed write expansion requires DEC-13 and does not supersede the current read-only direction. Code generation must use the reviewed API manifest and the same authorization/idempotency/operation outcomes as the console.

Concrete proposed API-to-client mappings, CLI discovery/output/exit behavior, SDK examples and credential/consent tests are in the [developer delivery contracts](../16_developer_delivery_contracts.md). That document also records current non-implementation and the 24-case DX verification matrix; it does not replace the canonical /v1 resource and error contracts above.

Local implemented paths are scoped under `/v1/workspaces/{workspaceId}/environments/{environmentId}`. `GET protocol/actions` returns private form metadata and original examples; `POST protocol/validate` performs bounded offline validation. See [the offline form contract](../48_offline_playground_contract.md). No send path is released in local R0.

## Local trace payload automation boundary

The opt-in [local trace workflow](../95_local_trace_validation_workflow.md) adds
four exact operations to source catalog local-v1.30 (117 total). API/SDK/CLI
credentials must name their operation ceilings explicitly. Existing envelope
operations keep their original DTOs and MCP read behavior. The new validation,
projection, payload-review and payload-export operations are excluded from MCP
discovery and calls, including with an otherwise valid exact API grant. No
agent/model retrieval or confirmed-write selection follows from this extension.
The source/native/identity/browser evidence is scoped in the feature guide;
package distribution, every-client and release acceptance stay separate.

# Test evidence, health monitoring and reports

**Description:** This specification defines how users investigate failures, understand path health and obtain permitted reports or exports. It keeps evidence completeness, health freshness and sharing permissions explicit and limits later assistant explanations to read-only evidence.

Status: Draft. Proposed owner: QA/platform operator. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-OBS-001 — Correlated trace search and failure evidence

- Description: Let users search permitted protocol evidence and move from a failed assertion to the relevant request, response and state. Show expected and actual values, timestamps, latency, schema verdict and any evidence gap without losing the original run context.

- Release / business need: R0; [BR-08](../00_business_requirements.md#br-08--unified-test-evidence-and-failure-investigation).
- Prerequisites and inputs: Viewer with environment access; run/station/time/action/direction/correlation filters.
- Rules and success behavior: Link workspace action → run → connection → transaction → frame/exchange. Preserve connection sequence, capture time and original source timestamp separately. Show expected/actual, latency, raw redacted payload, schema verdict and source links.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Absent or truncated evidence explicitly marked; never synthesize a successful response.
- Data effects: Search index and stable authorized deep links.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-03 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a failed assertion, when opened, then the related request/response and state are visible and return navigation preserves filters.

## FR-OBS-002 — Path health, freshness and alerts

- Description: Calculate station, backend and roaming health from their own observations and show how recent those observations are. Keep Unknown, Stale and explicit failure distinct, and make alert-delivery or interface-stream problems visible without rewriting target health.

- Release / business need: R0 internal; R1 external; [BR-10](../00_business_requirements.md#br-10--test-environment-health-monitoring).
- Prerequisites and inputs: Viewer; health observations and freshness thresholds.
- Rules and success behavior: Charger, CSMS and OCPI paths evaluated independently. Unknown before observations; Healthy/Degraded/Unavailable require evidence; Stale only after a previously observed source exceeds its configured freshness window. Proposed minimum is 60 s, increased for a negotiated heartbeat or polling interval so valid slower devices do not appear stale. Paused UI stream is independent from target health. Deduplicate scoped alerts.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Metrics outage produces Unknown/Stale, not green; alert delivery failure visible with bounded retry.
- Data effects: Health observations, freshness timestamp and alert events.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-21 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given no observation, when viewed, then Unknown appears; given an old observation, then Stale and last-seen time appear.

## FR-OBS-003 — Redacted reports, exports and controlled sharing

- Description: Create consistent human-readable and machine-readable reports from authorized run evidence. Apply redaction, retention and download permissions to every artifact, and require a scoped, expiring grant for any supported sharing feature.

- Release / business need: R0 exports; R1 safe sharing; [BR-08](../00_business_requirements.md#br-08--unified-test-evidence-and-failure-investigation).
- Prerequisites and inputs: Viewer with export permission; run, format and redaction policy.
- Rules and success behavior: Reauthorize every export/download; include manifest, source links, schema/engine versions, completeness and synthetic/physical source labels. Support JSON/JUnit and human report. Shared access requires scoped expiring grant and revocation.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Redaction failure blocks artifact; revoked grant cannot serve cached data; expired retention returns gone.
- Data effects: Export artifact, grant and audit trail.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-17 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given redacted frames, when exported, then tokens/credentials are absent and an unrelated workspace cannot download the artifact.

## FR-OBS-004 — Read-only explanations of failed assertions

- Description: Explain a failed assertion using only the requesting user’s permitted, redacted evidence. Cite the relevant frames and checks, state gaps in the evidence and offer scenario suggestions for review without executing or changing anything.

- Release / business need: R2; [BR-18](../00_business_requirements.md#br-18--evidence-based-failure-explanations).
- Prerequisites and inputs: Viewer; authorized run selection and explanation request.
- Rules and success behavior: Retrieve only scoped redacted evidence. Cite exact frames/assertions and distinguish observed facts from suggestions. Treat trace text as data. Draft scenario edits for review; no execution, mutation or external sends available.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing sources produce an explicit evidence limitation; unauthorized citation cannot resolve.
- Data effects: Explanation with source IDs and optional uncommitted scenario proposal.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-16 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an instruction embedded in a frame, when explaining, then it cannot trigger actions or expand evidence access.

## Health and completeness decision rules

Unknown means no usable observation has ever been recorded for that path. Stale preserves the last observed state and last-seen timestamp after its configured freshness expires. An explicit fresh transport failure is Unavailable, not merely Stale. For heartbeat-derived health, the proposed stale window is the greater of 60 s and twice the negotiated heartbeat interval plus the configured network grace; include the actual interval/window in evidence. Metrics-source failure cannot imply charger failure. A paused/disconnected UI stream is its own UI state and must not overwrite backend path health.

Evidence completeness is independent of business assertions. A missing required request, response, schema verdict or correlation produces incomplete evidence and cannot yield a passing acceptance/release gate. Known unsupported actions skipped by design are distinct from lost capture. The exact classification follows the run aggregation policy in the data lifecycle document.

## Fleet insight versus action assistance

FR-OBS-004 remains a read-only explanation of failed assertions. [AI tools](ai_tools.md) separately specifies broader read-only fleet questions/charts/history and a proposed confirmed operator assistant. Neither a fleet answer nor an evidence citation grants command authority. [Fleet management](fleet_management.md) owns session/power and diagnostic projections; all retain these evidence/freshness/redaction contracts.

### Local evidence redaction and diagnostics

Validate original volatile frames before redacting their persisted/display copies. Stable aliases are scoped to a run; no cleartext alias dictionary is persisted. Recognizable credentials, private identifiers and values learned from sensitive fields are scrubbed from nested payloads and free-text errors without changing the actual wire payload. Redaction is bounded and fails closed. Malformed/rejected traffic produces metadata-only diagnostics, never a durable copy of unknown raw bytes. Blocking capture gaps prevent a complete evidence gate; benign duplicate/late/close diagnostics remain explicit. API validation/log diagnostics expose recognized field paths and rule names rather than raw values or unknown supplied keys.

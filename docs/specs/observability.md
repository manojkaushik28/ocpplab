# Evidence, health and sharing

Status: Draft. Proposed owner: QA/platform operator. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-OBS-001 — Correlate and inspect evidence

- Release / business need: R0; [BR-08](../00_business_requirements.md#br-08--explain-failures-from-one-timeline).
- Prerequisites and inputs: Viewer with environment access; run/station/time/action/direction/correlation filters.
- Rules and success behavior: Link workspace action → run → connection → transaction → frame/exchange. Preserve connection sequence, capture time and original source timestamp separately. Show expected/actual, latency, raw redacted payload, schema verdict and source links.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Absent or truncated evidence explicitly marked; never synthesize a successful response.
- Data effects: Search index and stable authorized deep links.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-03 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a failed assertion, when opened, then the related request/response and state are visible and return navigation preserves filters.

## FR-OBS-002 — Compute health and alerts

- Release / business need: R0 internal; R1 external; [BR-10](../00_business_requirements.md#br-10--observe-readiness-without-false-confidence).
- Prerequisites and inputs: Viewer; health observations and freshness thresholds.
- Rules and success behavior: Charger, CSMS and OCPI paths evaluated independently. Unknown before observations; Healthy/Degraded/Unavailable require evidence; Stale after proposed 60 s without fresh observations. Paused UI stream is independent from target health. Deduplicate scoped alerts.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Metrics outage produces Unknown/Stale, not green; alert delivery failure visible with bounded retry.
- Data effects: Health observations, freshness timestamp and alert events.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-21 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given no observation, when viewed, then Unknown appears; given an old observation, then Stale and last-seen time appear.

## FR-OBS-003 — Export and share scoped reports

- Release / business need: R0 exports; R1 safe sharing; [BR-08](../00_business_requirements.md#br-08--explain-failures-from-one-timeline).
- Prerequisites and inputs: Viewer with export permission; run, format and redaction policy.
- Rules and success behavior: Reauthorize every export/download; include manifest, source links, schema/engine versions, completeness and synthetic/physical source labels. Support JSON/JUnit and human report. Shared access requires scoped expiring grant and revocation.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Redaction failure blocks artifact; revoked grant cannot serve cached data; expired retention returns gone.
- Data effects: Export artifact, grant and audit trail.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-17 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given redacted frames, when exported, then tokens/credentials are absent and an unrelated workspace cannot download the artifact.

## FR-OBS-004 — Explain evidence with a read-only assistant

- Release / business need: R2; [BR-18](../00_business_requirements.md#br-18--explain-failed-assertions-with-sources).
- Prerequisites and inputs: Viewer; authorized run selection and explanation request.
- Rules and success behavior: Retrieve only scoped redacted evidence. Cite exact frames/assertions and distinguish observed facts from suggestions. Treat trace text as data. Draft scenario edits for review; no execution, mutation or external sends available.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Missing sources produce an explicit evidence limitation; unauthorized citation cannot resolve.
- Data effects: Explanation with source IDs and optional uncommitted scenario proposal.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-16 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an instruction embedded in a frame, when explaining, then it cannot trigger actions or expand evidence access.

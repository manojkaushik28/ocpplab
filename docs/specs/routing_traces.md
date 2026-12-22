# Routing, capture and replay

Status: Draft. Proposed owner: Lab/routing operator. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-RTR-001 — Review and apply route revisions

- Release / business need: R1; [BR-06](../00_business_requirements.md#br-06--validate-physical-lab-devices-safely).
- Prerequisites and inputs: Assigned lab operator drafts; administrator approves backend, station, credentials and priority.
- Rules and success behavior: Resolve exact station assignment before environment fallback; reject ambiguous equal-priority routes. Revisions are immutable. Revalidate target policy at apply; drain existing connection before reconnecting to approved destination.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Bad revision remains unapplied; upstream outage surfaces disconnected state; no unapproved fallback.
- Data effects: Route review, apply/drain events, connection-to-revision link.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-06 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an approved route change, when applied, then a connection uses one upstream and audit identifies reviewer and revision.

## FR-RTR-002 — Capture pass-through traffic safely

- Release / business need: R1; [BR-08](../00_business_requirements.md#br-08--explain-failures-from-one-timeline).
- Prerequisites and inputs: Enrolled charger and approved staging route; bounded capture policy.
- Rules and success behavior: Forward each frame once without semantic modification. Store redacted copy with ordering/correlation; if backpressure prevents full capture, mark evidence gap. Credential rotation drains/reconnects through approved revision.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: On outage do not replay physical commands automatically; evidence gaps invalidate completeness claims.
- Data effects: Redacted frame, forwarding status, upstream health and gap events.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-06 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a delayed upstream response, when captured, then latency and direction remain linked and no second physical command is sent.

## FR-RTR-003 — Import sanitized offline trace bundles

- Release / business need: R2; [BR-13](../00_business_requirements.md#br-13--reproduce-a-field-incident-privately).
- Prerequisites and inputs: Editor; authorized input trace, format version and redaction manifest.
- Rules and success behavior: Parse under size/depth bounds, replace secrets/identities consistently, preserve ordering and correlations. Offline playback has no transport adapter and network access denied. Bundle includes fixture/clock/source mapping and comparison manifest.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unparseable or incompletely sanitized input is quarantined and excluded from exports; original private upload expires.
- Data effects: Sanitized bundle revision and import audit.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-11 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a field trace, when replayed twice offline, then state is deterministic and network monitoring observes zero egress.

## FR-RTR-004 — Compare two approved CSMS builds

- Release / business need: R2; [BR-14](../00_business_requirements.md#br-14--compare-csms-builds-fairly).
- Prerequisites and inputs: Operator; two approved simulated counterparts, identical seed/fixtures/clock and normalization rules.
- Rules and success behavior: Compare payload and state deltas under explicit versioned rules for dynamic IDs/time. Never normalize semantic fields by default. Any physical device command runs against a single target; no fan-out or live shadow command sends.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Invalid target pair or missing normalization version blocks comparison; partial run marked incomplete.
- Data effects: Pair manifest, normalized diff and links to both runs.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-12 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a changed authorization result, when compared, then it remains a meaningful difference even if timestamps and IDs differ.

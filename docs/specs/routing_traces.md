# Lab routing, trace capture and replay

**Description:** This specification defines the controlled path between enrolled lab chargers and approved backends and the evidence captured along that path. It also defines sanitized offline replay and comparison between two CSMS builds without duplicating physical commands.

Status: Draft. Proposed owner: Lab/routing operator. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-RTR-001 — Route review, activation and rollback

- Description: Manage the versioned assignment between an enrolled lab station and an approved staging backend. Require route review, stop new work while draining the existing connection and preserve an active session until the route can be changed or rolled back safely.

- Release / business need: R1; [BR-06](../00_business_requirements.md#br-06--physical-lab-charger-validation).
- Prerequisites and inputs: Assigned lab operator drafts; administrator approves backend, station, credentials and priority.
- Rules and success behavior: Resolve exact station assignment before environment fallback; reject ambiguous equal-priority routes. Revisions are immutable. Revalidate target policy at apply; stop new session/command admission and drain the existing connection before reconnecting to the approved destination. Do not move an active transaction to another CSMS. If it cannot drain within the reviewed deadline, leave apply blocked and expose the active session; a separately authorized safe stop is required before a later apply.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Bad revision remains unapplied; upstream outage surfaces disconnected state; no unapproved fallback.
- Data effects: Route review, apply/drain events, connection-to-revision link.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-06 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given an approved route change, when applied, then a connection uses one upstream and audit identifies reviewer and revision.

## FR-RTR-002 — Live OCPP forwarding and trace capture

- Description: Pass traffic between an assigned lab charger and one approved backend while capturing a redacted copy for investigation. Preserve correlation and ordering, expose capture gaps and uncertain delivery and never create a second physical command path.

- Release / business need: R1; [BR-08](../00_business_requirements.md#br-08--unified-test-evidence-and-failure-investigation).
- Prerequisites and inputs: Enrolled charger and approved staging route; bounded capture policy.
- Rules and success behavior: Forward each frame once without semantic modification. Store redacted copy with ordering/correlation; if backpressure prevents full capture, mark evidence gap. Credential rotation drains/reconnects through approved revision.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: On outage do not replay physical commands automatically; evidence gaps invalidate completeness claims.
- Data effects: Redacted frame, forwarding status, upstream health and gap events.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-06 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a delayed upstream response, when captured, then latency and direction remain linked and no second physical command is sent.

## FR-RTR-003 — Sanitized trace import and offline replay

- Description: Accept an authorized trace, remove sensitive content and create a versioned test bundle that preserves the relevant event relationships. Replay the bundle without live network traffic and retain enough source mapping to compare and explain the result.

- Release / business need: R2; [BR-13](../00_business_requirements.md#br-13--field-incident-reproduction).
- Prerequisites and inputs: Operator; authorized input trace, format version and redaction manifest.
- Rules and success behavior: Parse under size/depth bounds, replace secrets/identities consistently, preserve ordering and correlations. Offline playback has no transport adapter and network access denied. Bundle includes fixture/clock/source mapping and comparison manifest.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unparseable or incompletely sanitized raw bytes are discarded without durable persistence; retain only safe rejection metadata. Only sanitized candidates may enter review quarantine and expire under the data lifecycle policy.
- Data effects: Sanitized bundle revision and import audit.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-11 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a field trace, when replayed twice offline, then state is deterministic and network monitoring observes zero egress.

The [detailed import/replay specification](trace_import_replay.md) defines the initial envelope-only format and the remaining integration. The current pure importer, sanitized-bundle decoder and exchange fold omit every payload; they do not yet satisfy full field-incident reproduction or differential CSMS testing.

## FR-RTR-004 — Differential testing of two CSMS builds

- Description: Drive two approved backend builds with equivalent virtual-station inputs and compare their protocol responses and resulting state. Apply only explicit normalization rules and report timing or execution limits that prevent a fully controlled comparison.

- Release / business need: R2; [BR-14](../00_business_requirements.md#br-14--csms-build-comparison).
- Prerequisites and inputs: Operator; two approved CSMS builds driven by virtual stations, identical controlled seed/fixtures/logical-clock inputs and normalization rules.
- Rules and success behavior: Compare payload and state deltas under explicit versioned rules for dynamic IDs/time. Never normalize semantic fields by default. Any physical device command runs against a single target; no fan-out or live shadow command sends.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Invalid target pair or missing normalization version blocks comparison; partial run marked incomplete.
- Data effects: Pair manifest, normalized diff and links to both runs.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-12 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a changed authorization result, when compared, then it remains a meaningful difference even if timestamps and IDs differ.

## Forwarding, failure and comparison limits

One route connection has one active upstream and command owner. “Forward once” means this pass-through never deliberately fans out or replays a command; it does not promise exactly-once delivery across a crash/network failure. If a socket write may have reached the device but no acknowledgment is known, record uncertain delivery and reconcile before allowing another physical action. Do not replay queued side effects after reconnect. Credential rotation/rollback follows the same active-session drain rules; revocation/emergency isolation can close a connection but must preserve its unresolved state.

Comparison uses virtual stations against two explicitly approved CSMS build targets. A remote CSMS build need not itself be simulated; only the command source must be isolated from physical hardware for paired execution. Capture run budgets and actual wall timings independently from deterministic fixture/logical inputs. For external peers that do not support a controlled logical clock, normalize only approved time fields and report nondeterministic limits rather than claiming identical physical timing.

## FR-RTR-005 — Multi-backend investigation and controlled cutover

- Description: Compare or change approved proxy destinations while preserving exactly one command authority for a physical charging session.

- Release / business need: R2 reviewed proxy expansion; [BR-06](../00_business_requirements.md#br-06--physical-lab-charger-validation).
- Prerequisites and inputs: Enrolled charger, approved backend revisions, primary route, optional shadow policy and drain/rollback plan.
- Rules and success behavior: Represent default priority and explicit per-charger route separately from health. Any shadow copy is receive-only with suppressed command effects and separately labeled evidence; never duplicate physical execution or replay an active transaction to another authority. Cutover waits for drain and records epoch/revision.
- Permission: Assigned lab operator and independent route reviewer; default deny for shadow/external destinations.
- Failure and recovery: Upstream outage, ambiguous send or blocked drain records uncertainty; automatic retries cannot create a second session/command authority.
- Data effects: Route/epoch revisions, shadow/primary labels, drain/rollback and health evidence.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-38 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: A shadow backend command never reaches hardware; active-session cutover is blocked; rollback retains approved route and complete correlation.

## FR-RTR-006 — Proxy admission, profiles and authorization fallback

- Description: Manage proxy-path charger groups and credential/admission policies independently of managed and simulated station inventories.

- Release / business need: R1; [BR-06](../00_business_requirements.md#br-06--physical-lab-charger-validation).
- Prerequisites and inputs: Assigned device, profile/group, approved credentials/backend and explicitly reviewed fallback policy.
- Rules and success behavior: Provide backend eligibility, charger enable/disable, group assignment, scoped token references, transport session/configuration views and connection evidence. Unknown devices stay denied unless a bounded enrollment policy is explicitly accepted. Fallback authorization is opt-in and version-reviewed, never an implicit allow-on-outage mode.
- Permission: Administrator for admission/credential policy; assigned operator for approved device controls.
- Failure and recovery: Disabled/revoked device cannot reconnect; write-only configuration values stay hidden; unavailable backend does not silently authorize a token.
- Data effects: Device/profile/admission revisions, session observations and audit.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-38 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: An unknown charger and revoked credential are refused; fallback works only for explicitly approved synthetic fixtures and never widens access after an outage.

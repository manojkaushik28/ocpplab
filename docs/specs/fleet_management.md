# Fleet inventories, sites and operational investigation

**Description:** This specification defines separate station inventories, sites/maps, model catalogs, bulk deployment, session investigation, diagnostics, synthetic authorization and test tariffs. Source labels and evidence determine what can be shown or controlled.

Status: Proposed expanded backlog requested 2026-12-22; not implemented or runtime-qualified. R0 scope remains unchanged. All records inherit [permissions](../08_security_and_permissions.md), [lifecycles](../07_data_and_lifecycles.md), [quality targets](../05_non_functional_requirements.md) and the [development roadmap](../96_development_roadmap.md). The reference is discovery evidence, not a normative protocol source or automatic approval.

## FR-FLT-001 — Distinct station inventories and connection observations

- Description: Separate virtual, assigned managed and proxy-path station records while allowing scoped search and investigation.

- Release / business need: R1; [BR-23](../00_business_requirements.md#br-23--fleet-inventory-and-geographic-investigation).
- Prerequisites and inputs: Workspace/environment, source kind, station/model revision and actual transport observations.
- Rules and success behavior: Show source, topology, protocol, site, connection/last-seen and faults; support filtering/sorting/pagination and explicit partial-source failures. Registration starts Never connected; connection state is observed, not editable. Distinguish observed fault count zero from unknown.
- Permission: Permitted readers; creation and controls use their source-specific roles.
- Failure and recovery: Keep successful source results when one adapter fails; label incomplete inventory and never imply missing stations were deleted.
- Data effects: Inventory/source references and connection observations.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-26 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: A mixed-source view preserves source identity and scope; simulated and physical station controls cannot be confused; a failed adapter shows partial data.

## FR-FLT-002 — Sites, geographic maps and publication controls

- Description: Group stations by sites and make permitted locations discoverable on a map without equating display visibility with roaming publication.

- Release / business need: R1; [BR-23](../00_business_requirements.md#br-23--fleet-inventory-and-geographic-investigation).
- Prerequisites and inputs: Site name/address, country, time zone, optional coordinates and explicit publication flags.
- Rules and success behavior: Provide site CRUD, bulk assignment, map/list filters, availability/country/operator filters, favorites, clusters and accessible non-map navigation. Keep managed and simulated sites distinguishable. Do not geocode or invent coordinates without configured consent; publication to partners is a separate permissioned action.
- Permission: Workspace/site readers; operator assignment; administrator-approved external publication.
- Failure and recovery: Missing coordinates explain absent markers; map-provider failure preserves list navigation; moving across party boundaries revalidates tariff/publication associations.
- Data effects: Site revisions, assignments, favorites and publication state.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-26 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: A station without coordinates is still accessible in the list; map filters match counts; hiding a map marker cannot silently publish/unpublish a roaming object.

## FR-FLT-003 — Fleet session history and power profiles

- Description: Let users inspect active and finished test sessions with energy, timing, power series and linked protocol evidence.

- Release / business need: R1; [BR-23](../00_business_requirements.md#br-23--fleet-inventory-and-geographic-investigation).
- Prerequisites and inputs: Scoped session projection, meter observations, tariff provenance and station/connector references.
- Rules and success behavior: Provide list filters, loaded-data versus whole-scope denominators, overview/power/JSON detail and station/frame links. Show missing energy/cost as unknown. Keep logical and wall clocks and decimal units explicit; session revenue is a test estimate, not settled revenue.
- Permission: Permitted evidence readers; export policy and retention still apply.
- Failure and recovery: Late/missing stop or meter events remain unresolved/stale rather than fabricated completion; missing samples produce chart gaps.
- Data effects: Session projections, time-series references and calculation revision.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-27 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Active-to-completed fixtures retain consistent energy and frame links; gaps/unknown price stay visible; chart/table summaries use declared denominators.

## FR-FLT-004 — Reviewed station model catalog

- Description: Offer a searchable model catalog with topology and version-specific capabilities and clear metadata provenance.

- Release / business need: R1 catalog; R2 expanded fleet; [BR-24](../00_business_requirements.md#br-24--catalog-based-fleet-deployment-and-lifecycle-control).
- Prerequisites and inputs: Original/licensed model metadata, AC/DC type, connectors, power, protocol/profile support and provenance.
- Rules and success behavior: Filter brands/models/connector types; prefill bounded configurations from immutable model revisions. Keep physical capability, simulated behavior and qualified protocol support separate. Use only original/licensed images and no implied vendor endorsement.
- Permission: Catalog readers; reviewed catalog publishers; operators select allowed models.
- Failure and recovery: Unsupported model/version combinations block deployment; incomplete metadata remains unknown rather than a fabricated capability.
- Data effects: Catalog revisions, attribution/license records and selected configuration snapshot.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-26 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Model changes do not rewrite historical runs; deploying a model cannot inherit unqualified optional profiles or an endorsement claim.

## FR-FLT-005 — Bounded asynchronous fleet deployment

- Description: Create multiple virtual configurations through a recoverable server-owned job with truthful per-station progress.

- Release / business need: R2; [BR-24](../00_business_requirements.md#br-24--catalog-based-fleet-deployment-and-lifecycle-control).
- Prerequisites and inputs: Model/site/target revisions, count, identity template, limits and idempotency key.
- Rules and success behavior: Preview identities/capacity; reserve within policy; expose queued/starting/connecting/boot/online stages separately. Support pause/resume/stop between admissions, per-item errors, background progress and retry-only-failed work. Browser closure must not lose accepted job state. Existing pilot limits remain authoritative; no reference-scale promise is adopted.
- Permission: Operator with target/site grants; atomic quota admission and per-dispatch checks.
- Failure and recovery: Partial failure lists actual successes and unresolved items; retry preserves accepted identities; cancellation does not claim to undo completed deployments.
- Data effects: Deployment job/item states, reservations, model/target snapshots and audit.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-26 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Concurrent or repeated bulk submissions never exceed capacity or duplicate identities; restart and retry preserve which stations really exist and connected.

## FR-FLT-006 — Station diagnostics and authorized command panels

- Description: Expose station detail tabs and controls according to reviewed source, protocol and action capability.

- Release / business need: R1/R2 qualified actions; [BR-23](../00_business_requirements.md#br-23--fleet-inventory-and-geographic-investigation).
- Prerequisites and inputs: Station/connector identity, observations, current grant and selected supported action.
- Rules and success behavior: Provide uptime/network, connector/session/log/configuration, diagnostic/firmware/certificate inventory and energy-flow views as data becomes available. Read-only/write-only configuration metadata stays explicit. Credential rotation/deletion requires precise review and reports disconnect effects. Command queued/accepted/observed outcome are separate.
- Permission: Operator for allowed virtual actions; assigned lab role plus approved destination for physical actions; credential changes administrator-only.
- Failure and recovery: Offline or unsupported actions fail before sending; absent station reply remains pending/unknown, never successful. No certificate bypass or homegrown cryptography.
- Data effects: Action operation, target revision, observed result, configuration/inventory metadata and audit.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-27 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Queue acknowledgment cannot become charger success; wrong-version actions and unauthorized physical controls are refused; missing data tabs explain their prerequisites.

## FR-FLT-007 — Version-aware test authorization catalogs

- Description: Manage synthetic authorization identities and expected accepted or rejected behavior for repeatable charging tests.

- Release / business need: R1; [BR-23](../00_business_requirements.md#br-23--fleet-inventory-and-geographic-investigation).
- Prerequisites and inputs: Synthetic token type/alias, selected protocol, status, cache expiry, priority and concurrency policy.
- Rules and success behavior: Distinguish station, proxy and roaming token stores. Support accepted/blocked/expired/invalid/concurrent-transaction fixtures through version adapters; clearing a cache and changing a record are separate operations. Redact token identifiers in default evidence.
- Permission: Operator for synthetic examples; administrator-approved proxy/physical policy mutations.
- Failure and recovery: Unsupported token types/status combinations are rejected; stale cached rejection is explained rather than silently overwritten.
- Data effects: Scoped authorization revisions and test-cache observations.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-27 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: An accepted and rejected identity produce different evidenced outcomes; cache expiry/concurrency tests follow the pinned protocol semantics and no raw token appears in exports.

## FR-FLT-008 — Managed test tariffs and session cost breakdowns

- Description: Associate reviewed tariff revisions with permitted connectors and explain a test session cost calculation.

- Release / business need: R1 basic; R2 expanded tariff profiles; [BR-23](../00_business_requirements.md#br-23--fleet-inventory-and-geographic-investigation).
- Prerequisites and inputs: Party-scoped tariff revision, currency, decimal price components, validity and connector selection.
- Rules and success behavior: Provide tariff CRUD/association, rule preview, sample cost breakdown and explicit missing-price state. Cross-party moves invalidate incompatible associations. Apply version-specific tariff fields and reconciliation rules; estimates never authorize a financial transaction.
- Permission: Permitted readers; authorized tariff/association editor with matching party scope.
- Failure and recovery: Currency/rule ambiguity blocks a definitive cost; overlapping/unsupported components surface diagnostics; historical calculations retain their tariff revision.
- Data effects: Tariff/association revisions and reproducible test calculation.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-27 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Known energy/time fixtures reproduce decimal totals and rounding; party changes cannot retain invalid tariffs; absence of a tariff never appears as free charging.

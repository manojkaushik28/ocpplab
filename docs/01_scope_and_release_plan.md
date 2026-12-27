# Product scope and release plan

**Description:** This document defines what the platform is intended to deliver in R0, R1 and R2 and what remains outside each release. It explains dependencies and review gates so a team can plan a useful first release without treating every future capability as immediate scope.

Status: R0 scope approved by the user on 2026-12-22 (DEC-01). Technical readiness and release acceptance remain pending; R1/R2 scope is proposed. Owner: Product owner. Release dates and effort estimates await team and stack decisions.

## Release boundaries and dependencies

| Release | Title | Description | Included scope and prerequisites | Deferred scope | Exit sign-off |
| --- | --- | --- | --- | --- | --- |
| R0 | First charging test | Deliver a usable local workspace where a new user can complete a virtual charging test and inspect reliable evidence. The public sample demo and the authenticated first-run workflow are both part of this release. | Approved requirements/stack/baseline → seeded workspace, browser-only demo, OCPP 1.6J virtual AC/DC model, internal reference CSMS, full charge, versioned suite authoring, cancellation, correlated evidence, offline playground validation, internal health, JSON/JUnit/local machine verdict, redacted export, local recovery | External endpoints, real devices, routing, live playground sends, OCPI, load, payments | Product + engineering + QA + security; all R0 acceptance rows and selected NFRs evidenced |
| R1 | Lab and roaming integration | Extend the accepted foundation to selected OCPP 2.0.1 behavior, approved lab chargers and bilateral OCPI 2.2.1 testing. Add operational evidence and integration with routine release automation. | R0 evidence accepted; each new standard pinned → selected OCPP 2.0.1 core and device model subset, OCPI 2.2.1 CPO/eMSP peers, assigned lab devices, reviewed staging routes, CI gates, operational health | OCPP 2.1, other OCPI versions, fleet scale, private runners | Product + protocol lead + QA + operations/security; charge test for 2.0.1 and onboarding-to-CDR for 2.2.1 |
| R2 | Advanced testing and enterprise options | Add separately approved protocol editions, replay and comparison, site energy models, bounded fleet experiments and selected private-runner or enterprise capabilities. Each capability requires its own qualification before release. | R1 accepted; capability-specific approval → selected OCPP 2.1, OCPI 2.1.1/2.3.0, offline replay/differential checks, bounded fleets, energy models, enrolled private runner, read-only assistant, selected enterprise controls | Optional profiles and commercial automation unless separately accepted | Separate approval per capability/version; no umbrella support claim |

Security/isolation, evidence correlation and bounded execution are prerequisites, not later additions. R1 lab routing can be reviewed independently of roaming; neither may bypass the R0 policy/data foundation. R2 OCPI versions require separate fixtures rather than re-labeling 2.2.1 results. Site energy work depends on simulation topology and protocol review; assistants depend on reliable source references and redaction.

## Backlog and proposed additions

| Addition | User value | Dependencies | Verification and acceptance | Proposed release |
| --- | --- | --- | --- | --- |
| Authorized trace → offline bundle | Reproduce incidents without sending private traffic | Redaction, parser, stable ordering, fixture manifest | SCN-11: repeated offline playback has zero egress and deterministic state | R2 |
| Differential CSMS checks | Compare releases with fewer false positives | Two approved builds, replay, seed/clock, normalization version | SCN-12: ignore only declared fields; semantic difference remains visible; physical target single | R2 |
| Charger → Session → CDR reconciliation | Catch cross-system data drift | OCPP transactions, OCPI modules, decimal arithmetic | SCN-13: energy, tariff, totals, rounding and duplicate updates reconcile | R1 basic, R2 all released versions |
| EV/site energy simulation | Evaluate sharing and arrivals | Site topology, supported smart-charging profiles | SCN-14: enforce site/connector limits, preserve energy; unsupported 2.1 flow blocked | R2 |
| Customer-network runner | Test in an opted-in lab network | Enrollment, job leases, credential broker, budgets | SCN-15: stale lease revoked; no unrelated job/target access | R2 |
| Read-only evidence assistant | Explain failures from evidence | Scoped evidence search, citation contract | SCN-16: source citations valid; malicious trace text cannot grant actions | R2 |

## Approval gates

1. Documentation review: assign approvers; resolve R0-blocking decisions in [decision log](90_decision_log.md). Approval records requirements revision and exact release boundary.
2. Slice readiness: approve standard artifacts, stack versions, API contract, identity and targets; estimate the slice with named owners. No implementation approval is inferred from creating documentation.
3. Release acceptance: attach actual test artifacts to [acceptance register](10_delivery_and_acceptance.md), review failures/waivers with owner and expiry, and approve public coverage rows individually.
4. Expansion: repeat readiness and acceptance for each new protocol version/profile, external route, enterprise option or load budget.

No dates, prices or SLA are approved. Future hosted identity choices are recorded in DEC-04; AWS hosting in India is selected, with exact region and hosting setup deferred until after local work. Optional OCPP reservations/local auth/firmware/smart charging, OCPI ChargingProfiles/HubClientInfo and separately packaged modules require explicit profile decisions; see [coverage](03_capability_and_protocol_coverage.md).

## Expanded backlog and explicit release boundaries

The [reference audit](95_reference_feature_audit.md) and [development roadmap](96_development_roadmap.md) add detailed target requirements at the user's request. R1 now has explicit planning packages for hosted account/credential access, source-separated fleet/sites/sessions, enhanced workflow/test catalogs, CLI/operation discovery, proxy policy and roaming deliveries. R2 retains SDK/read-only MCP/skills, fleet analytics, separately proposed agent writes, durable bulk/data generation, qualified energy/booking extensions and commercial entitlement work.

These are planning details, not a change to the accepted R0 or approval of later execution. SDK/AI/billing providers, paid rates, external targets and action-taking agents still require the affected decisions. The eight accepted local limits remain unchanged. Reference scale/plan/case numbers are not our targets. Current code supplies UI previews, not accepted S0/S1/S2 runtime behavior.

## First hosted onboarding model

Public self-signup from the first hosted release was selected by the user on 2026-12-22. R1 hosted readiness therefore includes a usable no-invitation registration/verification/recovery flow and isolated workspace setup; invitation-only access is not the launch gate. Existing workspace admission still requires membership, and provider/privacy/operational readiness must be satisfied before publication. This does not change the accepted local R0 identity mode or authorize deployment.

## First hosted deployment model

The user selected Docker Compose on one server on 2026-12-22, with the stated maintenance/server-failure downtime tradeoff. The first hosted readiness gate includes qualified services, durable state, off-host backup/restore and observed recovery; it does not promise high availability or an SLA. AWS in India is selected for future hosting; compute service, account/server identification, exact region and sizing are deferred. Local R0 is the immediate priority and does not depend on these hosted choices. This changes neither local R0 scope nor the requirement for runtime and release acceptance before publication. See the [deployment plan](11_deployment_and_operations.md).

## Immediate priority: local R0

The user reaffirmed local-first delivery on 2026-12-22 and deferred hosting setup. Prioritize native Perry HTTP/WebSocket qualification, scoped PostgreSQL persistence and seeded local identities, then the internal virtual-station/reference-CSMS charging workflow and evidence screens. Official OCPP artifact qualification still gates protocol implementation. AWS infrastructure, hosted identity applications, production DNS and exact India-region choices do not block local R0. Preserve the accepted hosted backlog for a later readiness review.

## Execution planning handover

The user requested a complete development plan on 2026-12-22. The [execution plan](14_development_execution_plan.md) and [task backlog](15_development_backlog.md) split all 75 FRs into local R0 and later release increments, preserving existing scope/limits and current approval boundaries. OCPP 2.0.1 is explicitly tracked as PC-18, an R1 version-qualification stream separate from physical lab/proxy PC-10. This fills a roadmap tracking gap without adding new protocol scope or accepting runtime support. Local R0 has no AWS/Keycloak prerequisite; later execution still needs its own affected readiness gates.

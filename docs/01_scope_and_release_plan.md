# Scope and release plan

Status: Draft. Owner: Product owner. Release dates and effort estimates await team and stack decisions.

## Release boundaries and dependencies

| Release | Entry and included outcomes | Excluded/deferred | Independent exit sign-off |
| --- | --- | --- | --- |
| R0 | Approved requirements/stack/baseline → seeded workspace, browser-only demo, OCPP 1.6J virtual AC/DC model, internal reference CSMS, full charge, versioned suite, cancellation, correlated evidence, redacted export, local recovery | External endpoints, real devices, routing, live playground sends, OCPI, load, payments | Product + engineering + QA + security; all R0 acceptance rows and selected NFRs evidenced |
| R1 | R0 evidence accepted; each new standard pinned → selected OCPP 2.0.1 core and device model subset, OCPI 2.2.1 CPO/eMSP peers, assigned lab devices, reviewed staging routes, CI gates, operational health | OCPP 2.1, other OCPI versions, fleet scale, private runners | Product + protocol lead + QA + operations/security; charge test for 2.0.1 and onboarding-to-CDR for 2.2.1 |
| R2 | R1 accepted; capability-specific approval → selected OCPP 2.1, OCPI 2.1.1/2.3.0, offline replay/differential checks, bounded fleets, energy models, enrolled private runner, read-only assistant, selected enterprise controls | Optional profiles and commercial automation unless separately accepted | Separate approval per capability/version; no umbrella support claim |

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

No dates, prices, regional commitments, SSO provider or SLA are approved. Optional OCPP reservations/local auth/firmware/smart charging, OCPI ChargingProfiles/HubClientInfo and separately packaged modules require explicit profile decisions; see [coverage](03_capability_and_protocol_coverage.md).

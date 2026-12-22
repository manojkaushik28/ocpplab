# Decision log

Status: All decisions below are **Proposed/Open**; none has a recorded approval. Owner roles are nominated responsibilities. Approval requires named approver, date, scope and rationale; never replace an open choice with an implied approval. No paid plans, domain, regions, SLA, dates, identity provider or framework has been selected.

| ID | Decision / options | Recommendation and rationale | Proposed owner | Blocks / status |
| --- | --- | --- | --- | --- |
| DEC-01 | Product scope and R0 entry: documentation-only now vs implement | Approve this revision and bounded R0 first; keep production operations/certification excluded | Product owner | All implementation; Open |
| DEC-02 | Stack/runtime/package manager/task tooling: TS monorepo vs mixed TS/Python; Moonrepo optional | TS candidate minimizes shared-contract duplication; pin exact tool versions/lockfile after engineering review | Engineering lead | All scaffolding; Open |
| DEC-03 | Official standard editions/errata/schema artifacts and redistribution | Review STD-01 first; register immutable artifact checksums and license disposition. Do not use moving branches. Resolve OCPI document/edition ambiguity per version before release | Protocol lead + license reviewer | Protocol handlers/claims; R0 needs STD-01 only; Open |
| DEC-04 | Hosted identity/provider, local development identities, service credentials | Explicit local-only seed mode for R0; provider-backed sessions before hosted use; choose tested libraries | Security/platform lead | R0 auth design; hosted identity separately gated; Open |
| DEC-05 | Initial quotas, retention, cleanup deadlines and NFR workload budgets | Pilot defaults in NFR register; tune with measured baseline, preserve hard limits and audit | Operations + product | R0 admission/retention; Open |
| DEC-06 | Working name, original design system, domain and enquiry delivery | Replaceable EV Charging Lab; no fabricated delivery/analytics/legal claims | Product/design | Public release, not internal document review; Open |
| DEC-07 | R1 external target enrollment, device assignment, independent route review and egress | Deny-default egress with explicit approval, single upstream, drain/rollback, separate credential references | Security + lab operations | R1 external transport/routing; Open |
| DEC-08 | Version profiles and optional modules | Approve core subset per coverage row. Defer optional OCPP profiles, hub/ChargingProfiles, Bookings and commercial/payment automation until individually reviewed | Protocol/product leads | Each expansion, not R0 core; Open |
| DEC-09 | Hosting, residency, dedicated environments, SSO/provisioning and SLA | Evaluate with pilot demand; no region/SLA/enterprise promise before tested deployment profile | Operations/enterprise owner | Hosted and enterprise expansion; Open |
| DEC-10 | Commercial entitlements/pricing/billing automation | Meter transparent usage units; plans/prices/purchase paths pending, enquiry only if configured | Commercial/product owner | Commercial release; Open |
| DEC-11 | Proposed additions and assistant access | Sequence replay → differential, OCPI → reconciliation, leases → private runner; assistant starts read-only with evidence citations | Product + engineering | R2 capabilities; Open |
| DEC-12 | Nominated owners and acceptance sign-off workflow | Assign named product, protocol, engineering, QA, security and operations approvers; track artifact links and waivers with expiry | Sponsor | Release acceptance; Open |

## Approval record template

For an accepted decision record: ID, status Accepted, selected option, rejected alternatives, rationale, approving person, date, applicable document revision/release, consequences, evidence and superseding decision if any. A documentation review is distinct from authorization to code, commit, deploy, publish or connect to external targets.

## Assumptions needing confirmation

Initial repository is empty apart from Git metadata/license/ignore rules. The product has no verified protocol support or operational service. Seeded synthetic targets are sufficient for R0 onboarding. Initial users are engineering teams rather than drivers. No existing customer data, endpoint authorization, approved budget or named product owner has been supplied. Proposed defaults and owner roles are placeholders for review, not hidden business commitments.

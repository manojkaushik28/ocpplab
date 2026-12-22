# EV charging test platform documentation

Status: **Draft for review — documentation phase only**. Prepared 2026-12-22. No requirements, technology selections or release claims have been approved. Role owners below are proposed responsibilities; named approvers remain to be assigned. “EV Charging Lab” is a replaceable working name.

This repository describes a self-service engineering test workspace. No application, live demo, authenticated service or verified protocol support exists yet. Markdown is canonical. Internal documents must not be published wholesale as customer documentation.

## Start by audience

| Audience | Read first | Then review |
| --- | --- | --- |
| Sponsor/product owner | [Business requirements](00_business_requirements.md) | [Scope and gates](01_scope_and_release_plan.md), [decisions](90_decision_log.md) |
| CSMS/OEM/QA engineer | [Journeys](02_user_journeys.md) | [Simulation](specs/simulation.md), [runs](specs/scenario_runs.md), [evidence](specs/observability.md) |
| CPO/eMSP integrator | [Coverage](03_capability_and_protocol_coverage.md) | [Roaming](specs/roaming.md), [routing](specs/routing_traces.md) |
| Developer | [Architecture](06_architecture_and_monorepo.md) | [Functional index](04_functional_requirements.md), [data](07_data_and_lifecycles.md), [delivery](10_delivery_and_acceptance.md) |
| Administrator/operator | [Permissions](08_security_and_permissions.md) | [Workspace](specs/workspace.md), [operations](11_deployment_and_operations.md) |
| Designer/website owner | [Website strategy](09_public_website.md) | [Website behavior](specs/website.md), [route map](02_user_journeys.md) |

## Implementation reading order

Read 00 → 01 → 90 → 03 → 08 → 06 → 07 → relevant domain specs → 10 → 11. Check [NFR targets](05_non_functional_requirements.md), [traceability](91_traceability.md), and [standards baseline](92_standards_and_glossary.md) before estimating a slice. Definitions live in their canonical files; indexes only link to them.

## Review package and approval boundary

Review the R0 boundary, proposed stack, identity approach, initial limits and standard package pins. Record approval in DEC-01 and DEC-02 with name, date and scope. Documentation creation does not approve implementation. R1 and R2 require independent sign-off. [Delivery](10_delivery_and_acceptance.md) contains proposed verification and the five required design walkthroughs; no runtime acceptance has passed.

[Documentation review](98_documentation_review.md) records checks, assumptions and remaining gates. [Change history](99_change_history.md) records material documentation changes. [Sample report](examples/sample_report.md) is invented evidence for design review.

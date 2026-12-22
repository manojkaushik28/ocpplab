# Traceability register

Status: Draft. Owner: QA/product. Each row is a design mapping, not runtime proof. Canonical definitions are linked; acceptance status is in the [delivery register](10_delivery_and_acceptance.md). Capability names correspond to domain specifications and [protocol coverage](03_capability_and_protocol_coverage.md).

| Business need | Capability | Functional requirement | Scenario | Acceptance evidence | Release |
| --- | --- | --- | --- | --- | --- |
| BR-04 | workspace | [FR-WS-001](specs/workspace.md) — Seed and isolate workspaces | SCN-04 | AC-04 — pending | R0 |
| BR-04 | workspace | [FR-WS-002](specs/workspace.md) — Manage membership and service identities | SCN-04 | AC-04 — pending | R0 |
| BR-05 | workspace | [FR-WS-003](specs/workspace.md) — Enroll approved targets | SCN-05 | AC-05 — pending | R0 internal; R1 external |
| BR-11 | workspace | [FR-WS-004](specs/workspace.md) — Enforce quotas, retention and exports | SCN-17 | AC-17 — pending | R0 |
| BR-22 | workspace | [FR-WS-005](specs/workspace.md) — Evaluate enterprise deployment entitlements | SCN-22 | AC-22 — pending | R2 |
| BR-02 | simulation | [FR-SIM-001](specs/simulation.md) — Version station models and fleet topology | SCN-01 | AC-01 — pending | R0 single; R2 fleet |
| BR-02 | simulation | [FR-SIM-002](specs/simulation.md) — Connect and boot a virtual station | SCN-01 | AC-01 — pending | R0 1.6J; R1 2.0.1; R2 2.1 |
| BR-01 | simulation | [FR-SIM-003](specs/simulation.md) — Complete a version-specific charge | SCN-01 | AC-01 — pending | R0 1.6J; R1/R2 2.x |
| BR-02 | simulation | [FR-SIM-004](specs/simulation.md) — Configure the reference CSMS | SCN-02 | AC-02 — pending | R0 |
| BR-06 | simulation | [FR-SIM-005](specs/simulation.md) — Register and inspect physical lab hardware | SCN-06 | AC-06 — pending | R1 |
| BR-02 | simulation | [FR-SIM-006](specs/simulation.md) — Evaluate optional station profiles | SCN-19 | AC-19 — pending | R1/R2 subject to profile approval |
| BR-16 | simulation | [FR-SIM-007](specs/simulation.md) — Simulate site energy and EV arrivals | SCN-14 | AC-14 — pending | R2 |
| BR-03 | scenario runs | [FR-RUN-001](specs/scenario_runs.md) — Publish versioned suites | SCN-03 | AC-03 — pending | R0 |
| BR-09 | scenario runs | [FR-RUN-002](specs/scenario_runs.md) — Create idempotent bounded runs | SCN-18 | AC-18 — pending | R0 |
| BR-03 | scenario runs | [FR-RUN-003](specs/scenario_runs.md) — Execute and classify outcomes | SCN-03 | AC-03 — pending | R0 |
| BR-21 | scenario runs | [FR-RUN-004](specs/scenario_runs.md) — Cancel, clean up and recover runs | SCN-09 | AC-09 — pending | R0 |
| BR-09 | scenario runs | [FR-RUN-005](specs/scenario_runs.md) — Schedule and gate CI runs | SCN-10 | AC-10 — pending | R1 |
| BR-06 | routing traces | [FR-RTR-001](specs/routing_traces.md) — Review and apply route revisions | SCN-06 | AC-06 — pending | R1 |
| BR-08 | routing traces | [FR-RTR-002](specs/routing_traces.md) — Capture pass-through traffic safely | SCN-06 | AC-06 — pending | R1 |
| BR-13 | routing traces | [FR-RTR-003](specs/routing_traces.md) — Import sanitized offline trace bundles | SCN-11 | AC-11 — pending | R2 |
| BR-14 | routing traces | [FR-RTR-004](specs/routing_traces.md) — Compare two approved CSMS builds | SCN-12 | AC-12 — pending | R2 |
| BR-07 | roaming | [FR-OCPI-001](specs/roaming.md) — Discover and enroll bilateral peers | SCN-07 | AC-07 — pending | R1 2.2.1; R2 2.1.1/2.3.0 |
| BR-07 | roaming | [FR-OCPI-002](specs/roaming.md) — Rotate and revoke partner credentials | SCN-07 | AC-07 — pending | R1 |
| BR-07 | roaming | [FR-OCPI-003](specs/roaming.md) — Synchronize core module data | SCN-07 | AC-07 — pending | R1 2.2.1; R2 other versions |
| BR-07 | roaming | [FR-OCPI-004](specs/roaming.md) — Track asynchronous command results | SCN-08 | AC-08 — pending | R1 |
| BR-15 | roaming | [FR-OCPI-005](specs/roaming.md) — Reconcile charger sessions and CDRs | SCN-13 | AC-13 — pending | R1 basic; R2 expanded |
| BR-07 | roaming | [FR-OCPI-006](specs/roaming.md) — Evaluate hub and optional modules | SCN-20 | AC-20 — pending | R2 subject to profile approval |
| BR-08 | observability | [FR-OBS-001](specs/observability.md) — Correlate and inspect evidence | SCN-03 | AC-03 — pending | R0 |
| BR-10 | observability | [FR-OBS-002](specs/observability.md) — Compute health and alerts | SCN-21 | AC-21 — pending | R0 internal; R1 external |
| BR-08 | observability | [FR-OBS-003](specs/observability.md) — Export and share scoped reports | SCN-17 | AC-17 — pending | R0 exports; R1 safe sharing |
| BR-18 | observability | [FR-OBS-004](specs/observability.md) — Explain evidence with a read-only assistant | SCN-16 | AC-16 — pending | R2 |
| BR-09 | automation | [FR-API-001](specs/automation.md) — Expose one permissioned versioned API | SCN-18 | AC-18 — pending | R0 |
| BR-20 | automation | [FR-API-002](specs/automation.md) — Validate playground requests | SCN-23 | AC-23 — pending | R0 offline; R1 send |
| BR-09 | automation | [FR-API-003](specs/automation.md) — Deliver CLI, SDK and webhook integrations | SCN-10 | AC-10 — pending | R1 CLI/webhooks; R2 SDK/MCP |
| BR-17 | automation | [FR-API-004](specs/automation.md) — Enroll customer-network runners | SCN-15 | AC-15 — pending | R2 |
| BR-19 | automation | [FR-API-005](specs/automation.md) — Bound load and resilience experiments | SCN-24 | AC-24 — pending | R2 |
| BR-12 | website | [FR-WEB-001](specs/website.md) — Publish truthful capability pages | SCN-25 | AC-25 — pending | R0 |
| BR-12 | website | [FR-WEB-002](specs/website.md) — Run an isolated synthetic demo | SCN-25 | AC-25 — pending | R0 |
| BR-01 | website | [FR-WEB-003](specs/website.md) — Preserve onboarding and console context | SCN-01 | AC-01 — pending | R0 |
| BR-12 | website | [FR-WEB-004](specs/website.md) — Handle enquiry and contact submissions honestly | SCN-25 | AC-25 — pending | R0 |

## Reverse business coverage

| BR | Functional coverage |
| --- | --- |
| BR-01 | FR-SIM-003, FR-WEB-003 |
| BR-02 | FR-SIM-001, FR-SIM-002, FR-SIM-004, FR-SIM-006 |
| BR-03 | FR-RUN-001, FR-RUN-003 |
| BR-04 | FR-WS-001, FR-WS-002 |
| BR-05 | FR-WS-003 |
| BR-06 | FR-SIM-005, FR-RTR-001 |
| BR-07 | FR-OCPI-001, FR-OCPI-002, FR-OCPI-003, FR-OCPI-004, FR-OCPI-006 |
| BR-08 | FR-RTR-002, FR-OBS-001, FR-OBS-003 |
| BR-09 | FR-RUN-002, FR-RUN-005, FR-API-001, FR-API-003 |
| BR-10 | FR-OBS-002 |
| BR-11 | FR-WS-004 |
| BR-12 | FR-WEB-001, FR-WEB-002, FR-WEB-004 |
| BR-13 | FR-RTR-003 |
| BR-14 | FR-RTR-004 |
| BR-15 | FR-OCPI-005 |
| BR-16 | FR-SIM-007 |
| BR-17 | FR-API-004 |
| BR-18 | FR-OBS-004 |
| BR-19 | FR-API-005 |
| BR-20 | FR-API-002 |
| BR-21 | FR-RUN-004 |
| BR-22 | FR-WS-005 |

## Six proposed additions

| Addition | BR / canonical FR | Verification / evidence | Release |
| --- | --- | --- | --- |
| Trace to offline bundle | BR-13 / FR-RTR-003 | SCN-11 / AC-11 | R2 |
| Differential CSMS comparison | BR-14 / FR-RTR-004 | SCN-12 / AC-12 | R2 |
| Cross-protocol reconciliation | BR-15 / FR-OCPI-005 | SCN-13 / AC-13 | R1 basic, R2 expanded |
| EV/site energy simulation | BR-16 / FR-SIM-007 | SCN-14 / AC-14 | R2 |
| Customer-network runner | BR-17 / FR-API-004 | SCN-15 / AC-15 | R2 |
| Read-only evidence assistant | BR-18 / FR-OBS-004 | SCN-16 / AC-16 | R2 |

## NFR evidence mapping

| Non-functional requirement | Verification family | Release gate |
| --- | --- | --- |
| NFR-01/02/03 | Reference workload metrics + SCN-01/03/17 | R0 latency/capacity/capture |
| NFR-04 | SCN-25 | R0 browser/keyboard/accessibility |
| NFR-05/06 | SCN-04/17 | R0 isolation/redaction |
| NFR-07/08 | SCN-09 | R0 restart/cancellation |
| NFR-09 | SCN-01/11/12 | R0 deterministic fixtures, R2 imported replay |
| NFR-10 | SCN-21 | R1 staging restore |
| NFR-11/13 | SCN-17/24 | R0 quotas/retention; R2 load |
| NFR-12 | SCN-10 | R1 CI interoperability |
| NFR-14 | SCN-25/11 | R0 demo, R2 offline replay |
| NFR-15 | SCN-01/07/19/20 | Each released version/profile |
| NFR-16 | SCN-24 | R2 load metrics/recovery |

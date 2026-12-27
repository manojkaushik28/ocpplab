# Requirements traceability matrix

**Description:** This document connects business requirements to functional requirements, verification scenarios, acceptance records and releases. Use it to check that a requirement has a delivery and evidence path; a link in the matrix does not mean that a test has passed.

Status: Draft. Owner: QA/product. Each row is a design mapping, not runtime proof. Canonical definitions are linked; acceptance status is in the [delivery register](10_delivery_and_acceptance.md). Capability names correspond to domain specifications and [protocol coverage](03_capability_and_protocol_coverage.md).

| Business need | Capability | Functional requirement | Scenario | Acceptance evidence | Release |
| --- | --- | --- | --- | --- | --- |
| BR-04 | workspace | [FR-WS-001](specs/workspace.md#fr-ws-001--workspace-creation-and-data-isolation) — Workspace creation and data isolation | SCN-04 | AC-04 — pending | R0 |
| BR-04 | workspace | [FR-WS-002](specs/workspace.md#fr-ws-002--member-invitations-roles-and-service-identities) — Member invitations, roles and service identities | SCN-04 | AC-04 — pending | R0 |
| BR-05 | workspace | [FR-WS-003](specs/workspace.md#fr-ws-003--test-target-registration-and-approval) — Test target registration and approval | SCN-05 | AC-05 — pending | R0 internal; R1 external |
| BR-11 | workspace | [FR-WS-004](specs/workspace.md#fr-ws-004--usage-limits-retention-and-export-controls) — Usage limits, retention and export controls | SCN-17 | AC-17 — pending | R0 |
| BR-22 | workspace | [FR-WS-005](specs/workspace.md#fr-ws-005--enterprise-deployment-and-access-policies) — Enterprise deployment and access policies | SCN-22 | AC-22 — pending | R2 |
| BR-02 | simulation | [FR-SIM-001](specs/simulation.md#fr-sim-001--station-models-connectors-and-fleet-templates) — Station models, connectors and fleet templates | SCN-01 | AC-01 — pending | R0 single; R2 fleet |
| BR-02 | simulation | [FR-SIM-002](specs/simulation.md#fr-sim-002--station-connection-boot-and-heartbeat) — Station connection, boot and heartbeat | SCN-01, SCN-19 | AC-01, AC-19 — pending | R0 1.6J; R1 2.0.1; R2 2.1 |
| BR-01 | simulation | [FR-SIM-003](specs/simulation.md#fr-sim-003--charging-session-lifecycle-and-metering) — Charging session lifecycle and metering | SCN-01, SCN-19 | AC-01, AC-19 — pending | R0 1.6J; R1/R2 2.x |
| BR-02 | simulation | [FR-SIM-004](specs/simulation.md#fr-sim-004--reference-csms-response-configuration) — Reference CSMS response configuration | SCN-02 | AC-02 — pending | R0 |
| BR-06 | simulation | [FR-SIM-005](specs/simulation.md#fr-sim-005--physical-lab-charger-registration-and-testing) — Physical lab charger registration and testing | SCN-06 | AC-06 — pending | R1 |
| BR-02 | simulation | [FR-SIM-006](specs/simulation.md#fr-sim-006--version-specific-device-and-charging-features) — Version-specific device and charging features | SCN-19 | AC-19 — pending | R1/R2 subject to profile approval |
| BR-16 | simulation | [FR-SIM-007](specs/simulation.md#fr-sim-007--ev-arrival-state-of-charge-and-site-power-sharing) — EV arrival, state of charge and site power sharing | SCN-14 | AC-14 — pending | R2 |
| BR-03 | scenario runs | [FR-RUN-001](specs/scenario_runs.md#fr-run-001--scenario-suite-authoring-and-versioning) — Scenario suite authoring and versioning | SCN-03 | AC-03 — pending | R0 |
| BR-09 | scenario runs | [FR-RUN-002](specs/scenario_runs.md#fr-run-002--run-creation-configuration-snapshots-and-duplicate-requests) — Run creation, configuration snapshots and duplicate requests | SCN-18 | AC-18 — pending | R0 |
| BR-03 | scenario runs | [FR-RUN-003](specs/scenario_runs.md#fr-run-003--test-execution-and-result-classification) — Test execution and result classification | SCN-03 | AC-03 — pending | R0 |
| BR-21 | scenario runs | [FR-RUN-004](specs/scenario_runs.md#fr-run-004--run-cancellation-cleanup-and-recovery) — Run cancellation, cleanup and recovery | SCN-09 | AC-09 — pending | R0 |
| BR-09 | scenario runs | [FR-RUN-005](specs/scenario_runs.md#fr-run-005--machine-readable-results-schedules-and-ci-gates) — Machine-readable results, schedules and CI gates | SCN-10 | AC-10 — pending | R0 machine result; R1 scheduling and CI integration |
| BR-06 | routing traces | [FR-RTR-001](specs/routing_traces.md#fr-rtr-001--route-review-activation-and-rollback) — Route review, activation and rollback | SCN-06 | AC-06 — pending | R1 |
| BR-08 | routing traces | [FR-RTR-002](specs/routing_traces.md#fr-rtr-002--live-ocpp-forwarding-and-trace-capture) — Live OCPP forwarding and trace capture | SCN-06 | AC-06 — pending | R1 |
| BR-13 | routing traces | [FR-RTR-003](specs/routing_traces.md#fr-rtr-003--sanitized-trace-import-and-offline-replay) — Sanitized trace import and offline replay | SCN-11 | AC-11 — pending | R2 |
| BR-14 | routing traces | [FR-RTR-004](specs/routing_traces.md#fr-rtr-004--differential-testing-of-two-csms-builds) — Differential testing of two CSMS builds | SCN-12 | AC-12 — pending | R2 |
| BR-07 | roaming | [FR-OCPI-001](specs/roaming.md#fr-ocpi-001--roaming-peer-discovery-and-registration) — Roaming peer discovery and registration | SCN-07 | AC-07 — pending | R1 2.2.1; R2 2.1.1/2.3.0 |
| BR-07 | roaming | [FR-OCPI-002](specs/roaming.md#fr-ocpi-002--partner-credential-rotation-and-revocation) — Partner credential rotation and revocation | SCN-07 | AC-07 — pending | R1 |
| BR-07 | roaming | [FR-OCPI-003](specs/roaming.md#fr-ocpi-003--roaming-module-synchronization) — Roaming module synchronization | SCN-07 | AC-07 — pending | R1 2.2.1; R2 other versions |
| BR-07 | roaming | [FR-OCPI-004](specs/roaming.md#fr-ocpi-004--asynchronous-roaming-command-tracking) — Asynchronous roaming command tracking | SCN-08 | AC-08 — pending | R1 |
| BR-15 | roaming | [FR-OCPI-005](specs/roaming.md#fr-ocpi-005--transaction-session-and-cdr-reconciliation) — Transaction, Session and CDR reconciliation | SCN-13 | AC-13 — pending | R1 basic; R2 expanded |
| BR-07 | roaming | [FR-OCPI-006](specs/roaming.md#fr-ocpi-006--hub-topology-and-optional-module-qualification) — Hub topology and optional module qualification | SCN-20 | AC-20 — pending | R2 subject to profile approval |
| BR-08 | observability | [FR-OBS-001](specs/observability.md#fr-obs-001--correlated-trace-search-and-failure-evidence) — Correlated trace search and failure evidence | SCN-03 | AC-03 — pending | R0 |
| BR-10 | observability | [FR-OBS-002](specs/observability.md#fr-obs-002--path-health-freshness-and-alerts) — Path health, freshness and alerts | SCN-21 | AC-21 — pending | R0 internal; R1 external |
| BR-08 | observability | [FR-OBS-003](specs/observability.md#fr-obs-003--redacted-reports-exports-and-controlled-sharing) — Redacted reports, exports and controlled sharing | SCN-17 | AC-17 — pending | R0 exports; R1 safe sharing |
| BR-18 | observability | [FR-OBS-004](specs/observability.md#fr-obs-004--read-only-explanations-of-failed-assertions) — Read-only explanations of failed assertions | SCN-16 | AC-16 — pending | R2 |
| BR-09 | automation | [FR-API-001](specs/automation.md#fr-api-001--versioned-control-api-and-consistent-permissions) — Versioned control API and consistent permissions | SCN-18 | AC-18 — pending | R0 |
| BR-20 | automation | [FR-API-002](specs/automation.md#fr-api-002--schema-based-protocol-request-playground) — Schema-based protocol request playground | SCN-23 | AC-23 — pending | R0 offline; R1 send |
| BR-09 | automation | [FR-API-003](specs/automation.md#fr-api-003--cli-sdk-webhook-and-read-only-mcp-integration) — CLI, SDK, webhook and read-only MCP integration | SCN-10 | AC-10 — pending | R1 CLI/webhooks; R2 SDK/MCP |
| BR-17 | automation | [FR-API-004](specs/automation.md#fr-api-004--private-runner-registration-and-job-leases) — Private runner registration and job leases | SCN-15 | AC-15 — pending | R2 |
| BR-19 | automation | [FR-API-005](specs/automation.md#fr-api-005--bounded-load-generation-and-resilience-experiments) — Bounded load generation and resilience experiments | SCN-24 | AC-24 — pending | R2 |
| BR-12 | website | [FR-WEB-001](specs/website.md#fr-web-001--public-website-and-verified-capability-information) — Public website and verified capability information | SCN-25 | AC-25 — pending | R0 |
| BR-12 | website | [FR-WEB-002](specs/website.md#fr-web-002--browser-only-charging-demo-and-sample-report) — Browser-only charging demo and sample report | SCN-25 | AC-25 — pending | R0 |
| BR-01 | website | [FR-WEB-003](specs/website.md#fr-web-003--sign-in-handoff-workspace-context-and-repeat-runs) — Sign-in handoff, workspace context and repeat runs | SCN-01 | AC-01 — pending | R0 |
| BR-12 | website | [FR-WEB-004](specs/website.md#fr-web-004--contact-demo-request-and-plan-enquiry-forms) — Contact, demo request and plan enquiry forms | SCN-25 | AC-25 — pending | R0 |
| BR-25 | developer_tools | [FR-DEV-001](specs/developer_tools.md#fr-dev-001--machine-readable-operation-catalog-and-api-compatibility) — Machine-readable operation catalog and API compatibility | SCN-28 | AC-28 — pending | R1 |
| BR-25 | developer_tools | [FR-DEV-002](specs/developer_tools.md#fr-dev-002--developer-credential-and-local-cli-session-lifecycle) — Developer credential and local CLI session lifecycle | SCN-28 | AC-28 — pending | R1 |
| BR-25 | developer_tools | [FR-DEV-003](specs/developer_tools.md#fr-dev-003--python-and-typescript-client-packages) — Python and TypeScript client packages | SCN-29 | AC-29 — pending | R2 |
| BR-25 | developer_tools | [FR-DEV-004](specs/developer_tools.md#fr-dev-004--discoverable-cross-platform-command-line) — Discoverable cross-platform command line | SCN-29 | AC-29 — pending | R1 |
| BR-26 | developer_tools | [FR-DEV-005](specs/developer_tools.md#fr-dev-005--workspace-scoped-read-only-mcp-service) — Workspace-scoped read-only MCP service | SCN-30 | AC-30 — pending | R2 |
| BR-26 | developer_tools | [FR-DEV-006](specs/developer_tools.md#fr-dev-006--confirmed-agent-write-operations) — Confirmed agent write operations | SCN-30 | AC-30 — pending | R2 proposed write expansion |
| BR-26 | developer_tools | [FR-DEV-007](specs/developer_tools.md#fr-dev-007--versioned-agent-workflow-skill-packages) — Versioned agent workflow skill packages | SCN-31 | AC-31 — pending | R2 |
| BR-30 | developer_tools | [FR-DEV-008](specs/developer_tools.md#fr-dev-008--developer-onboarding-and-client-release-documentation) — Developer onboarding and client release documentation | SCN-39 | AC-39 — pending | R0 core guides; R1/R2 client guides |
| BR-23 | fleet_management | [FR-FLT-001](specs/fleet_management.md#fr-flt-001--distinct-station-inventories-and-connection-observations) — Distinct station inventories and connection observations | SCN-26 | AC-26 — pending | R1 |
| BR-23 | fleet_management | [FR-FLT-002](specs/fleet_management.md#fr-flt-002--sites-geographic-maps-and-publication-controls) — Sites, geographic maps and publication controls | SCN-26 | AC-26 — pending | R1 |
| BR-23 | fleet_management | [FR-FLT-003](specs/fleet_management.md#fr-flt-003--fleet-session-history-and-power-profiles) — Fleet session history and power profiles | SCN-27 | AC-27 — pending | R1 |
| BR-24 | fleet_management | [FR-FLT-004](specs/fleet_management.md#fr-flt-004--reviewed-station-model-catalog) — Reviewed station model catalog | SCN-26 | AC-26 — pending | R1 catalog; R2 expanded fleet |
| BR-24 | fleet_management | [FR-FLT-005](specs/fleet_management.md#fr-flt-005--bounded-asynchronous-fleet-deployment) — Bounded asynchronous fleet deployment | SCN-26 | AC-26 — pending | R2 |
| BR-23 | fleet_management | [FR-FLT-006](specs/fleet_management.md#fr-flt-006--station-diagnostics-and-authorized-command-panels) — Station diagnostics and authorized command panels | SCN-27 | AC-27 — pending | R1/R2 qualified actions |
| BR-23 | fleet_management | [FR-FLT-007](specs/fleet_management.md#fr-flt-007--version-aware-test-authorization-catalogs) — Version-aware test authorization catalogs | SCN-27 | AC-27 — pending | R1 |
| BR-23 | fleet_management | [FR-FLT-008](specs/fleet_management.md#fr-flt-008--managed-test-tariffs-and-session-cost-breakdowns) — Managed test tariffs and session cost breakdowns | SCN-27 | AC-27 — pending | R1 basic; R2 expanded tariff profiles |
| BR-28 | product_access | [FR-ACC-001](specs/product_access.md#fr-acc-001--hosted-account-and-session-lifecycle) — Hosted account and session lifecycle | SCN-34 | AC-34 — pending | R1 hosted |
| BR-28 | product_access | [FR-ACC-002](specs/product_access.md#fr-acc-002--organization-and-workspace-administration) — Organization and workspace administration | SCN-34 | AC-34 — pending | R1 hosted |
| BR-28 | product_access | [FR-ACC-003](specs/product_access.md#fr-acc-003--roaming-party-business-identity) — Roaming party business identity | SCN-37 | AC-37 — pending | R1 |
| BR-29 | product_access | [FR-ACC-004](specs/product_access.md#fr-acc-004--platform-subscription-and-entitlement-lifecycle) — Platform subscription and entitlement lifecycle | SCN-35 | AC-35 — pending | R2 commercial |
| BR-29 | product_access | [FR-ACC-005](specs/product_access.md#fr-acc-005--explainable-service-usage-and-budget-estimates) — Explainable service usage and budget estimates | SCN-35 | AC-35 — pending | R2 commercial |
| BR-28 | product_access | [FR-ACC-006](specs/product_access.md#fr-acc-006--privacy-controls-and-accountable-data-lifecycle) — Privacy controls and accountable data lifecycle | SCN-34 | AC-34 — pending | R1 hosted; R2 commercial extensions |
| BR-27 | ai_tools | [FR-AI-001](specs/ai_tools.md#fr-ai-001--read-only-fleet-questions-with-tables-and-charts) — Read-only fleet questions with tables and charts | SCN-32 | AC-32 — pending | R2 |
| BR-27 | ai_tools | [FR-AI-002](specs/ai_tools.md#fr-ai-002--scoped-conversation-history-and-ai-budgets) — Scoped conversation history and AI budgets | SCN-32 | AC-32 — pending | R2 |
| BR-26 | ai_tools | [FR-AI-003](specs/ai_tools.md#fr-ai-003--operator-assistant-with-reviewed-action-proposals) — Operator assistant with reviewed action proposals | SCN-33 | AC-33 — pending | R2 proposed write expansion |
| BR-30 | scenario_runs | [FR-RUN-006](specs/scenario_runs.md#fr-run-006--visual-and-declarative-workflow-authoring) — Visual and declarative workflow authoring | SCN-36 | AC-36 — pending | R1 enhanced editor |
| BR-30 | scenario_runs | [FR-RUN-007](specs/scenario_runs.md#fr-run-007--protocol-test-catalogs-and-per-case-evidence-provenance) — Protocol test catalogs and per-case evidence provenance | SCN-36 | AC-36 — pending | R1/R2 per qualified protocol |
| BR-24 | roaming | [FR-OCPI-007](specs/roaming.md#fr-ocpi-007--deterministic-roaming-dataset-generation) — Deterministic roaming dataset generation | SCN-37 | AC-37 — pending | R2 |
| BR-07 | roaming | [FR-OCPI-008](specs/roaming.md#fr-ocpi-008--roaming-delivery-queues-and-resubmission-evidence) — Roaming delivery queues and resubmission evidence | SCN-37 | AC-37 — pending | R1 |
| BR-07 | roaming | [FR-OCPI-009](specs/roaming.md#fr-ocpi-009--role-aware-roaming-workflows-and-optional-extensions) — Role-aware roaming workflows and optional extensions | SCN-37 | AC-37 — pending | R1 core; R2 optional profiles/extensions |
| BR-06 | routing_traces | [FR-RTR-005](specs/routing_traces.md#fr-rtr-005--multi-backend-investigation-and-controlled-cutover) — Multi-backend investigation and controlled cutover | SCN-38 | AC-38 — pending | R2 reviewed proxy expansion |
| BR-06 | routing_traces | [FR-RTR-006](specs/routing_traces.md#fr-rtr-006--proxy-admission-profiles-and-authorization-fallback) — Proxy admission, profiles and authorization fallback | SCN-38 | AC-38 — pending | R1 |
| BR-30 | website | [FR-WEB-005](specs/website.md#fr-web-005--complete-original-product-and-learning-information-architecture) — Complete original product and learning information architecture | SCN-39 | AC-39 — pending | R0 core; R1/R2 expanded content |
| BR-31 | energy_and_extensions | [FR-EXT-001](specs/energy_and_extensions.md#fr-ext-001--sandbox-booking-extension-lifecycle) — Sandbox booking extension lifecycle | SCN-40 | AC-40 — pending | R2 optional extension |
| BR-16 | energy_and_extensions | [FR-EXT-002](specs/energy_and_extensions.md#fr-ext-002--scoped-energy-limits-and-observed-power) — Scoped energy limits and observed power | SCN-40 | AC-40 — pending | R2 qualified energy profiles |

## Reverse business coverage

| BR | Functional coverage |
| --- | --- |
| BR-01 | FR-SIM-003, FR-WEB-003 |
| BR-02 | FR-SIM-001, FR-SIM-002, FR-SIM-004, FR-SIM-006 |
| BR-03 | FR-RUN-001, FR-RUN-003 |
| BR-04 | FR-WS-001, FR-WS-002 |
| BR-05 | FR-WS-003 |
| BR-06 | FR-SIM-005, FR-RTR-001, FR-RTR-005, FR-RTR-006 |
| BR-07 | FR-OCPI-001, FR-OCPI-002, FR-OCPI-003, FR-OCPI-004, FR-OCPI-006, FR-OCPI-008, FR-OCPI-009 |
| BR-08 | FR-RTR-002, FR-OBS-001, FR-OBS-003 |
| BR-09 | FR-RUN-002, FR-RUN-005, FR-API-001, FR-API-003 |
| BR-10 | FR-OBS-002 |
| BR-11 | FR-WS-004 |
| BR-12 | FR-WEB-001, FR-WEB-002, FR-WEB-004 |
| BR-13 | FR-RTR-003 |
| BR-14 | FR-RTR-004 |
| BR-15 | FR-OCPI-005 |
| BR-16 | FR-SIM-007, FR-EXT-002 |
| BR-17 | FR-API-004 |
| BR-18 | FR-OBS-004 |
| BR-19 | FR-API-005 |
| BR-20 | FR-API-002 |
| BR-21 | FR-RUN-004 |
| BR-22 | FR-WS-005 |
| BR-25 | FR-DEV-001, FR-DEV-002, FR-DEV-003, FR-DEV-004 |
| BR-26 | FR-DEV-005, FR-DEV-006, FR-DEV-007, FR-AI-003 |
| BR-30 | FR-DEV-008, FR-RUN-006, FR-RUN-007, FR-WEB-005 |
| BR-23 | FR-FLT-001, FR-FLT-002, FR-FLT-003, FR-FLT-006, FR-FLT-007, FR-FLT-008 |
| BR-24 | FR-FLT-004, FR-FLT-005, FR-OCPI-007 |
| BR-28 | FR-ACC-001, FR-ACC-002, FR-ACC-003, FR-ACC-006 |
| BR-29 | FR-ACC-004, FR-ACC-005 |
| BR-27 | FR-AI-001, FR-AI-002 |
| BR-31 | FR-EXT-001 |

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
| NFR-12 | SCN-10 | R0 machine verdict; R1 CI interoperability |
| NFR-14 | SCN-25/11 | R0 demo, R2 offline replay |
| NFR-15 | SCN-01/07/19/20 | Each released version/profile |
| NFR-16 | SCN-24 | R2 load metrics/recovery |

## Mapping qualification

The BR column is the primary business outcome, not an exclusive claim that a requirement serves no other actor. Cross-cutting operations, evidence and isolation also contribute to BR-04, BR-08 and BR-21. Scenario families must cover the concrete publication/error/revocation/cleanup branches in their canonical FR definitions; a named reference alone is insufficient. The delivery register owns branch-level evidence and the release-to-slice completion map. The substantive review register records remaining readiness gaps separately from automated structural coverage.

## Development task coverage

The [106-task development backlog](15_development_backlog.md) links each of the 75 functional requirements to at least one release-qualified task and includes a separate 20-NFR coverage index. Its tasks carry the existing BR/SCN/AC relationships from this register; the [execution plan](14_development_execution_plan.md) defines milestone evidence. This execution mapping supplements the canonical matrix without creating new requirement IDs or passing acceptance records.

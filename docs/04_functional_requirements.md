# Functional requirements index

Status: Draft. Definitions and Given/When/Then acceptance are canonical in domain files; this is a navigation index.

| Requirement | Behavior | Release |
| --- | --- | --- |
| [FR-WS-001](specs/workspace.md#fr-ws-001--seed-and-isolate-workspaces) | Seed and isolate workspaces | R0 |
| [FR-WS-002](specs/workspace.md#fr-ws-002--manage-membership-and-service-identities) | Manage membership and service identities | R0 |
| [FR-WS-003](specs/workspace.md#fr-ws-003--enroll-approved-targets) | Enroll approved targets | R0 internal; R1 external |
| [FR-WS-004](specs/workspace.md#fr-ws-004--enforce-quotas-retention-and-exports) | Enforce quotas, retention and exports | R0 |
| [FR-WS-005](specs/workspace.md#fr-ws-005--evaluate-enterprise-deployment-entitlements) | Evaluate enterprise deployment entitlements | R2 |
| [FR-SIM-001](specs/simulation.md#fr-sim-001--version-station-models-and-fleet-topology) | Version station models and fleet topology | R0 single; R2 fleet |
| [FR-SIM-002](specs/simulation.md#fr-sim-002--connect-and-boot-a-virtual-station) | Connect and boot a virtual station | R0 1.6J; R1 2.0.1; R2 2.1 |
| [FR-SIM-003](specs/simulation.md#fr-sim-003--complete-a-version-specific-charge) | Complete a version-specific charge | R0 1.6J; R1/R2 2.x |
| [FR-SIM-004](specs/simulation.md#fr-sim-004--configure-the-reference-csms) | Configure the reference CSMS | R0 |
| [FR-SIM-005](specs/simulation.md#fr-sim-005--register-and-inspect-physical-lab-hardware) | Register and inspect physical lab hardware | R1 |
| [FR-SIM-006](specs/simulation.md#fr-sim-006--evaluate-optional-station-profiles) | Evaluate optional station profiles | R1/R2 subject to profile approval |
| [FR-SIM-007](specs/simulation.md#fr-sim-007--simulate-site-energy-and-ev-arrivals) | Simulate site energy and EV arrivals | R2 |
| [FR-RUN-001](specs/scenario_runs.md#fr-run-001--publish-versioned-suites) | Publish versioned suites | R0 |
| [FR-RUN-002](specs/scenario_runs.md#fr-run-002--create-idempotent-bounded-runs) | Create idempotent bounded runs | R0 |
| [FR-RUN-003](specs/scenario_runs.md#fr-run-003--execute-and-classify-outcomes) | Execute and classify outcomes | R0 |
| [FR-RUN-004](specs/scenario_runs.md#fr-run-004--cancel-clean-up-and-recover-runs) | Cancel, clean up and recover runs | R0 |
| [FR-RUN-005](specs/scenario_runs.md#fr-run-005--schedule-and-gate-ci-runs) | Schedule and gate CI runs | R1 |
| [FR-RTR-001](specs/routing_traces.md#fr-rtr-001--review-and-apply-route-revisions) | Review and apply route revisions | R1 |
| [FR-RTR-002](specs/routing_traces.md#fr-rtr-002--capture-pass-through-traffic-safely) | Capture pass-through traffic safely | R1 |
| [FR-RTR-003](specs/routing_traces.md#fr-rtr-003--import-sanitized-offline-trace-bundles) | Import sanitized offline trace bundles | R2 |
| [FR-RTR-004](specs/routing_traces.md#fr-rtr-004--compare-two-approved-csms-builds) | Compare two approved CSMS builds | R2 |
| [FR-OCPI-001](specs/roaming.md#fr-ocpi-001--discover-and-enroll-bilateral-peers) | Discover and enroll bilateral peers | R1 2.2.1; R2 2.1.1/2.3.0 |
| [FR-OCPI-002](specs/roaming.md#fr-ocpi-002--rotate-and-revoke-partner-credentials) | Rotate and revoke partner credentials | R1 |
| [FR-OCPI-003](specs/roaming.md#fr-ocpi-003--synchronize-core-module-data) | Synchronize core module data | R1 2.2.1; R2 other versions |
| [FR-OCPI-004](specs/roaming.md#fr-ocpi-004--track-asynchronous-command-results) | Track asynchronous command results | R1 |
| [FR-OCPI-005](specs/roaming.md#fr-ocpi-005--reconcile-charger-sessions-and-cdrs) | Reconcile charger sessions and CDRs | R1 basic; R2 expanded |
| [FR-OCPI-006](specs/roaming.md#fr-ocpi-006--evaluate-hub-and-optional-modules) | Evaluate hub and optional modules | R2 subject to profile approval |
| [FR-OBS-001](specs/observability.md#fr-obs-001--correlate-and-inspect-evidence) | Correlate and inspect evidence | R0 |
| [FR-OBS-002](specs/observability.md#fr-obs-002--compute-health-and-alerts) | Compute health and alerts | R0 internal; R1 external |
| [FR-OBS-003](specs/observability.md#fr-obs-003--export-and-share-scoped-reports) | Export and share scoped reports | R0 exports; R1 safe sharing |
| [FR-OBS-004](specs/observability.md#fr-obs-004--explain-evidence-with-a-read-only-assistant) | Explain evidence with a read-only assistant | R2 |
| [FR-API-001](specs/automation.md#fr-api-001--expose-one-permissioned-versioned-api) | Expose one permissioned versioned API | R0 |
| [FR-API-002](specs/automation.md#fr-api-002--validate-playground-requests) | Validate playground requests | R0 offline; R1 send |
| [FR-API-003](specs/automation.md#fr-api-003--deliver-cli-sdk-and-webhook-integrations) | Deliver CLI, SDK and webhook integrations | R1 CLI/webhooks; R2 SDK/MCP |
| [FR-API-004](specs/automation.md#fr-api-004--enroll-customer-network-runners) | Enroll customer-network runners | R2 |
| [FR-API-005](specs/automation.md#fr-api-005--bound-load-and-resilience-experiments) | Bound load and resilience experiments | R2 |
| [FR-WEB-001](specs/website.md#fr-web-001--publish-truthful-capability-pages) | Publish truthful capability pages | R0 |
| [FR-WEB-002](specs/website.md#fr-web-002--run-an-isolated-synthetic-demo) | Run an isolated synthetic demo | R0 |
| [FR-WEB-003](specs/website.md#fr-web-003--preserve-onboarding-and-console-context) | Preserve onboarding and console context | R0 |
| [FR-WEB-004](specs/website.md#fr-web-004--handle-enquiry-and-contact-submissions-honestly) | Handle enquiry and contact submissions honestly | R0 |

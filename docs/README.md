# EV Lab documentation guide

**Description:** This guide explains how the requirements, design and delivery documents fit together and where each audience should begin. Use it to find the business needs, detailed behavior, open decisions and acceptance evidence for the proposed testing platform.

Status: **R0 implementation authorized; release acceptance pending**. Prepared 2026-12-22. R0 scope was approved by the user on 2026-12-22 (DEC-01); Perry is selected for the application toolchain; remaining stack details and release/support claims remain pending. Role owners below are proposed responsibilities; named approvers remain to be assigned. “EV Lab” is the final product name approved by the user on 2026-12-22.

This repository defines a self-service engineering test workspace. The user approved the UI/UX plan and authorized implementation on 2026-12-22. An initial website, Perry-powered synthetic demo and console UI preview are implemented; the current private local platform executes a selected OCPP 1.6J subset, and the approved separate internal OCPP 2.0.1 five-action subset, while complete release/protocol acceptance remains pending. The offline documentation viewer is available as authoring tooling. Markdown is canonical. Internal documents must not be published wholesale as customer documentation.

**Current delivery priority:** local R0 first. The user deferred hosting setup on 2026-12-22 and confirmed India for later AWS hosting; exact region and cloud setup are not local blockers.

The native local platform supports persisted stations/suites and actual internal charging runs with captured evidence; run `npm run standards:fetch`, `npm run standards:prepare-selected` and `npm run dev:local`. See the [local execution guide](17_local_execution_delivery.md). Full R0 acceptance and the complete developer/product release remain unfinished; implemented local developer tools are recorded in the delivery guide.

For current code, local preview commands and known compatibility gates, see [the project README](../README.md) and [implementation status](94_implementation_status.md).

Self-hosted Keycloak is selected for the first hosted release. Read the [identity comparison and qualification plan](13_identity_service_comparison.md) for the rationale, reviewed alternatives and remaining integration gates.

## Complete development plan

Start with the [master execution plan](14_development_execution_plan.md) and [complete task-by-task closure checklist](21_complete_task_plan.md). The plan now assigns **all 106 existing tasks to 12 execution waves**, with current implementation, remaining work, dependencies, owner gates and specific completion evidence. The [backlog](15_development_backlog.md) preserves 35 R0, 42 R1 and 29 R2 tasks and all requirement mappings. The [18-package roadmap](96_development_roadmap.md) supplies package boundaries. The user wants every task completed; deferred work remains unfinished, and no optional task is silently dropped. AWS setup remains deferred; real accounts/tenants and local developer tools are already partially implemented.

For the earlier SDK/CLI/MCP/skills/fleet-chat question, read the [developer status, detailed contracts and acceptance matrix](16_developer_delivery_contracts.md). It distinguishes implemented local tools from unfinished OAuth/keyring/distribution, full developer acceptance and AI integration.

## Expanded reference review and development plan

The user requested a complete public-reference feature review and green highlights on 2026-12-22. Start with the [feature audit](95_reference_feature_audit.md), [page-by-page source inventory](12_reference_page_inventory.md) and [development roadmap](96_development_roadmap.md). The baseline now contains 31 business requirements, 75 functional requirements in 13 domains and 40 unexecuted runtime scenarios. Page indexing, documentation completeness and UI preview tests do not establish live feature parity.

Detailed additions: [developer tools](specs/developer_tools.md), [fleet management](specs/fleet_management.md), [hosted access/commerce](specs/product_access.md), [AI tools](specs/ai_tools.md), and [sandbox energy/extensions](specs/energy_and_extensions.md). Existing simulation, tests, roaming, proxy, evidence and website specifications remain canonical for their original contracts. Later work is proposed and the accepted R0 boundary is unchanged.

## Browse the offline viewer

Open the [documentation viewer](_viewer/index.html) for searchable requirements, domain and protocol views, journey navigation, build-plan handovers and document reading. Rebuild instructions are in the [viewer guide](_viewer/README.md). Markdown remains canonical.

## Start by audience

| Audience | Read first | Then review |
| --- | --- | --- |
| Sponsor/product owner | [Business requirements](00_business_requirements.md) | [Scope and gates](01_scope_and_release_plan.md), [decisions](90_decision_log.md) |
| CSMS/OEM/QA engineer | [Journeys](02_user_journeys.md) | [Simulation](specs/simulation.md), [runs](specs/scenario_runs.md), [evidence](specs/observability.md) |
| CPO/eMSP integrator | [Coverage](03_capability_and_protocol_coverage.md) | [Roaming](specs/roaming.md), [routing](specs/routing_traces.md) |
| Developer | [Architecture](06_architecture_and_monorepo.md) | [Functional index](04_functional_requirements.md), [data](07_data_and_lifecycles.md), [delivery](10_delivery_and_acceptance.md) |
| Administrator/operator | [Permissions](08_security_and_permissions.md) | [Workspace](specs/workspace.md), [operations](11_deployment_and_operations.md) |
| Designer/website owner | [Website strategy](09_public_website.md) | [UI/UX baseline](93_ui_ux_guidelines.md), [website behavior](specs/website.md), [route map](02_user_journeys.md) |

## Implementation reading order

Read the business requirements (00), release plan (01) and decisions (90) first. Then read protocol coverage (03), permissions (08), architecture (06), data lifecycles (07), the relevant domain specifications and the delivery/operations plans (10 and 11). Check [NFR targets](05_non_functional_requirements.md), [traceability](91_traceability.md), and [standards baseline](92_standards_and_glossary.md) before estimating a slice. Definitions live in their canonical files; indexes only link to them.

## Review package and approval boundary

Review the R0 boundary, proposed stack, identity approach, initial limits and standard package pins. Record approval in DEC-01 and DEC-02 with name, date and scope. Documentation creation does not approve implementation. R1 and R2 require independent sign-off. [Delivery](10_delivery_and_acceptance.md) contains proposed verification and the five required design walkthroughs; no runtime acceptance has passed.

[Substantive review](97_substantive_review.md) records findings, corrections and per-document coverage. [Documentation review](98_documentation_review.md) summarizes validation and remaining gates. [Change history](99_change_history.md) records material documentation changes. [Sample report](examples/sample_report.md) is invented evidence for design review.

For current scoped trace search, health freshness, retention and native command-line automation, read [local operations and CLI](18_local_operations_and_cli.md). These are working local features; complete R0/R1 acceptance and later SDK/MCP/AI work remain separate.

For actual account signup, organization/entity setup, MFA, team invitations and Google/GitHub activation, read [real accounts and tenant onboarding](19_identity_and_tenant_onboarding.md). This supersedes the earlier sequencing that deferred all identity implementation until hosting.

The current local developer, fleet/site, analytics, event and schedule implementation is documented in [developer and fleet delivery](20_developer_and_fleet_delivery.md). It includes explicit provider/runtime and release limitations.

The first W1 development increment is documented in [local run integrity and reproducible-build delivery](22_local_foundation_integrity.md), including the bounded DEV-020 closure and remaining full-release limits.

For the completed DEV-002 native transport matrix, compatibility guard and repeatable qualification command, read [native WebSocket lifecycle and correlation](23_native_transport_qualification.md).

For completed DEV-003 native transaction, migration/outage recovery, validation and measured resource evidence, read [PostgreSQL persistence/runtime qualification](24_persistence_runtime_qualification.md).

For completed DEV-004 official artifact identities, action/payload clauses, errata and local usage disposition, read [approved OCPP 1.6J baseline review](25_ocpp16_baseline_review.md). The publication guard excludes official originals from browser/repository assets.

For completed DEV-005 clean installation, service isolation and interrupted-build/startup recovery, read [local tooling and recovery](26_local_tooling_and_recovery.md). Its [implementation brief](tasks/DEV-005_local_tooling.md) establishes the approved specification-first workflow: prepare a linked task brief before implementation, then verify and record evidence. DEV-006 is next; other tasks retain shared specifications until their detailed brief is prepared.

All 106 tasks now have [implementation specifications](tasks/README.md), validated before further feature implementation. These cover finished, unfinished, gated and deferred tasks; writing them does not promote runtime acceptance. `npm run docs:build` regenerates specifications, the task register and the offline viewer. Google ADK JavaScript is the selected AI framework; runtime compatibility remains a qualification task.

Current foundation detail: [scoped API contracts and replay](27_control_contracts_and_replay.md), including the environment lifecycle checkpoint, and [native ADK JavaScript SDK qualification](../scripts/qualification/adk-native/README.md).

AI delivery: [native ADK JavaScript Fleet insight](28_native_adk_js_fleet_insight.md), including configuration, private routes, qualification evidence and unfinished AI scope.

Workspace evidence: [isolation, lifecycle and recovery qualification](29_workspace_isolation_qualification.md), with the outstanding browser zoom check separated from completed backend checks.

- [Local identity lifecycle and dispatch authorization](30_authority_lifecycle_qualification.md): membership/MFA revisions, service owner checks, invitation migration, cleanup and repeatable DEV-008 checks.

- [Internal target revisions and dispatch policy](31_internal_target_policy.md): persisted immutable definitions, scoped fingerprints, client discovery and redirect refusal.

- [Workload reservations, capacity and operational usage](32_workload_capacity_and_usage.md): durable station/executing/online occupancy, quarantine, observed time and repeatable DEV-010 checks.

- [Durable jobs, lease fencing and metadata outbox recovery](33_durable_job_and_outbox_recovery.md): atomic admission, current owner checks, capture/terminal commits and real crash qualification.

- [Evidence privacy and capture gaps](34_evidence_privacy_and_capture_gaps.md): original verdicts, safe aliases, failure gaps, legacy upgrade and native qualification.

- [Retention, artifacts and recovery](35_retention_artifact_and_recovery_policy.md): immediate expiry, source-bound AI copies, resumable cleanup and private local backup deadlines.

- [Model revisions and compatibility](36_model_revisions_and_compatibility.md): explicit simulated topology, protocol metadata, immutable history, dispatch seals and current qualification.

For the selected native action adapter, original schema identities and capture order, read [wire adapter provenance](37_wire_adapter_provenance.md).

For immutable suite-owned response fixtures, synthetic clocks and isolated observed state, read [internal reference CSMS fixtures](38_internal_reference_fixtures.md).

For current station readiness, wall-time heartbeat maintenance and safe reconnect boundaries, read [station connection observations](39_station_connection_observations.md).

See the [charging lifecycle and acknowledged session contract](40_charging_lifecycle_contract.md) for delivered-energy semantics and conservative handling of missing replies.

Read the [typed suite authoring and input contract](41_typed_suite_authoring_contract.md) for original JSON exchange, typed assertions and bounded case selection.

[Coherent reports and delivery](47_report_manifest_and_delivery_contract.md) define the DEV-026 checkpoint and its actual browser-file evidence. [Offline protocol forms](48_offline_playground_contract.md) specify the next implementation without expanding protocol execution or distributing normative schema bodies.

[Private offline forms and examples](48_offline_playground_contract.md) record the DEV-027 affected-boundary checkpoint. [Signed-in workflow and reviewed repeat runs](49_signed_in_workflow_and_rerun_contract.md) specify the next implementation and its real-account acceptance requirements.

[Signed-in workflow and repeat evidence](49_signed_in_workflow_and_rerun_contract.md) now record the DEV-028 checkpoint, including an isolated actual verified-account/MFA organization-to-charging workflow. Its complete rendered/release acceptance remains open.

[Public product website and developer entry contract](50_public_product_website_contract.md) · [Isolated charging preview contract](51_isolated_public_preview_contract.md).

[Enquiry configuration and actual receipt contract](52_enquiry_delivery_contract.md) · [Tested customer local onboarding contract](53_customer_local_onboarding_contract.md).

[Operational screen states and accessibility review contract](54_operational_accessibility_contract.md).

[Owned local runtime recovery](55_local_runtime_recovery_contract.md) · [Local release/workload qualification](56_local_release_qualification_contract.md) · [Reviewed developer discovery](57_developer_catalog_discovery_contract.md). The [R0 release matrix](planning/r0_release_matrix.json) keeps incomplete assertions explicit.

[Developer login and OS credential storage](58_developer_login_and_keyring_contract.md) records the implemented local consent/exchange, native macOS store and explicit CI precedence; remaining interactive/release checks stay visible.

- [Discoverable native CLI input and output](59_discoverable_cli_contract.md): bounded file/stdin, human/JSON presentation, pre-authentication validation and stable gate exits.
- [CI triggers and schedule recovery](60_ci_trigger_and_schedule_recovery_contract.md): explicit caller-supplied commit identity, durable deduplication, original tick recovery and no catch-up bursts.
- [Signed result webhook delivery](61_result_webhook_delivery_contract.md): local approved aliases, stable signed events, bounded attempts and independent delivery history; external D11 activation remains deferred.
- [Initial low-cost assistant model](62_low_cost_assistant_model.md): owner-selected cost preference, prepared disabled Haiku preset and live-key/qualification requirements.
- [Current developer reference contract](63_generated_developer_reference_contract.md): generated catalog presentation, executable local guides and explicit compatibility/publication limits.

- [Visual workflow authoring](64_visual_workflow_authoring_contract.md): finite graph/file equivalence, original templates/tags, recoverable tab drafts and stale-parent conflicts.

- [Original case catalogs and review](65_original_case_catalog_and_review_contract.md): three original local workflows, immutable case provenance, independent review and withdrawal; 296 affected tests and focused browser checks passed, broader coverage/full acceptance open.

- [Independent OCPP 2.0.1 baseline](66_ocpp201_independent_baseline_contract.md): exact selected official inventory, separate lifecycle/validator contracts and subsequent finite local integration evidence.
- [Source-separated fleet inventory](67_source_separated_inventory_contract.md): native query, source availability, paging and recovery implemented; 225 affected tests and focused browser checks passed, broader source/full acceptance open.

- [Site lifecycle and coordinate maps](68_site_lifecycle_and_coordinate_map_contract.md): revision/archive/assignment, human personal favorites and shared offline map/list contract prepared before implementation.

Read [site lifecycle, private favorites and map/list qualification](68_site_lifecycle_and_coordinate_map_contract.md) for the current DEV-048 checkpoint, and [retained session/measurement investigation](69_session_history_and_measurement_contract.md) for the next DEV-049 contract.

Read [original model catalog and immutable prefill](70_original_model_catalog_and_prefill_contract.md) for the next DEV-050 contract; additional protocol/role qualification remains separately gated.

- [Original model catalog and immutable prefill](70_original_model_catalog_and_prefill_contract.md)

- [Station investigation contract](71_station_investigation_contract.md)

- [Synthetic authorization catalogs and isolated test caches](72_synthetic_authorization_catalog_contract.md)

- [Native station investigation and retained evidence](71_station_investigation_contract.md)

- [Local test tariffs and reproducible cost estimates](73_test_tariff_cost_contract.md): DEV-053 local immutable revisions, exact retained-session estimates and separate qualification/remaining acceptance.
- [Independent 2.0.1 behavior review preparation](74_ocpp201_behavior_review_preparation.md): historical exact source mapping and proposed cases; the independent baseline and first local action subsets have since been selected, with later evidence recorded separately.

- [Independent OCPP 2.0.1 native validator](75_ocpp201_native_validation_contract.md): qualified private pinned-schema build; API adapter and protocol execution remain separate.
- [Internal OCPP 2.0.1 lifecycle](76_ocpp201_internal_lifecycle_contract.md), [control and journal integration](79_ocpp201_control_and_journal_contract.md), [assertion evidence](80_ocpp201_assertion_evidence_contract.md), [station resources](81_ocpp201_station_resource_contract.md) and [private retention](82_ocpp201_private_retention_contract.md): scoped native storage/execution contracts with historical checkpoints; the current selected five-action service and journal are active locally, with separate integration evidence.
- [OCPP 2.0.1 internal lifecycle contract](76_ocpp201_internal_lifecycle_contract.md): five approved actions, clock/transport/error/transaction rules and 48 original acceptance cases before implementation.

- [Retained OCPP2.0.1 journal and comparison evidence](88_ocpp201_journal_projection_contract.md): exact grants, original sources, browser failure/expiry/focus behavior and current local activation.
- [Fresh local install qualification](planning/evidence/dev045-fresh-install.json): actual source-only install, native/browser builds, real accounts, charging, audited report and restart.
- [Approved local2.0.1 reset, availability and settings controls](specs/ocpp201_device_controls.md): detailed four-action implementation, response/effect separation and remaining native/durable/product proof.

- [Exact developer operation selection](specs/developer_operation_selection.md): manual and native consent fields, fixed permission ceilings, expiry checkpoints and unconfirmed-outcome recovery.

- [Validate a recorded trace on your local EVLab server](95_local_trace_validation_workflow.md): source117/schema52 opt-in API/client/console workflow, exact consent and two-layer review, finite qualification and remaining release limits.
- [Integrated local trace-validation evidence](planning/evidence/local-trace-validation-integration.json): nativeHTTP13/PG23/migration21/MFA12/pre-upgrade113→11710/finalV5browser10 scopes, preserved normal95 and explicit NotRun gates.

- [Private conversation history and job quotas](63_conversation_history.md)
- [Local fleet deployment](implementation-dev091-local-fleet.md)

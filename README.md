# EV Lab

A browser-first EV validation platform under development, using Perry, PostgreSQL and Keycloak. The **native Perry API** now provides real verified accounts, organization/workspace onboarding, Administrator MFA, scoped team invitations, persistent stations/suite revisions and durable internal charging runs with captured OCPP evidence. Full R0 acceptance and later platform/developer features remain unfinished.

The separate public charging demo uses bundled original synthetic data and never connects to the control API, a charger or a CSMS.

## Run the local application

Requirements: a running Docker engine (for local Keycloak and verification mail), Node/npm for TypeScript development tools, Python 3.11+, PostgreSQL 18 command-line tools, pinned project Perry 0.5.1665 and LLVM object tools 22+. On macOS, Xcode Command Line Tools are also required. The tested native build uses LLVM 23.1.8 object utilities. An additional Rust nightly toolchain with `llvm-tools-preview` can supply them without changing the default Rust toolchain.

The project declares npm 10.8.2. If your shell differs, prefix a command with `npm exec --ignore-scripts --yes --package=npm@10.8.2 --` to use the pinned package manager without replacing global tools. The tested customer setup guide is `/docs/local-setup`.

```sh
python3 scripts/doctor.py --before-install
npm ci --ignore-scripts
python3 scripts/doctor.py
npm run standards:fetch
npm run standards:prepare-selected
npm run dev:local
```

The selected private standards step prepares the already approved local OCPP 2.0.1 sources and AOT validator once, before Main is built. It fetches only the three exact receipt-bound archives when no validator cache exists, verifies their recorded hashes and schema vocabulary, and installs the separate locked build dependencies. An intact existing cache is verified and reused without generation or package installation. A partial, corrupt or unknown cache stops startup with explicit recovery guidance; it is never silently replaced. `npm run dev:local` also performs this step, while `--no-build` only verifies it. Source/package version changes do not regenerate the private cache. See [the selected standards bootstrap contract](docs/local_selected_standards_bootstrap.md). This step does not select new protocols, publish normative files or enable additional actions.

Open [account access](http://127.0.0.1:8787/login), register with Keycloak and verify your email in [local verification mail](http://127.0.0.1:8025). If you already belong to a workspace, choose it at [Your workspaces](http://127.0.0.1:8787/platform). If you received an invitation, open the private link with the matching verified account.

New accounts without a workspace go to [guided setup](http://127.0.0.1:8787/onboarding).

1. **Organization** — Enter **Organization name**, choose **Entity type** and enter a two-letter **Country code**. Choose **Continue to workspace**.
2. **Workspace** — Enter **Workspace name**. Complete two-factor verification when prompted, then choose **Create workspace**. If the response is interrupted, use **Retry original setup** in the same tab to reuse the original request.
3. **Team** — Choose **Skip for now** or select **Viewer** or **Operator** access for each recipient and choose **Create invitation links**. Copy each link before leaving and share it privately with its recipient. Links expire after seven days. If an invitation is uncertain, check **Team** before creating another.
4. **Finish** — Confirm the organization, workspace and environment, then choose **Open workspace**. The overview uses the generated workspace address.

In **Virtual stations**, create a station with the saved model and internal target. Open **Test runs**, select **Internal charging lifecycle**, and inspect the actual assertions, frames and cleanup. See the [local quickstart](http://127.0.0.1:8787/docs/quickstart) for the full workflow.

Google/GitHub use supported Keycloak providers. Enter your OAuth application credentials in the protected `.local/identity/providers.json` file to activate them. Exact callbacks and local setup are in [real accounts and tenant onboarding](docs/19_identity_and_tenant_onboarding.md). Do not paste secrets into chat.

Seeded test identities require explicit `npm run dev:fixtures` and `/dev-login`. They are disabled in normal startup.

The default suite runs BootNotification, Heartbeat, connector status, Authorize, StartTransaction, MeterValues and StopTransaction over an actual private loopback WebSocket. Successful execution records six assertions and 20 frames. Save a suite with a different `assert-energy` value to check failure handling. Expected Pending/Rejected boot and Invalid/Blocked authorization fixtures can also be authored through the JSON suite format. See [local execution guide](docs/17_local_execution_delivery.md).

The startup command verifies/starts only this repository's isolated PostgreSQL cluster, applies checksum-tracked migrations, builds native/browser assets and starts the API on loopback port 8792 with the browser development host on 8787. Database readiness is checked before the UI host starts. Port conflicts fail explicitly; the command never stops an unknown process. Alternative local ports are available:

```sh
npm run dev:local -- --port 8788 --api-port 8793
```

Optional service-port and checkout-namespace settings are documented in [.env.example](.env.example); this file is not auto-loaded. A second checkout needs distinct database/identity/mail ports and its own `LAB_IDENTITY_PROJECT`. Local identity operations refuse a Compose namespace belonging to another source path. `--no-build` checks the native digest and complete website asset inventory before services start; rebuild after missing, changed or incomplete artifacts.

Ctrl-C stops the application processes. The isolated database remains available until `npm run db:stop`. Native API logs are in `.local/logs/api.log`. Keycloak identity containers persist until `npm run identity:stop`; their volumes are retained. Process-local development sessions and list cursors expire on API restart. Event checkpoints and trace-search snapshots persist in PostgreSQL, recheck current authority and retain their own expiry; they never grant access by themselves.

Use `npm run local:status` to inspect a managed coordinator, or `npm run local:stop` from another terminal to stop its application children. After a hard-killed coordinator, inspect status and use `npm run local:stop -- --recover-orphans` for its recorded children. Each signal requires matching checkout, PID, start time, user and command. Existing processes started before runtime journaling are reported as unrecorded and are never adopted. These commands retain database/identity data; destructive reset and live database restore are unavailable. See [local runtime recovery](docs/55_local_runtime_recovery_contract.md).

## Current local developer features

The normal local-v1.28 catalog has95 operations. Developer access supports explicit exact-operation ceilings, stored PKCE/MFA consent and native CLI `--operations`; existing grants remain frozen. The selected five-action internal OCPP2.0.1 profile has a retained terminal journal. Local Python wheels/source distributions and a built TypeScript package/tarball have finite installed-artifact/native quickstart qualification. Run `npm run clients:build` before installing the TypeScript package; see the [package guide](packages/clients/typescript/README.md).

The approved separate Reset, ChangeAvailability, GetVariables and SetVariables profile is still being integrated. Its controlled actor, promoted transport and typed request checks do not yet enable device-command API/UI support. See the [current implementation status](docs/94_implementation_status.md) for evidence and remaining gates.

## Run the synthetic preview only

```sh
npm run dev:preview
```

Open [the website](http://127.0.0.1:8787/), [charging demo](http://127.0.0.1:8787/demo) or [synthetic workspace](http://127.0.0.1:8787/demo/workspace/overview). This mode does not forward private API calls. Preview configurations live in browser session storage; they are distinct from the PostgreSQL-backed local workspace.

The charging preview is TypeScript compiled by Perry to WASM. A small TypeScript DOM bridge supplies accessible browser controls. Python generates/serves semantic HTML and forwards local development API requests only when explicitly enabled; it is not the product API runtime. Public assets use an explicit browser-module allowlist, excluding API/data/auth modules and internal documentation.

## Verify the implementation

```sh
npm run build
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run docs:check
python3 -m unittest discover -s docs/_viewer -p 'test_*.py'
```

Native API and database integration checks use a separate synthetic test database:

```sh
npm run db:start
npm run api:build
npm run cli:build
npm run test:api
```

These check real native HTTP, role/tenant boundaries, persistent writes, concurrent idempotency, actual charging/evidence, expected rejection, failed gates, offline schemas, queued cancellation, capacity/queue deadlines, lease recovery and scoped pagination. They are not complete protocol or R0 acceptance tests.

Individual commands are `api:build`, `api:dev`, `db:start`, `db:migrate` and `db:stop`. The database helper verifies the target cluster's data directory before changing it. It uses `.local/postgres`, role `lab`, port 55439, application database `ev_charging_lab` and separate `ev_charging_lab_test`. All data is synthetic/local; no existing personal database is migrated. The local cluster uses development-only authentication and must not be treated as a hosted deployment configuration.

## Native transport and schema qualification

```sh
python3 scripts/build_native.py --source apps/api/websocket-compatibility.ts --output .local/native/websocket-compatibility
npm run test:ws
npm run standards:fetch
python3 scripts/build_native.py --source apps/api/schema-compatibility.ts --output .local/native/schema-compatibility
.local/native/schema-compatibility
python3 scripts/build_native.py --source apps/api/ocpp-qualification.ts --output .local/native/ocpp-qualification
npm run test:ocpp
```

The transport/validator probes retain the smaller compatibility checks. The native OCPP qualification executable additionally checks unmatched/duplicate responses, CALLERROR, invalid response schemas, timeout/reconnect epochs and the eight-request cap against a controlled test peer. The selected local adapter is not a claim to complete OCPP conformance, certification or physical interoperability.

The user approved the official OCPP 1.6 edition 2 bundle with April 2025 core/JSON errata. [The baseline manifest](docs/standards/ocpp16-baseline-candidate.json) pins its archive and individual artifact digests. `standards:fetch` verifies the original local bundle before extracting approved artifacts. Distribution/license review remains separate; official documents/schemas are not included in public assets or committed copies.

The earlier native HTTP failure was resolved without changing Perry or introducing a Node backend. Missing/old LLVM object tools prevented correct native-wrapper preparation. The native builder rejects that incomplete-link condition and writes a compiler/tool/binary manifest under `.local/native/`.

## Current boundaries and next work

The approved internal OCPP 2.0.1 five-action subset is also available through the separate **OCPP 2.0.1 lab** screens: immutable models/suites, virtual stations, test runs, current retained proof, redacted frames and entitled audited JSON reports. The normal local catalog is local-v1.28 with 95 operations and migration 049. This remains a bounded internal subset; richer event/attempt/comparison inspection and full protocol/release acceptance are unfinished. See [the local delivery checkpoint](docs/94_implementation_status.md#dev-045-selected-five-action-local-platform-checkpoint).

The API implements local sessions, scoped stations/suites/runs, immutable snapshots, internal protocol execution, redacted frames and lease recovery. Explicitly entitled local users can download audited JSON/JUnit reports; Viewer has no default export grant. Trace search correlates messages and preserves filters; Health shows actual worker/path freshness; Settings shows approved policy and scheduled retention. Expired evidence blocks current gates and downloads while preserving historical outcomes. The private Playground validates against the pinned local schemas without sending a protocol message. The public synthetic Playground retains syntax/envelope-only checks.

The native Perry CLI, scoped expiring developer credentials, local Python/TypeScript clients, read-only MCP and managed skill generation cover the implemented operation catalog. Models/sites, station metadata, analytics, durable run events and non-overlapping schedules also work locally. See [developer and fleet delivery](docs/20_developer_and_fleet_delivery.md) for actual commands and limitations. Browser developer OAuth/keyring, distribution, full fleet/protocol/AI/commerce and complete release acceptance remain unfinished.

The [complete development plan](docs/14_development_execution_plan.md) and [106-task closure checklist](docs/21_complete_task_plan.md) assign all work to 12 dependency-ordered waves. Every task records its current subset, remaining work and specific completion test; all original IDs and BR/FR/SCN/AC/NFR mappings are retained. Check planning consistency with `python3 scripts/plan.py --check`. This is not a claim that all tasks are implemented or accepted. Google/GitHub/SMTP activation awaits later credentials, the official ADK JavaScript worker runs natively under Perry with live model/provider qualification still pending, and AWS India setup remains deferred.

See [implementation evidence](docs/94_implementation_status.md), [the execution plan](docs/14_development_execution_plan.md), [106-task backlog](docs/15_development_backlog.md), [developer contracts](docs/16_developer_delivery_contracts.md) and [documentation viewer](docs/_viewer/index.html). Current progress is distinct from the full requirements and later feature plan.

Real identity qualification: `npm run identity:start`, `npm run api:build`, then `npm run test:identity`. This uses actual local Keycloak and Mailpit services, not mocked login tokens.

The current local developer, fleet/site, analytics, event and schedule implementation is documented in [developer and fleet delivery](docs/20_developer_and_fleet_delivery.md). It includes explicit provider/runtime and release limitations.

Run evidence now has a sealed capture inventory and explicit integrity state. Missing/unverified capture blocks current gates while preserving historical outcomes. See [W1 integrity/recovery and clean-build delivery](docs/22_local_foundation_integrity.md). Reproduce source/build/listener checks with `python3 scripts/qualify_clean_build.py`; this does not reset databases or configure providers.

DEV-002 native transport qualification is complete for its bounded local scope. Run `npm run test:transport` to rebuild/run 35 native client cases, 11 native-server checks and the original smoke fixture. [Transport closure and compatibility details](docs/23_native_transport_qualification.md) describe the version-checked generated WebSocket guard and remaining release limits.

DEV-003 persistence/runtime qualification is complete for its bounded local scope. Run `python3 scripts/qualify_persistence.py` to rebuild and test against a separate disposable PostgreSQL cluster; it does not inject failures into the running application database. [Persistence closure and measured limits](docs/24_persistence_runtime_qualification.md) distinguish engineering evidence from full release/NFR acceptance.

DEV-004 baseline engineering review is complete for approved local R0 use. Run `python3 scripts/qualify_standards.py` to verify the full artifact inventory/provenance, rebuild/run 22 native schema/errata checks and test the publication boundary. The website build rejects normative copies before replacing public output. [Baseline review and usage limits](docs/25_ocpp16_baseline_review.md) preserve the separate redistribution and full behavior acceptance gates.

DEV-005 local tooling is qualified on the documented macOS ARM64 host. Run `python3 scripts/qualify_local_tooling.py` for a clean source/install/build and isolated PostgreSQL/Keycloak/Mailpit startup/recovery qualification; it stops only its own services and retains its own data for inspection. [Setup, modes and recovery](docs/26_local_tooling_and_recovery.md) and the [implementation brief](docs/tasks/DEV-005_local_tooling.md) record tested behavior and limits. DEV-006 is now locally qualified; see [typed API contracts and durable replay](docs/27_control_contracts_and_replay.md).

The [complete 106-task specification index](docs/tasks/README.md) defines each task before further feature work. Run `npm run docs:build` after contract/task updates and `npm run docs:check` to reject missing or stale specifications. The user selected the official Google ADK JavaScript SDK; its Perry runtime qualification is tracked separately from model credentials.

The user-selected [Google ADK JavaScript](https://github.com/google/adk-js) SDK now runs in an optional native Perry worker. [Fleet insight](docs/28_native_adk_js_fleet_insight.md) connects reviewed environment evidence to private asynchronous turns, citations and database-derived tables/charts. Build with `npm run assistant:build`; create a disabled protected configuration with `python3 scripts/configure_assistant.py`. Existing owner configuration is preserved. Provider activation and live model acceptance await later owner setup; no Python or Node product service is used.

Workspace/environment isolation now has a [repeatable 101-test qualification](docs/29_workspace_isolation_qualification.md). Run `python3 scripts/qualify_workspaces.py` for owned disposable-cluster faults, scoped resource/credential/MFA checks and regressions. The backend and exercised keyboard/mobile paths pass; actual 200% browser zoom remains explicitly unverified after a native driver failure.

The [required assertion contract](docs/42_assertion_classification_contract.md) distinguishes recorded Passed/Failed/Inconclusive results from planned Pending/NotRun/Skipped work. Explicit no-case selection performs no protocol execution and remains Skipped/Blocked. Reproduce the 266-test backend qualification and 260 standalone native checks with `python3 scripts/qualify_classification.py`. Focused browser evidence is recorded separately from full rendered/release acceptance.

The [cancellation and cleanup contract](docs/43_run_termination_and_cleanup_contract.md) preserves the first recorded cause across late cancellation and worker loss. Cleanup shares one thirty-second budget; uncertain stop is not replayed. `python3 scripts/qualify_termination.py` reproduces 282 engineering tests and 266 standalone native checks. Full rendered/release acceptance remains separate.

The [machine result contract](docs/44_machine_result_contract.md) provides one consistent API/JSON/JUnit observation and explicit verification blockers. Native watch exits 0 for qualified, 1 for an obtained blocked terminal result and 2 for retrieval/contract/watch failure. `python3 scripts/qualify_results.py` reproduces the 302-test engineering checkpoint and 266 standalone native checks; full rendered/release acceptance remains separate.

The [trace investigation contract](docs/45_trace_investigation_contract.md) freezes one committed search across pagination, preserves exact frame/return context and reports retention gaps. Live/Pause and bounded loading/retry work with original retained evidence. `python3 scripts/qualify_traces.py` reproduces the 325-test engineering checkpoint and 266 standalone native checks; complete rendered/release acceptance remains separate.

The [internal health contract](docs/46_internal_health_contract.md) separates source availability, worker freshness, current station readiness and retained protocol responses, with explicit stale/history and current-access recovery. `python3 scripts/qualify_health.py` reproduces the 346-test engineering checkpoint and 266 standalone native checks. Operational external alert delivery and full rendered/release acceptance remain pending.

DEV-026 coherent included-evidence inspection and versioned report manifests are qualified locally: **368 engineering tests and 266 standalone native checks**. Run `python3 scripts/qualify_artifacts.py`. [Report source/completeness and browser delivery](docs/47_report_manifest_and_delivery_contract.md) record actual parsed browser saves, refused source/body failures and explicit retry, current grants and expiry. Whole release/accessibility acceptance remains open; [DEV-027 offline forms](docs/48_offline_playground_contract.md) follows automatically.

DEV-027 now provides **28 private offline request forms/examples**, safe nested field errors and versioned synthetic example download/import. Run `python3 scripts/qualify_playground.py` for its **130 affected-boundary tests**; this is separate from the prior full regression. [Offline form scope and evidence](docs/48_offline_playground_contract.md) distinguish schema availability from the seven-action executable subset and list remaining acceptance.

DEV-028 adds **Review repeat run**, exact-station preparation and safe account/context recovery. Run `python3 scripts/qualify_console_workflow.py` for **124 affected-boundary tests**. [The workflow contract](docs/49_signed_in_workflow_and_rerun_contract.md) records isolated real-account email verification, MFA, organization/workspace/station creation and two actual charging runs with distinct evidence; it also lists the unexecuted acceptance paths.

The public website now includes current-product guides and dedicated local SDK/CLI/read-only MCP/skill pages. [Public website scope](docs/50_public_product_website_contract.md) records its 72-test checkpoint. [Isolated preview reliability](docs/51_isolated_public_preview_contract.md) records a separate 74-test checkpoint. [Enquiry availability and local receiver receipts](docs/52_enquiry_delivery_contract.md) pass 161 affected tests; the adapter stays disabled by default and external routing/SMTP/booking remains deferred. Reproduce with `python3 scripts/qualify_enquiries.py` after building the current API. These historical checkpoints are separate, not cumulative whole-product completion.

[Tested customer setup](docs/53_customer_local_onboarding_contract.md) now covers a clean checkout and actual application services with the same publicly registered account through verification/MFA, organization/station/results/reports and restart recovery. Reproduce the 68-execution checkpoint with `python3 scripts/qualify_customer_onboarding.py`; it initializes only an owned independent installation. Full browser enrollment and release acceptance remain separate.

The [operational UI checkpoint](docs/54_operational_accessibility_contract.md) records 103 affected tests and actual role/mobile/theme/retry observations. [Local runtime recovery](docs/55_local_runtime_recovery_contract.md) adds managed status/stop/orphan recovery with nine native process/restore drills and 77 unit/viewer executions. [Developer discovery](docs/57_developer_catalog_discovery_contract.md) adds reviewed UI/tool dispositions, `clients:check` and shared revision validation; 116 affected tests pass. These checkpoints are separate; [full local release qualification](docs/56_local_release_qualification_contract.md) and the [open release matrix](docs/planning/r0_release_matrix.json) remain unaccepted.

- [Original model catalog and immutable prefill](docs/70_original_model_catalog_and_prefill_contract.md)

- [Native station investigation and retained evidence](docs/71_station_investigation_contract.md)

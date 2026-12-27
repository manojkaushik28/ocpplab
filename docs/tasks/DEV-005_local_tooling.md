# DEV-005 — Reproducible local installation, startup and recovery

**Description:** Enable a developer on the supported macOS ARM64 host to install locked dependencies, obtain the approved local standards, build native/browser applications, start an isolated real-account stack, and stop/recover it without relying on old build output or touching another checkout's services or credentials.

Status: Implemented and qualified for this bounded task on 2026-12-24 UTC. The implementation brief was prepared and reviewed before coding. Owner: Platform. Release/package: R0 / PC-01. Dependencies: DEV-001 and DEV-003, both complete for their bounded contracts. Original task scope is retained in the [task register](../21_complete_task_plan.md#dev-005). This brief precedes the DEV-005 implementation.

## Outcome and scope

A clean project source snapshot with no `.local`, `dist`, `node_modules` or copied credentials follows the documented setup using the declared prerequisites. It runs the real native Perry API, browser development host, owned PostgreSQL cluster, Keycloak and Mailpit. Fixture identities and a public synthetic preview remain explicit alternative modes. Google/GitHub and external SMTP credentials are optional configuration supplied later by the user.

The supported qualification target is the existing macOS ARM64 host with Python 3.11+, Node 20.19.0+, npm 10.8.2, PostgreSQL 18 CLI tools, Xcode Command Line Tools, LLVM object tools 22+ and a running Docker engine with Compose v2. Project Perry/TypeScript/packages and identity images retain their existing exact pins. Record actual host/tool versions. This task does not provision a fresh OS, install global tools, claim Linux/Windows qualification or perform AWS deployment.

## Behavior and developer workflow

1. Run a read-only prerequisite check for preview, fixture or real-account mode. It reports missing tools with the specific next step and records versions; it does not install packages, read provider secrets, start services or change the system toolchain.
2. Install from `package-lock.json` with lifecycle scripts disabled; use the pinned project compiler. Verify/fetch only the approved OCPP archive. Ordinary setup must not use an older checkout's outputs.
3. Build the native API/CLI and website. Keep the last published site/native binary when compilation fails. Serialize builds targeting the same output. Detect incomplete artifacts before `--no-build` startup.
4. Recover an interrupted website directory publication from its own retained previous directory. An interrupted native artifact/manifest publication must be detected; rebuilding restores a matching pair. Temporary files are not treated as complete output.
5. Check requested loopback ports before starting dependent services. Never terminate an unknown port owner. Allow explicit non-default database, identity, mail, API and browser ports for another isolated checkout.
6. Default full-stack startup uses real Keycloak accounts and local Mailpit. Each checkout writes its own protected identity configuration and owns its PostgreSQL data directory. A Compose project belonging to a different source path must be refused before configuration or stop operations.
7. Declare ready only after API and browser health are observed. SIGINT/SIGTERM stops owned application children and releases listeners. Normal startup leaves owned database/identity data available until explicit stop commands. Qualification explicitly stops only its own disposable database/containers and retains volumes/data for inspection.
8. Restart with committed data intact. Preserve applied migration checksums and provider/SMTP settings. Report actual failures with actionable logs; neither an exited preview nor a dead API may look like a healthy stack.

## UI, CLI and configuration contracts

No new customer-facing screen is required. Existing login, account setup and workspace screens remain the product flow. Developer terminal output shows selected mode, loopback URLs, readiness, log locations and stop instructions. It must not print credentials, tokens, callback query data or SMTP/provider values.

| Contract | Required behavior |
| --- | --- |
| Prerequisite command | Explicit preview/fixtures/accounts mode; aggregate failures; nonzero when required dependencies are missing; no runtime mutations. |
| `dev:local` | Real accounts by default; distinct API/browser ports; database and identity environment configuration passed consistently. |
| `dev:fixtures` | Explicit seeded test identities only; mode clearly identified; identity containers not started by this mode. |
| `dev:preview` | Public synthetic assets only; no database or identity startup; no private API forwarding. |
| `--no-build` | Verify native binary digest/manifest and complete browser asset inventory before starting services. Reject missing, altered or incomplete output with a rebuild instruction. |
| `LAB_DB_PORT` | Numeric unprivileged loopback port; default 55439; helper and native API use the same value. Database names and directory guards remain unchanged. |
| `LAB_IDENTITY_PORT`, `LAB_MAILPIT_PORT` | Numeric distinct unprivileged loopback ports; defaults 18881/8025. Native issuer validation remains tied to the explicitly selected localhost port and fixed realm/audience/client. |
| `LAB_IDENTITY_PROJECT` | Validated EV Charging Lab Compose namespace; default existing project name. Refuse an existing project whose Compose source path belongs to another checkout. |
| Secrets | Generate fresh protected local identity files in a clean checkout. Never copy the source checkout's `.local` directory into qualification. External providers remain unconfigured. |

No product API/data-schema migration is planned. Existing control, account, workspace, station and run contracts are used to verify startup. A local issuer-port setting does not permit an arbitrary remote identity endpoint or disable issuer/audience checks. Read-only artifact checking does not change the separate redistribution gate.

## Failure and recovery

| Trigger | Expected outcome and recovery |
| --- | --- |
| Missing prerequisite or project compiler | Named dependency and next step; no success message or startup side effect. Restore prerequisite/install and rerun. |
| Occupied port or foreign Compose namespace | Fail before changing another service; do not kill/stop its owner. Select a free port/namespace or explicitly stop the known owner separately. |
| Wrong PostgreSQL data directory | Existing per-query directory guard denies mutation; no fallback to a personal database. |
| Failed/killed compile | Last complete output remains usable; known pending files are not published. Rerun build after restoring source/tool. |
| Process killed during site-directory swap | Next build restores a verified previous site if current output is absent; then builds normally. |
| Mismatched native manifest or browser assets | `--no-build` refuses before starting databases/identity; rebuild restores integrity. |
| API/preview startup or runtime exit | Stop owned application children, return nonzero and identify logs. Preserve service data. |
| Ctrl-C or SIGTERM | Stop owned children and release API/browser ports within a bounded shutdown budget. Do not stop other checkout services. |
| Interrupted stack initialization | Re-run owned startup using existing protected files and persistent data. Stop commands preserve data/volumes. |

## Acceptance and evidence

| Check | Required evidence |
| --- | --- |
| Clean source/dependency install | Source inventory; no copied local/runtime/provider data; successful locked install, native API/CLI, browser build and docs/route checks. |
| Prerequisite failure | Missing-tool fixture exits nonzero with actionable guidance and no published-output changes. |
| Build interruption | Actual failed build and actual killed isolated build; unchanged last-good output; interrupted publication recovery and successful rebuild. |
| Artifact integrity | Tampered/missing manifest or asset refuses `--no-build` before services start. |
| Namespace and port isolation | Unique disposable ports/project; foreign ownership refused; original application health stays available. |
| Fresh real-account startup | New owned PostgreSQL and identity state; native readiness, login, Keycloak discovery/auth config, Mailpit and disabled fixture-login endpoint observed. |
| Real identity and persistence | Existing seven real Keycloak integration tests against the isolated stack; scoped write/run survives API restart; provider configurations remain blank. |
| Shutdown/restart | SIGTERM and Ctrl-C both release owned API/browser listeners; explicit owned database/identity stops retain data; clean restart remains ready. |
| Regression and reporting | Appropriate native API, real identity, WASM, publication and documentation tests pass; record exact source/build/host identities and limitations. |

The task's NFR-07 link concerns recoverable local tooling and retained data. Full abandoned-run timing, workload/profile acceptance and whole-release NFR acceptance are separate tasks. A preinstalled supported host is not a fresh OS image; npm may use integrity-checked registry cache and Docker may reuse immutable image layers. Report these limits explicitly.

## Decisions and implementation order

No new owner decision is needed for this local scope. Existing Perry/PostgreSQL/Keycloak choices, provider deferral and local-first priorities remain binding. Implement prerequisite/artifact checks, build recovery, local service isolation, startup/shutdown handling, then execute the clean-stack qualification and update evidence/documentation. If a prerequisite is absent, prepare exact setup instructions rather than changing the user's global machine configuration without authorization.

## Executed closure

[The qualification evidence](../planning/evidence/dev005-local-tooling.json) records 37 successful tooling steps against a fresh 200-file source snapshot with unchanged source inputs: locked installation, complete native/browser builds, source regressions, actual killed builds/publication, invalid-artifact refusal, isolated accounts/fixtures, 30 native API/CLI tests, seven real Keycloak tests, both application stop signals, failed-child shutdown and persistent service restarts. The nine local-tooling unit tests are included in the 30 source tests.

The restart drill reproduced a false port-conflict error caused by TCP TIME_WAIT. Reuse-address probes now distinguish that state from a live listener; both application and database/identity stop/restart drills pass. The [setup/recovery guide](../26_local_tooling_and_recovery.md) documents exact modes, supported host, configuration, ownership and recovery. No whole-release/NFR or fresh-OS acceptance is promoted. DEV-006 is next and needs its own implementation brief before coding.

The final qualification explicitly writes a committed application canary and a synthetic Keycloak user, stops both services, then verifies the same application value, PostgreSQL cluster identity and Keycloak user ID after restart. Both results match.

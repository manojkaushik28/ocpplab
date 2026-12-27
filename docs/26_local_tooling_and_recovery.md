# Local developer setup, isolated services and build recovery

**Description:** This guide explains the supported tools, clean installation, real-account startup, optional local modes, service ownership, stop/restart behavior and recovery commands for EV Charging Lab. It implements the [DEV-005 brief](tasks/DEV-005_local_tooling.md); executed qualification evidence is recorded in the completed task result.

Scope: local macOS ARM64 development. Perry remains the native product API/runner and WASM compiler. Python and Node provide the existing build/development tooling. AWS and other native platforms remain separate qualification/deployment work.

## Prerequisites and pins

| Component | Requirement and current qualification target |
| --- | --- |
| Host/Python | macOS ARM64 with Python 3.11+. Current host: macOS 27.2.1, Python 3.11.6. A fresh OS installation is not claimed. |
| Node/npm | Node 20.19.0+; declared npm 10.8.2. The prerequisite check enforces the npm pin. |
| Project tools | Locked Perry 0.5.1665 and TypeScript 5.9.3; use project binaries installed by `npm ci --ignore-scripts`. |
| Native object tools | LLVM object tools 22+ and Xcode Command Line Tools. Tested object utilities: LLVM 23.1.8 from an installed Rust nightly toolchain. No change to the default Rust toolchain is required. `PERRY_LLVM_OBJCOPY` can identify an existing tool. |
| PostgreSQL | Version 18 CLI tools: initdb, pg_ctl and psql. PATH and `/opt/homebrew/opt/postgresql@18/bin` are recognized. A global database service is not required. |
| Real accounts | Running Docker engine and Compose plugin. PostgreSQL/Keycloak/Mailpit image identities remain pinned in `infra/identity/compose.yaml` and its Dockerfile. |
| Protocol input | The already approved official OCPP 1.6 archive and original source schemas, verified into ignored local storage by `standards:fetch`. |

The prerequisite command reports versions and missing dependencies. It does not install global packages, change toolchains, start containers/databases or read provider/SMTP configuration. `--before-install` skips project-package checks so it works before node_modules exists. Preview mode does not require Docker/PostgreSQL/native object-tool checks; fixture mode skips Docker.

## Clean installation and normal startup

Run from the checkout root:

```sh
python3 scripts/doctor.py --before-install
npm ci --ignore-scripts
python3 scripts/doctor.py
npm run standards:fetch
npm run dev:local
```

Resolve any prerequisite failure using its named recovery step, then rerun the doctor. Install/activate Xcode Command Line Tools using `xcode-select --install` if needed. Select the declared Node/npm environment and install PostgreSQL/LLVM prerequisites through your normal machine-management process; these scripts do not make global installations on your behalf. A registry/network failure is an unsuccessful install, not permission to reuse another checkout's dependencies or change the lockfile.

Normal startup builds and validates artifacts, verifies local port/service ownership, configures its own Keycloak/Mailpit services and initializes/migrates its own application database. It declares ready after both API readiness and the browser login page respond. Default URLs are [account access](http://127.0.0.1:8787/login), [API readiness](http://127.0.0.1:8792/health/ready), [Keycloak](http://localhost:18881) and [verification mail](http://127.0.0.1:8025).

Create an account, verify its email through Mailpit, and create an organization/workspace. Administrator MFA remains required. Google/GitHub and external SMTP stay unconfigured until you provide credentials in the protected local files; see [account/provider setup](19_identity_and_tenant_onboarding.md). No external provider is required for the local email/password account flow.

To build the optional local CLI separately, run `npm run cli:build`. Build artifacts belong to this checkout; compiled JavaScript is not a replacement Node product backend.

## Explicit local modes

| Mode | Command | Services and data |
| --- | --- | --- |
| Normal real-account platform | `npm run dev:local` | Native API, owned application PostgreSQL, browser host, Keycloak and Mailpit. Fixture login is disabled. |
| Synthetic test identities | `npm run dev:fixtures` | Actual native API/database with explicit seeded identities; no identity-container startup by this mode. Use `/dev-login`. |
| Public synthetic preview | `npm run dev:preview` | Generated website/demo assets only; no database or identity startup and no private API forwarding. |
| Reuse built output | `npm run dev:local -- --no-build` | Verifies the complete browser inventory and native digest/manifest before service startup. This deliberately reuses existing artifacts; it does not claim they contain every latest source edit. |

Run `python3 scripts/doctor.py --mode preview` or `--mode fixtures` to check the prerequisites relevant to those modes. An unconfigured private flow never becomes a synthetic success.

## Isolating a second checkout

The default application database is `.local/postgres`, role `lab`, database `ev_charging_lab`, TCP port 55439. Integration tests use `ev_charging_lab_test` within the selected owned cluster. The helper verifies the server data directory before SQL operations and refuses an occupied foreign port. It never migrates an arbitrary database selected by a shell variable. Managed startup explicitly binds the API to the database it initialized.

Choose free service ports and a distinct identity Compose namespace for another checkout:

```sh
export LAB_DB_PORT=55440
export LAB_IDENTITY_PORT=18882
export LAB_MAILPIT_PORT=8026
export LAB_IDENTITY_PROJECT=ev-charging-lab-second-checkout
npm run dev:local -- --port 8788 --api-port 8793
```

Choose these settings before onboarding and keep the issuer port and namespace stable for the saved accounts in that checkout. Use a local Docker engine/context. The variables must be present in every terminal used for this checkout's database/identity commands. [.env.example](../.env.example) provides optional defaults and contains no credentials; it is not automatically loaded. Identity issuer validation remains restricted to the selected localhost port and fixed realm/client/audience. An identity namespace with another checkout's Compose source label is refused before configuration or stop operations. Port-conflict errors never authorize killing that owner.

Unix sockets use a user-owned mode-0700 directory under `/private/tmp/evlab-pg-<checkout-hash>` so a deeply nested checkout cannot exceed macOS's socket-path limit. Application data stays under this checkout's `.local/postgres`.

## Stop and restart

Ctrl-C or SIGTERM stops the coordinator's API/browser children and releases their listeners. If either child fails, the coordinator stops its sibling and exits unsuccessfully. Application logs are `.local/logs/api.log` and `.local/logs/preview.log`.

New coordinators keep a private ownership journal under `.local/runtime/`. Inspect it through `npm run local:status`; `npm run local:stop` verifies and stops the recorded coordinator. If it was hard-killed, explicitly use `npm run local:stop -- --recover-orphans` after reviewing status. Changed or foreign process identities refuse before signals. Unrecorded listeners are not adopted, and no command kills processes merely by port. PostgreSQL/identity shutdown stays separate and retains data. See [the runtime recovery contract](55_local_runtime_recovery_contract.md) for the exact boundaries and open reset/live-restore scope.

Application shutdown retains database/identity data. Explicit service stops also preserve data and identity volumes:

```sh
npm run db:stop
npm run identity:stop
```

Rerun `npm run dev:local -- --no-build` after a complete build to restart with committed state. Use the same explicit service settings for a second checkout. An interrupted setup reuses this checkout's protected identity files and applies only unapplied migrations; it does not regenerate another checkout's credentials. Full in-flight run recovery timing and release acceptance remain separate from tooling startup.

## Missing tools, failed builds and interrupted publication

| Symptom | Recovery |
| --- | --- |
| Missing compiler/project package | Run `npm ci --ignore-scripts`, then the doctor. Use the locked project compiler. |
| LLVM/PostgreSQL/CLI prerequisite missing | Follow the doctor's named prerequisite step, restore PATH/tool selection and rerun. PostgreSQL tools of another major are not silently selected. |
| Invalid source/failed compiler | Fix the reported source error and rerun the relevant build. Last complete output remains published; pending files do not authorize startup. |
| Build killed during compilation | Rerun `npm run build` or `npm run api:build`. Owned build locks are released by process exit and the next build replaces known pending output. |
| Website process killed between directory renames | The next browser build verifies/restores `.local/site-previous` if `dist` is absent, before checking compilers. It then builds a new sealed generation. A corrupt previous tree is refused. |
| Native binary/manifest pair incomplete | `--no-build` rejects the mismatch. Rerun `npm run api:build`; metadata is staged and its binary digest checked before use. |
| Browser asset missing/changed/stale | `--no-build` rejects the inventory. Rerun `npm run build`; published artifacts include `site-manifest.json`. Older builds without this manifest also need one rebuild. |
| Port owned by another process/checkout | Select unused ports and, for identity, a distinct namespace. The tools do not stop its owner. |
| API/browser fails to become ready | Inspect the named local logs, fix the dependency/configuration failure and restart. A failed child does not produce a healthy-stack result. |

Web and native builds have separate per-checkout locks. A successful browser build seals all files and applies the normative-artifact publication guard before replacing the prior site. Native metadata and binary digests detect a process killed during the final two-file publication window. These checks do not turn a compilation result into complete feature or protocol acceptance.

## Repeat the complete local-tooling qualification

```sh
python3 scripts/qualify_local_tooling.py
```

The qualification copies an explicit source allowlist into its own `.local/qualification/dev005-*/source`. It excludes the original `.local`, node_modules, dist, credentials and Git metadata, installs locked dependencies with lifecycle scripts disabled, and builds from that snapshot. It uses unique application/database/identity/mail ports and a unique Compose project. It does not reset the working application's database or use its identity/provider files.

Checks cover prerequisite reporting, source/tool failure, actual killed builds, interrupted website publication, incomplete-artifact refusal before service initialization, fresh real-account startup, real Keycloak/native API regressions, explicit fixture startup, application signals/child failures, and owned service stop/restart. Source inventories, binary identities, host versions, commands, outcomes and limitations are recorded in the result. The qualifier stops only its own services and retains its cold source/data/identity volumes for inspection. Docker may reuse immutable images and npm may use integrity-checked package cache; this is not a fresh OS or Linux/Windows qualification.

## Completed DEV-005 qualification — 2026-12-24 UTC

[The recorded result](planning/evidence/dev005-local-tooling.json) passed all 39 tooling steps using a fresh 200-file snapshot, unchanged source inputs and separate stopped-at-completion services. Thirty source tests (including nine local-tooling cases), 30 native API/CLI integration tests and seven real Keycloak tests passed. Actual killed browser/native builds preserved last-good output; a killed site-directory swap recovered; invalid artifacts were refused before services started; both SIGINT/SIGTERM and failed-child shutdown released owned listeners. Occupied live ports remained refused while immediate restart after TIME_WAIT succeeded.

The isolated real-account stack tested the selected non-default issuer/database/mail ports and retained-data restart after explicit database/container stops. Managed startup remained bound to its own database despite unrelated database-name/user shell overrides. External provider files remained blank and protected. This is the bounded DEV-005 closure, not full platform release acceptance. DEV-006 is next under the specification-first workflow.

The completed restart drill also compared committed application and identity canaries: the saved value, PostgreSQL system identifier and Keycloak user ID match before and after explicit database/container stop and restart. The original working application remained available during this isolated qualification.

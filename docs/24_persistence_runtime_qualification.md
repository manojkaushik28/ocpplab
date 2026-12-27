# PostgreSQL persistence and runtime validation qualification

**Description:** This document closes the bounded DEV-003 engineering task with real native Perry/PostgreSQL evidence: transaction durability, migration recovery, concurrent/idempotent admission, dependency outages, pinned runtime schema validation and measured resource behavior. All destructive fault injection uses a separate owned disposable cluster.

Status: DEV-003 completed 2026-12-24 UTC. DEV-004, the official standards baseline/usage review, is the next unfinished task. This closure does not accept the entire release, all protocol versions, hosted recovery or the full reference-workload NFRs.

## Implemented fixes

Local migration tooling now serializes concurrent migrators per owned cluster/database before creating the database or applying files. Migration subprocesses inherit the lock descriptor so a surviving database client retains the lock if its parent dies. Each SQL connection checks its server's data directory before executing the requested statement. A port pointing at a different directory is refused before fixture DDL can run.

Migration contents and their checksum records still commit together. Only the outer transaction wrapper is removed; transaction-looking lines inside quoted migration content are preserved. Already-applied migration files retain their existing bytes and checksums. Unexpected checksum changes remain explicit failures. These are local POSIX tooling controls, not a distributed hosted migration service.

The shared native PostgreSQL client now handles idle connection-error events. The driver continues to reject active/next queries on a lost client, while the request boundary returns sanitized dependency failures instead of allowing an idle error to terminate the native process. Connections have a three-second connect bound and five-second statement timeout, and request-owned connections are ended after each operation. The application-name marker identifies native API sessions for local observation.

The runner also rechecks running-job capacity after acquiring the workspace lock, using a fresh SQL statement. This closes the gap between an earlier candidate-query snapshot and actual ownership of the admission lock. Existing limits remain two running jobs per workspace and one admitted job per station. New run snapshots record `local-native-runner@4`, `local-pg@2` and the unchanged qualified transport revision; old snapshots retain their original metadata.

## Executed qualification

| Area | Evidence |
| --- | --- |
| Fresh migrations | Three synchronized migrators create/apply the same fresh database successfully, with one metadata record per original migration |
| Migration failure/retry | Failed DDL leaves neither its table nor checksum record; repairing an unapplied fixture and retrying creates one row, not duplicates |
| Migration integrity/interruption | Applied-copy checksum changes are refused; quoted transaction text survives; terminated migration backends roll back; parent-process death retains the child lock until its transaction ends and a repaired retry succeeds |
| Directory safety | A deliberately wrong expected directory cannot create a table through the guarded SQL connection |
| Native values and transactions | Actual native pg commit/rollback/unique-violation recovery preserves JSONB structure, an SQL-looking parameter canary, exact bigint/numeric values, timestamps and bytea data |
| Concurrent writes | 24 same-key requests through two native API processes produce one station and one creation audit; changed input conflicts; foreign scope is denied; rejected creation leaves no idempotency residue |
| Database outage | Immediate shutdown of the disposable cluster does not crash an idle native operation; queries fail, API liveness survives, readiness/write requests return bounded retryable 503s, and explicit same-key retry succeeds after recovery |
| Statement deadline | A held workspace row lock produces a sanitized failure around the five-second statement bound, no partial saved suite, and a successful retry after lock release |
| Runtime validation | 31 native API cases exercise request/response schemas for the seven selected actions plus malformed/unknown/missing-context cases; no run/frame/audit data or protocol traffic is produced |
| Cross-process admission | 30 same-key submissions through two API processes yield ten logical runs and ten creation audits. Observed running jobs peak at two, online run-owned stations at two, and per-station admission at one |
| Restart persistence | Clean API/database restarts and crash recovery preserve committed native and API records |
| Dependency/runtime graph | Installed native compile-package versions match the lockfile; the installed jsonschema source is inspected for eval/Function-constructor sites. The API accepts pinned schemas only, with no caller-supplied schema or remote retrieval |

The reproduced pre-fix failures were a fresh-database creation race and an unhandled idle connection error in a native operation using the production data helper. Qualification fixtures modify only copied migrations and their own data directory. The normal application cluster and Keycloak were not stopped for fault tests.

## Measured bounded workload

Six workers exercised two native API processes for approximately 60 seconds, after 20 excluded warm-up reads. This workload uses explicit development-fixture authentication; it does not measure Google/GitHub or Keycloak login/introspection latency. Real identity flows are tested separately. The workload is capped at approximately 60 total requests/second, requires at least 1,000 observations per endpoint, and has memory/descriptor/duration safety bounds. It is a persistence qualification workload, not an unpaced load test.

| Measurement | Observed result |
| --- | --- |
| Read observations | 1,610 successful scoped station-list reads |
| Validation observations | 1,610 successful offline schema validations |
| Request errors | 0 |
| Read latency | p50 12.728 ms; p95 20.513 ms; p99 35.700 ms |
| Validation latency | p50 6.354 ms; p95 10.420 ms; p99 19.846 ms |
| Combined native application peak RSS | 173,408,256 bytes, approximately 165.4 MiB; database/OS excluded |
| Observed database connections | Peak 7 |
| Observed application file descriptors | Peak 24 across the two API processes |
| Durability settings | `fsync=on`, `synchronous_commit=on`; durability was not disabled for test speed |

The [engineering evidence record](planning/evidence/dev003-persistence.json) includes actual host metadata, binary/tool manifests, source digests, precise endpoint denominators and full results. These observations are not a full ten-minute reference-workload result, production SLA, throughput guarantee or acceptance of the entire NFR-01/NFR-03 family. No admission-latency percentile is inferred from the read or validation samples.

## Reproduce the task

```sh
python3 scripts/qualify_persistence.py
```

The command rebuilds the native API and persistence fixture, creates a separate PostgreSQL cluster on an available loopback port, copies migrations into its owned qualification workspace, runs the complete matrix, stops its API processes/cluster and removes its temporary Unix-socket directory. It refuses the application's default database port and verifies the actual fixture data directory before native fixture writes. Logs, cold fixture data and the result record remain under `.local/qualification/dev003-*` for inspection. The running application database, provider credentials, identity services and AWS resources are not targets of fault injection.

`--quick` uses prebuilt binaries and a short diagnostic workload; its report explicitly has `completeQualification=false` and cannot close the task. Full task evidence requires a rebuilt run with `passed=true`, `completeQualification=true`, all qualification groups and current source digests. The qualification source/binary and installed dependency inventories are part of the evidence, not type annotations or mocked tokens.

Final application regressions passed 30 native API/CLI cases and seven real local Keycloak integration cases. Type checking and documentation consistency checks remain separate verification. DEV-003 is now Done for its original bounded persistence/runtime qualification deliverable. Later database/topology, complete lifecycle/fault, privacy/retention, external integration and release-performance requirements retain their separate task gates.

# Owned local startup, status and recovery

**Description:** DEV-034 adds an inspectable coordinator journal and explicit status/stop/orphan recovery commands to the existing local build, migration, account and database tools. Ordinary shutdown retains application and identity data. Process recovery is limited to this checkout's recorded application children.

Status: Implemented bounded checkpoint; full task acceptance remains open. Current macOS ARM64 prerequisite baseline; no owner service is stopped by qualification.

## Runtime ownership

One coordinator holds an exclusive checkout-local lock. Its private, bounded, atomically replaced journal records phase, loopback ports and process identities (PID, operating-system start time, user, command and working directory). It contains no session, provider or enquiry secrets. A second coordinator refuses while that lock is held. An incomplete previous journal is reported before startup; it cannot authorize a blind port kill.

`local:status` reports observed coordinator and child ownership, distinguishing starting, ready, stopped and recovery required. `local:stop` requests termination only after verifying the live coordinator's identity. It waits a bounded time and reports failure if it cannot confirm shutdown. It leaves PostgreSQL, Keycloak, Mailpit and all committed data in place. Existing explicit database/identity stop commands remain available.

After a killed coordinator, `local:stop --recover-orphans` may stop only recorded native API/browser children whose live PID/start/user/command/cwd still match this checkout and expected role. A foreign process, changed identity, unsafe journal, busy ownership lock or unknown listener fails closed. Never signal an entire process group merely because a port or stale PID was recorded. Recovery cannot recursively kill processes or clean another qualification directory.

## Startup and interrupted work

Existing builds/manifests, loopback port validation, database directory checks, migration checksums, startup readiness, child exit monitoring and SIGINT/SIGTERM cleanup remain authoritative. Persist child ownership immediately after each spawn. The coordinator does not claim ready until API and browser readiness actually pass. Graceful interruption ends its application children; a hard kill is recovered explicitly. There is a small spawn-before-journal window: unknown listeners are reported for manual inspection, never adopted or killed.

Source/setup qualification uses a fresh owned checkout with isolated ports, data and Compose project. Exercise occupied ports, malformed configuration, interruption during startup, API/browser failure, ordinary restart and killed-coordinator orphan recovery with an unrelated canary process. Previously qualified customer setup remains historical, not a rerun claimed by this task.

## Data recovery and reset boundary

Database stop/start is a retained-data operation. Explicit restore drills use a fresh owned cluster/database and an original canary dump; neither the application database nor identity database is overwritten. Existing protected pre-redaction rollback artifacts retain their checksum, private-file and expiry authorization. Verify those refusal paths alongside a real PostgreSQL dump/restore and migration ledger comparison. No general reset or live in-place restore is silently introduced: data-destructive reset requires a concrete scoped plan and remains unavailable until its complete retention/recovery contract is implemented.

## Acceptance evidence

Record exact source/native artifacts, runtime phases, signals, occupied-port and foreign-process refusals, released listeners, unchanged committed canaries, database identity and scoped restore results. Test the actual CLI/coordinator/native processes, not a mocked successful status. Keep incomplete reset/identity-backup/full release scenarios open. No external OAuth/SMTP/model/cloud/physical target activation or new owner decision is needed for these local changes.

## Recorded checkpoint

[Evidence](planning/evidence/dev034-local-runtime.json) records nine actual native/preview/coordinator recovery drills and 77 unit/viewer executions. The workload used isolated ports/source/data and no owner identity service. Hard-killed orphan recovery preserved an unrelated canary process; foreign command and changed start-time records refused before signals. A real private dump restored into the separate test database with identical canary and migration ledger; its temporary bytes were removed. Destructive reset, live restore and identity backup are not claimed.

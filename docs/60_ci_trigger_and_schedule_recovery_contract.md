# CI trigger identity and scheduled admission recovery

**Description:** DEV-039 preserves the identity of a CI execution and its commit, resolves duplicate submissions to one run, and makes scheduled admission recover across competing workers and restart. Every path uses the existing scope, capacity, evidence and gate contracts.

Status: Local implementation checkpoint qualified; specification preceded implementation. Local-only development; no hosted CI provider, external webhook destination or credential activation is included.

## CI input and authority

The existing `runs.create` body gains an optional `trigger` with exactly `kind=ci`, `provider`, `pipelineId`, `executionId` and `commitSha`. Provider/pipeline/execution are bounded opaque labels, not URLs, executable commands or authorization. Commit is an explicit 40- or 64-character hexadecimal identifier, normalized to lowercase. The API does not contact a code host or verify the commit. Display this information as caller supplied, never as proof of a trusted build. Do not accept credentials, arbitrary fields, a caller-selected schedule trigger or a missing commit.

CI admission requires an active environment service credential that currently allows `runs.create`, with existing membership, role, expiry, frozen operation and target checks. Qualification uses temporary real verified/MFA accounts and their scoped service credentials against an owned PostgreSQL cluster. Account, team and credential administration remain outside CI. CLI aliases and generic calls accept the same typed body; ordinary legacy run bodies and their canonical idempotency keys remain unchanged.

## Logical execution identity

Within workspace/environment and the current owner principal, `(provider, pipelineId, executionId)` identifies one logical CI execution. The canonical run input, including commit and selected case/inputs, is frozen on first admission. Same identity and identical input returns the original admission/run even when a transport retry supplies another explicit request key. Conflicting input returns `CI_TRIGGER_CONFLICT`; no second run, capacity reservation or creation audit is written. Existing per-request idempotency remains authoritative, including conflicting/expired key refusal. Concurrent API workers serialize through the existing workspace admission transaction.

Store only the bounded execution labels, canonical-input digest, original admission metadata and run reference. Persist trigger metadata in the immutable run snapshot and expose it in authorized results. Keep at most 10,000 CI identities per environment; reaching this local bound fails explicitly rather than silently discarding an old identity and permitting replay. Identity records follow their run/environment lifecycle; this feature introduces no shorter automatic replay window or arbitrary external callback.

## Scheduled admission and recovery

Only the scheduler can create `kind=schedule` provenance with its exact schedule ID and original scheduled timestamp, canonically stored at millisecond precision on first claim and reused after restart. A unique tick, expiring lease and fresh fence own each admission. Recheck current grant, role, scope and `runs.create` operation after waits. A committed run and tick-to-run linkage share the admission transaction; a lost response or finalization crash cannot lose the original run identity. Recovery reuses the same original tick/key and reconciles a committed link before starting new work, including after authority changes. It never converts a lost acknowledgement into a replacement admission.

Skip a later tick while that schedule has queued/running work. After downtime admit at most the one retained due tick and advance the next timestamp beyond the current time; do not replay each missed interval. Disabled/changed-fence/stale-lease workers cannot admit or finalize. Disabling stops future admissions; already admitted work requires explicit cancellation. Revocation, expiry or rotation prevents admission and disables the invalid schedule; uncertainty from a dependency leaves its original leased tick retryable.

## Customer workflow and result gates

Provide a provider-neutral local CI example using a dedicated environment token, explicit trigger/commit context and original admission key. No secret enters command arguments, checked-in files or output. Submit, watch, export and cancel remain deliberate commands. CI passes only the existing verified complete passing gate. Failed assertions, missing captures, skipped required checks, timeout, revoked access and unavailable results block CI independently of any delivery status.

## Qualification

Use owned native API/PostgreSQL fixtures and actual service credentials. Race duplicate identities/keys, reject changed commits/inputs and foreign context, restart after committed CI admission, and verify one run/audit/reservation. Exercise competing schedulers, lost admission acknowledgement, interrupted finalization, stale fences, disabled schedules, prior-run overlap, multiple missed intervals and current grant loss. Record original run/tick relationships, source/binary identities and separate failure/recovery observations. Test CLI JSON/human and supported SDK input parity without adding a new client authority. Full rendered accessibility, broader release acceptance, hosted provider validation and distribution remain separate checks.

## Current qualification

[193 affected regression tests passed](planning/evidence/dev039-ci-schedule.json), including sixteen dedicated actual native/real-account cases in an owned PostgreSQL cluster. Independent CLI/SDK/authority/identity/control/catalog/workflow regressions remain qualified. Missing-evidence gates remain blocked. The CI quota boundary uses primed owned metadata, not 10,000 executed runs. The run snapshot is version 12 and catalog is local-v1.16, retaining all earlier advertised client revisions.

A native claimant is killed after its durable claim; a dispatcher is killed after atomic run/tick linkage while finalization is delayed. Recovery preserves original identities even after grant revocation. Database link-write failure rolls the admission back, and a native worker observed waiting on an owned workspace lock cannot use a lease that expires during that wait. Complete rendered CI-provenance/schedule-recovery accessibility and whole-release acceptance remain open.

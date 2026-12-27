# Retained evidence, derived copies and local recovery

**Description:** DEV-013 enforces the approved seven-day evidence and 90-day audit policy across API reads, stored protocol/assertion evidence, AI derivatives, metadata indexes and owned local rollback artifacts. Cleanup is bounded, transactional and safe to resume after process failure.

Status: **173 engineering tests passed**; [source/build qualification evidence](planning/evidence/dev013-retention-recovery.json) records the complete run. **DEV-013 remains Partial** for interactive success/empty/error transitions, full contrast review and actual 200% browser zoom. [Settings review](planning/evidence/dev013-settings-review.json) records observed loading, visible keyboard focus and 390px reflow without horizontal overflow.

## Immediate expiry and atomic cleanup

Evidence expiry blocks frame reads, trace results, sessions, JSON/JUnit exports and source-bound AI answers before the deletion job runs. Historical execution outcomes remain visible, with their current gate blocked. Metadata summaries, configuration and check titles/verdicts are distinct from expiring payloads. The platform never turns missing evidence into a successful release gate.

A sweep acquires the workspace lock before environment and authority locks, then processes at most 100 terminal run evidence sets in the selected environment. This order avoids concurrent shared-to-exclusive environment-lock upgrades. Each batch clears check values/links, frames, capture diagnostics and protocol references, writes the original expiry marker and a metadata-only tombstone, and commits together. Repeated or competing sweeps find the remaining work. A killed native process rolls its uncommitted batch back. A restored payload under an expired run stays inaccessible and is selected for repair cleanup.

Separate bounded work removes up to 100 expired AI derivatives, 5,000 old events, 5,000 expired cursor records and 5,000 audit records per sweep. Source evidence invalidation applies to AI questions, answers, selected facts and presentation copies, including runs referenced through assertion links. A model call already in flight is stopped when its source expires; publication rechecks current source retention. Missing source records also invalidate a derivative.

Pruning advances durable event watermarks. Consumers get an explicit gap and snapshot requirement when they resume beyond retained events. Events remain historical metadata; a past Passed event cannot override the current run gate. Run tombstones follow the retained run summary. Artifact cleanup tombstones are private metadata retained for up to 90 days after purge.

## Local artifacts and recovery

JSON and JUnit reports are generated for each authorized request; the current implementation has no server-side export blob cache. User downloads outside the platform are outside service deletion control. Future blob/cache features must join this ownership and retention contract before release.

The local migration tool journals a rollback manifest **before** creating private dump bytes, holds an owned artifact lock, and marks a completed dump with its hash and size. Files and manifests use mode 0600 in an owned mode-0700 directory. A crash during creation leaves an identifiable incomplete artifact that cleanup can remove; a crash after unlink resumes its tombstone write.

A dump expires at the earliest evidence/event/audit/AI deadline represented in that backup, with an absolute maximum of seven days from creation. This conservative full-database rule can expire a mixed-age backup earlier. `restore_source` verifies the private manifest, original file hash/size and current deadline, and refuses expired, incomplete, changed or purged input. It only selects a recovery input; it never restores over a running application database.

The local supervisor sweeps managed rollback artifacts on startup and every 60 seconds. Its persisted cursor limits each pass to 100 manifests and prevents live early entries from starving later expired files. Changed files, symlinks, hard links, unsafe ownership/permissions and escaped paths fail closed. Unmanaged files are preserved and counted; the service does not infer permission to delete an unrelated local backup.

Recovery to an owned disposable database is tested with actual `pg_restore`, followed by schema/data checks. Restoring the application remains an explicit maintenance operation: stop active work, verify a fresh recovery input, preserve the current state, restore into an isolated database first, migrate forward and recheck access/expiry/integrity before switching the application. Expired payloads and missing protocol exchanges cannot be recovered into a passing gate. This task performs no owner database restore.

## Verification and limits

Run `python3 scripts/qualify_retention.py` for native builds and the affected retention, privacy, recovery, identity, API/client, assistant and documentation regressions. `--no-build` verifies already built native artifacts. The dedicated native cases cover expiry before deletion, scoped cleanup/audit boundaries, an actual process kill mid-sweep, concurrent 100-plus-five batches, pruning and restored-copy denial. Artifact tests cover exact deadlines, interrupted creation/deletion, ownership/path/content refusal, resumable batches and tombstone expiry.

A recovery regression also distinguishes normal cancellation from lost ownership: ordinary writes report RUN_CANCELLED while narrowly owned cleanup retains its valid fence; an expired or replaced fence remains denied. Late terminal cancellation receives an explicit cancellation reason without overwriting an earlier known cause.

All fault injection and provider/transport fixtures are local and owned. Canonical release SCN/AC/DX acceptance, physical/external interoperability and unrelated interactive checks retain their own status. No credentials, new policy limits, cloud resources or external destinations are selected by this implementation.

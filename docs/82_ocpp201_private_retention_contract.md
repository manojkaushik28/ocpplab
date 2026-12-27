# OCPP 2.0.1 private evidence retention integration

**Description:** The additive private-payload purge and residual-evidence eligibility rules for the independent 2.0.1 execution, checkpoint, assertion and terminal-result stores.

**Status: Partial. Helper, existing sweep integration and terminal private-payload purge qualified in the isolated [42-method native PostgreSQL/socket/terminal-results checkpoint](planning/evidence/dev045-terminal-results.json), following the historical [30-method storage checkpoint](planning/evidence/dev045-storage-execution.json).** Actual purge, leftover selection and transaction rollback were exercised. The separate historical current-proof component was also exercised; normal application migrations/build, automatic retention scheduler, shared worker/API/client/browser integration and complete acceptance remain Not run by these checkpoints. The helper does not activate a protocol capability.

`apps/api/ocpp201_retention.ts` exports `OCPP201_PRIVATE_RETENTION_SQL`, a static series of OR EXISTS predicates correlated to the existing outer `runs` alias. The qualified sweep source appends it inside the residual-evidence parentheses in both retention-status and sweep-selection queries. It discovers event, attempt, step, comparison and terminal private payloads and private reconstruction rows even if the original sweep already created a tombstone and removed all frames. Do not replace the outer workspace/environment, terminal-state, seven-day expiry, batch limit or locking predicates.

`purgePrivate201(client, [workspaceId, environmentId, runId])` issues six parameterized DELETE statements within the caller-owned transaction. Each statement independently requires the exact scoped run to be terminal and either explicitly evidence-expired or finished at least seven days earlier. Queued, Running, unexpired, foreign-scope and nonexistent runs cannot qualify. The helper starts or commits no transaction; an error requires the caller to roll back the complete sweep. It returns only the total deleted private-row count for internal bookkeeping. It never selects, returns or logs reconstruction seed values.

The six private stores are `ocpp201_attempt_payloads`, `ocpp201_event_payloads`, `ocpp201_step_payloads`, `ocpp201_check_payloads`, `ocpp201_run_secrets` and `ocpp201_terminal_payloads`. The purge deletes only those private rows. Execution reservations, event/attempt/checkpoint/check/terminal metadata and typed check-source and expected terminal-inventory references remain. Original recorded verdicts are not rewritten. Read-time evidence verification must subsequently report expired/unavailable proof and block the current gate; surviving source metadata is not permission to reconstruct deleted content. The execution reservation continues to forbid resuming the original run.

## Integration boundary

1. The scoped source now uses the static eligibility predicates in both existing queries; terminal/expiry remains outside the residual OR group.
2. The scoped source invokes the helper for selected/locked expired runs within the existing transaction. Keep bounded batches and distinguish private bookkeeping from public frame-removal counts in later integrations.
3. Make read/export/source verification reject expired or missing payloads independently of the original recorded status. Neither sweep errors nor partial read failures become empty successful evidence.
4. The actual existing sweep passed the isolated cases below. Automatic scheduling and full normal-application integration require their own checkpoint.

## Sweep case obligations

- Seed each private store plus immutable metadata/source references for one scoped terminal expired run. Execute the actual sweep; all six private stores become empty, metadata/source references remain and a second sweep changes nothing.
- After a tombstone and frame removal, retain or deliberately reintroduce owned leftover payloads before qualification. Both status eligibility and actual sweep selection must find them; a second sweep removes them without relying on frames or the absence of a tombstone.
- Verify queued/running runs with an explicit expiry marker remain protected, and terminal unexpired runs remain protected. Test the seven-day boundary and explicit expiry independently.
- Verify a different environment, workspace, run and nonexistent ID cannot remove the seeded records. Parameters stay separate from static SQL text.
- Force one delete or later sweep operation to fail inside the caller transaction. Verify all earlier deletes roll back and no completed sweep observation/tombstone is falsely recorded.
- Retain original Passed check metadata, purge its private sources and assert that inspection/export/current gate report expired/unavailable without rewriting the original verdict or reconstructing payloads.
- Confirm a purged run cannot reopen execution, even with no remaining frames, and that normal legacy 1.6 retention behavior is unchanged.

Pure query-shape/client tests, if run, prove only parameter placement, guard coverage, row-count accounting and error propagation. They do not prove PostgreSQL predicate execution, transaction atomicity, native compatibility, actual retention eligibility or complete release acceptance.

A historical focused source checkpoint, before terminal seal storage was added, passed strict TypeScript and 13 in-memory query-shape/client assertions: five then-existing residual-store predicates, scoped terminal/expiry guards on every delete, parameter separation, row-count accounting, zero rows, invalid counts/scope and error propagation without later statements. There were zero database calls. These checks do not exercise PostgreSQL eligibility, transaction rollback, the actual sweep or native execution.


## Historical actual sweep checkpoint

The central [DEV-045 report](planning/evidence/dev045-storage-execution.json) records **30/30 isolated native PostgreSQL/socket/storage methods passed in 34.741 seconds** under Perry 0.5.1665. This total includes execution/checkpoint/assertion work as well as retention; it is not a count of 30 retention cases and is separate from the 13 pure query-shape checks.

The actual existing sweep function removed existing frames plus event, attempt, step and check private payloads and reconstruction secrets. Metadata and check-source counts were retained. Unexpired terminal records and Running records with an expiry marker were preserved. A repeated sweep found private leftovers despite an existing tombstone, and a forced delete failure rolled back the transaction. Missing old comparison payload was not regenerated. Execution reservation/nonresumption and cleanup failure/deadline cases were exercised in the same isolated checkpoint.

The report pins the qualified dedicated binary, operations/helper/migration sources and private case receipts. Normal API/CLI/site hashes and six protected configuration files stayed unchanged; the normal database remained at migration 044 and the new capability stayed disabled. At this historical checkpoint, these actual purge observations did **not** qualify the then-pending current retained-proof gate. The subsequent checkpoint below exercises that component; product read/export authority remains separate. Automatic retention scheduling, shared worker/API/client/browser integration, maximum-pressure and whole-product/release acceptance remain Not run.

## Observed six-store terminal retention checkpoint

The [42-method terminal-results report](planning/evidence/dev045-terminal-results.json), recorded on 26 December 2026, reports **42/42 native/socket/PostgreSQL methods passed in 50.787 seconds**. This batch includes execution, assertions and terminal proof; it is not a count of 42 retention cases and is not additive to the historical 30-method batch or 13 pure query-shape checks. Exact scoped sources, migrations 045–049, binary and private receipts are pinned in the report.

The actual sweep removed terminal private seal payloads as well as the other five private stores and existing frame evidence. Expected terminal inventory counts/references and immutable recorded facts remained. Independent current inspection blocked expired or deleted private proof without regenerating it or changing the original recorded pass. Test 41 explicitly checked terminal payload purge and expected inventory retention; the batch also exercised unexpired/Running preservation, tombstone leftovers and rollback failures.

The private database receipt records migrations 001–049, exclusion of the normal port, verified stop and removal of the owned disposable data after stop. The normal application remained DEV-053/local-v1.26/migration 044 and the new capability was disabled. Automatic retention scheduler behavior, current real-account HTTP/report/export authority, shared worker/client/browser integration, maximum inventory pressure and complete release acceptance remain Not run by this checkpoint. Retained metadata is an expected-denominator record, not permission to reconstruct purged private evidence.

# Durable jobs, lease fencing and metadata outbox recovery

**Description:** DEV-011 hardens native job writes across lock waits and crashes, and proves that admission, reservations, evidence and events preserve committed facts without replaying uncertain protocol work.

Status: **DEV-011 Done for its bounded local technical scope. All 148 engineering tests passed**, including eleven actual native/database failure and expiry cases; [repeatable qualification evidence](planning/evidence/dev011-job-recovery.json) records source/build hashes and full executed checks. Whole-release SCN/AC/DX acceptance remains separate.

## Atomic facts and owner leases

Run admission commits one immutable snapshot, queued reservation, idempotency result, audit and queued event together. Competing retries return the same resource. An unread or lost HTTP response does not authorize creating another logical run.

Migration 025 provides a run-row lock and evaluates Running state, exact fence and actual lease time after the lock is acquired. Normal mutation also refuses cancellation; existing run-owned incoming/cleanup observations can bypass only cancellation, never an expired/mismatched owner lease. Frame, assertion and station observations use explicit transactions with pre/post-action fence checks. A wait that consumes the lease rolls back evidence and its metadata events together.

Lock order is run before reservation/station/evidence and event head. Capacity acquisition keeps the existing workspace-before-run order. Heartbeats use current-time lease guards; terminal publication locks the run and verifies its original deadline again before committing its result, inventory and events. A late worker cannot borrow another fence or revive a terminal run.

## Local outbox and replay

The persisted metadata event journal is the local transactional outbox. State, frame and assertion events commit with their corresponding database mutation and maintain per-run sequence order. The authorized API serves these rows through durable actor/scope/filter-bound checkpoints. Restart preserves stable event IDs and previously committed state. Repeated delivery is at least once; consumers deduplicate event IDs. No cross-run global commit-order promise or external broker/webhook delivery is added.

A capture prepared for outbound dispatch records intent. It does not itself prove a peer received or accepted a command. Matching observed responses and the sealed capture/check inventory are required for a passing evidence gate. Process failure after a committed intent can leave an incomplete exchange; the platform does not reconstruct the response or replay the command.

## Actual failure boundaries

The owned native fixture pauses only its own database transactions, then actually kills native API processes or its private PostgreSQL cluster. The product has no public fault-injection endpoint.

- Before admission commit: job, snapshot, reservation, request result and events roll back; the original retry creates one job.
- After admission commit and before observing the response: restart returns the original resource.
- Before claim commit: no started event is published; restart claims once.
- After claim, during online reservation or outgoing capture: restart terminalizes uncertainty without new protocol replay.
- After a StartTransaction was sent but before its response capture commits: no missing response or StopTransaction is fabricated after process loss.
- Before terminal commit: a provisional Passed result, seal and events roll back. Recovery stays blocked and uncertain.
- After terminal commit: result, inventory and metadata survive restart with stable IDs.
- During a database crash: the API returns bounded dependency failure and survives restart; no partial admission persists.
- After a row-lock wait, with an old fence, or after the lease expires during capture: the native guard denies publication and rolls back the associated event.

The fixture verifies consumer-visible state, cleanup, current evidence gate, frame counts and event identity, not just process exit codes. Database pause triggers and locks are confined to the owned disposable cluster and removed before normal recovery.

## Verify and continue

Run `python3 scripts/qualify_jobs.py` to build native API/CLI/transport/fence probes and clients, then run the failure matrix and affected capacity/identity/storage/ADK/client regressions. `--no-build` uses already built, manifest-verified artifacts. Evidence records exact source/build hashes and test counts.

No additional standalone UI is needed for this technical task. Existing run/operation/CLI/event consumers expose actual terminal state, separate cleanup and blocked completeness. Unrelated interactive accessibility checks remain open on their owning tasks. Hosted failover topology, real provider/physical acceptance, external message delivery and full release acceptance remain separate.

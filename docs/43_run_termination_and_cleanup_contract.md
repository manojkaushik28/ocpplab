# Cancellation, bounded cleanup and interrupted-worker recovery

**Description:** DEV-022 preserves the first durably recorded termination cause, closes each run's owned local transport within its separate cleanup budget, and recovers lost workers without replaying uncertain protocol effects.

Status: **Backend qualified; complete rendered acceptance pending.** The frozen source passed 282 engineering tests and 266 standalone native checks, including two real thirty-second cleanup deadlines. Full release acceptance remains unchanged.

## Durable termination ordering

Record cancellation intent under the existing run row lock. Queued cancellation finishes immediately with `Cancelled`, `RUN_CANCELLED`, complete no-effect cleanup and a blocked gate. An active cancellation records the first non-success termination intent if none already exists. Repeated cancellation is idempotent, emits no duplicate cancellation audit, and cannot rewrite a terminal run.

Before cleanup starts, the live fenced worker records its observed non-success execution outcome only if a prior termination intent is absent. Database lock/commit order defines which intent was recorded first; the system does not infer the physical ordering of concurrent events from clocks. Cancellation during cleanup preserves an earlier recorded timeout, dependency error or failed comparison. If execution completed normally and no non-success intent exists, cancellation can still win before the terminal commit. A matching declared protocol-error assertion remains an ordinary comparison, not an unexpected termination cause.

Expose the recorded intent state/reason/time, execution phase, cleanup start/deadline/finish, cleanup reason and recovery reason as separate additive fields. Original execution verdicts and captured comparisons remain unchanged. Legacy rows retain unavailable metadata rather than reconstructed timestamps or causes.

## Separate cleanup deadline

Normal dispatch is forbidden once cleanup begins. The cleanup deadline is thirty seconds from the durable cleanup start, independently of the five-minute execution deadline. All cleanup protocol calls share its remaining budget; a later stage cannot obtain a fresh thirty seconds. Socket closing, pending reference delays, capture draining and listener closing share the remaining transport budget. Expiry force-closes only that run's owned sockets and cancels its pending synthetic reference effects.

Cleanup never guesses a foreign transaction ID or blindly retries an uncertain stop. A known run-owned transaction may receive one bounded stop attempt when its prior stop is not uncertain. Capture and cleanup mutations require the current live fence and an unexpired cleanup deadline. After the deadline, metadata may report uncertainty and release fenced capacity, but no new protocol action or claimed observation may be recorded as successful cleanup. Database failure cannot imply completion; bounded connection/query behavior and lease recovery remain the fallback.

Finalization records the frozen execution cause, the independently observed cleanup result and a blocked gate whenever either is unqualified. Do not turn missing acknowledgment into success. Late protocol completion, assertion writes or a stale worker cannot replace the outcome or revive a released reservation.

## Worker loss and recovery

On expired lease, preserve the recorded termination intent if available; otherwise record `InfrastructureError` with `WORKER_LEASE_EXPIRED`. Always expose worker-loss recovery separately and mark cleanup uncertain. Clear ownership, reclaim reserved capacity, retain committed captures/checks and mark only the matching station observation unknown. Never re-execute the interrupted run. Retry with its original idempotency key resolves the same durable resource.

## Qualification matrix

| Boundary | Required observation |
| --- | --- |
| Queued and repeated cancellation | One cancellation intent/audit, no socket or executing reservation, terminal result stable |
| Connect/boot, heartbeat, authorization, plug, start, meter, assertion, stop and unplug | Cancel prevents further normal dispatch; committed work survives; original comparison identities remain intact |
| Pending start or stop | No invented acknowledgment or guessed ID; no replay of an uncertain stop |
| Cleanup after failure/timeout | Later cancellation preserves the first durable cause; cleanup has its own visible result |
| Cleanup deadline/close/drain failure | Shared deadline, owned forced closure, uncertainty visible, capacity reclaimed |
| Worker killed during execution and cleanup | Real disposable process loss; no replay; first intent retained; explicit recovery reason |
| Late frame/check and stale fence | No accepted mutation or terminal rewrite |
| Current/foreign/Viewer/revoked actor | Existing owner/admin cancellation and non-enumerating scope rules remain enforced |
| Additive upgrade | Legacy fields and historical verdicts unchanged; unavailable new metadata stays unavailable |

Use actual native API/runner/PostgreSQL/loopback peers. Advisory pauses, clock aging and process kills are restricted to guarded disposable fixtures, never the normal application cluster. Identify controlled aging separately from a real elapsed thirty-second deadline test. API, reports, native CLI, events and run detail must agree. Complete rendered accessibility and whole-release SCN/AC/DX acceptance remain separate until executed.

No new owner decision, provider activation or approved-limit change is required.

## Recorded delivery

The [qualification record](planning/evidence/dev022-run-termination.json) pins engine `local-native-runner@11`, termination policy `local-run-termination@1`, catalog `local-v1.10`, additive migration 034 and the actual native binaries/fixtures. Six standalone held-capture transport checks are separate from the private classification modes included in the engineering tests. [Focused browser evidence](planning/evidence/dev022-browser-review.json) records actual cancellation during cleanup, unchanged first cause/time, NotRun planned work, independent cleanup completion, keyboard feedback, padded light/dark mobile details and pointer navigation. Actual 200-percent browser zoom and complete rendered accessibility remain pending.

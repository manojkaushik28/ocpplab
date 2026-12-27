# Workload reservations, capacity and operational usage

**Description:** DEV-010 makes station, executing and online reservations durable and applies the approved workspace limits across API calls, scheduled ticks, retries and native workers. It records operational time and uncertainty without selecting commercial policies.

Status: **137 local engineering tests passed**, recorded with source/build hashes in [qualification evidence](planning/evidence/dev010-capacity-reservations.json). DEV-010 remains Partial until interactive capacity-health review finishes. This checkpoint does not accept the complete SCN/AC/DX registers.

## Capacity lifecycle

A run insert and its queued station reservation commit in the same transaction as the immutable snapshot, idempotency record and state events. Existing scoped run/station foreign keys and the one-admitted-run-per-station index remain authoritative. A duplicate request resolves the same run and reservation.

Queued work does not consume a concurrently executing slot. A worker serializes on the workspace row, rechecks current occupancy and claims at most two Running jobs. A database trigger provides an additional executing-reservation cap. Immediately before opening the owned transport, the worker acquires an online reservation under that same workspace lock; a maximum of ten outstanding online reservations applies. Normal dispatch requires the run's current executing reservation and exact fence. A released/missing reservation cannot authorize another normal command.

Cancellation of queued work and the existing two-minute queue deadline release the queued reservation exactly once. Active work retains its executing reservation through owned cleanup. Confirmed transport closure releases online occupancy; a terminal state releases execution. A duplicate release cannot decrement a counter twice because occupancy derives from durable rows and timestamps.

Unknown online ownership is conservatively held through the existing 30-second cleanup window. Expired worker leases still create InfrastructureError/Uncertain cleanup and a blocked gate. Reconciliation then releases the capacity reservation while retaining its uncertainty; it does not claim a remote transaction stopped. An old worker can record closure only for its own run/fence, and cannot release a different run's reservation.

## Operational observations

The existing scoped health response adds capacity limits, workspace reservation counts and peaks, plus environment execution/online-reservation seconds and uncertain/legacy record counts. The health panel presents these with the existing shared UI components. Peaks cover the reservation feature's observed acquisitions. They are not reconstructed historical maxima.

Reserved online time can include an uncertain owner's cleanup window. It is not continuous charger uptime. No commercial prices, invoice provider or proposed warning threshold is activated. Existing five-minute runs, 30-second steps, two-minute queues, seven-day evidence, 90-day audit and transport limits stay unchanged. Ten-online exhaustion is distinct from the two concurrent execution slots.

## Storage and upgrade

Migration 024 creates scoped run-reservation and workspace-peak tables, links reservation deletion to its owning run, and applies state-transition tracking transactionally. Existing execution dates are retained with Legacy quality; missing transport observations are not inferred. Supported local upgrades require finishing/cancelling active application work before restarting; rolling live-job migration is not qualified.

The API/client health field is additive and optional in the response schema. The current catalog remains local-v1.4 with 35 operations. Generated OpenAPI and client metadata include the typed capacity shape; no new machine operation or automatic grant widening is introduced.

## Repeat qualification

Run `python3 scripts/qualify_capacity.py`. It builds the native API/CLI/handshake probe, browser and clients, then executes two-process capacity, real Keycloak scheduled/API competition and affected target, identity, event, database and ADK regressions. `--no-build` accepts already built artifacts after manifest checks. Source hashes and exact test counts are recorded.

The online-full fixture explicitly represents ten synthetic unknown owners; it is not evidence of ten observed charger connections. Real internal runs exercise normal time/peak acquisition and cleanup, and both owned native worker processes are actually killed in crash recovery. All database faults and process kills belong to disposable fixtures; the application cluster is not faulted.

Still required: interactive capacity-health keyboard/focus/error/mobile and actual 200% zoom review. Commercial usage policy, external destinations, physical devices and complete release acceptance remain separate tasks.

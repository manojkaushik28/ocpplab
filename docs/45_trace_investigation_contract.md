# Stable trace searches, live updates and evidence navigation

**Description:** DEV-024 lets an investigator pause a scoped trace view, page through one stable search, observe new retained evidence and move between a failed check and its exact original frame without losing context.

Status: **Backend and focused browser qualification complete; full release acceptance remains open.** The checkpoint passed 325 engineering tests and 266 standalone native checks. See [backend evidence](planning/evidence/dev024-trace-investigation.json) and [approved browser review](planning/evidence/dev024-browser-review.json). Actual 200-percent zoom and complete rendered accessibility remain unexecuted.

## Stable authorized search

Keep existing run, station, action, direction, message-alias, connection-epoch, UTC capture-time and schema-verdict filters. Freeze canonical filters and page size with the current principal, workspace/environment, authority, membership revision and role. A cursor is a continuation of that exact authorized query, never permission to widen it. Recheck current access on every request.

Select committed matching frame identities in one database observation. A numerical frame high-water mark alone is insufficient: a lower allocated identity can commit after a higher identity. Subsequent pages must use the original committed identity set, excluding later commits while including every retained member of that set once. New search/live refresh obtains a new observation.

Persist only bounded frame identities and query metadata, never duplicate wire bodies or secrets. Use a one-hour continuation lifetime consistent with existing event cursors. Bound a search to the newest 4,096 matching identities and identify truncation explicitly; advise narrower filters. Bound and prune cursor metadata independently of execution/online capacity. These are technical query bounds, not changes to the approved business capacity limits.

Every page still applies current scope and seven-day evidence retention. If frozen entries disappear or expire, return an explicit gap/incomplete indication and the remaining retained members; never reconstruct missing frames or silently restart a broader query. Unknown, expired, foreign, altered-filter or changed-authority continuations fail with a safe reset instruction. Restart behavior must remain explicit and must not widen the search.

The local storage contract uses `trace_queries` for the immutable identity set and binding, and `trace_cursors` for opaque page positions. Retain at most 1,000 active query snapshots, matching the existing local continuation bound; return a safe capacity error rather than evicting another active search silently. Reuse an equivalent retained identity set where appropriate. Store a SHA-256 fingerprint of canonical filters/page size rather than raw search text, and omit query strings from local preview request logs.

| Response metadata | Meaning |
| --- | --- |
| `pageCursor`, `firstCursor`, `previousCursor`, `nextCursor` | Opaque positions within the same frozen identity set; first-page deep links can restore that exact observation |
| `querySnapshot.revision` | `local-trace-query@1` |
| `querySnapshot.createdAt`, `expiresAt` | Actual metadata observation/lifetime, separate from capture and source timestamps |
| `querySnapshot.selectedCount`, `truncated`, `pageOffset` | Bounded original membership and explicit search truncation |
| `querySnapshot.missingOnPage`, `gap` | Original page members no longer available; no reconstructed wire data |

An unavailable continuation returns `TRACE_CURSOR_UNAVAILABLE` with a same-filter reset instruction. Query-capacity failure returns a bounded retryable error. Expose `supportsTraceSnapshots` only with the implemented native handler; the console uses the existing search path when that capability is absent.

## Live, paused and unavailable are different states

Expose explicit Live/Pause controls and the observation/update time. Establish the existing opaque per-run event checkpoint before taking a fresh trace snapshot. Use bounded authorized event batches and fresh scoped searches; do not use a global sequence as a cross-run commit-order guarantee.

Paused mode freezes the displayed observation. It does not claim the charger or protocol path is paused, disconnected or unhealthy. Pagination inspects the saved search; resuming live starts from a fresh first page with the same filters. A retention/event gap or expired continuation clearly requires a fresh authorized snapshot.

Bound requests and reconnection/backoff, allow only one active refresh, and stop timers/listeners when leaving the screen. Lost access stops updates and removes protected data; an unavailable stream cannot imply healthy protocol status or continuous capture. Preserve filters and a useful retry action. Do not repeatedly announce the entire table or move keyboard focus during background updates. If replacement would disrupt an inspected/focused row, show that new evidence is available and let the user refresh explicitly.

## Exact evidence links and return context

Preserve workspace/environment, all filters, snapshot page and selected frame when opening a run. Distinguish capture wall time, original source time, connection epoch, capture-attempt order, request/response correlation and measured capture latency. A valid negative RPC result remains distinguishable from a normal acknowledgment.

Open and focus the exact retained frame disclosure after asynchronous rendering. A failed assertion links to its original same-run evidence; a related-request link never chooses another run/epoch. Return navigation restores the original trace filters and continuation. If the frame is expired, removed or absent, show an explicit unavailable-evidence state with a safe return/reset action. Do not synthesize a response, infer a missing payload from reference state or query a foreign resource as a fallback.

Only a unique same-run/epoch/direction/action/message request may receive an automatic related-request link. Mark ambiguous or legacy/unverified associations explicitly and withhold definitive latency when original ordering/provenance is unavailable. A CALLERROR association explains an error exchange; it cannot imply an acknowledged successful effect.

## Protocol-bound searches

New OCPP 1.6J searches bind the selected protocol into the query fingerprint. Every continuation still checks current access, the exact filters and the protocol of each surviving member. A removed member of a protocol-bound search produces a gap at its original position. The selected count stays fixed. An older cursor without a protocol-specific binding requires every original member to remain verifiable. Mixed or unverifiable inventories require a fresh search with the same filters.

## Loading and recovery

The observed one-off loading stall from the DEV-023 browser review remains an investigation item: reload recovered it and repeated navigation passed, but no cause was established. Add bounded, accessible loading/retry behavior where the current implementation can wait indefinitely. Preserve failed-request drafts/context and never automatically replay a mutation. If a module-loading watchdog is needed, keep existing content security protections and use a same-origin external script rather than weakening script policy.

## Verification

Exercise an actual lower-ID/later-commit interleaving, retained snapshot pagination, filter/limit/principal/authority/revision mismatch, restart, expiry and pruning gaps against disposable PostgreSQL/native API boundaries. Verify original frame and request/response provenance, no cross-scope evidence and no widening after cursor failure.

Review actual native-run live arrivals, pause/resume, duplicate/batched event delivery, gap/reset, denied/outage recovery, keyboard focus and return navigation through CUA. Check mobile and reduced-motion behavior and record actual browser zoom separately. Keep full release SCN/AC/DX and remaining complete accessibility acceptance open until executed. No new owner decision or external activation is required.

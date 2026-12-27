# Source-separated fleet inventory and query contract

**Description:** DEV-047 extends the actual scoped virtual-station inventory with bounded search/filter/sort/paging, source availability and explicit unknown observations. Physical and proxy adapters remain unavailable until their enrollment and routing tasks are qualified.

Status: Bounded implementation checkpoint qualified with 225 affected tests, focused actual browser review and normal local app refresh. Full task/release acceptance remains open. This document does not enable physical devices, proxy routing or an external target.

## Inventory and source meaning

Provide a separate environment-owned read operation for fleet inventory; retain the existing `stations.list` behavior for compatible clients. Each response includes its actual workspace/environment, evaluation time, normalized query, source summaries, current items and opaque next cursor.

Every row keeps a stable station ID and explicit source. Display its actual saved model/target/protocol and known EVSE/connector mapping; unresolved definitions remain unavailable. Site assignment and tags come from current authorized records. Connection/registration, boot/heartbeat/last observation and freshness remain separate facts. A saved configuration starts NeverConnected. Editing metadata never declares a connection.

Only Simulated records currently exist. Physical and Proxy source summaries must state NotImplemented, with unknown counts and no invented devices, successful connection observations or zero faults. Requesting All preserves the successful simulated rows and labels omitted sources; requesting an unavailable source explains that limitation instead of claiming a complete empty fleet.

A source status applies to the entire query and stays visible on every page. A future adapter's failed observation cannot erase another source's successful rows. If scope verification or the only available database source fails, return an explicit unavailable response; do not return a successful empty inventory. Original mixed-source/failure fixtures exercise the aggregation boundary without registering synthetic physical/proxy rows as real managed devices.

## Bounded query and pagination

Support explicit source, identity search, connection state, saved model/target, site assignment and one tag filter, plus created-time or identity ordering in either direction. Inputs have closed names, bounded lengths and finite enums; unsupported values fail with field feedback before reading a cursor. Use parameterized values and allowlisted sort expressions.

Read at most 200 rows per page with a stable ID tiebreaker. The opaque one-hour process-local cursor binds principal, workspace/environment, all normalized filters, order and page size. Changed filters/scope, expiry or restart invalidate it. Current authorization is checked on each request. Cap the cursor registry and discard expired entries before eviction.

Each page is a current scoped observation, not a multi-page historical snapshot. Concurrent inserts, edits or changing connection freshness can affect later pages; say so explicitly. Filter and source summaries describe the same read observation as the returned page. Do not infer a complete fleet total from the number of rows on one page.

## Console behavior and recovery

Use the shared neutral forms, buttons, tables and status badges. Preserve the direct station/detail/run/trace paths and existing creation permissions. Add labelled query controls, Apply/Reset, explicit source summaries, a count for the current page and Next/Previous navigation. Changes return to the first page. Back/forward and copied URLs restore the explicit normalized query without carrying private cursor state between principals.

Keep the last successful rows visibly marked stale during a failed refresh, alongside the error and Retry; distinguish that state from a successful zero-match result. Lock only the submitted query controls while pending, guard delayed responses by request generation and retain form values on failure. Empty, loading, denied, unavailable, partial, unknown and success states need specific text. Never use a green healthy badge for unknown faults or unavailable source data.

Provide a named keyboard-scrollable table with visible focus, accessible labels and compact mobile layouts. Source/error information must appear outside the horizontally scrolling rows so it remains discoverable. Preserve query context when entering and returning from station details. Full assistive-technology, contrast, actual zoom and motion acceptance remains separately recorded until executed.

## Acceptance and implementation order

1. Implement a pure source/query projection with strict input normalization and explicit availability/unknown semantics.
2. Add the parameterized scoped native repository, stable paging/cursor binding and read-only API/SDK discovery contract. Keep older operations compatible.
3. Connect the console query, source summaries, paging and recovery states to actual records.
4. Exercise native multi-page search/sort/filter combinations, duplicate/unknown values, tied ordering, foreign scope, revoked access, stale cursors/restart, real connection transitions and source/database failure behavior. Prove fault Unknown differs from an observed zero.
5. Verify actual browser keyboard/forms/paging/detail return/error recovery/mobile/themes and generated client/documentation provenance.

No physical/proxy adapter or supported protocol is inferred from a UI filter. DEV-054 through DEV-060 own external enrollment/routing; DEV-044 through DEV-046 own separate 2.0.1 support. Full SCN-26/AC-26 and release acceptance remain open until their complete assertions run.

## Qualified checkpoint

The [native record](planning/evidence/dev047-fleet-inventory.json), [browser observations](planning/evidence/dev047-fleet-browser.json) and [normal local refresh](planning/evidence/dev047-local-refresh.json) identify the actual artifacts. The app now serves local-v1.20 and 40 operations. `fleet.stations` is a read-only, paginated operation at `inventory/stations`; existing `stations.list` behavior stays compatible.

Actual SQL counts and pages share one materialized observation. Native tests cover literal search, all offered filters/orders, tied timestamps, changed cursor contexts, restart, unknown/missing source states, actual connection observations and database outage recovery. Real-account tests cover read-only grants, operation narrowing/revocation/foreign scope, Python/TypeScript/native CLI parity and authority lost during observed source waits.

Rendered checks cover 25/7-row paging, unapplied filters, scoped detail return, actual native source outage with retained stale rows and exact retry, Back during an older held request, delayed response isolation and a 320px dark named scroll region. A later small addition includes structured API field feedback in the error status; that added text was type/source checked, with no separate rendered invalid-query claim.

Physical/proxy adapters, fault telemetry, actual one-hour cursor aging/full registry pressure and complete SCN-26/AC-26/client/accessibility/zoom/motion/role/state/release/performance acceptance remain open. The running app retains migration 040 and protected configuration; all fault exercises used disposable workspaces.

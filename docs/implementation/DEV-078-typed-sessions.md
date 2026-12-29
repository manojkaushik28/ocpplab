# DEV-078 typed retained-session clients

Both local SDKs now provide an additive, read-only session-history workflow using the released `sessionhistory.list` and `sessionhistory.get` operations. Generic `call`, paging, report/download and other resource helpers remain unchanged. No API, catalog, generated artifact, grant, provider, credential or distribution change is required.

## Entry points

```python
query = {'transactionState': 'Start unconfirmed', 'runState': 'Failed', 'limit': 25}
for page in client.session_history.pages(query):
    for attempt in page['items']:
        detail = client.session_history.get(attempt['id'], {'from': '2026-12-28T00:00:00Z'})
        # Missing power/energy stays None; owning run state is a separate axis.
```

`client.session_history.list(query)` reads one page. `pages(query)` returns an iterator, copying the initial query when created. `get(id, range)` accepts only point-capture `from`/`to` fields. The returned dictionaries remain ordinary compatible DTOs, with additive TypedDict/Literal declarations for filters, summaries, page counts, details and measurement points. Use dictionary key `from`, not a renamed Python keyword.

```ts
for await (const page of client.sessionHistory.pages({
  transactionState: 'Start unconfirmed', runState: 'Failed', limit: 25
}, signal)) {
  for (const attempt of page.items) {
    const detail = await client.sessionHistory.get(attempt.id, {}, signal);
  }
}
```

TypeScript exposes `sessionHistory.list/pages/get` plus equivalent `sessionHistoryList/Pages/Get` methods. Query/summary/page/detail/point types preserve nulls and distinguish the eight original transaction acknowledgment states from the eight owning run states. A Failed run does not itself establish a rejected transaction or missing stop; no Active/Completed inference or source substitution is added.

## Safe page/detail behavior

The helpers validate exact state enums against the existing generated catalog and page size 1–200. They retain all original query values across cursors; capture each returned cursor before exposing the mutable DTO to the caller; reject cursor loops; and bind traversal to the original base URL/workspace/environment. Changing that client scope stops before another request rather than retargeting the cursor. The server still binds actual cursors to current authority and canonical query, including dates. Dates/ranges remain server-validated and may be canonically echoed.

Pages must match the supported session revision, exact requested scope, Simulated source and physicalSessions=false, with real item arrays, consistent loaded/matched denominators and a present bounded opaque nextCursor/null. Supplied state/identity/page-size filters must agree with the query echo and relevant item states. Detail must match the exact attempt ID and summary identity/source, contain a bounded point array and consistent returned point count, and echo both selected range boundaries using the actual API's UTC millisecond normalization (whole-second Z becomes .000Z; an omitted/empty range becomes null). Missing page-query objects and null/non-object items fail with INVALID_RESPONSE, never an uncaught property-access error. Each selected nonempty stationId/runId must match the corresponding row identity; an empty identity filter retains the API's all-values meaning. These are client binding/shape checks, not a replacement for all server evidence or full generated response-schema validation. Unsupported/malformed responses fail as INVALID_RESPONSE; unknown measurements are not filled with zero.

Current 403 revocation, 410 evidence expiry, 400 stale cursor and 503 projection/byte bounds propagate with their original structured errors. They are never converted to an empty successful page, automatically retried, or used to restart a new broader query. TypeScript forwards the existing AbortSignal; Python retains its existing synchronous request timeout. No history export is added, no report grant is borrowed, and no original frame/measurement is rewritten.

## Focused verification

```sh
python3 -I -B tests/sdk_typed_sessions_test.py
python3 -I -B tests/sdk_report_download_test.py
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc -p tests/fixtures/sdk_typed_sessions/tsconfig.json
```

Twelve Python and twelve TypeScript controls exercise actual clients with controlled transports: filtered two-page navigation, exact detail/range, current denial/expiry/bound/stale errors, wrong scope/filter/count/cursor shapes, loops, scope mutation, invalid filter bounds, preserved null energy/power, pre-abort and malformed detail. They also show caller edits to the initial query or yielded nextCursor do not alter traversal. Isolated emitted TypeScript and copied Python package imports pass; global/fixture strict TypeScript passes. The existing 21 report-download controls pass against this current shared client source.

The controlled suite uses local transport fixtures. Its bounded-child helper
records source and tool hashes and process cleanup in
`.local/qualification/dev078-typed-sessions-*`. Each stage has a 15-second
bound and requires at least 1 GiB free.

In the [native session workflow](../planning/evidence/dev049-dev078-session-links.json),
both SDKs listed the same retained attempt, walked one page, read measurements
from the original start capture and obtained the JSON report. The session
reported 123 Wh. Both clients received HTTP 401 for the detail and report
requests after revocation. Multi-page live traversal, broader role and
runtime coverage, generated response models and distribution remain open.

The follow-up correctness review made the new predicates and helper methods explicit and readable. Additional regressions cover missing/null/array page queries, null/scalar rows, station/run substitution despite a matching query echo, missing/physical summary source, changed/missing range endpoints, real API timestamp normalization and unrequested non-null ranges. The API reference for these checks is the unchanged `apps/api/session_history.ts` historyQuery/dateField and detail range projection.

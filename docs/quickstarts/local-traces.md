# Inspect one committed redacted trace search with the SDKs

Use the executable [Python](../../packages/clients/examples/traces.py) or
[TypeScript](../../packages/clients/examples/traces.ts) module beside your caller,
with its SDK available and an existing scoped local client. Importing the example
performs no requests or credential lookup. The exact **read** operation is
**`traces.list`**. Current authority in the selected workspace/environment is
required on every request; this example creates no credential or grant.

This is the current `local-trace-query@1` snapshot workflow. A read may allocate
bounded server query/cursor metadata under the existing API implementation. It
creates no run, capture or device command and duplicates no wire bodies in that
metadata. No trace/raw upload, execution, event polling or external lookup occurs.

## Start one explicit scoped search

```python
from traces import search_traces, navigate_traces

search = search_traces(lab, scope, {
    'runId': original_run_id, 'stationId': original_station_id,
    'action': 'Heartbeat', 'direction': 'in', 'schemaValid': True,
    'from': '2026-12-28T00:00:00Z', 'to': '2026-12-28T00:01:00.000Z',
    'limit': 25,
})
```

```typescript
import {searchTraces, navigateTraces} from './traces.js';

const search = await searchTraces(lab, scope, {
  runId: originalRunId, stationId: originalStationId,
  action: 'Heartbeat', direction: 'in', schemaValid: true,
  from: '2026-12-28T00:00:00Z', to: '2026-12-28T00:01:00.000Z', limit: 25
}, signal);
```

Here `lab` is your already configured local SDK client; `scope` is
`{'workspaceId': workspace_id, 'environmentId': environment_id}` in Python or
`{workspaceId, environmentId}` in TypeScript from that configuration. Use actual
retained run/station IDs and an explicitly selected capture range. The illustrated
range is a caller choice, not a default retention/window or current evidence claim.
TypeScript accepts the existing optional AbortSignal.

Supported filters are the original run/station, action, direction, persisted
message alias, connection epoch, inclusive UTC capture `from`/`to`, original
`schemaValid` verdict and a page size 1–200. Unknown fields and invalid bounded
values fail before token lookup. Message alias/epoch spellings and UTC date text
are preserved, without trimming/reformatting: even equivalent time spellings are
part of the server's query binding. Do not replace an alias with a real private
identifier or a source timestamp. The approved legacy trace source remains
separate from other protocol/device namespaces; these examples add none.

The result contains caller `selectedScope`, the captured normalized wire `query`,
the unchanged `page`, and local `returnHref`/frame `references`. The API has **no
scope or filter echo**; these labels are client context, not independently verified
source ownership, a server receipt or a new permission. Actual server query,
principal, membership/role, authority and cursor binding remain decisive.

## Read one saved position, without changing the search

```python
second = navigate_traces(lab, search, 'next')
if second is not None:
    previous = navigate_traces(lab, second, 'previous')
    first = navigate_traces(lab, second, 'first')
    refreshed_position = navigate_traces(lab, second, 'current')
```

```typescript
const second = await navigateTraces(lab, search, 'next', signal);
if (second) {
  const previous = await navigateTraces(lab, second, 'previous', signal);
  const first = await navigateTraces(lab, second, 'first', signal);
  const refreshedPosition = await navigateTraces(lab, second, 'current', signal);
}
```

Each invocation issues at most **one GET** and none when no previous/next position
exists. There is no automatic page loop, retry, reset or filter override. It
captures the original context before credential lookup and checks requested
`pageCursor`, `firstCursor`, expected offset and original snapshot dates/count/
truncation after the response. A different response snapshot is refused rather
than silently replacing the selected one. First/current read the saved position
with current authority and retention; they do not create a broader fresh search.
Keep these objects in private caller memory; the example does not persist evidence.

The original committed identity set is bounded to the newest **4,096** matches.
Keep `selectedCount`, `truncated`, `pageOffset`, `createdAt` and `expiresAt` as source
metadata. Truncation is incomplete search coverage, not complete history or a reason
to invent pages. Later commits, even lower allocated IDs, require a separately
chosen new search. The server may reuse equivalent retained query metadata; a new
search does not promise a new opaque token. Client checks are not an independent
proof of SQL commit ordering or the hidden identity membership.

## Preserve retention gaps and recover explicitly

Every saved position still applies current seven-day evidence retention. Original
slots may be absent while `selectedCount` and page positions remain unchanged:
`missingOnPage` counts them and `gap=true` labels incomplete retained data. An
all-missing page is not an empty original search. Never reconstruct its frames,
shrink the denominator, replace missing identities or infer a missing result.
Unavailable identity/namespace validation may instead reject a continuation; not
every purge is guaranteed to produce a gap page.

`TRACE_CURSOR_UNAVAILABLE` means that continuation cannot be used with the current
access/query/context/lifetime. Capacity may return `TRACE_QUERY_CAPACITY`/429.
These original SDK errors propagate, without automatic retry, eviction or a new
query. Review current access and the actual failure. Only if the caller deliberately
chooses a **new search**, call `search_traces(lab, search['selectedScope'], search['query'])`
or `searchTraces(lab, search.selectedScope, search.query, signal)` separately.
This keeps original filters/page size and omits the cursor. Do not silently combine
that new inventory with an old traversal or widen filters to make a failure pass.

## Keep time, correlation and verdict axes separate

Frame identities, capture ordinal, connection epoch, capture wall time, source
text/time, correlation state and observed latency are different facts. Sequence
and request identities stay decimal strings, including values beyond safe
JavaScript integer precision. An invalid/unverified source timestamp remains
source text, not a repaired clock or substitute capture time. Schema verdicts
refer to the **original wire**, before redaction; the helper neither validates
nor reconstructs normative payloads from displayed bodies.

Only `Unique original request` can produce a related-request reference, and it
uses the same original run and earlier request identity. Ambiguous, legacy,
unverified or absent request correlation keeps request/latency unavailable. A
unique relation can still have null latency after an unavailable/regressing
capture-time difference; do not insert zero or calculate from the source clock.
Decimal latency strings stay strings. A schema-valid CALLERROR is an error exchange,
not a successful acknowledgment or observed effect. Unsupported/redacted action
labels do not enable another action/profile/protocol.

References are the existing relative scoped run/frame routes, with the exact
current snapshot cursor and original filters in a **paused** trace return context.
They are navigation only, not an export grant or independent verification of the
server's same-run/epoch pairing. The helper follows none. Later actual run/frame
reads still need their own authority and retention checks. Keep redacted wire,
aliases, private query strings, tokens and full responses out of logs, external
services and model prompts; redacted data remains private evidence.

401/403/404, source errors and read uncertainty propagate without cached-success
fallback. Older data may be shown only as explicitly historical, and lost access
must not preserve an active protected view. TypeScript forwards AbortSignal;
Python retains its existing bounded synchronous timeout without a claim of
instantaneous cancellation. SDK limits and existing entry points are unchanged.

Run `python3 -I -B tests/trace_sdk_examples_test.py` in the dependency-linked source
checkout. The proof uses actual Python/TypeScript SDK transports with controlled
pages and the released response schema through the installed pinned checker.
It covers exact query/position navigation, retention gaps, unavailable cursor/
capacity, correlation, scope-safe links, bigint identities, source times and
refusal without reset/fallback. No server, real IAM, PostgreSQL commit/retention
race, browser, installed package, native runtime, event stream or protocol exchange
is exercised. Earlier [DEV-024 native/browser evidence](../45_trace_investigation_contract.md)
retains its separate scope and broader pending acceptance.

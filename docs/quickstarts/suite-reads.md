# Read original local suite revisions with the SDKs

Use the checked-in [Python example](../../packages/clients/examples/suites.py)
or [TypeScript example](../../packages/clients/examples/suites.ts) with an
existing scoped client and the existing `suites.list` and `suites.get` read grants.
No authoring, validation HTTP POST, revision creation, run admission, protocol
command or activation is performed.

```python
from suites import read_suite_page, next_suite_page, inspect_suite_revision

scope = {"workspaceId": workspace_id, "environmentId": environment_id}
page = read_suite_page(lab, scope, limit=50)
if page["page"]["items"]:
    original_id = page["page"]["items"][0]["revisionId"]
    original = inspect_suite_revision(lab, page, original_id)
    # Present original["suite"]["definition"] unchanged, not as an executed result.
# On an explicit user request only:
next_page = next_suite_page(lab, page)  # None at a known end; no request then.
```

```typescript
import {readSuitePage, nextSuitePage, inspectSuiteRevision} from './suites';

const scope = {workspaceId, environmentId};
const page = await readSuitePage(lab, scope, {limit: 50, signal});
if (page.page.items.length) {
  const originalId = page.page.items[0].revisionId;
  const original = await inspectSuiteRevision(lab, page, originalId, signal);
  // Render original.suite.definition without replacing parameter references.
}
const nextPage = await nextSuitePage(lab, page, signal); // Explicit request only.
```

Copy the example module beside the calling program and use the existing SDK
installation/import setup. The helpers use the actual generic SDK call boundary
because the existing convenience `suites.list()` does not expose paging options.
They make one JSON GET per selected page or detail and never loop automatically.

## Original revision and current scope

Suite list rows contain `revisionId`, `name`, `definition` and `createdAt`.
The detail GET uses that exact captured revision ID, compares all four original
fields, and retains the returned `seriesId`, numeric `revision` and nullable
`parentRevisionId`. Timestamp spelling may differ if it represents the same
instant. Another revision or changed definition is rejected rather than silently
adopted as “latest.” A series name is not an alternative detail selector.
Selection is captured before a credential callback can change the page.

`selectedScope` records caller context, not a server scope echo: these responses
contain no scope field. Configure the SDK for that same workspace/environment;
the real server remains responsible for current identity, membership, exact grants
and scoped row lookup on every call. A matching definition, stored page or cursor
is not permission and does not prove provenance independently.

The supported local definitions can be legacy or `local-suite@2`, `@3` and `@4`.
Typed parameter references and units, enumerated cases, original safe assertions,
finite workflow graphs, tags, reference fixture rules and cache-fixture steps
remain authored data. The examples do not resolve defaults, expand a Cartesian
product, execute a graph, choose a case or infer a result/gate. Their local envelope
checks are not a duplicate of all semantic suite validation. Controlled positive
fixtures also pass the released response schemas and actual pure local suite
contract; that is not live protocol or native execution qualification.

## Paging and recovery

Request limits are 1–200. Pages are ordered by original database creation time and
revision ID, ascending. Pagination is live keyset traversal: there is no frozen
snapshot, total count or completeness proof. A later-created revision may appear
on a later page. A full page can still be the last page; only `nextCursor=null`
means no continuation was returned. Empty retained inventory remains empty.

Continuation sends the exact opaque cursor and keeps the selected limit/scope.
It rejects adjacent repeated revisions, backwards visible timestamps and a reused
cursor. Database microsecond ordering can be lost when timestamps are rendered
as JavaScript milliseconds, so equal displayed times do not justify re-sorting
by revision ID or declaring a server order fault. The helper preserves server
order and does not reconstruct unavailable precision or omitted pages.

Cursors are process-local, bound to caller/scope and collection kind. They expire
after one hour and may be evicted or lost on server restart. A rejected cursor
returns the existing 400 `VALIDATION_FAILED`; wrong scope, revocation, missing
revision or storage/transport errors retain SDK error semantics. No fallback to
a broader list, newer revision or automatic retry is made. To recover, explicitly
call `read_suite_page` / `readSuitePage` again in the same reviewed scope and select
the original revision again if still available. Restarting can repeat rows; it is
not a merge or proof that all prior records remain available.

TypeScript forwards an AbortSignal. Python uses its existing bounded synchronous
transport and does not promise instantaneous cancellation. No credentials, drafts,
source definitions or cursor history are written to disk by the examples.

## Reproduce the controlled checks

Run `python3 -I -B tests/suite_sdk_examples_test.py`. It checks actual SDK GET
URLs/query/identity, explicit two-page navigation and no request at the end,
200-item bounds, original detail comparison/lineage, normalized timestamps,
unresolved typed/visual definitions, malformed responses, changed bodies,
expired cursor and current-access denials. Positive DTOs are checked against the
released list/detail schemas and existing local authoring contract. Strict types,
closed fixture imports and guide links are checked too. Scope remains Partial:
no live IAM, PostgreSQL paging/restart, installed packages, native/browser,
protocol, suite execution, activation or report qualification is claimed.

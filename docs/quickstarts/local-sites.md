# Read private virtual sites, one explicit page at a time

Use the executable [Python](../../packages/clients/examples/sites.py) and
[TypeScript](../../packages/clients/examples/sites.ts) examples with an existing
scoped local SDK client. Copy the chosen example module alongside your caller and
make the corresponding SDK available. Importing it creates no client, performs no
credential lookup and makes no request. These functions never write a favorite,
change a site/assignment, connect a station or activate an external map.

Each actual request needs current **read** authority and its exact operation:
**`sites.list`** for pages, **`sites.get`** for current detail. Use your existing
approved explicitly expiring client configuration in the selected environment.
These examples create no grants or account credentials. The `scope` argument is
`{'workspaceId': workspace_id, 'environmentId': environment_id}` in Python or
`{workspaceId, environmentId}` in TypeScript, taken from that same client setup.
It checks the response binding; it is not permission. Server authority remains
current on every request, including continuation and explicit restart.

## Read a filtered page without inventing locations or totals

```python
from sites import read_site_page, next_site_page, inspect_site

page = read_site_page(lab, scope, {
    'source': 'All', 'q': 'North', 'countryCode': 'in',
    'sort': 'name-asc', 'limit': 25,
})
```

```typescript
import {readSitePage, nextSitePage, inspectSite} from './sites.js';

const page = await readSitePage(lab, scope,
  {source: 'All', q: 'North', countryCode: 'in', sort: 'name-asc', limit: 25},
  null, signal);
```

`lab` is your explicit existing client; `signal` is the existing optional
TypeScript AbortSignal. Each call issues one scoped GET without a body or
idempotency key. The query supports source Simulated/Managed/All, name search `q`,
supplied `countryCode` or `unknown`, supplied `operatorLabel`, optional boolean
`hasCoordinates`, `favoritesOnly`, observed `connection`, `includeArchived`,
created/name ordering in either direction and a page size from 1 through 200.
Search/operator text is bounded to 120 UTF-16 code units and excludes controls.
Country input is normalized to uppercase or literal `unknown`. Unsupported fields,
invalid limits and unknown connection labels fail before credential lookup.

Coordinates are supplied metadata. A valid `(0, 0)` is preserved as a location;
`(null, null)` stays missing, without geocoding or a fabricated origin. Partial,
non-finite, nonnumeric or out-of-range pairs reject. Country/operator labels are
not verified addresses, jurisdictions or business parties. No map tiles, address
service, geocoder, provider or remote lookup is invoked.

For `source=All`, the Simulated source can have a known matched count while Managed
is NotImplemented with `matchedCount=null`. The page's overall completeness is
Partial and overall matchedCount remains null. An empty unavailable source is not
a known zero inventory. A Simulated-only complete source with zero matches can
truthfully report zero. Keep sources, counts and `evaluatedAt` with each page.
Station/archive/connection counts cover the existing OCPP 1.6J bindings, not every
protocol, physical charger, online/Ready proof or measured power.

## Continue once, or restart deliberately after a rejected cursor

```python
# Makes at most one continuation request, and none if this page has no cursor.
second = next_site_page(lab, page)
```

```typescript
const second = await nextSitePage(lab, page, signal);
```

The helper captures the previous page's scope, full normalized query and opaque
cursor before credential lookup. It does not accept a replacement filter for that
cursor. The server binds cursors to principal, scope, authority and exact query;
changing one, cursor expiry/capacity eviction or process restart can reject it.
These client checks do not reproduce or bypass server cursor authority.

Each page is a fresh observation. Keep its own evaluation time/source denominator;
do not add page totals or call a multi-page traversal one immutable inventory.
Missing coordinates do not remove a site from list/detail navigation. `nextCursor`
null means no continuation for that observation, not known completeness of an
unimplemented source. These helpers do not run an unbounded pagination loop.

A rejected continuation propagates its original SDK error and makes no automatic
restart or retry. A cursor-specific HTTP 400 `VALIDATION_FAILED` includes a cursor
field error. Review the actual failure and current access first; an unrelated
validation, dependency or access error is not a cursor-reset instruction. If the
caller deliberately chooses a **new traversal**, discard earlier traversal/page
navigation and make a separate first-page call with the same query:

```python
fresh = read_site_page(lab, page['scope'], page['query'])
```

```typescript
const fresh = await readSitePage(lab, page.scope, page.query, null, signal);
```

This omits the old cursor while retaining all original filters, sort, source and
page size. It remains a current authorized read, not a fallback success or revival
of a revoked grant. Keep earlier rows clearly labelled stale/historical until a
new read actually succeeds.

## Inspect an exact site, with an optional selected-revision guard

```python
current = inspect_site(lab, scope, original_site_id,
                       expected_revision=selected_revision)
```

```typescript
const current = await inspectSite(lab, scope, originalSiteId, selectedRevision, signal);
```

The original site ID and response scope must match. The API returns current detail,
including archived sites; it has **no historical revision selector**. The optional
guard requires that current revision to equal the caller's selected revision.
A different revision throws client-side `SITE_REVISION_CHANGED` (status 0), without
another read, mutation or substitution. It does not mean the server returned HTTP
409. After reviewing the changed selection, a separate explicit call **without**
that guard can inspect current state. Never label that response as the old revision.
The guard binds site revision only; preferences, counts and connection observations
remain current data and can change independently.

Personal favorites belong to a human account. Machine responses retain
`personalPreferences=UnavailableForMachine`, `favorite=null` and
`favoriteRevision=null`; they must not be shown as known false/zero. Requesting
`favoritesOnly=true` with a machine credential produces the original
`HUMAN_PREFERENCE_REQUIRED` denial. No caller-supplied human flag is accepted.
A returned Available preference projection is data, not a new credential or proof
of human authentication. Favorite mutation and its authority are outside this guide.

HTTP 401/403, inaccessible site 404, storage errors and transport uncertainty
propagate unchanged, without cached-success fallback or another request.
TypeScript forwards the existing AbortSignal, including pre-aborted calls. Python
retains its bounded synchronous request timeout, without claiming instantaneous
cancellation. The SDK implementation and its request/response budgets are unchanged.

Run `python3 -I -B tests/site_sdk_examples_test.py` from the dependency-linked source
checkout. It uses actual SDK transports with controlled responses plus the existing
pure virtual-site input contract. It covers partial sources, supplied/missing
coordinates, query/scope/cursor continuity, explicit rejected-cursor restart,
human/machine preference shapes, current revision selection and failures without
fallback. No server, current IAM, PostgreSQL, browser map, real human favorites,
installed package or native runtime is executed. Existing [DEV-048 evidence](../68_site_lifecycle_and_coordinate_map_contract.md)
and cursor/browser proofs retain their separate scope and broader pending gates.

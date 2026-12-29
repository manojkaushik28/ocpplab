# Read a synthetic StationTest authorization catalog

Use the executable [Python](../../packages/clients/examples/authorization_catalog.py)
or [TypeScript](../../packages/clients/examples/authorization_catalog.ts) examples
with an existing, explicitly scoped local SDK client. Copy the example module
alongside your caller, with the corresponding SDK available. Importing the module
performs no credential lookup or requests. This read-only workflow does not run
the existing, separate dispatching `authorization-quickstart.ts` example.

The exact read operations are **`authorizationcatalog.list`** and
**`authorizationcatalog.get`**. Each requires the existing **read** capability and
current authority for the selected workspace/environment. Configure only the
operations you need in an existing approved client setup; this example neither
creates a grant nor supplies account credentials. A previously read catalog,
synthetic alias or fingerprint never grants API or execution permission.

## List a bounded local window, then choose an original revision

```python
from authorization_catalog import list_station_catalogs, inspect_station_catalog

window = list_station_catalogs(lab, query='')
# Choose a real revisionId deliberately from this window or an existing selection.
original = inspect_station_catalog(lab, original_revision_id)
```

```typescript
import {listStationCatalogs, inspectStationCatalog} from './authorization_catalog.js';

const window = await listStationCatalogs(lab, '', signal);
const original = await inspectStationCatalog(lab, originalRevisionId, signal);
```

Here `lab` is your already configured scoped client, the original revision ID is
a saved `familyUUID@revision`, and TypeScript's optional `signal` is your existing
AbortSignal. A title query is trimmed and bounded to 100 UTF-16 code units. Both
functions issue **one GET** each, without bodies or idempotency keys.

The list explicitly selects `store=StationTest`. Preserve `matchedCount`,
`returnedCount`, `limit=200` and `truncated`. Available with zero matches is a
known empty result; a truncated newest-200 window is not a complete inventory.
There is no cursor, offset or continuation to invent or fetch automatically.
Pick the exact revision you intend to inspect, rather than silently substituting
another family or a newer revision after a missing/stale read.

ProxyTest and RoamingTest adapters remain unavailable. The underlying API can
report `NotImplemented` and `matchedCount=null` for those stores; that is not a
zero count. These deliberately StationTest-only functions reject an unexpected
store or unavailable response rather than trying another adapter. No provider,
physical list, OCPI or external lookup occurs.

## Interpret definitions without fabricating runtime state

The saved format is `local-authorization-catalog@1`, protocol `OCPP 1.6J`.
It contains 1–64 unique, sorted canonical project aliases: `LAB_` followed by
1–16 ASCII uppercase letters, digits or underscores. Never use real card IDs,
credentials, payment tokens or generated wire identifiers as these labels.
Returned definitions retain their explicit `cacheEnabled` and `single-active`
policy, entry statuses Accepted/Blocked/Invalid, and optional exact UTC expiry.

An Accepted definition whose `expiresAt` is in the past is still an immutable
Accepted **definition**. Expired is determined separately by the admitted logical
fixture clock, not by a reader's wall clock. ConcurrentTx needs actual owned
transaction state. Likewise, `cacheEnabled=true` does not establish that any
cache is populated or cleared. Reading a revision installs no physical local
list and does not authorize a run, choose an alias for admission or send a cache
command. These examples do none of those actions.

The detail read binds the returned family, revision, parent and original selected
ID. It checks the bounded definition/entry fields, canonical safe aliases and
fingerprint shape; unexpected entry fields are refused. The response has **no
workspace/environment fields**. Scope is selected by the actual SDK request URL
and enforced by current server authority, not invented from an echoed field.
A 64-character fingerprint is retained metadata, not a client-recomputed source
attestation or a current authorization receipt. These selected checks are not
independent protocol compliance, source provenance or runtime-effect proof.

## Fail and recover explicitly

A 401/403, inaccessible or missing revision, dependency failure or transport error
propagates through the existing SDK unchanged. Stop on lost access and review the
current scope; do not use a prior successful response as an authorization cache.
There is no retry, stale-data fallback, fresh-family selection or mutation. An
explicit later read remains subject to the current server checks. Caller-held
older metadata remains available for clearly labelled historical display, never
as a newly successful read. Tokens and full response bodies stay out of logs and
model prompts.

TypeScript forwards the existing AbortSignal, including pre-aborted requests.
Python retains the SDK's bounded synchronous request timeout; instantaneous
cancellation is not claimed. Existing SDK entry points are unchanged.

Run `python3 -I -B tests/authorization_catalog_examples_test.py` from the
source checkout with its dependencies linked. The focused fixture uses actual
Python/TypeScript SDK transports under controlled responses and the existing pure
definition normalizer. It checks empty/truncated windows, exact old revisions,
64/65 bounds, safe aliases, preserved expiry/policy metadata, malformed responses,
revocation-shaped errors and no fallback. No current IAM, PostgreSQL, server,
installed-package, browser or native-runtime workflow is exercised. The
[DEV-052 contract](../72_synthetic_authorization_catalog_contract.md) and its earlier
native/account evidence keep their separate scope and pending broader acceptance.

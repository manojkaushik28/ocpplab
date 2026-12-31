# Read original sealed session test-cost estimates

Use [session_costs.py](../../packages/clients/examples/session_costs.py) or
[session_costs.ts](../../packages/clients/examples/session_costs.ts) with an
existing scoped client and the existing `sessioncost.list` and `sessioncost.get`
read grants. Copy the matching existing [Python decimal display helper](../../packages/clients/examples/test_tariffs.py)
or [TypeScript decimal display helper](../../packages/clients/examples/test_tariffs.ts)
next to the new module: only its pure definitive-total formatter is reused.
No preview/create/export, tariff/provider request, admission or dispatch is made.

```python
from session_costs import read_session_costs, inspect_session_cost

scope = {"workspaceId": workspace_id, "environmentId": environment_id}
# The original attempt is run-UUID.original-StartTransaction-sequence, not station ID.
read = read_session_costs(lab, scope, original_session_id)
# On an explicit selection, use a returned immutable estimate ID:
if read["observation"]["items"]:
    estimate_id = read["observation"]["items"][0]["id"]
    retained = inspect_session_cost(lab, read, estimate_id)
    test_total = retained["testTotal"]  # Exact decimal string; not a bill.
```

```typescript
import {readSessionCosts, inspectSessionCost} from './session_costs';

const scope = {workspaceId, environmentId};
const read = await readSessionCosts(lab, scope, originalSessionId, signal);
if (read.observation.items.length) {
  const estimateId = read.observation.items[0].id;
  const retained = await inspectSessionCost(lab, read, estimateId, signal);
  const testTotal = retained.testTotal; // Exact string; never Number/parseFloat.
}
```

Each function makes one explicit JSON GET. An estimate is selected from the
captured original session's metadata; no hidden newer estimate/association is
substituted. There are no range/query fields: pricing is for that complete
original session attempt, independent of a measurement chart's selected range.
The original sequence remains an int64 decimal string, including values beyond
JavaScript's safe integer range. No endpoint, provider or other protocol is used.

## Metadata is not an available price

The list returns a newest-first metadata window of at most 200 estimates for one
exact session. It supplies matched/returned counts, `limit=200`, truncation and
`payloadState=Available|Unavailable`, with no cursor or older-page request.
Empty means no returned estimate, not free/zero cost. At a truncated boundary,
retain the count/flag; do not invent continuation or silently choose a different
session. Visible timestamp ties do not justify re-sorting by ID: database
microseconds may be lost in response normalization.

Available means the retained payload row was present at the list observation;
its integrity and expiry still need the actual detail read. Unavailable metadata
can remain after payload loss/purge, without currency or amount. An explicit
detail read can return `503 COST_EVIDENCE_UNAVAILABLE`; preserve that error as no
available definitive amount, never `0.00`, a partial sum, a regenerated preview
or a new estimate. A genuine captured Known zero instead remains the exact
`0.00` string from its available sealed observation.

The current API seals only Known observations. A saved 200 response with Unknown
state/null breakdown is inconsistent and the example refuses to display a total.
This does not mean all unused quantities must be Known: a Flat-only configured
tariff can have a Known session component/total while unconfigured energy and
elapsed-time quantities remain Unknown/null. Those source facts are kept intact.
No missing meter/time quantity is inserted as zero.

## Exact original binding and decimal receipts

Detail must match the selected estimate ID, original session, association revision,
evidence-fingerprint label, creator and creation instant. Timestamp normalization
may change spelling without changing that instant. The retained observation must
bind the same session/run/start sequence, scope, WorkspaceTest tariff/association,
station and original association-to-tariff revision. Captured selection is copied
before credential callbacks can change it.

Both configured and unconfigured components are preserved. Configured rates,
quantities, minor-unit amounts and formatted totals stay decimal strings;
NotConfigured rows keep nulls. The examples check representation, matching
component receipts and exact integer minor-unit addition. They do not multiply
rates, redo tax/rounding policy, select eligible tariffs, replay captures or
independently reverify the full retained-inventory seal. Existing per-line HalfUp
diagnostics and totals are returned unchanged, including ties and large amounts.
Matching fingerprint metadata is a binding check, not a new source attestation.

Stored tariff/association snapshots are historical: a later revision/retirement
must not trigger a client-side reprice. The examples do not load today's tariff,
change availability or infer current eligibility from captured Active/currentHead
fields. Cost calculation is separate from the original run gate; a retrospective
Known cost can accompany a nonpassing run. No result, physical measurement,
settlement, agreed-at-start price, tax advice, live tariff or external billing
qualification is claimed.

## Scope, errors and reproducible checks

`selectedScope` is captured caller context for the metadata list, which has no
scope echo. Configure the client for that same workspace/environment. Detail's
basis and both WorkspaceTest parties must match it. The server remains responsible
for current caller/grants, immutable source, whole-session retention and final
read guards. A stored estimate, matching hash, Available flag or older successful
read never grants current access or an export entitlement.

Current 401/403, missing/foreign source 404, evidence expiry 410 and unavailable
sealed payload/storage 503 propagate under existing SDK semantics. There is no
automatic retry, fallback to a list amount, earlier success, new preview, export
or write. Restore legitimate access and explicitly read again; do not reuse stale
data as proof after a denial. TypeScript forwards AbortSignal; Python retains
bounded synchronous transport without instantaneous-cancellation claims.
Examples persist no credentials, estimates or reports.

Run `python3 -I -B tests/session_cost_sdk_examples_test.py`. Controlled actual SDK
cases check exact GETs, selected metadata and scope/attempt identity, 200-row
windows, unavailable vs Known zero, actual pure tariff-math tie/large receipts,
Flat-only unused Unknown quantities, malformed/foreign data and failure semantics.
Positive complete DTOs pass the released list/detail schemas. Strict typing,
closed imports and guide links are checked. Scope stays Partial: no current IAM,
SQL seals/retention/immutability, actual captured-source eligibility, installed
packages, browser/native/protocol, provider, billing or physical evidence is proved.

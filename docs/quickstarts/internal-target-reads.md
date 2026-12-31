# Inspect independent internal target revisions

Use the checked-in [Python example](../../packages/clients/examples/internal_targets.py)
or [TypeScript example](../../packages/clients/examples/internal_targets.ts) with
an existing scoped client. This workflow uses only the existing `targets.list`,
`targets.get` and, independently, approved `targets201.list` read operations. Grant
only the exact operations your chosen reads need; access to one namespace does
not grant the other. No additional grant or capability call is made by the examples.

```python
from internal_targets import (
    read_internal_targets, inspect_internal_target,
    read_internal_targets201, select_internal_target201,
)

scope = {"workspaceId": workspace_id, "environmentId": environment_id}
legacy = read_internal_targets(lab, scope)
if any(t["revisionId"] == "internal-reference@1" for t in legacy["observation"]["items"]):
    exact = inspect_internal_target(lab, legacy, "internal-reference@1")
# Separate explicit read, only with currently approved 201 access:
selected201 = read_internal_targets201(lab, scope)
if any(t["revisionId"] == "ocpp201-internal@1" for t in selected201["observation"]["items"]):
    original201 = select_internal_target201(selected201, "ocpp201-internal@1")
```

```typescript
import {
  readInternalTargets, inspectInternalTarget,
  readInternalTargets201, selectInternalTarget201,
} from './internal_targets';

const scope = {workspaceId, environmentId};
const legacy = await readInternalTargets(lab, scope, signal);
if (legacy.observation.items.some((t: {revisionId: string}) => t.revisionId === 'internal-reference@1')) {
  const exact = await inspectInternalTarget(lab, legacy, 'internal-reference@1', signal);
}
const selected201 = await readInternalTargets201(lab, scope, signal);
if (selected201.observation.items.some((t: {revisionId: string}) => t.revisionId === 'ocpp201-internal@1')) {
  const original201 = await selectInternalTarget201(selected201, 'ocpp201-internal@1');
}
```

Copy the example module beside the calling program and use the existing SDK
installation/import setup. Each read is an explicit JSON GET. The 201 selection
helper is purely local and makes **no** request: there is no published
`targets201.get` operation. Missing revisions cause an explicit local selection
failure, not a “latest” lookup, broader search or invented operation. No station,
suite, run, command, admission, dispatch, connection, endpoint probe or report
request is created. Reading a target does not start its owned loopback transport.

## Exact declaration, independent protocol policy

Legacy definitions are exactly `{runtime: 'owned-loopback', protocol: 'ocpp1.6',
implementation: 'local-reference@1', policy: 'internal-r0@1'}`. The 201 namespace
uses its distinct `ocpp2.0.1`, `local-reference201@1`, `internal-201@1`, selected
baseline and internal profile. Top-level 201 protocol/baseline/profile must also
match. No endpoint/URL, external runtime, replacement implementation, mixed
protocol row or extra definition property is accepted.

The legacy detail GET binds a revision selected from the original captured list.
The returned original name, ID, kind, definition and fingerprint must remain the
same. Capture happens before a credential callback can replace the selected
observation. Another revision or renamed declaration is rejected, even if its
own digest is internally valid. The two typed selection/read wrappers cannot be
substituted for each other. A similar revision spelling is not protocol identity.

Both fingerprint recipes are the existing source recipes. They bind workspace,
environment, original revision ID, original name, internal kind and closed policy
fields. Legacy hashes the ordered primitive array; 201 hashes the canonical array
with its sorted definition object. The examples recompute SHA-256 over compact
UTF-8 JSON, preserving non-ASCII names and ignoring definition property ordering.
Python uses hashlib; TypeScript requires Web Crypto SHA-256 and fails with
`CLIENT_CONFIG` if unavailable, with no weaker fallback.

A matching digest proves consistency of these supplied fields and selected scope,
not independent authenticity, current permission, physical capability, liveness,
readiness or certification. The baseline/profile labels are metadata for the
selected local subset; these examples contain no normative schema bodies and do
not qualify a protocol exchange. Server-owned current authority and source guards
remain decisive on every real request. `selectedScope` is captured caller context;
these response DTOs do not echo scope, so configure the SDK for that same scope.

## Inventory and failure boundaries

Legacy discovery is unpaginated and returns `nextCursor=null`. Its SQL has no
200-row limit: the examples neither silently truncate at 200 nor invent a cursor,
total or completeness claim. The existing bounded SDK JSON response bytes remain
unchanged. The source list omits saved definitions that fail its internal policy;
a successful list is the returned approved inventory, not all saved target rows.
An empty inventory is not proof that a target is configured or that a service is
ready. No ordering is reconstructed independently from database collation.

The 201 list returns at most 200 records, exact returned/matched counts and a
`truncated` flag, without a cursor. Counts are scoped protocol-row observations;
a truncated window does not prove the validity of uninspected rows beyond it.
Preserve truncation and select only an original returned revision. No hidden
legacy fallback or extra page is requested. Separate explicit reads need not be
one coherent cross-protocol snapshot.

Current-access denial, `TARGET_NOT_APPROVED`, missing revision/scope and storage
or transport failures propagate under existing SDK semantics. No automatic retry,
other credential, protocol fallback or admission is attempted. Restore legitimate
access and explicitly review/read again. TypeScript forwards AbortSignal to the
actual SDK; Python retains its bounded synchronous transport without instantaneous
cancellation claims. No response, credential or target connection is persisted.

## Controlled proof and remaining scope

Run `python3 -I -B tests/target_sdk_examples_test.py`. Twelve controls per SDK
cover exact GETs, original scope/revision fingerprints, Unicode/property order,
protocol separation, empty inventories, legacy >200 versus the 201 cap, current
denials, captured selection and no follow-up. Positive DTOs pass the released
schemas. The actual pure legacy target projection and public 201 definition/
profile constants are used by the fixture; no SQL loader, private 201 resource
reader, authority or actor is executed. Strict typing, closed imports and guide
links are checked. Qualification stays Partial: no live IAM, SQL immutability/
namespace filtering, installed package, native/browser/protocol execution,
physical device, current readiness, network target or activation proof is claimed.

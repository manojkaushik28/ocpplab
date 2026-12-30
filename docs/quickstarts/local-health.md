# Read independent internal health observations with the SDKs

Use the executable [Python](../../packages/clients/examples/health.py) and
[TypeScript](../../packages/clients/examples/health.ts) examples with an existing
scoped local SDK client. Copy the chosen module beside your caller and make its
SDK available. Importing the example performs no credential lookup, probe or
request. The exact operation is **`health.get`**, requiring current **read**
authority in the selected workspace/environment. No grants or account credentials
are created by this workflow.

```python
from health import read_health

sample = read_health(lab, scope)
health = sample['observation']
protocol_status = health['protocol']['status']
original_status = health['protocol']['observedStatus']
```

```typescript
import {readHealth} from './health.js';

const sample = await readHealth(lab, scope, signal);
const health = sample.observation;
const protocolStatus = health.protocol.status;
const originalStatus = health.protocol.observedStatus;
```

`lab` is an already configured local client. `scope` is
`{'workspaceId': workspace_id, 'environmentId': environment_id}` in Python or
`{workspaceId, environmentId}` in TypeScript, from the same configuration.
TypeScript accepts the existing optional AbortSignal. Each helper makes **one
scoped GET**, without a body, idempotency key, filter, polling or follow-up request.
The existing SDK transport/byte/time limits and authorization checks are unchanged.

## Keep caller context and source evidence distinct

The helper returns `selectedScope`, the unchanged `observation`, and `references`.
Health has **no server scope echo**: selectedScope labels the captured caller
configuration, not independently verified provenance or a permission receipt.
The actual SDK URL and server's current authority/scope checks remain decisive.
The alert dedup key must match that selected workspace/environment and original
run. Malformed identifiers, cross-scope alert keys and inconsistent observations
reject with client `INVALID_RESPONSE` before references are returned.

References are relative console paths constructed from bounded IDs in that caller
context: station detail, original run, local alert's run and, only when qualified
retained frame metadata exists, the existing `?health=1#frame-{sequence}` run view.
The original frame sequence remains decimal text, including values beyond safe
JavaScript integer precision. References are **navigation data**, not proof of ID
ownership independent of the server, an export grant or a readiness capability.
The examples never follow a link, download a frame, open a connection or dispatch
an action. A later deliberate navigation still needs its own current authority.

## Do not combine independent signals into an invented all-healthy gate

The current format is `local-health-observation@1`. Preserve each source's
`status`, original `observedStatus`, `observedAt`, meaning and freshness fields.
A completed authorized API/database request proves that observation only, not
continuous availability. Missing worker observation stays Unknown/null; deliberately
disabled execution stays Unavailable, not an inferred crash. A stale worker's
last observed Healthy value does not rewrite protocol or database health.

Reference-protocol status describes the latest retained original OCPP 1.6J
response, not a currently registered charger. Degraded may be a schema-valid
CALLERROR or an observed rejection; `schemaValid=true` alone is not a pass.
Pending registration can remain Unknown despite a qualified response reference.
Stale retains its historical original Healthy/Degraded/Unknown status, envelope
facts and source time. These examples do not recalculate freshness from the
client's clock or replace the existing negotiated interval/window. A fixed or
slower recorded interval is metadata, not activation of an external target or a
new runtime/budget policy.

No retained response, expired evidence or unverified original provenance keeps
qualified response/frame fields null. Existing run/time metadata may remain, but
no qualified frame reference or unqualified green protocol result is invented.
Missing observations are not silently converted to zero, false, a synthetic time
or successful telemetry. The helper checks selected consistency relationships;
it is not an independent validator of the private capture or its original pairing.

Station **recordedConnectionState** and a historical Accepted boot remain separate
from **currentConnectionState**, original owner/epoch and current readiness status.
A lost owner cannot remain current Ready/Healthy. Even a valid returned Healthy
station label is a point-in-time server observation, not a continuing traffic lease
or permission to command a device. Do not derive uptime or power delivery from
boot time, a previous Ready state, reference health or a retained run ID.

## Preserve bounded inventories and operational accounting

At most fifty active OCPP 1.6J station summaries and twenty local original problem
runs are returned. Preserve `stationsTruncated` and `alertsTruncated`; they are not
exact fleet/problem totals or cursors. An empty problem subset is not proof of no
outages. The helpers never request guessed later pages or scan other protocols.
Workload counts cover every protocol version in the selected environment; station
and reference observations retain their narrower source meaning.

Capacity reservations/peaks are **workspace-wide**; operational durations and
uncertain-record counts are **environment-scoped**. Preserve them separately,
including uncertainty, rather than equating them with returned stations or current
running counts. Executing/online reservation seconds are not continuous physical
uptime, delivered energy or billing. Existing capacity limits are read as metadata;
the example neither changes them nor treats available capacity as admission authority.

Local problems preserve original code/termination cause separately from cleanup
and recovery reasons and their source times. Repeated explicit reads retain the
same original dedup identity; they send no notification. Delivery stays
**NotConfigured**, attempts zero, and no next delivery attempt is fabricated.
Authentication email configuration is not operational notification permission.
External CSMS and OCPI remain Not enabled; no provider, recipient, webhook, email,
push, external status check or secret destination is configured or contacted.

## Handle unavailable metrics without inventing a charger failure

401/403, inaccessible scope 404, storage/source failure and transport uncertainty
propagate unchanged. A failed health read does not create a degraded charger or
new protocol result, retry automatically, or return prior data as fresh success.
A caller may keep the old sample only as explicitly historical; remove protected
observations when access is lost. After reviewing access/source recovery, a new
explicit `read_health`/`readHealth` is a separate current authorized request.

Keep tokens, full health/alert response bodies and internal references out of logs
and model prompts. Render selected private data as safe text. TypeScript forwards
AbortSignal and a pre-aborted call makes no token/fetch request. Python retains its
bounded synchronous timeout without a claim of instantaneous cancellation.

Run `python3 -I -B tests/health_sdk_examples_test.py` in the dependency-linked
checkout. The controlled proof uses the actual SDKs and released health response
schema with the installed pinned local schema checker. Cases cover absent/stale/
degraded status, retained versus withheld frame references, historical/current
station readiness, fifty/twenty bounds, capacity meanings, zero delivery, scope
keys, errors without fallback and delayed caller changes. No current IAM, SQL lease/
retention/freshness race, actual metrics fault, live socket, native runtime,
browser, installed package or notification/provider is executed. Existing
[DEV-025 native/browser evidence](../46_internal_health_contract.md) retains its
separate scope and broader pending release/external-delivery acceptance.

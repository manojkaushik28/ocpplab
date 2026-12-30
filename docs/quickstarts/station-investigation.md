# Inspect one retained virtual station with the SDKs

Use the executable [Python](../../packages/clients/examples/station_investigation.py)
and [TypeScript](../../packages/clients/examples/station_investigation.ts) functions
with an existing scoped local SDK client. Copy the chosen example module beside
your caller and make its SDK available. Importing it performs no credential lookup,
requests or activation. These examples issue no device commands, run admission,
trace download, export or extra protocol operation.

The exact operation is **`stationinvestigation.get`**, requiring current **read**
authority in the selected workspace/environment. Use your existing approved,
explicitly expiring client configuration; this example creates no grant or account
credential. Pass `scope` from that same configuration:
`{'workspaceId': workspace_id, 'environmentId': environment_id}` in Python or
`{workspaceId, environmentId}` in TypeScript. Scope metadata binds a response,
never a cached permission. Current server authority is still decisive on each read.

```python
from station_investigation import inspect_station

observation = inspect_station(lab, scope, original_station_id)
current_state = observation['network']['state']
recorded_state = observation['network']['recordedState']
```

```typescript
import {inspectStation} from './station_investigation.js';

const observation = await inspectStation(lab, scope, originalStationId, signal);
const currentState = observation.network.state;
const recordedState = observation.network.recordedState;
```

`lab` is your existing client, the station ID is the actual original selected
station, and `signal` is the existing optional TypeScript AbortSignal. Each helper
makes **one GET** to `stations/{id}/investigation`, without query fields, a body or
idempotency key. It binds the returned station and exact scope and checks the
versioned source-separated shape. It follows none of the returned links.

## Keep configuration, current readiness and historical capture separate

The revision is `local-station-investigation@1`, source **Simulated**. Saved
configuration identifies the immutable model revision and its Stored or labelled
legacy normalization. Protocol, declared firmware and the single virtual
EVSE/connector power/type are configuration, not measured physical power, observed
connector availability or a device firmware inventory. An unavailable/incompatible
model keeps its original revision ID with null configuration fields; no generic
model or another protocol is substituted. An absent declared firmware stays null.

`network.state` is the server's evaluated current connection observation;
`recordedState`, Accepted boot and recorded heartbeat are historical facts. An old
Ready/Accepted observation does not override current Disconnected/NeverConnected
or prove a current socket. Preserve `evaluatedAt` and each source timestamp, without
recalculating readiness from your client clock, a saved boot or the presence of an
epoch/run ID. Even a returned Ready label is an observation, **not authorization**
to act or a continuing lease receipt.

Missing boot, heartbeat, interval or observation fields stay null rather than zero
or a synthetic timestamp. `uptimeSeconds` remains null; never derive physical
uptime from first boot, model creation or elapsed wall time. The five unavailable
sections keep connector telemetry, diagnostics, device firmware/certificates,
device configuration properties and continuous energy-flow observation explicitly
unavailable. Original per-session measurement views are separate scoped resources.
No network address, transport key or arbitrary diagnostic payload is supplied by
this workflow.

## Respect the newest-ten bound and evidence expiry

History has an exact `matchedCount` of retained station run **metadata**, including
records whose evidence expired, and at most the **newest ten** items. Preserve
`returnedCount`, `limit=10` and `truncated`. This is not a cursor page or a complete
list when truncated. The helpers never fetch guessed older pages or infer a new
session/transaction total. Newest-first ordering preserves the source timestamp's
microseconds and original ID tie-breaker, comparing explicit timestamp offsets as
the same instant without rewriting returned text; it does not claim a cross-request snapshot.

Execution state, cleanup, capture integrity, current gate, original `recordedGate`
and evidence availability remain separate. A retained run can say execution
Passed and original gate Passed while current gate is Blocked and evidence is
Expired. The row and its run-metadata link remain; its log link must be null.
Expired evidence is not silently dropped from the count, relabelled Available or
turned into a downloadable log. Pending/Available navigation also grants no
content/export access. Later retention/current authority checks still apply if a
caller separately chooses another supported view.

## Treat links as scoped navigation, not permission or actions

Run, trace and station-filtered session links must be the exact relative console
routes for the same workspace/environment, original station and indicated run ID.
Foreign scope, a mismatched run/station query, an external origin or an unrelated
path is rejected with client `INVALID_RESPONSE`; no redirect or follow-up request
is attempted. These are consistency checks, not independent verification of a
run's ownership or evidence source beyond the actual server's scoped projection.
Keep all returned data out of logs or model prompts and render it only as safe text.

The command panel remains `NotImplemented` with `actionIds=[]`. An eligible
internal-run navigation link may be present for existing operational authority,
but it is not a write grant, a command or a pre-approved execution receipt. Archived
or unavailable-model observations have no eligible admission link. This helper
never opens/adopts an actor, queues a run, issues a command or infers an effect.
Other device/source/profile/protocol work remains outside this read-only workflow.

## Fail without stale success or a hidden retry

401/403, inaccessible or absent station 404, source/dependency errors and transport
uncertainty propagate through the existing SDK unchanged. There is no automatic
retry, broader scope, generic station fallback or previous-result substitution.
A caller may retain an older observation only with an explicit stale/historical
label. After reviewing current access/source recovery, a new explicit call uses
the same original station and scope. A failed fresh read never becomes successful
because older metadata exists.

TypeScript forwards the SDK's AbortSignal and pre-aborted calls perform no token
or fetch request. Python keeps its existing bounded synchronous timeout, without
claiming instantaneous cancellation. Request/response limits and SDK entry points
are unchanged; these helpers are selected bounded checks, not a general validator
or independent physical/protocol qualification engine.

Run `python3 -I -B tests/station_investigation_examples_test.py` from the
dependency-linked source checkout. The focused proof uses actual Python/TypeScript
SDK transports under controlled responses. Positive response fixtures are checked
against the actual released operation schema with the installed pinned local
JSON-schema library, and reuse original model/state contract constants. Tests cover
scope/links, missing telemetry, current versus recorded state, newest-ten metadata,
expired evidence, malformed responses and refusal without fallback. No server,
current IAM/database lease/retention race, live socket, browser, installed package,
native runtime, command or physical measurement is exercised. The [DEV-051 contract](../71_station_investigation_contract.md)
and earlier native/browser evidence keep their independent scope and broader
pending acceptance gates.

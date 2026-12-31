# Read scoped schedules and original tick/run history

Use the checked-in [Python example](../../packages/clients/examples/schedules.py)
or [TypeScript example](../../packages/clients/examples/schedules.ts) with an
existing scoped SDK client and the exact existing `schedules.list` read grant.
Each call makes one JSON GET, without query filters or automatic refresh.

```python
from schedules import read_schedules

scope = {"workspaceId": workspace_id, "environmentId": environment_id}
read = read_schedules(lab, scope)
schedules = read["observation"]["items"]
ticks = read["observation"]["ticks"]
# Present these recorded facts; do not infer an executed/passing run.
for ref in read["tickReferences"]:
    if ref["runHref"] is not None:
        print(ref["runHref"])  # Exact local metadata reference, not fetched here.
```

```typescript
import {readSchedules} from './schedules';

const scope = {workspaceId, environmentId};
const read = await readSchedules(lab, scope, signal);
const schedules = read.observation.items;
const ticks = read.observation.ticks;
const links = read.tickReferences.filter(ref => ref.runHref !== null);
// Rendering a reference does not authorize a follow-up or an action.
```

Copy the example module next to the calling program and use the SDK's existing
installation/import setup. No schedule create/update, service-grant issuance,
run dispatch/cancellation, polling, report download or activation is performed.
No owner, credential generation, seed or run outcome is fabricated from fields
that the read endpoint does not return.

## What the observation contains

The source endpoint reads schedules and ticks in one read-only repeatable-read
transaction. The examples preserve returned data and construct only exact local
scoped run references; controlled tests do not independently prove that database
transaction or namespace enforcement. `selectedScope` is captured caller context,
not a server scope echo. Configure the SDK for that same workspace/environment.
Every actual request still requires current server authority and exact scope/grant.

Each saved schedule retains its original ID, name, station ID, immutable suite
revision, service credential **metadata ID**, interval, enabled flag, revision,
`nextAt`, last tick state and nullable reason. That credential ID is not a secret
or a dispatch grant. Enabled does not prove current membership/credential validity
or that the scheduler is running; disabled does not cancel an already admitted
run. A stored next-due time is not proof that a tick occurred, a clock to replace,
or a reason to initiate catch-up work. No newer suite/credential is substituted.

Tick states are `Pending`, `Admitted`, `Skipped` and `Failed`, not execution states
or evidence gates. Keep each original scheduled time, reason and nullable run ID.
An admitted tick may have an already linked run while later authority loss disables
the schedule; recovery can preserve `Admitted` with `DISPATCH_REVOKED` and the
original run link. That is not a passing result, closure proof or cancellation.
Pending/skipped/failed rows without run IDs keep null links; no run is invented.
Use a separate explicitly authorized run read if the user chooses to inspect its
current result, evidence and cleanup. These helpers do not perform that follow-up.

The endpoint's recorded policy strings remain unchanged: missed intervals are
skipped without a catch-up burst, and overlap is skipped while earlier schedule
work remains queued/running. Reading those policies or tick labels does not prove
the scheduler's actual execution, idempotency, timers or service authority.

## Independent bounds and incomplete history

The current endpoint returns at most 100 schedule records and separately at most
100 recent ticks. It has no cursor, `limit` query, total count or truncation flag.
`bounds.scheduleBoundaryReached` / `tickBoundaryReached` mean only that the
respective returned array has reached 100. They do not prove that more rows exist,
that none are omitted, or that all ticks for a selected schedule are present.
Do not issue an invented page request or turn a missing tick into a synthesized
Skipped/Failed event.

Tick rows are ordered by scheduled time, newest first. Schedule creation time is
not included in returned fields, so the example does not re-sort schedules by
name or next due date. Rendered timestamps can lose database microseconds; equal
visible tick times are preserved in server order, including indistinguishable
rows. There is no exported stable tick ID with which to deduplicate them safely.
The example does not merge different reads into one allegedly complete history.

The two arrays are independently bounded. If a tick's parent is absent from the
returned schedule inventory, its reference says `OutsideReturnedInventory`; no
parent schedule or its current authority/state is reconstructed. A linked run
reference remains a recorded metadata link, not proof that the absent parent
can dispatch. Repeated reads are separate observations, not replay of a snapshot.

## Failures and qualification

Unknown/unavailable is not an empty inventory. A successful empty response keeps
empty arrays; 401/403 current-access denial, 404 scope/resource loss, 503 storage
failure and transport errors propagate under existing SDK semantics. Malformed
bounds, unsafe IDs, missing tick fields and inconsistent source-policy shapes
are rejected. No fallback read, write, different credential or automatic retry is
made. Refresh explicitly only after restoring legitimate access. TypeScript
forwards AbortSignal; Python keeps its existing bounded synchronous transport and
does not claim instantaneous cancellation. Examples persist no response/token.

Run `python3 -I -B tests/schedule_sdk_examples_test.py`. Twelve controlled cases
per SDK check exact GETs, source-shaped nullable tick/run data, linked recovery,
100-row bounds, original suite/grant metadata, timestamp ambiguity, malformed
responses, access/storage failures and no hidden requests. Positive schedule
items pass the released `schedules.list` schema. That schema currently declares
only the `items` requirement and leaves tick/policy extras unconstrained; tick
and policy controls are explicitly based on the current source/DDL projection,
not claimed as released-schema coverage. Strict typing, the closed fixture
closure and guide links are checked too. Scope stays Partial: no actual IAM,
PostgreSQL repeatable read, scheduler lease/recovery/dispatch, native/browser,
installed package, protocol, device or passing-run qualification is made.

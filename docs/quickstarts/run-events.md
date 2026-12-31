# Read one original run's recorded event batches

Use the checked-in [Python example](../../packages/clients/examples/run_events.py)
or [TypeScript example](../../packages/clients/examples/run_events.ts) with an
existing scoped client and the exact existing `runs.events` read grant. These
examples make JSON GET requests, not an SSE subscription. They do not grant access,
start a run, cancel it, download reports, or follow event references.

```python
from run_events import read_run_events, resume_run_events

scope = {"workspaceId": workspace_id, "environmentId": environment_id}
first = read_run_events(lab, scope, original_run_id, limit=100)
# Present first["page"]["items"] as recorded history, without reducing run state.
# At the user's explicit request, make ONE more bounded read:
next_batch = resume_run_events(lab, first)
```

```typescript
import {readRunEvents, resumeRunEvents} from './run_events';

const scope = {workspaceId, environmentId};
const first = await readRunEvents(lab, scope, originalRunId, {limit: 100, signal});
// At the user's explicit request; never put this in an automatic polling loop:
const nextBatch = await resumeRunEvents(lab, first, signal);
```

Copy the example module next to the calling program and use its existing SDK
installation/import setup. `selectedScope` is captured caller context; each event
also has an exact scope and original run identity which the helper checks. The
server rechecks the current caller, grant, scoped run and cursor binding on every
request. A previous batch or opaque cursor never grants authority.

## Position, bounds and gaps

The initial request uses `after=0`. Each explicit continuation sends only the
returned opaque `nextCursor` and the same limit (1–200). Do not use numeric global
IDs as resume positions: global event IDs may have gaps, and cross-run commit
order is not promised. Per-run `runSequence` and global identity strings stay
lossless above JavaScript's safe integer range. The helpers reject duplicate or
regressing observations and unreported per-run gaps across their observed pages.
They do not infer missing events before the first returned sequence.

An empty batch is an observation, not proof of completion or a reason to poll.
It still returns a new cursor and preserves the last actually observed sequence.
The server retains events for seven days; cursors expire after one hour and can
also be evicted by the per-principal bounded cursor inventory. Keep the returned
cursor private in memory; the examples persist no credentials or evidence.

If `gap` or `snapshotRequired` is true, show that warning and explicitly refresh
the exact current scoped run through the existing run read flow before interpreting
further history. No missing events, cleanup receipt or original cause is
reconstructed. The helper does not fetch `snapshotUrl` or clear the warning on
your behalf. The next independent server batch can have its own gap status; a
later false flag does not repair earlier lost history.

For an intentional live-tail bootstrap, `start='now'` (Python) or `{start: 'now'}`
(TypeScript) returns an empty position with `snapshotRequired=true`. Read the
current run explicitly after that bootstrap, then request continuation from that
batch if desired. No wall-clock ordering or atomic snapshot/feed join is claimed.

## Recorded facts stay separate

Original `run.finished`, `cleanup.finished`, `run.cancelling`, `evidence.gap`,
frame and case metadata are returned unchanged, including null references and
original termination/cleanup/recovery fields when present. Legacy records may
lack newer fields; no values are synthesized. A recorded `Failed` first cause
is not rewritten to `Cancelled` because a later event has `cancelRequested=true`.
A recorded `Passed` state with an expired/Blocked gate remains that exact
historical combination. A cleanup event is not an independent proof that physical
resources are currently closed. Metadata schema validity is not a device effect.
Use the current run's evidence gate for a current result; event presence, counts
and historical gates do not qualify a result.

`INVALID_CURSOR` (400) requires an explicit fresh scoped snapshot and deliberate
restart; `EVENT_CURSOR_REQUIRED` (410) rejects unsafe resume forms. A new explicit
retained read can replay already seen records: it does not merge or repair lost
history. Revocation, wrong scope, missing run, storage and transport errors
propagate with existing SDK semantics and cause no hidden retry or fallback.
TypeScript accepts an AbortSignal; Python keeps its existing bounded synchronous
transport and does not promise instantaneous cancellation.

## Checked scope

Run `python3 -I -B tests/run_events_sdk_examples_test.py`. Controlled actual SDK
transports exercise exact URLs/query/identity, two-page continuation, 200-item
bounds, gaps, empty/now batches, original first cause and uncertain cleanup,
nullable metadata, malformed/foreign responses, expired cursors, current-access
errors and no automatic follow-up. Positive DTOs are checked against the released
`runs.events` response schema. This is not live IAM, PostgreSQL cursor durability,
SSE reconnection, native/protocol execution, installed-package or timing proof.

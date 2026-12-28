# DEV-078 local SDK observation recovery

This delivery closes a concrete watch/cancellation gap in the existing Python and TypeScript clients. Previously a terminal GET arriving after the caller's watch deadline could be accepted; Python used the complete configured request timeout for that final GET, and TypeScript could not end its own watch while a token callback or GET remained pending. The new behavior stops only the local observation. It never calls `runs.cancel`, creates another run, retries a failed mutation, changes credentials or relaxes server execution/evidence/cleanup gates.

## Usage

Python 3.11:

```python
from threading import Event
from evcharginglab import LabError

stop_waiting = Event()  # another thread may call stop_waiting.set()
try:
    observed = client.runs.wait(run_id, timeout_seconds=30,
                                cancel_event=stop_waiting)
except LabError as error:
    if error.code in ('ABORTED', 'WATCH_TIMEOUT'):
        # The server run was not cancelled. A later read is a new observation.
        pass
    else:
        raise
```

`Client.wait_run` accepts the same additive optional `cancel_event`; it must be a standard `threading.Event` (or subclass). Cancellation is **cooperative**. It is checked before/after token acquisition, before opening HTTP, after the response read, between polls and through Event.wait during the existing pause. Python cannot preempt arbitrary synchronous token callbacks or immediately interrupt an in-flight urllib operation. The watch GET timeout is at most the original configured timeout, ten seconds and the remaining monotonic watch, whichever is smaller. urllib's timeout is per blocking socket operation; a slowly progressing response or callback may return control after the nominal watch deadline. Such a late result/error is rejected, never accepted as a successful watch. No hard real-time shutdown or background thread is claimed.

TypeScript:

```ts
const stopWaiting = new AbortController();
try {
  const observed = await client.runs.wait(runId, {
    timeoutMs: 30_000, signal: stopWaiting.signal
  });
} catch (error) {
  // ABORTED/WATCH_TIMEOUT stop the client observation, not the server run.
  throw error;
}
// Explicit server cancellation remains a separate authorized action:
// await client.runs.cancel(runId);
```

The TypeScript watch uses monotonic time and an independent deadline for each current GET. It aborts its own observation signal on expiry or caller cancellation, cleans its timer/listener on settlement, and starts no subsequent GET. A token provider settling later cannot dispatch an HTTP request through the aborted call. Pre-aborted calls reject before body serialization, token access or fetch. An aborted streamed response is cancelled, its reader lock is released and partial JSON is never returned. Existing response byte ceilings and redirect/credential/privacy guards are unchanged. Event-loop blocking can delay JavaScript timers; this is a client observation budget, not a server traffic or cleanup deadline.

## Errors and compatibility

Both clients retain the 120-second default watch, the positive finite maximum of one hour and the existing 250 ms maximum poll pause. They report `ABORTED` for caller cancellation and `WATCH_TIMEOUT` for an expired observation. API errors that arrive before the watch deadline preserve their structured code/status/field errors/request ID/retryable semantics; early transport exceptions preserve their identity. Late API/transport failures cannot revive the watch. Retryable metadata does not cause automatic retries.

Returning a terminal run still does not imply a passing release gate: callers must use the existing `require_complete_pass` / `requireCompletePass` and inspect evidence and cleanup. Server cancellation is deliberately separate and current-authorized. A failed mutation may have committed; keep its original logical input/key and follow that operation's documented resolution under the original account/scope. This delivery does not implement generic mutation retries, cached grants or a general immutable request-recovery API.

Only `packages/clients/python/evcharginglab/__init__.py` and `packages/clients/typescript/src/index.ts` change. Python's public `call`, TypeScript RequestOptions/AbortSignal and the operation catalog/API remain unchanged; Python's optional wait keyword is additive. Generated operation/limit/schema files, other SDK byte limits, token refresh and export permissions are not changed.

## Reproducible local checks

```sh
python3 -I -B tests/sdk_observation_recovery_test.py
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc -p tests/fixtures/sdk_observation_recovery/tsconfig.json
```

Eighteen Python and twenty TypeScript controls use actual client code with controlled urllib/fetch, standard Web Streams, Event/AbortSignal and explicit clock frontiers. They cover pre-abort, bounded GETs, late result/API/error/token completion, no later requests, signal cleanup, stream cancellation, unchanged cap-plus-one rejection, unchanged server-cancel operation and retained independent result gates. No real credentials, remote or loopback connections are made. Source and tool hashes plus owned-group cleanup are recorded in fresh `.local/qualification/dev078-observation-*/report.json` receipts under 15-second child bounds and sustained 1 GiB disk floor.

The same check compiles the TypeScript package into an isolated output and imports that emitted package, and copies/imports the actual Python package without an installed-package fallback. These are local package checks, not published wheel/npm clean-install or every-runtime/OS acceptance. Node 22.23.2 is selected by its fixed path/hash, and the Python executable is recorded. Global and fixture TypeScript strict checks pass. Real current-IAM HTTP, all cancellation/download endpoints and full DEV-078/SCN-29 release qualification remain separate; no native, browser or service run is included.

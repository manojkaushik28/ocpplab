# DEV-078 scoped session measurement downloads

The typed session list/detail helpers previously left `sessionhistory.export` as a
generic JSON call, while original run reports had a separate bounded download
helper. This delivery adds an in-memory measurement export without treating it
as a run report or inferring a passing gate.

## Entry points

Python:

```python
artifact = client.session_history.download_measurements(
    original_attempt_id,
    {'from': '2026-12-28T00:00:00Z', 'to': '2026-12-28T00:01:00Z'},
)
# Equivalent: client.download_session_measurements(original_attempt_id, range)
# Your application explicitly decides whether/where to save artifact.data.
if artifact.truncated:
    show_partial_projection_warning()
```

TypeScript:

```typescript
const artifact = await client.sessionHistory.downloadMeasurements(
  originalAttemptId,
  {from: '2026-12-28T00:00:00Z', to: '2026-12-28T00:01:00Z'},
  abortController.signal,
);
// Equivalent: client.downloadSessionMeasurements(id, range, signal)
// artifact.data is an application-owned Uint8Array, never automatically saved.
if (artifact.truncated) showPartialProjectionWarning();
```

The application supplies an existing explicitly scoped client and the original
attempt ID returned by session history. Each helper makes exactly one GET to the
existing `session-history/{id}/export`, requiring the exact
`sessionhistory.export` operation, export capability and current export
entitlement. `sessionhistory.get`, session read grants and `runs.report` do not
substitute for this permission. No new operation, credential, authorization
cache, API, contract, catalog or generated file is introduced.

Python returns frozen `SessionMeasurementDownload` metadata with immutable bytes.
TypeScript exports `SessionMeasurementDownload`, returns frozen metadata and an
application-owned byte array. It does not deep-freeze that array. Both retain the
exact original UTF-8 JSON entity, safe original-ID filename, JSON media type,
workspace/environment, normalized selected range, returned/available point counts
and actual truncation flag. The private transport retains raw bytes only for
this explicit download path; existing generic calls and report helpers retain
their interfaces.

## Meaning and failure semantics

The existing detail validation is shared without changing its conditions:
original attempt ID, scoped source/revision, simulated summary, point bound and
normalized requested range must match. Exports additionally check measurement
revision, Wh/W units, truncation and available count. Unknown/null measurements
remain unknown in the original bytes; the SDK does not interpolate or invent
energy, power, prices or acknowledgments. A selected capture range affects only
returned points; the summary remains the complete retained attempt summary and
is not a range energy total. `available_points`/`availablePoints` describes the
bounded retained projection before range filtering. A true truncation flag
remains true even when the selected range contains few points. None of these
fields is a complete run-report gate or evidence authenticity proof. These
binding checks are not a full document/point-schema validator.

Response bytes remain bounded to the existing 5 MiB transport ceiling, with a
plus-one rejection rather than truncation. ID/range validation precedes credential
lookup or transport; bounds use the actual API's UTC Z/millisecond normalization.
Caller range changes cannot alter a pending request. Scope/base changes deny a
relabelled measurement artifact. Strict UTF-8/JSON and metadata failures produce
`INVALID_RESPONSE`; no bytes are returned as a download.

Structured current access, entitlement, expiry and source-bound API errors retain
their code/status/request ID. There is no fallback to detail or run report and no
automatic retry. A lost response can leave the server's export audit recorded;
transport uncertainty is not proof that nothing happened. Inspect the original
context and error before an explicit new request. Previously obtained bytes do
not authorize a new read and remain the caller's private handling responsibility.

TypeScript uses the existing AbortSignal path, discarding partial bytes and
releasing the response reader on cancellation; it does not cancel server work or
add a new download timeout. Python retains the existing request timeout and
synchronous urllib semantics; this helper does not promise instantaneous
cancellation. Redirect denial and existing per-operation limits remain unchanged.
Original JSON/JUnit run-report APIs remain separate.

## Focused proof

```sh
python3 -I -B tests/sdk_measurement_download_test.py
node node_modules/typescript/bin/tsc --noEmit
```

The wrapper runs 10 new Python and 12 new TypeScript controls against the actual
SDK implementations with controlled urllib/fetch streams. It checks exact UTF-8
bytes and 5 MiB/+1 boundaries, scope/identity/range/metadata rejection, null and
partial preservation, invalid input before token lookup, structured denials,
transport uncertainty, range-copy and TS cancellation/reader release. It also
runs the affected existing report (11 Python/10 TS) and typed detail/page
(12 Python/12 TS) regressions because their shared transport/validation code was
touched. No server or network runs.

The same wrapper checks fixture strict TypeScript, isolated package emission and
copied/emitted package imports, with pinned Node 22.23.2, recorded Python/source
hashes, 15-second child limits, sustained 1 GiB floor and owned-group cleanup.
Workspace strict TypeScript also passed. Current HTTP/IAM/entitlement, installed
wheel/npm distribution and the runtime/OS matrix remain unrun for this additive
helper. Historical run-report/session/current-IAM qualifications are preserved;
these controlled tests do not relabel them or extend their scope.

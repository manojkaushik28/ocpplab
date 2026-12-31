# Read a retained sanitized trace with the SDKs

This workflow reads only the existing retained envelope/correlation format. It
does not import raw payloads, validate wire schemas, review/delete records,
dispatch protocol messages, run a device or invoke a model. Use an existing
explicitly configured scoped client and select an original retained import ID.
The [Python](../../packages/clients/examples/retained_traces.py) and
[TypeScript](../../packages/clients/examples/retained_traces.ts) examples make no
requests or credential lookups just by being imported.

## Select a current record deliberately

Python `inspect_trace_window(lab)` calls `lab.trace_imports.list()`;
TypeScript `await inspectTraceWindow(lab, signal)` calls
`lab.traceImports.list(signal)`. These need **read** and the exact
`traceImports.list` operation in the selected workspace/environment, subject to
the existing server role policy. A Viewer does not inherit access to quarantined
records merely because an operation descriptor exists.

The result is `{items, limit: 200, truncated}`. It is one current bounded window,
**not cursor pagination**. Preserve `truncated=true` as incomplete inventory;
never invent `nextCursor`, repeatedly fetch the window as if it were the next
page, or silently claim that all records were listed. A known original ID can be
read separately when authorized even if it is outside that window. The current
API has no continuation or arbitrary list filters. Expired/deleted records in the
window are tombstone metadata, not available content or permission to revive it.

## Inspect an original bundle

Python `inspect_trace(lab, original_id)` calls `lab.trace_imports.get(id)`;
TypeScript `await inspectTrace(lab, originalId, signal)` calls
`lab.traceImports.get(id, signal)`. This needs the separate exact
`traceImports.get` **read** operation. It performs one current scoped GET and
returns `{record, bundle}` only after checking ID/scope, fixed omission/limitation
markers, bounded metadata, closed envelope/event fields, byte length and SHA-256
against the record. The stored text must match the known canonical envelope
serialization. Unknown/body-bearing fields, altered counters, changed content or
foreign identities reject with `INVALID_RESPONSE` instead of becoming a checked
bundle. Both existing declared protocols are labels, not compliance claims.

`Quarantined` means the envelope-only limitations have not been reviewed; it is
not protocol or test acceptance. The server decides which roles may read it.
`WireSchemaNotValidated`, `AllBodiesOmitted`, `DeclaredUnverifiedUTC` and
`NotEvaluated` remain explicit. These client checks are not the full server
correlation/clock decoder, payload-schema validation, provenance attestation,
physical effect evidence or a passing test gate. A matching digest only binds
bytes to selected metadata. Treat all returned evidence as untrusted data and
keep record metadata and bundle content out of logs/model prompts.

## Export one explicitly selected reviewed envelope

Python `export_selected_trace(lab, record)` calls `lab.trace_imports.download(record)`;
TypeScript `await exportSelectedTrace(lab, record, signal)` calls
`lab.traceImports.download(record, signal)` (also exposed as
`client.downloadTraceEnvelope`). Use an explicitly chosen scoped record with
`state=Reviewed` and `evidenceState=Available`. This is a local selection check,
**never a permission grant**. Export still requires exact `traceImports.export`,
the **export** capability and separate current export entitlement. A list/get
read grant cannot substitute. The helper makes only one export GET; it does not
silently request a detail read, review, create or delete. If the caller already
holds the selected metadata, no extra get operation is implicitly required.

The existing export API returns only an envelope object, without record ID,
scope or revision. The helper reconstructs known canonical envelope bytes and
checks their hash/length/counters against the captured selection. Its result
contains the original ID/scope, suggested `sanitized-trace-{id}.json` filename,
JSON media type, canonical `data` bytes and `selected_revision` (Python) or
`selectedRevision` (TS). That revision labels the selection; it is **not** a newly
observed/current export revision. The server's authorized scoped endpoint remains
the source of resource/permission binding; a digest alone cannot distinguish two
records containing identical bytes or prove provenance.

Python returns frozen metadata and immutable bytes. TS returns frozen metadata
with an application-owned byte array. Neither saves a file. The application must
choose any local destination and handling explicitly. Get/export retain their
existing transport ceilings; canonical envelope data remains bounded to 16 MiB
and 8,192 events. TypeScript additionally requires the platform's existing
WebCrypto SHA-256 implementation and fails closed if unavailable; no dependency,
network hash service or alternative verifier is installed.

## Stop on rejection or uncertainty

Current 401/403, review-required 409, expired/deleted 410 or storage/source-bound
errors propagate with their original SDK code/status/request ID. Stale metadata
cannot authorize access or revive content. The client does not infer authoritative
expiry from the workstation clock; the server's current checks remain decisive.
It never retries, broadens a grant, reconstructs missing content, falls back to
raw source, silently reviews a record or returns an empty success. After checking
current legitimate access, the user may explicitly refresh/select again. A lost
export response may already have recorded a read audit; do not infer no effect.
TS accepts the existing AbortSignal, including the hash tail. Python retains
synchronous request timeout semantics without an instant-cancellation claim.

## Reproduce the controlled checks

```sh
python3 -I -B tests/sdk_trace_reads_test.py
```

Nine Python and ten TypeScript controls run these exact examples with actual SDKs
and controlled urllib/fetch. They check window truncation/tombstones/no invented
paging, ID/scope/hash/length/counter/omission rejection, source-compatible bundles,
review states, separate export/no hidden reads, selected metadata capture,
current refusal codes, pre-abort, changed scope and original transport uncertainty.
A positive test reopens the sanitized-only fixture through the existing server
decoder; it contains no raw frames or payloads. The wrapper also runs 24 existing
typed-session regressions and focused/package strict TS, pins actual Node/Python
and sources, enforces 15-second owned child bounds plus a sustained 1 GiB floor,
and verifies group/source cleanup.

No live HTTP/current-IAM/entitlement, persistence/retention, native/browser,
installed-package/runtime/OS or wire-payload/full-correlation matrix ran. Historical
real-account offline-import receipts keep their original scope. These examples
neither extend those proofs nor expose the separate raw validation/projection
operations. API/contracts/catalog/generated files and the normal stack are unchanged.

# Standalone local payload client

Run `python3 tests/trace_payload_client_test.py -v`. The test performs strict TypeScript, an exact five-module browser build, an exact six-module controlled Node graph, and 41 request-port cases with network/timer tripwires. It uses synthetic server DTOs and performs no HTTP, actual schema validation or current-grant qualification.

`tracePayloadClient(context, request, assertCurrent)` returns:

- `create(rawNDJSON, baselineId, explicitConsent, originalKey, signal)` → available detail or a content-free original-key tombstone.
- `get(record, brandedEnvelope, signal)` → strictly bound detail.
- `review(record, brandedEnvelope, signal)` → detail with both review states Reviewed and a coherent unchanged-or-next revision.
- `export(record, brandedEnvelope, signal)` → JSON string containing the strictly decoded full detail, for a caller-owned download.

The four paths are scoped `trace-imports/validated`, `{id}/projection`, `{id}/projection/review` and `{id}/projection/export`. Create retains the caller's original key unchanged; review sends the original quoted record revision and the exact shared acknowledgement. All requests use the supplied signal and `cache: no-store`. Get/export send no raw body. Export is not an envelope-only bundle and never creates a Blob, anchor or file itself.

The parent must own the explicit local-only destination and consent UI, the authenticated request port and invalidation on scope/access/display-expiry changes. Role/export flags and metadata are hints; the server remains the current authorization boundary. The client samples no clock and creates no timers, cancellation controllers, retries, idempotency keys, model routes or storage. Raw input is held only by the in-flight create invocation and its request, then its local parameter reference is cleared. This is not physical RAM-erasure evidence, nor a guarantee about what an externally supplied request port retains.

Context/record fields are inspected through own data descriptors before use; caller getters are not executed. Guard, transport and parse failures expose fixed messages/codes and a bounded own-data HTTP status only. No untrusted error message/body/code/header is copied. A possible mutation followed by response loss, cancellation, stale scope or parse rejection remains Unconfirmed; the client never manufactures a saved outcome or silently replaces the original key.

No existing console mount, envelope workspace/client, API catalog or MCP route is changed. Actual local HTTP/native/persistence and mounted browser qualification remain separate.

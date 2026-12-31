# Scoped envelope-only trace imports

The service stores only text returned by the canonical strict sanitized-bundle decoder and encoder. It does not accept raw NDJSON, payload bodies, filenames, connection/RPC originals or free-form titles. Idempotency stores a hashed key, canonical digest and original resource ID; it never stores a second bundle copy or resurrects expired/deleted content.

`schema.proposal.sql` is separate from migration050. Apply it only in the owned test database or through Root's selected integration migration. The normal schema and services have not been migrated by adding these files.

Mounted environment suffixes:

| Method/suffix | Operation | Input/result |
| --- | --- | --- |
| POST `trace-imports` | `traceImports.create` | `{bundle:string}` + Idempotency-Key → Quarantined metadata |
| GET `trace-imports` | `traceImports.list` | Metadata only, current-role filtered, limit200/truncation explicit |
| GET `trace-imports/:id` | `traceImports.get` | `{record,bundle}`; Viewer only Reviewed |
| POST `trace-imports/:id/review` | `traceImports.review` | `{acknowledge:'EnvelopeAndCorrelationOnly'}` + expected revision → Reviewed metadata |
| DELETE `trace-imports/:id` | `traceImports.delete` | Expected revision → content-free tombstone |
| GET `trace-imports/:id/export` | `traceImports.export` | Reviewed + explicit export entitlement → original sanitized envelope JSON |

The compiled Main and scoped console use these handlers. Use `traceImportOperation` to identify the compiled route and `dispatchTraceImports` with the actual authenticated `Scope`. For creation, call `readTraceImportBody` **before any generic body reader**; do not pass the undecoded text into request snapshots, generic idempotency or error logs. The dedicated wrapper bound is2×16MiB+64; the decoder independently retains the existing16MiB bound. Query fields are rejected. Preserve normal request/response contracts, no-store headers and the generated export filename.

The default authority is actual `verifyScope`, human account/session/MFA checks or exact credential generation/scope/operation checks, plus explicit export grants. There is no optional grant callback or client-supplied trusted-role flag. Initial and final checks are independent; mutable role changes withhold the result. Human registry freshness and conservative fresh DB-clock remaining-time checks also run after COMMIT before returning content. A lost COMMIT response returns storage-unavailable, never a new successful receipt; resolve creates using the same key under fresh access.

Creation/review does not mean source authenticity, wire-schema validity, device effect or test acceptance. Those remain explicitly omitted/unverified/not evaluated. There is no transport, runner or target capability in a record. Aggregate storage/commercial entitlement remains unselected; the16MiB bound is parser/persistence safety only.

Wire `purgeExpiredTraceImports(client,{workspaceId,environmentId})` into the existing scoped retention transaction, after its workspace/environment locks. It selects no bundle text and purges only due/deleted content in that exact scope using the actual database clock. The existing audit sweep retains its90-day policy. Read paths withhold expired content even if the scheduled physical purge has not yet run. The payload-birth trigger prevents replacement/rebirth after any deletion; metadata/digest/expiry origins remain immutable.

Focused checkpoint:

```sh
EVLAB_OFFLINE_TRACE_PG=root-slot-approved python3 tests/offline_trace_pg_test.py
```

It uses an owned PG18 cluster with001..049 plus this proposal, actual service/strict decoder/SQL and scoped HTTP dispatcher. Development identity selection is explicitly a fixture; membership/export/current-operation SQL is actual. Its expiry fixture backdates metadata birth, then crosses the original seven-day-derived deadline using the actual database clock. An actual response is dropped only after known commit, then the original key resolves it. That initial checkpoint did not qualify real IAM, native Main mounting, browser/SDK/CLI integration, unconfirmed-COMMIT behavior or full DEV-088 acceptance. The later mounted-Main/browser observations below are separate evidence, not a retagging of its18 cases.

## Saved-trace console workflow

The compiled console route is `/w/:workspace/e/:environment/trace-replay`.
It retains the local raw-text reviewer and adds a scoped saved-import workspace:
review locally → save only sanitized text → Quarantined detail → explicit
revision-bound review → reopen/playback/export → delete saved content.
Every server bundle is independently strict-decoded by the browser adapter.
Viewer hides write actions and accepts only Reviewed metadata; the server remains
the authority. Failed/current-scope requests, disposal and hidden-page transitions
clear rendered content. Saved display expiry uses an earliest-observed wall and
monotonic clear-only budget, not an authority grant or a claim that server data
was physically deleted. Unsaved manual review retains its local-only behavior.

The focused checks are:

```sh
python3 tests/test_offline_trace_ui.py
python3 tests/test_offline_trace_workspace.py
```

They cover 24 local-viewer, 30 adapter/workspace and seven dedicated body-reader
conditions. These are controlled tests, separate from actual browser evidence.
The reader-only build replaces only unused persistence exports with denied
fixture ports and rejects unexpected auth/config/runtime imports.

An actual installed-Chrome workflow passed against the dedicated native Main,
fresh PostgreSQL001..051 and isolated site-v4. It exercised actual sanitized
upload, quarantine, review, reload/reopen, keyboard playback, a375-pixel layout,
actual sanitized download, repeated list selection after export, deletion and a
content-free tombstone. Observed HTTP bodies contained no synthetic raw identity
or body sentinel; all observed requests were local. Chrome profile/group,
preview/API, owned database/data and ports were cleaned, while normal services
and164 protected inputs stayed unchanged. Development identity selection is an
explicit fixture, not a real-IAM or device-control-execution claim. Full
accessibility and OS-level egress capture remain separate.

For an explicitly released disposable browser checkpoint, build a sealed owned
site first; preserve normal `dist` and `.local/native/control-api`. Then run:

```sh
EVLAB_OFFLINE_TRACE_BROWSER=root-slot-approved python3 tests/offline_trace_browser_lab.py --site <owned-sealed-site>
# In another terminal, use the exact private ready path printed above:
node tests/offline_trace_browser.mjs <owned-fixture>/browser-ready.json
```

The second command uses installed Chrome and the existing `ws` dependency,
creates a fresh profile, permits only its loopback preview origin and signals
resource cleanup on completion. No download or browser installation is needed.
The harness intentionally refuses to use the normal API binary or normal site.
Earlier failed browser-driver attempts and their exact bytes are preserved in
`.local/dev088-offline-browser-history`; the default driver is byte-identical
to the final actual passing driver. No known-broken versioned duplicate is shipped.

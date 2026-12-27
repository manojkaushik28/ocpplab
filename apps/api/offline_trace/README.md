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

Main/client integration belongs to Root. Use `traceImportOperation` to identify the compiled route and `dispatchTraceImports` with the actual authenticated `Scope`. For creation, call `readTraceImportBody` **before any generic body reader**; do not pass the undecoded text into request snapshots, generic idempotency or error logs. The dedicated wrapper bound is2×16MiB+64; the decoder independently retains the existing16MiB bound. Query fields are rejected. Preserve normal request/response contracts, no-store headers and the generated export filename.

The default authority is actual `verifyScope`, human account/session/MFA checks or exact credential generation/scope/operation checks, plus explicit export grants. There is no optional grant callback or client-supplied trusted-role flag. Initial and final checks are independent; mutable role changes withhold the result. Human registry freshness and conservative fresh DB-clock remaining-time checks also run after COMMIT before returning content. A lost COMMIT response returns storage-unavailable, never a new successful receipt; resolve creates using the same key under fresh access.

Creation/review does not mean source authenticity, wire-schema validity, device effect or test acceptance. Those remain explicitly omitted/unverified/not evaluated. There is no transport, runner or target capability in a record. Aggregate storage/commercial entitlement remains unselected; the16MiB bound is parser/persistence safety only.

Wire `purgeExpiredTraceImports(client,{workspaceId,environmentId})` into the existing scoped retention transaction, after its workspace/environment locks. It selects no bundle text and purges only due/deleted content in that exact scope using the actual database clock. The existing audit sweep retains its90-day policy. Read paths withhold expired content even if the scheduled physical purge has not yet run. The payload-birth trigger prevents replacement/rebirth after any deletion; metadata/digest/expiry origins remain immutable.

Focused checkpoint:

```sh
EVLAB_OFFLINE_TRACE_PG=root-slot-approved python3 tests/offline_trace_pg_test.py
```

It uses an owned PG18 cluster with001..049 plus this proposal, actual service/strict decoder/SQL and scoped HTTP dispatcher. Development identity selection is explicitly a fixture; membership/export/current-operation SQL is actual. Its expiry fixture backdates metadata birth, then crosses the original seven-day-derived deadline using the actual database clock. An actual response is dropped only after known commit, then the original key resolves it. Real IAM, native Main mounting, browser/SDK/CLI integration, unconfirmed-COMMIT behavior and full DEV-088 acceptance are separate until tested; no local component is reported as the full task.

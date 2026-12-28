# Sanitized trace import and deterministic offline replay

**Description:** Turn an authorized recorded trace into a safe review bundle and replay its recorded event relationships without a network transport.

This specification implements [DEV-088](../tasks/DEV-088.md) and [FR-RTR-003](routing_traces.md#fr-rtr-003--sanitized-trace-import-and-offline-replay). It does not select another protocol baseline or authorize a live charger command.

## Input and privacy boundary

The browser-only envelope reviewer remains the default. The separately approved
[local payload-validation extension](local_trace_payload_validation.md) adds an
explicit opt-in route for transient raw processing on the local EV Lab server.
It retains only allowlisted fields and bounded schema-check metadata, with a
separate review. The existing envelope format and six operations keep their
all-bodies-omitted meaning. No automatic model/MCP ingestion or live dispatch is
added. See the [operator workflow](../95_local_trace_validation_workflow.md).

The first local format is `evlab-ocpp-trace@1` NDJSON. Its first line declares the selected protocol and an unverified single-source UTC clock. Each subsequent line contains one connection identity, sender direction, optional recorded UTC time and OCPP JSON envelope. Only the already selected OCPP 1.6J lifecycle and OCPP 2.0.1 lifecycle/device-action names are recognized. Other actions require a later explicitly versioned importer.

Raw input remains in transient memory. Invalid input produces static rejection metadata with a line number; parser messages, input excerpts, filenames, endpoints and raw identities are not retained. The first implementation discards **every payload body and CALLERROR description**. Connection and RPC identities receive deterministic local aliases. Its coverage is therefore **EnvelopeAndCorrelationOnly / PayloadsOmitted / WireSchemaNotValidated**. It cannot reconstruct charger behavior or supply a runnable payload fixture for differential CSMS testing.

The parser reuses existing technical ceilings: 16 MiB input, 8,192 records, 64 KiB compact envelope representation, depth 24 and two million visited JSON nodes. A line has a separately bounded metadata allowance. These are parser safety limits, not new online-station, run, storage-plan or commercial entitlements. Nothing may truncate a trace into an apparently complete bundle.

## Recorded relationships and clock

Connection aliases preserve input order. CALL correlation is scoped to the connection and original sender, so opposite peers may independently use the same RPC identifier. Reusing an identifier after completion creates a new exchange. A duplicate outstanding identifier is rejected rather than assigned an invented response. Orphan and duplicate responses remain explicit diagnostic events.

Input order is authoritative for playback. Valid UTC timestamps retain their original precision through six fractional digits; relative microsecond offsets are decimal strings. Missing timestamps remain Unknown. Regressions are recorded, never sorted away. The clock is a user-declared recording domain, not an attestation about a device, server or current wall clock.

## Offline replay

The initial adapter folds the immutable sanitized event sequence into pending, completed, failed and orphan exchange state. Resetting and replaying the same bundle produces the same snapshots and comparison manifest. It has no transport argument, target address, socket, fetch, timer, evaluator or dynamic command lookup. Imported strings are data. Protocol result, observed device effect and test acceptance remain NotEvaluated.

Only data produced by the sanitizer or a separately validated sanitized-bundle decoder may enter playback. A DTO or validation brand grants no workspace permission and is never accepted as native retained execution evidence.

The sanitized-bundle decoder accepts bounded JSON text, verifies the exact envelope-only header and fields, and constructs a fresh frozen instance. It checks sequential aliases, original event order, opposite-peer response correlation, orphan/duplicate classifications, selected action names, microsecond offsets, timestamp regressions and summary totals. Payloads and error descriptions must be the literal omitted markers. Raw parsed objects remain ineligible for playback. Reopening a valid bundle does not validate its source authenticity, protocol payloads, workspace access or any device outcome.

## Full task integration still required

The envelope workflow is not full DEV-088 acceptance. Scoped quarantine/review, digest-bound idempotency, sanitized persistence/expiry/deletion, read/export, API/client bindings and the neutral viewer are now mounted in source and finitely qualified as described below. The separately approved optional projection/schema workflow is now implemented and finitely qualified under local-v1.30; complete every-client/current-IAM, accessibility, OS-egress and release acceptance remain outstanding. Raw request bodies must not enter generic request snapshots or error logs.

The UI must show omitted coverage, unknown timing, correlation gaps and separate loading/empty/error/denied/expired states. It must support keyboard use, mobile layouts, actual 200-percent zoom, reduced motion and assistive technology. Live replay remains unavailable: offline bundles carry no target enrollment, current actor capability or transport permission.

Qualification must use actual implementation boundaries: hostile/oversize/deep/secret-bearing inputs, opposite-direction identifiers, reuse/orphans/duplicates, microsecond and regressing clocks, repeated manifests, poisoned transport globals and closed import graphs. Native/API/storage and actual browser observations are recorded separately in the current integration evidence. An observed browser target with no remote requests is not operating-system network capture. Full SCN-11/AC-11 and release acceptance stay open.

## Implemented source slice: envelope-only quarantine

**State: source implemented; finite isolated native/API/CLI/browser workflows qualified; normal activation and full task acceptance pending.** This slice stores the existing envelope format without adding payload coverage. The browser sanitizes raw NDJSON locally and sends only the canonical `local-offline-trace-envelope@1` text. The server independently runs the strict decoder and re-encodes the result before persistence. A raw NDJSON header, extra fields, original identities, body objects and arbitrary format versions are rejected. Generic request/idempotency snapshots must never capture the raw text area or an undecoded request body.

The source environment resource is `traceImports`, exposed by local-v1.29/113-operation discovery. The existing normal local-v1.28/95 installation remains unchanged. Source discovery and the finite checkpoints do not qualify all clients or release acceptance:

| Source operation | Behavior |
| --- | --- |
| `traceImports.create` | Operator/Administrator creates a Quarantined envelope bundle with a digest-bound idempotency key. |
| `traceImports.list` / `traceImports.get` | Current authorized readers see only records permitted by quarantine state. Foreign IDs receive the same non-enumerating denial as missing records. |
| `traceImports.review` | Operator/Administrator explicitly acknowledges the envelope-only limitations against an expected revision; transitions Quarantined to Reviewed. |
| `traceImports.delete` | Operator/Administrator removes bundle content and records a content-free tombstone/audit event. |
| `traceImports.export` | A separately authorized export returns the original validated sanitized bundle; it cannot return raw input or executable traffic. |

Quarantined records are restricted to Operator/Administrator review. Viewer reads become available only after Reviewed. Reviewed means a human acknowledged the stated omissions; it never means valid protocol payloads, authentic source time, observed device effect or an accepted test result. Review grants no target, runner or transport capability. Existing developer credentials cannot acquire these operations through a catalog change; any service access requires a separately selected exact operation set.

The durable record contains workspace/environment/id, importer, revision, Quarantined/Reviewed state, creation/review timestamps, canonical envelope text, SHA-256 digest, UTF8 byte length and an evidence expiry/deletion tombstone. No endpoint, original RPC/connection identity, raw payload, free-form title, original filename or input excerpt is stored. Idempotency stores the canonical digest and original resource identity, not another body copy; a changed digest under the same principal/scope/operation/key is a conflict. Response loss resolves the original record without creating another import.

Recheck current membership, role and exact operation at admission and at each read/review/export/delete boundary. Changes use expected revisions. A scope switch clears the mounted viewer before another record is fetched. Database failure withholds content; failed final authorization must not return a previously decoded bundle. Expiry uses the existing seven-day evidence policy and database clock. Expiry/deletion clears bundle content while preserving only permitted content-free lifecycle/audit metadata. Audit retention follows the existing 90-day rule. Aggregate import-storage capacity remains explicitly unselected; neither parser ceilings nor a successful import invent a commercial allowance.

The console flow is local raw review → explicit sanitized upload → Quarantined detail → explicit revision-bound review → Reviewed inspection/export. It must show loading, no imports, malformed input, denied, expired, deleted, revision conflict and unavailable states. Manual playback remains local and deterministic. A payload-bearing version requires its own safe projections, selected-schema validation and format migration; it cannot silently upgrade an envelope-only record.

Integration acceptance requires actual scoped PostgreSQL/API/native checks for duplicate/concurrent creates, response loss, revision conflicts, Viewer quarantine denial, foreign scope, role/credential loss, expiry/delete races and sanitized export. Inspect database, idempotency, audit and diagnostics for synthetic secret sentinels. Verify CLI/SDK discovery and browser clearing against the same handlers. The implemented finite scope is recorded in [current integration evidence](../planning/evidence/device-offline-integration.json): eighteen PostgreSQL/dispatcher conditions, fresh native Main HTTP, nineteen native CLI invocations, ten migration upgrade/rollback checkpoints and the actual browser workflow. These groups remain separate; they do not close unrun real-IAM, every-client, assistive-technology or OS-egress branches.

## Current component verification

The permanent fast tests cover 87 importer/decoder/fold cases, 24 controlled local-reviewer conditions, 30 scoped workspace/client conditions and seven dedicated body-reader conditions. The transport-free child viewer is mounted by the scoped saved-import parent, using shared neutral tokens, manual stepping, a 16-event table window and explicit omitted/unknown/not-evaluated labels. Input, previous content and local state clear on rejection, failed current-access checks, replacement, disposal and page hide. Finite browser observations cover narrow layouts, long rejection text and keyboard boundary focus; they do not establish full accessibility or server authorization.

Run `python3 tests/offline_trace_native_test.py` separately for the installed macOS arm64 toolchain. It compiles the canonical module under Perry, checks the no-argument refusal and runs 53 finite native cases through the actual binary. It records bounded child cleanup, captured source/tool/artifact hashes and unchanged existing local artifacts/configuration. A traversal-stack scope adjustment fixes the originally recorded compiler lowering failure without changing traversal order, bounds or retained data. Exhaustive hostile-input native combinations, full current-IAM/every-client integration and operating-system network capture remain separate acceptance work; the finite actual native Main/API/storage workflow is now independently qualified.

The expanded native suite covers input, line, UTF8 frame, record, depth and two-million-node limits as well as malformed decoder, correlation and clock inputs. Earlier 15-second watchdog failures remain preserved. The current parser adds a UTF16 length lower-bound rejection, an exact ASCII byte fast path and reverse-order container-frame traversal, preserving the technical ceilings and recorded walk order. The actual native body passes in 0.643 seconds under the unchanged 15-second watchdog; no online RPC or run budget changes. A current-source browser recheck passes finite 320-pixel review, recorded regression, keyboard playback and client-denial/rejection clearing. Full accessibility, server authorization and the full browser matrix remain open.


## Historical envelope-only delivery checkpoint (113 operations)

The isolated source build compiles with Perry and installs migrations001–051.
Actual HTTP exercises quarantine, review, Viewer read/write/export restrictions,
strict UTF8 rejection, restart persistence, revision conflict, deletion and
original-key tombstone resolution. The dedicated native CLI exercises schema113,
help and17 generic calls. An actual installed Chrome workflow completes local
sanitization, sanitized save, review, page reload/reopen, keyboard playback,
375px layout, download, repeated list selection and metadata-only deletion.
It records zero observed remote requests, all three observed POST bodies
available, no raw sentinel on observed wire and no runtime errors. This is not
real-IAM, complete accessibility or OS-network-capture acceptance.

Browser qualification found a real stale-row callback after opening/exporting.
The fix checks current saved-container membership, retaining request epochs for
asynchronous replies and current-scope checks. Its focused regression and the
actual final browser workflow pass. Earlier driver/product failures are retained.
Normal artifacts/configuration remain unchanged; DEV-088 remains Partial.
See [the workflow guide](../94_device_offline_local_workflows.md) for exact entry
routes, reproducible isolated commands and the remaining payload/schema scope.

## Local payload extension checkpoint (117 operations)

The opt-in extension installs schema52 and adds four exact API operations without
changing the old six DTOs. Native HTTP13, PostgreSQL23, migration21, real-MFA
client12 (including TypeScript12/nativeCLI9) and the scoped Chrome workflow have
separate evidence. Browser200%, full AT/OS-egress and release acceptance remain
unqualified. Current-source transport hardening and final browser checks are
tracked in [the workflow guide](../95_local_trace_validation_workflow.md); these
checks never convert an import into native execution or a Passed test.

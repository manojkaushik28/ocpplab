# Read virtual stations with the local SDKs

Use the [Python client](../../packages/clients/python/README.md) or [TypeScript client](../../packages/clients/typescript/README.md) to list the first page of virtual stations. Both packages use the same scoped operation, `stations.list`.

## Set up a read credential

Sign in with MFA. Open **Developer access** at `/w/{workspaceId}/e/{environmentId}/developer-access`. Create a dedicated credential with an explicit expiry, the **read** capability and the exact operation `stations.list`. Record its one-time value in protected process configuration as `EVLAB_TOKEN`. Set `EVLAB_WORKSPACE_ID` and `EVLAB_ENVIRONMENT_ID` to the selected IDs. The examples use `http://127.0.0.1:8787`. Use the actual local preview port.

## Install and run

Use a separate application environment. For Python 3.11, install the wheel from the local checkout or follow the package guide. The wheel is named `ev_lab_client-0.1.0-py3-none-any.whl`. Import `evcharginglab`. For TypeScript, run `npm run clients:build` from the dependency-installed checkout before installing the package in your application. The tarball is named `ev-lab-client-0.1.0.tgz`. Import `@ev-lab/client` in an ES module.

Run either station-list example from **Developers → Local SDKs** at `/developers/sdk`. An empty list is a valid result. The example reads a single page. Use the returned cursor to request another page.

For an authorized run reader, the [SDK watch guide](../implementation/DEV-078-local-recovery.md)
shows how to stop waiting with a Python event or a TypeScript abort signal.
An observation timeout leaves the server run active. Cancelling a run requires
an explicit authorized cancellation request.

## Verify access removal

Use **Developer access** to revoke the dedicated test grant. Repeat the read once with that grant. A rejected credential produces HTTP 401 and `UNAUTHENTICATED`. Stop using that credential and remove it from the process configuration. If a current grant lacks a required operation, review its exact selection and the current role. A missing resource or an inaccessible scope can return 404. Use the request ID when investigating. Keep tokens and response bodies out of logs.

## Compatibility and changes

Both local packages are version 0.1.0. The installed examples were checked against local-v1.32 with 133 operations. The source catalog local-v1.33 keeps those operations and adds the optional runState query to sessionhistory.list. The preserved local installation may have a smaller catalog. Inspect `GET /v1/catalog` for the active server and request only supported operations. The current source adds explicit local trace validation, private conversation history and virtual fleet deployment. History and deployment require a human account. A generated operation descriptor does not grant access.

The [installation checks](../planning/evidence/dev081-local-quickstarts.json) exercised Python 3.11.6, Node 22.23.2 and npm 10.8.2 on macOS ARM64, including clean installs, declarations, the public station examples and controlled 401 and 404 responses. The packages are distributed from the repository. Registry publication and the wider operating system matrix remain open.

A separate native Perry run used a disposable Keycloak account with MFA, catalog 133 and schema 054. Both installed SDK examples and the MCP example successfully listed an empty fleet. After the owner revoked the exact read grant, all three examples failed and the API returned HTTP 401. The [native run](../planning/evidence/dev081-local-quickstarts.json) verified cleanup.

## Typed retained-session workflow

The checked-in [Python session example](../../packages/clients/examples/session_history.py)
and [TypeScript session example](../../packages/clients/examples/session_history.ts)
use `client.session_history.pages/get` and `client.sessionHistory.pages/get`.
Supply the existing explicitly configured client; the examples never read a token,
create credentials or choose a workspace. They combine exact `runId`, `runState=Passed`
and `transactionState=Stop acknowledged`, follow the original cursor, then read each
exact attempt with an optional point-capture UTC range. Check the active catalog
supports both filters and the installed SDK exposes these additive helpers.

Issue only **read** with exact `sessionhistory.list` and `sessionhistory.get` for this
workflow. `inspect_sessions(lab, run_id, from_capture=..., to_capture=...)` yields
original detail dictionaries. `inspectSessions(lab, runId, {from, to}, signal)` yields
typed details. Missing energy or power remains None/null. A passed owning run and a
recorded stop are separate from live charging, complete metering and a passing gate.
Each page/detail is a fresh authorized observation, not one immutable multi-page snapshot.

The optional `inspect_run` / `inspectRun` report helper requires the separate exact
`runs.report` **export** operation and current entitlement. It downloads at most one
original report into memory after a matching attempt; it does not save a file. An
empty successful query returns None/null for that helper. It does not export individual
session measurements or borrow `sessionhistory.export` authority.

On revocation/expiry/stale cursor/source-bound failures, stop traversal and inspect the
structured LabError code/status/request ID privately. No revoked page is yielded, no
empty result is fabricated, and no report or mutation is automatically requested.
Already yielded details are older observations; do not relabel them as current.
Restore legitimate current access before explicitly starting a separate first-page query.
Do not log response bodies or credentials. The public [session guide](/docs/session-history)
publishes the exact same two executable source examples.

These new examples have controlled transport/type/public-snippet checks only. They do
not extend the historical real-account installation receipts above or claim a new
real-MFA/API/browser/OS/distribution run. See the focused
[example proof](../implementation/DEV-081-typed-session-examples.md).


## Export one selected session measurement range

The same checked-in Python and TypeScript examples now include independent
`export_measurements` / `exportMeasurements` functions. Use an **original attempt
ID** returned by session history, not the owning run ID. Supply both capture
boundaries explicitly as UTC Z timestamps (up to milliseconds), for example
`2026-12-28T00:00:00Z` through `2026-12-28T00:01:00Z`.

Python entry point:
`export_measurements(lab, original_attempt_id, from_capture=from_utc, to_capture=to_utc)`.
TypeScript entry point:
`await exportMeasurements(lab, originalAttemptId, {from: fromUtc, to: toUtc}, signal)`.
These call the typed `session_history.download_measurements` and
`sessionHistory.downloadMeasurements` helpers exactly once, using your existing
explicitly scoped client. They do not perform a preceding detail/list read.

Request **export** with the exact `sessionhistory.export` operation and a separate
current export entitlement. The read-only list/get grant and `runs.report` export
are different permissions; neither substitutes. If the original attempt ID is
already known, this function does not also require the example's list/get or
run-report operations. Use those only for their separate workflows.

The result contains exact original JSON bytes in memory, a safe suggested
filename, original scope, normalized range and returned/available point counts.
Python returns frozen metadata with immutable `data`; TypeScript returns frozen
metadata with an application-owned `data` byte array. Inspect `truncated`: true
means a partial projection, even if few points match the chosen range. Null
energy/power remains unknown and must not be rewritten as zero. The complete
attempt summary is not a range energy total or a passing run-report gate. Your
application chooses whether and where to save; the example never saves or logs.

A 401/403, expiry, source bound, malformed response or interrupted download raises
its SDK/transport error. No empty artifact, wider query, automatic retry, detail
fallback or run-report fallback is requested. A lost response does not prove the
server recorded no export audit. Inspect current legitimate access before an
explicit new request. TypeScript passes the caller's AbortSignal; Python retains
its existing synchronous request timeout and makes no instant-cancellation claim.

The focused `tests/session_sdk_examples_test.py` checks the exact published
functions against controlled transports, including rejected export and no
fallback. The public guide publishes those same files verbatim. This additive
example has no new live HTTP/IAM, entitlement, browser, native or installation
qualification; earlier receipts retain their original scope.

## Keep a session page query intact

The typed `client.session_history.pages(query)` and
`client.sessionHistory.pages(query, signal)` iterators preserve the original
run/station/state, limit and range selection across each original cursor. They
are lazy: advancing requests the next page; closing the Python iterator or
returning the TypeScript iterator stops without another request. Keep the same
explicit client scope. Independent iterators keep their own filters/cursor chain.

For a list query, `from`/`to` select the **original start-request capture time** of
each attempt. Whole seconds and fractions through milliseconds are normalized by
the API to UTC millisecond strings. Returned query bounds and each row's
`startCapturedAt` must agree with that selection. Bounds are inclusive; an omitted
opposite bound stays empty in the list response. This differs from a detail or
measurement-export range, which selects measurement points inside one attempt
and uses nulls for omitted bounds. It is not a run-finish-time filter.

Each page remains a current authorized observation. Counts may change between
pages; do not sum page denominators or claim one stable snapshot. An empty final
page after a cursor can still report nonzero matching records before that cursor.
Null energy/power is not zero. The SDK rejects changed range echoes, out-of-range
rows, a page larger than the original requested size (the existing API default is
25), or an empty page claiming a continuation cursor. A resumed cursor that
points to itself is rejected before yielding or fetching it again.

A revoked/expired/stale/source-bound third page stops just like a first-page
failure. Previously yielded pages remain older observations, not renewed access.
There is no automatic restart, wider query, duplicate submission, detail/export
fallback or empty-success substitution. After checking current legitimate access,
explicitly start a separate first-page query when appropriate. No new grants,
page/time/byte budgets or server behavior are introduced.

`python3 -I -B tests/sdk_session_pages_test.py` exercises three-page traversal,
query/response mutation, independent interleaving, inclusive/empty ranges,
resumed loops, third-page refusals and consumer stop with actual SDKs and
controlled transports, plus affected typed detail regressions. These checks do
not run live HTTP/IAM, server cursor SQL, native clients or an installed-package
matrix; existing historical receipts keep their original scopes.

## Read retained sanitized offline traces

The [retained trace SDK quickstart](retained-offline-traces.md) provides exact
Python/TS read-only examples for the existing `traceImports.list/get/export`
operations. It distinguishes the single truncated 200-record window from cursor
paging, verifies scoped retained bundle bytes against selected metadata, and
keeps export entitlement separate. It adds no raw payload processing, dispatch,
write/review/delete, live-account or installed-package qualification.

## Explicit human-account fleet steps

The [fleet client examples](fleet-client-steps.md) separate advisory preview,
original body/key preparation, explicit creation receipt, original-ID inspection
and failed-item revision retry. These endpoints require current human authority;
manual/service credentials cannot enable them merely by selecting the operations.
The examples do not issue human credentials, connect stations or retry writes
automatically. Their new proof uses controlled transports only.

## Local test-price reads and previews

The [local tariff SDK workflow](local-test-tariffs.md) reads exact StationTest
revisions and previews explicit decimal quantities or retained session costs.
It preserves Unknown as an unavailable price, separately from known zero, and
uses only existing read operations; no tariff write or protocol dispatch occurs.

## Synthetic authorization catalog reads

The [StationTest catalog workflow](synthetic-authorization-catalog.md) lists a
bounded local window and reads an exact immutable revision. Synthetic aliases,
expiry and cache policy remain definitions, not current permission or runtime
state. It uses only the existing two read operations and never admits a run.

## Original virtual model discovery

The [original model catalog workflow](original-model-catalog.md) uses existing
read-only discovery and detail operations, preserving the exact selected
revision, definition hash, source and limitation claims. It does not create a
model, configure a station, activate a connection or fetch an OEM inventory.

## Private virtual-site reads

The [local sites workflow](local-sites.md) preserves supplied coordinates,
partial-source denominators and the exact query on an explicit continuation or
restart. Current detail can guard the selected revision; personal favorites stay
human-only, and no external map, geocoder or write operation is invoked.

## Retained station investigation

The [station investigation workflow](station-investigation.md) reads one original
virtual station with source-labelled configuration, current versus historical
network observations and newest-ten run metadata. It preserves expiry and null
telemetry, validates scoped links, and never follows a link or issues a command.

## Independent local health observations

The [internal health SDK workflow](local-health.md) preserves source times,
unknown/degraded/historical status, bounded station/problem subsets and zero
configured delivery. It constructs only local scoped references and performs no
probe, notification, connection or command follow-up.

## Committed redacted trace searches

The [local trace SDK workflow](local-traces.md) keeps original filters and one
snapshot's first/previous/next positions, retention gaps and exact frame return
context. It preserves correlation/source-time uncertainty without uploads,
event polling, retries, commands or a hidden broader search.

## Coherent private run-evidence inspection

The [included-evidence SDK workflow](run-inspection.md) requests one original run
with its private Inspection manifest. It separates recorded results, source
inventory, recording completeness and qualified gate, without report downloads,
new grants or fallback after expiry.

## Explicit original run-event batches

The [run events SDK workflow](run-events.md) reads one original scoped run and
continues only on explicit request with its opaque cursor. It preserves bounded
retention gaps, recorded termination and cleanup facts without polling, actions,
state inference or report downloads.

## Original immutable suite reads

The [local suite SDK workflow](suite-reads.md) explicitly pages the scoped retained
inventory and reads one captured original revision. It preserves authored typed
inputs and lineage without selecting latest, resolving cases, submitting runs or
retrying rejected cursors automatically.

## Original case catalog and latest/history reads

The [original case SDK workflow](original-case-results.md) checks the finite
project catalog and preserves a selected case's latest run separately from its
bounded history. Metadata consistency is labelled independently from evidence,
manual review and current gate; no write, polling or historical-pass fallback occurs.

## Read-only schedule/tick observations

The [schedule SDK workflow](schedule-reads.md) reads bounded scoped schedules and
recent original tick/run references. It keeps admission separate from execution,
retains absent links and explicit inventory boundaries, and performs no scheduling,
activation, polling, recovery write or automatic follow-up.

## Independent internal target reads

The [internal target SDK workflow](internal-target-reads.md) reads exact original
revisions under separate legacy and approved 201 namespaces. It verifies scoped
metadata fingerprints and preserves inventory limits without connecting, admitting,
activating or falling back between protocols.

## Original retained session-cost reads

The [session-cost SDK workflow](session-cost-reads.md) lists bounded original
estimate metadata and reads an explicitly selected sealed test-cost observation.
It preserves decimal strings and unavailable pricing without repricing, preview,
export, writes or treating cost as a passing-run gate.

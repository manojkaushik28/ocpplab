# DEV-081 executable typed session examples

The public `/docs/session-history` guide and the checked-in SDK quickstart now use the actual additive typed session helpers. Existing station-list setup examples and historical installed/native receipts remain unchanged. This delivery changes no API, catalog, schema, SDK implementation, build, distribution or credentials.

## Scope and entry points

- Python: import `inspect_sessions` and `inspect_run` from the checked-in `packages/clients/examples/session_history.py` in your application. Pass an explicitly configured `evcharginglab.Client` and original run ID. `inspect_sessions(..., from_capture=..., to_capture=...)` yields typed original detail dictionaries.
- TypeScript: import `inspectSessions` and `inspectRun` from `packages/clients/examples/session_history.ts` into your TypeScript application with `@ev-lab/client` configured. `inspectSessions(client, runId, {from,to}, signal)` is an async generator of `SessionHistoryDetail`.

These functions do not create a client, inspect environment credentials, choose a private workspace or start requests just by importing the module. Your application owns the client, explicit call and any saving/logging. Check that the active server supports the selected transactionState/runState filters and that your installed SDK exposes the typed helpers.

The read workflow needs exact `sessionhistory.list` and `sessionhistory.get` read operations. It iterates all original cursor pages under the combined runId/Passed/Stop acknowledged filters, then gets each exact attempt using only the selected measurement range. A run can have multiple attempts. Each read is a fresh current-authorized observation rather than a stable whole-history snapshot. Unknown energy/power stays None/null; a passed owning run or acknowledged stop is not live charging or a complete passing evidence gate.

The optional `inspect_run` / `inspectRun` helper retains the previous separate run-report purpose but now uses typed paging. It needs exact `runs.report` export and current entitlement, downloads once after the first matching attempt, and returns an in-memory artifact. A successful empty query returns None/null without an export. It does not request the separate session measurement export, save a file or promote a blocked report.

## Errors and privacy

Revocation (401/403), source expiry (410), stale cursor (400) and source/projection bounds (503) propagate as structured LabError. They are not caught into an empty result, automatically retried, replaced by broader filters, or followed by a report request. Already yielded details are older observations, not newly authorized data. Stop iteration and restore legitimate access before explicitly beginning a new first-page query. Tokens, response bodies and private evidence must stay out of logs.

The public generator reads exactly the two named original example files for its existing session code blocks. It does not scan a directory/tree or publish tests, credentials, private documents or normative protocol files. A focused assertion compares both rendered public snippets byte-for-byte (after HTML escaping) with the executable sources.

## Reproducible qualification

```sh
python3 -I -B tests/session_sdk_examples_test.py
node node_modules/typescript/bin/tsc -p tests/fixtures/session_examples/tsconfig.json
```

Twelve Python and twelve TypeScript controls run these exact functions with actual SDKs and controlled urllib/fetch. The previous eight read/report controls per language remain, with four new measurement-export controls per language. They exercise filtered two-page→exact detail, normalized range, null gaps, next-page revocation, 401/expiry/stale/bound refusal, empty success, optional one-time report and denied report, pre-abort, wrong detail scope, and exact public snippet publication. The clients are physically sourced from this checkout, not mocked facades. The fixture additionally checks isolated emitted/copy package imports. No service or network runs.

The fixed Node 22.23.2 path/hash and Python executable are recorded; existing owned-child helpers enforce 15-second stages, sustained 1 GiB floor and group cleanup. Fresh `.local/qualification/dev081-session-examples-*` reports bind source hashes and retain controlled stage logs. The current focused wrapper also runs fixture/package strict TypeScript and all four existing public-guide regressions; no full site build is needed. No full site build, browser, real account/credential, native process or registry/package distribution is included; historical real-MFA/install receipts are not reattributed. The remaining runtime/OS, actual public/browser/current-IAM and wider DEV-081 acceptance stay separate.


## Explicit measurement export example

The same source files now add independent Python
`export_measurements(lab, attempt_id, *, from_capture, to_capture)` and TypeScript
`exportMeasurements(lab, attemptId, {from, to}, signal)` functions returning the
existing typed `SessionMeasurementDownload`. Both capture boundaries are required
by these examples. The original attempt ID comes from a session row; it is not
replaced by a run ID, latest attempt or broader query.

These functions call only `sessionhistory.export` through the existing typed
SDK download helper. That exact export operation and separate current export
entitlement are needed. Read-only list/get and `runs.report` are separate grants.
The functions do not list/get first, save a file, retry, or fall back to a run
report. The application receives original JSON bytes, normalized range and actual
returned/available/truncated metadata. Nulls remain unknown, a true truncation
flag remains partial, and the attempt summary is not a range energy total or a
complete passing report. Metadata does not reauthorize future use or reads.

The four additional controls per language execute these actual published
functions: exact range/bytes and partial/null preservation; 403/410/503 structured
refusal with no fallback; wrong returned range; and original transport uncertainty
with no retry (plus TS pre-abort without token/fetch). The existing source/snippet
identity assertion covers the new functions too, and the affected guide tests
verify navigation/operation anchors and keep the old report calls usable.

The local SDK quickstart explains the new arguments and limitations and now links
to the actual `/docs/session-history` public route. Public copy states grant and
entitlement separately. No API, SDK implementation, contract, generated catalog,
credential behavior, service, network, browser, native build or full site build
changed or ran. The earlier read/report and live installation evidence retain
their original scopes; the additional export example proof is controlled only.

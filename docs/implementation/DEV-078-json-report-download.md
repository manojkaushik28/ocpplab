# DEV-078 scoped JSON report downloads

The Python and TypeScript clients now prepare a JSON run-report download in memory through one existing `runs.report` export request. Existing `call`, `runs.report`, JUnit, waits and cancellation interfaces remain intact. There is no new API operation, credential, grant, request, redirect allowance, retry, filesystem write or automatic browser save.

## Use

```python
artifact = client.runs.download_report(run_id)
# Equivalent: client.download_run_report(run_id)
print(artifact.file_name, artifact.media_type, artifact.gate)
# Only after explicitly choosing your own path:
# Path(chosen_path).write_bytes(artifact.data)
```

```ts
const artifact = await client.runs.downloadReport(runId, {signal});
// Equivalent: client.downloadRunReport(runId, {signal})
console.log(artifact.fileName, artifact.mediaType, artifact.gate);
// Explicit browser/file saving is owned by your application.
```

Both return typed metadata for the original requested run, workspace/environment, `run-<id>.json`, `application/json`, exact UTF-8 response bytes, gate and evidence-complete flag. Python's frozen `RunReportDownload` holds immutable bytes. TypeScript returns frozen metadata and a fresh caller-owned Uint8Array; callers can edit that local buffer, so it is not a signed or immutable evidence proof. No server-provided filename or URL is followed.

The helper uses the same current token callback, scoped endpoint, export entitlement, Python request timeout, TypeScript AbortSignal and unchanged five-MiB `runs.report` response ceiling. It accepts only valid bounded resource IDs. It parses supported JSON, checks schema version 1, redacted=true, original export-manifest revision/kind, run ID and requested scope, and consistent gate/evidence metadata. The requested scope is captured before awaiting the request and cannot be relabelled by later caller configuration mutation. Wrong/missing/inconsistent metadata, invalid UTF-8/JSON and cap-plus-one fail without a download artifact. Exact original bytes are retained rather than pretty-printed or reserialized.

These are binding and supported-version checks, not a replacement for the full server report/evidence validator or a claim that every captured frame/assertion is complete. Blocked reports and incomplete evidence remain inspectable. A report receipt or local save is not a passing test; use the existing complete-pass gate and inspect the actual report. Unknown future report versions are refused by this helper until qualified. The existing generic/JUnit interfaces retain their original behavior; no XML parser or JUnit identity validation is introduced.

Current 403/410 and other API errors keep their code/status/request ID; no empty report or stale success is fabricated. TypeScript pre-abort avoids token access and fetch; in-flight abort discards partial bytes and releases its reader. Python's synchronous transport retains its existing timeout and has no new claim of instantaneous cancellation. A failed download does not cancel or repeat the run. Explicitly retrying a read makes a new currently authorized export preparation, not a historical snapshot or proof the previous local file save succeeded.

## Focused verification

```sh
python3 -I -B tests/sdk_report_download_test.py
python3 -I -B tests/sdk_observation_recovery_test.py
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc -p tests/fixtures/sdk_report_download/tsconfig.json
```

Eleven Python and ten TypeScript report cases pass with actual client code, controlled urllib/fetch, and standard Web Streams. They cover one exact scoped GET, original UTF-8 bytes, wrong run/scope/kind, unsupported/unredacted/inconsistent metadata, current denial/expiry errors, malformed UTF-8/JSON, cap-plus-one, pre/in-flight abort, caller scope mutation, existing JSON/JUnit behavior and no accidental station-resource→run download. The 38 earlier wait/cancellation controls also pass against this current source because both helpers share request handling. Global and fixture strict TypeScript pass.

The permanent wrapper additionally emits/imports the TypeScript package in isolated output and imports a physical copy of the Python package. Node 22.23.2 is selected by fixed path/hash; Python and source hashes are recorded. All child groups use the existing bounded helper with 15-second stages and sustained 1 GiB floor. An initial fixture invocation used an incorrect copied path and the next found a Python syntax spacing error; both first artifacts remain separate. No product/API expectation was widened to pass them.

No real credentials, sockets, service, remote connection, browser, native build or normal output replacement is used. Fresh receipts live under `.local/qualification/dev078-report-*`. Actual current-IAM HTTP, full response models, all report/download operations, published wheel/npm install and every runtime/OS remain unqualified. Integration needs only the two owned client modules and new tests/guide; generated catalog artifacts, shared API/contracts/migrations and distribution are unchanged.

## Native client check

The [local-v1.34 check](../planning/evidence/dev049-dev078-native-integration.json)
used an explicit read and export grant in a disposable workspace. Each SDK
downloaded the JSON evidence for the original internal run and checked the
run identity, passing gate and complete evidence. After revocation both
helpers returned HTTP 401. The test retained the report bytes in memory.

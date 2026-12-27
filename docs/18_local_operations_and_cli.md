# Local operations and native developer CLI

**Description:** This guide explains the working trace search, health, retention and native command-line features. It defines what is observed, what expires, which permissions apply and how automation consumes actual run gates.

Status: Local subset implemented with Perry 0.5.1665. Full R0/R1 acceptance, released SDKs/MCP, hosted developer authentication and additional product features remain pending.

## Investigate retained protocol evidence

Open Protocol traces in the local workspace. Search by run identifier, station identifier, action, direction, message identifier, connection epoch, captured-time range or schema verdict. Times use explicit UTC ISO strings. Unknown/duplicate filters and invalid dates are rejected. The API is `GET /v1/workspaces/{workspace}/environments/{environment}/traces`.

Results show capture time separately from a source timestamp when supplied, the schema verdict, and matched request/response latency when available. Matching is scoped to the same run, connection epoch and message identifier. A missing or clock-inconsistent match has no latency value; an unmatched payload does not become a successful response. These wall-time capture intervals are not physical charger performance certification.

Each frame link opens the actual run and expands that frame. Related-request links open its correlated CALL. Return to filtered traces preserves the query. Results sort by descending capture sequence with a fixed high-water mark. Opaque one-hour development cursors bind principal, environment and filters; new captures do not enter later pages. Retention may remove rows while paging, and expired evidence is never included.

## Read health from observations

The Health screen requests the scoped `/health` snapshot. API/database health comes from the completed authorized query. The current worker writes a durable heartbeat; no heartbeat is Unknown, and one older than the local 15-second freshness window is Stale. An explicitly disabled runner is Unavailable.

The protocol row describes the **last response observation**, not continuous charger uptime. Its local freshness window is 120 seconds, matching twice the internal reference's 60-second heartbeat interval. No observation is Unknown; a fresh valid response is Healthy; a fresh schema failure/protocol error is Degraded; old evidence is Stale. The compact last-observation metadata survives payload expiry so a previously observed path does not silently revert to never-observed Unknown.

The screen also shows scoped queued/running/recovering counts and at most 20 recent problem runs. Run IDs deduplicate these local alerts. External notification delivery and acknowledgement workflows are not configured. UI refresh is manual and independent of path health. External CSMS and OCPI health remain unavailable until those services are selected and implemented.

Freshness windows, heartbeat sampling, maintenance cadence and batch sizes are local implementation settings. They do not change the user-approved workload limits or establish a hosted SLA.

## Apply the approved retention policy

The Settings screen reads `/retention`. Approved values remain read-only: seven days for evidence and 90 days for audit. Evidence ages from terminal run completion. Read and export endpoints enforce expiry immediately, even if physical cleanup has not run yet.

After expiry, the run configuration, execution outcome and historical check titles/verdicts remain. Captured frames, expected/actual evidence and frame links are removed. Run detail shows `evidenceState: Expired`, retains `recordedGate` and exposes a current Blocked gate. Frame/report downloads return HTTP 410 with `EVIDENCE_EXPIRED`; neither an old Passed execution nor an idempotent creation retry restores the evidence.

Scheduled retention runs without browser activity every 60 seconds, processing up to 100 terminal runs and 5,000 old audit rows per environment per sweep. Running/queued work is excluded. The purge and its statistics commit together. Settings shows eligibility and the last completed sweep. Administrators may request an immediate fixed-policy sweep via `POST /retention/sweep` with an empty JSON object; Operator/Viewer are denied. There is no arbitrary date override or fresh-data clear action. Application access cannot revoke report copies already saved outside the service.

`LAB_RETENTION=off` is a local test/debug option. It disables scheduling, not read-time expiry enforcement or role checks. Integration tests use a separate synthetic database and explicit maintenance fixtures.

## Build and use the native CLI

The CLI is TypeScript compiled to a native Perry executable; it does not replace the Perry backend with another runtime. The current host platform is tested; no cross-platform binary release or package publication is claimed.

```sh
npm run cli:build
.local/native/lab --help
.local/native/lab context
.local/native/lab health
.local/native/lab settings
.local/native/lab stations list --limit 10
.local/native/lab suites list
.local/native/lab runs list
.local/native/lab traces list --action MeterValues --direction in
```

The native API must be running. Fixture default scope is `pilot/local` on port 8792; real credentials require explicit workspace/environment IDs. Override with `--workspace`, `--environment` and `--port`. The destination is fixed to IPv4 loopback HTTP; redirects are not followed. Fixture commands require an explicit `--as viewer`, `--as engineer` or `--as admin` selector and a fixture-enabled API. Each such invocation creates an in-memory development session and attempts logout before exit. Real-account commands instead require explicit context and a CI service token or the macOS sign-in flow in [developer login and credential storage](58_developer_login_and_keyring_contract.md). Secrets are not printed or stored in plaintext. OS-stored credentials and fixture identities are never combined.

Create operations require one bounded JSON document from a regular file or stdin (`--file -`) and an explicit idempotency key. Reuse the original file/key when recovering a response loss; the CLI never invents a replacement key or blindly retries a mutation.

```sh
.local/native/lab stations create --as engineer --file station.json --key local-station-001
.local/native/lab suites create --as engineer --file suite.json --key local-suite-001
.local/native/lab runs create --as engineer --file run.json --key local-run-001 --wait
```

Station input uses `identity`, `modelRevisionId` and `targetRevisionId`. Run input uses the actual saved `stationId`, `suiteRevisionId` and integer `seed`. Suite input follows the [local execution format](17_local_execution_delivery.md). An energy assertion requires an earlier metered observation; unobserved zero energy cannot create a passing evidence check.

```sh
.local/native/lab runs get --id ACTUAL-RUN-ID
.local/native/lab runs watch --id ACTUAL-RUN-ID --timeout 60
.local/native/lab runs frames --id ACTUAL-RUN-ID
.local/native/lab runs cancel --as engineer --id ACTUAL-RUN-ID
.local/native/lab runs report --as engineer --id ACTUAL-RUN-ID --format json
.local/native/lab runs report --as engineer --id ACTUAL-RUN-ID --format junit
```

Replace `ACTUAL-RUN-ID` with a returned ID. JSON is the default stdout format; diagnostics/errors use stderr. JUnit report output is XML. Create without wait reports accepted work, not a passing CI gate. Watch/create-with-wait use exit **0** only for complete Passed execution, Complete cleanup, current Passed gate and present required evidence references; exit **1** means a known nonpassing result; exit **2** means validation/access/dependency failure or no complete result before the watch deadline. Watch timeout and stopping a client do not cancel the durable run; use the explicit authorized cancellation command.

## Verification and remaining developer work

Native integration checks cover trace filters/correlation/pagination, health Unknown/fresh/Stale, alert deduplication, immediate expiry, scoped physical purge, scheduled cleanup, historical-outcome preservation, and CLI context/read-only denial/idempotent creation/positive and negative gates/JUnit/watch timeout/cancellation. The browser checks verify actual health and retention values, filtered trace-to-frame navigation and return context, and responsive operational layouts.

The local CLI now shares the implemented operation catalog and supports native browser consent/macOS encrypted storage, explicit CI precedence, JSON/human output, bounded file/stdin and generic operation calls. Repository SDKs, read-only MCP, managed skills and disabled-by-default ADK insight have their own contracts. Released installers, additional OS providers and full every-client/release acceptance remain separate tasks. The [backlog](15_development_backlog.md) and [developer contracts](16_developer_delivery_contracts.md) retain those obligations; their complete DX cases are not declared Passed by these local tests.

## Bounded inputs and readable output

Use `--output human` for terminal inspection; JSON remains the default for scripts. `--schema` always returns the exact JSON operation catalog without account/keyring access. Help accepts `--output human` and command-specific help such as `runs watch --help`. Unknown or duplicate options fail explicitly. Errors use stderr and retain safe API code, request ID, status, retryability and field diagnostics where available.

```sh
.local/native/lab --help --output human
.local/native/lab stations list --as viewer --output human
.local/native/lab stations create --as engineer --file - --key ORIGINAL-KEY < station.json
.local/native/lab call --as viewer --operation stations.list --file - < query.json
```

For the generic example, `query.json` can contain `{"query":{"limit":"20"}}`; query values are strings. Calls accept only the released operation’s id/query/body/original idempotency key, with the catalog body schema checked before authentication. Stdin must contain one UTF-8 JSON document and reach EOF within five seconds. Ordinary bodies are bounded to 16 KiB; private offline frame validation retains its existing 65 KiB body limit. Named inputs must be regular files, with no symlinks or device/FIFO input.

Human output includes item summaries and separate run qualification, neutralizes terminal control characters and discloses truncated display. Full machine output uses JSON. JUnit exports stay XML even with human output selected. No mutation automatically retries; a watch timeout does not cancel a run. See [the CLI input/output contract](59_discoverable_cli_contract.md).

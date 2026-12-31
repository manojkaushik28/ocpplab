# Filter session history by observed transaction state

**Description** Find an original virtual-session attempt by the retained start or stop exchange, then inspect its measurements and return to the same filters.

## Session history

Open `/w/{workspace}/e/{environment}/sessions` and choose **Observed transaction state**. Combine it with **Owning run state**, exact station or run ID and the start-capture range. Choose **Apply session query**. For example, a Passed run can still have a missing stop acknowledgment. The original exchange determines the transaction state.

- **Start failed**, **Start rejected**, **Start unconfirmed** and **Start acknowledged** distinguish an error response, a rejected start, an unresolved exchange and a confirmed start.
- **Stop failed**, **Stop unconfirmed** and **Stop acknowledged** reflect the original stop exchange and retained register checks.
- **No retained stop acknowledgment** identifies an accepted start without a retained stop request after the owning run has left its queued or running state.

An acknowledged start alone does not establish current charging. Missing energy and power remain unknown. The matching count covers all retained attempts satisfying the query. The loaded count covers the current page. A retry repeats the submitted filters and cursor. **Inspect session** keeps the list query for **Return to session query**. **Reset session filters** clears both state selectors.

## API and compatibility

An example request is `GET /v1/workspaces/{workspaceId}/environments/{environmentId}/session-history?runState=Passed&transactionState=Stop%20failed&limit=25`. The optional `transactionState` accepts the eight exact labels above. Omission preserves the previous query echo and SQL path. The DTO stays at `local-session-history@1`. Detail and export accept measurement ranges only.

The combined filters bind the opaque cursor to the requesting principal, workspace, environment and authority. A changed or omitted filter cannot adopt the cursor. Each page represents a fresh observation. The source remains simulated OCPP 1.6J retained evidence with `physicalSessions: false`.

The filtered path reads eligible starts and original exchanges in one scoped statement. It projects each run once using the existing session projection, counts matching attempts before keyset paging and rechecks all contributing parents, retention and current operation authority. Results exceeding 4,096 eligible starts, 4,096 session frames or 16 MiB of serialized frame wire input fail with `EVIDENCE_LIMIT`. Narrow the station, run or start-capture range to obtain a complete count. No schema migration or new grant is required.

## Focused verification

Run the following checks with the repository's Node dependencies installed.

```sh
python3 -I -B tests/session_states_test.py
python3 -I -B tests/session_filters_test.py
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc -p tests/fixtures/session_filters/tsconfig.json
```

The 29 scenarios exercise the actual query parser, handler, original exchange projection, cursor map and console controls with controlled database, authority, HTTP and DOM ports. The 20 existing run-state checks cover the previous list path. The state fixture writes source pins, process results and logs to `.local/qualification/dev049-states-*/report.json`.

The [native local-v1.34 workflow](../planning/evidence/dev049-dev078-native-integration.json)
used a Keycloak MFA administrator and an internal OCPP 1.6J run. PostgreSQL
returned one acknowledged stop and zero failed stops. The earlier local-v1.33
request retained its original query shape. An unknown state and a detail
request with the list-only filter both returned HTTP 400.

Chrome at 200% zoom applied the two filters, reset them and retained keyboard
access to the result table. Both SDKs read the same matching session. Larger
datasets, wider role coverage and assistive technology remain
open.

## Return after sign-in

An administrator can reopen a filtered list or an original attempt link after
sign-in. The return path includes the selected measurement range and the
same-workspace, same-environment list query. A malformed filter, repeated
field or cross-workspace return falls back to `/platform`. The console
requires a current browser session before navigating.

The [controlled sign-in checks](../planning/evidence/dev049-session-return.json)
used development mode. In a [separate native run](../planning/evidence/dev049-dev078-session-links.json),
Chrome opened an original attempt link at 200% zoom, completed Keycloak MFA
and restored the selected measurement range. **Return to session query**
reopened the same workspace with **Passed** and **Stop acknowledged** selected.
The browser then showed zero failed stops, one acknowledged stop and the
original attempt after reset.

## Restart a rejected page

When the service rejects the page cursor, the list marks the previous count
and rows stale. Choose **Restart from first page** to request a fresh count
with the same station, run, observed state, owning state, capture range and
page size. This action removes the expired cursor. A temporary service
failure still offers **Retry session query** with the original cursor.

The [cursor checks](../planning/evidence/dev049-cursor-recovery.json) used
a controlled clock. A cursor worked just before one hour and expired at the
hour boundary. The 1,001st outstanding cursor evicted the oldest entry.
Both rejected requests stopped before database access. Chrome at 200% zoom showed
visible keyboard focus on the restart action. With controlled HTTP responses,
the original filters survived and the fresh count changed from two to one.

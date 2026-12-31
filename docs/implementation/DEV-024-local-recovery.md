# Recover an interrupted trace investigation

**Description** Investigators can stop a slow read, retry the same saved page and return to an original frame without losing the selected run or changing the search.

## Use the trace view

Open **Protocol traces** at `/w/{workspace}/e/{environment}/traces?runId={runId}&mode=paused` in a workspace that supports trace snapshots. Enter the run identifier and any additional filters, then choose **Search evidence**. Open **Next page** and select a frame. **Return to filtered traces** restores that page and its filters.

- During a slow read, choose **Stop read**. A transient failure or interruption offers **Retry same page** with the existing cursor. A first search without a cursor offers **Retry search**. A retry runs in paused mode and preserves the submitted filters even if the form has unsaved edits.
- If a saved cursor expires or becomes unavailable, choose **Start a new search with the same filters**. The new observation begins on the first page. Missing retained entries remain visible as a gap in the original search.
- **Resume live** starts with a new run-scoped event checkpoint. **Pause updates** interrupts an active live read. If evidence arrives while a row has focus or text is selected, **Show new evidence** keeps the prior table available until the investigator requests a refresh.
- A failed background page read stops updates and keeps the previous observation. **Refresh latest** explicitly starts a fresh observation. An event outage retries the same checkpoint with bounded backoff. An event gap requires a fresh search.
- Loss of access clears protected rows and stops polling. After access is restored, choose **Refresh latest** or select another workspace. Restoring a page from browser history after leaving the investigation requires **Reopen this search**.

## Implementation and verification

The snapshot view mounts before the initial trace read. Its single active operation passes an abort signal through the authenticated request boundary. Only the current connected view can commit a result or change the address. A late completion after cancellation, access loss or navigation is ignored. Each page must match the requested cursor and selected run. The server remains responsible for current authorization, expiry and retention.

Run `python3 -I -B tests/trace_recovery_ui_test.py` with the repository's Node dependencies installed. The runner checks strict TypeScript, bundles the actual trace handlers with controlled DOM, HTTP and authorization ports, and exercises 25 scenarios. It records source hashes, outputs and process cleanup in a fresh `.local/qualification/dev024-ui-*/report.json`. Run `node node_modules/typescript/bin/tsc --noEmit` for the project check.

The original intermittent DEV-023 stall has no established cause. The existing module watchdog covers loading before the trace view mounts. These scoped checks cover the mounted trace lifecycle. Browser behavior, native service integration, actual zoom, complete accessibility and release acceptance require separate verification against the changed source.

## Sign-in and saved-page recovery

A [disposable native Perry and Chrome check](../planning/evidence/dev024-native-trace-recovery.json)
found that the sign-in return policy rejected the documented paused mode.
It now accepts `paused` and `live` for trace links and nested frame return
links. Unknown or duplicated modes still fail validation. Sixteen focused
checks covered the route policy.

After signing in through Keycloak, the administrator stopped the initial
read and retried the same search. The next-page request failed. **Retry same
page** used the original cursor and displayed the next five frames. The
two pairs of requests matched exactly. The run retained all 20 frames.
The table remained keyboard-focusable at 200% Chrome zoom with reduced
motion. The earlier intermittent loading stall has no established cause.

# DEV-022 — Review cancellation and cleanup separately

Open **Test runs** and select a queued or running run. An Operator who owns the run or an Administrator can request cancellation. A Viewer can inspect the same run. The [termination contract](../43_run_termination_and_cleanup_contract.md) describes the original execution cause, the shared 30-second cleanup deadline and recovery.

**Cancel run** checks the current account, environment and role before submitting one request. Cancellation and refresh stay disabled while the original response is pending. A recorded cancellation can still have cleanup in progress. A queued cancellation can finish immediately. If the run already finished, its original result remains visible.

When a response is missing, rejected or inconsistent, use **Refresh results**. Press Shift+Tab from the message to reach the button. A fresh observation can confirm the original request or show that no cancellation is recorded. Only a new explicit action can submit another request. A changed account or unavailable run clears the prior details and offers **Reload this run**.

The **Execution and cleanup** section keeps the first recorded cause and time separate from the cleanup result and recovery reason. A later cancellation preserves an earlier failure. Uncertain cleanup does not establish that a stop was acknowledged.

## Controlled checks

The [browser fixture](../../tests/fixtures/cancel_recovery_zoom/owner.py) mounts the actual run page with controlled account, role and run responses. It intercepts the exact cancellation endpoint and verifies the empty JSON body. No real cancellations or protocols are dispatched.

```sh
node node_modules/typescript/bin/tsc --noEmit
python3 -I -B tests/workflow_draft_recovery_test.py
EVLAB_CANCEL_RECOVERY_ZOOM=root-slot-approved python3 -I -B tests/fixtures/cancel_recovery_zoom/owner.py
EVLAB_RESULT_ZOOM=root-slot-approved python3 -I -B tests/fixtures/result_zoom/owner.py
```

TypeScript and the workflow draft checks passed. Chrome 159.0.8154.113 passed 50 cancellation checks, including 17 visible focus checks, and the separate result fixture passed 19 checks. At 200% browser zoom with reduced motion, a 1280 × 900 window yielded 640 CSS pixels, device pixel ratio 2 and visual viewport scale 1. Both sampled layouts fit the viewport.

The browser exercised duplicate activation, an interrupted response, conflicting run and cause, a rejected submission, a denied request, role and identity changes, uncertain cleanup, an acknowledged cancellation, queued cancellation and an already-finished run. It issued 154 controlled GETs and 11 deliberately intercepted POSTs. No automatic retry, unapproved request, runtime exception or protocol failure occurred.

Both ports closed, the disposable profile was removed and the source pins stayed unchanged. The local receipt is `.local/qualification/dev022-cancel-zoom-_p3yo1ge/report.json` with SHA-256 `ff1459fa1514dc4c0cab9b1f890237968d0cce1229efcb9bc74b6fa02378fd01`.

The run covers the mounted UI. Live cancellation, protocol effects, worker recovery, real authorization and full accessibility remain outside this check.

# Original case history and independent review recovery

**Description** EV Lab shows the latest and historical runs for the selected original regression case. An independent Administrator can record a capture review and recover from an uncertain result without creating a second decision.

## Inspect the selected case

Open **Test suites** at `/w/{workspace}/e/{environment}/suites` and choose **Inspect case evidence**. The original case and catalog revision must match the response and every run in the bounded history. A later selection supersedes an earlier request. An empty result shows an unqualified case. A failed read offers **Retry case history**. Access denial clears previous links and asks the reader to refresh the catalog.

## Record a review or withdrawal

Open the selected run at `/w/{workspace}/e/{environment}/runs/{runId}`. For the original internal charging case, a human Administrator with MFA, independent of the run creator, can inspect the retained original evidence. For **Confirmed**, enter the request and reply frame numbers for start, meter and stop, then provide a reason. The service checks authority, current revision and evidence.

An uncertain response leaves the original fields locked. **Retry unchanged request** uses the same request body and idempotency key in this mounted form. A revision conflict or access denial requires a fresh read before another submission. A confirmed event must match the expected check, decision and next revision. If the refreshed record is older, the stale form is removed. If refresh fails, the page reports the recorded event and asks the operator to inspect the current gate.

An Administrator can withdraw a current confirmation. Withdrawal preserves history and blocks qualification. Expired evidence has no review controls, review reasons or frame links.

## Controlled verification

Chrome 159.0.8154.113 passed 36 mounted checks at 200% browser zoom with reduced motion. Four layouts fit a 640 CSS pixel viewport at device pixel ratio 2 and visual viewport scale 1. Six keyboard focus checks passed.

The fixture used the original catalog and selection policy with controlled run and review responses. It covered superseded requests, a wrong case, a foreign history row, empty history, denial, retry, Viewer and creator restrictions, stale review revisions, a lost response, a wrong receipt, a stale refresh, expiry and a failed refresh after withdrawal. All six POSTs were intercepted. Two simulated events were recorded. The browser closed both ports, removed the profile and retained unchanged source pins.

Strict TypeScript and all 29 existing workflow draft recovery tests passed. DEV-043 remains Partial. This check did not exercise real MFA, persistence, live execution or complete accessibility acceptance.

## Repeat the checks

```sh
python3 -I -B tests/workflow_draft_recovery_test.py
EVLAB_CASE_REVIEW_ZOOM=root-slot-approved python3 -I -B tests/fixtures/case_review_zoom/owner.py
```

Use an isolated checkout with the Node dependencies, Chrome on macOS and at least 1 GiB free. The browser report is written to `.local/qualification/dev043-zoom-*/report.json`.

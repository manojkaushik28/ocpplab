# Suite revision recovery and run preparation

**Description** Operators can review the requested saved revision, keep an edited draft after an uncertain save and prepare a run with the confirmed revision. The browser check covers the local OCPP 1.6J suite editor.

## Save and recover a revision

1. Open **Test suites** at `/w/{workspace}/e/{environment}/suites`. Choose **Create revision** and check the parent above the editor. The editor and saved-definition export require the requested revision ID and a matching definition. A wrong response leaves the current draft intact.
2. Edit the name, workflow or reference fixture. **Validate draft** checks the current input. A late result cannot replace a newer save result. **Save immutable revision** sends the current draft against the chosen parent.
3. If confirmation is unavailable, check saved revisions before changing the draft. Retrying the same request in the same mounted form reuses the original idempotency key. A wrong successor ID leaves the tab draft available. A confirmed save clears the published draft and remains visible if refreshing the list fails.
4. After a successful refresh, use **Open test runs** to visit `/w/{workspace}/e/{environment}/runs`. Select the exact saved revision and virtual station before starting. The link opens preparation only. A refused admission keeps the selections available.

## Controlled verification

Chrome 159.0.8154.113 passed 28 mounted checks at 200% browser zoom with reduced motion. Five layouts fit the 640 CSS pixel viewport at device pixel ratio 2 and visual viewport scale 1. Seven keyboard focus checks passed.

The fixture rejected a mismatched detail and export. A simulated lost save response, wrong-family receipt and correct receipt used the same body, parent and key. The saved revision `heartbeat@2` was selected by keyboard alongside `heartbeat@1`. The controlled admission refusal kept the selected station, revision and seed. A separate new suite save succeeded before a simulated list failure.

All six POST requests were intercepted locally. The fixture simulated two saved revisions and refused the single run request. No real publication, execution, account access or API service was involved. Both ports closed, the disposable profile was removed and the source pins stayed unchanged. The 29 existing workflow draft recovery tests also passed.

## Repeat the checks

```sh
python3 -I -B tests/workflow_draft_recovery_test.py
EVLAB_SUITE_ZOOM=root-slot-approved python3 -I -B tests/fixtures/suite_zoom/owner.py
```

Use an isolated checkout with Node dependencies, Chrome on macOS and at least 1 GiB free. The browser report is written to `.local/qualification/dev019-zoom-*/report.json`. DEV-019 remains Partial pending the broader authoring, native execution and accessibility checks.

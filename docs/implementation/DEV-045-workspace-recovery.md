# Recover an OCPP 2.0.1 run investigation

**Description** Inspect an original run, retry its exact result or retained frames and distinguish an unavailable observation from a verified current result.

## Recover a scoped investigation

Open `/w/{workspace}/e/{environment}/ocpp201`, choose **Runs**, then **Verify current result**. The list describes recorded metadata. The result panel separately shows the current evidence gate, historical outcome and cleanup.

- When switching runs, the workspace clears the previous result, frame actions and retained payloads. If the selected result cannot be loaded, **Retry this exact run** remains available with the requested ID.
- **Inspect retained original frames** loads the current scoped frame inventory. A repeated request waits for the active read to finish. A response for the prior selection cannot replace the new investigation.
- A failed read of the same run marks earlier observations stale. **Refresh this current result** rechecks that run. A new result alone does not establish the current availability of an earlier frame inventory. Read the frames explicitly to update it.
- An expired frame response clears private observations and offers **Reload safe metadata for this exact run**. Denied access clears protected results and choices. **Refresh current capability and inventories** rechecks access and reloads the list. Select the run again to inspect its evidence.

## Browser verification

The mounted console passed 34 checks with controlled viewer and evidence responses. The native Chrome 159.0.8154.113 window measured 1,280 pixels wide. At 200% default browser zoom the CSS viewport and document were both 640 pixels wide, device pixel ratio was 2 and visual viewport scale was 1. Reduced motion was requested. Seven layouts and nine visible keyboard focus checks passed.

Tab and Enter reached the run inventory, result, original frame table and JSON disclosure. The fixture held a frame response while selecting another run, forced a result failure, then released the earlier response. The obsolete response stayed out of the new investigation. It also exercised explicit recovery after an outage, expiry and access denial. All requests were controlled reads.

## Repeat the scoped checks

```sh
python3 -I -B tests/ocpp201_workspace_ui_test.py
node node_modules/typescript/bin/tsc --noEmit
EVLAB_WORKSPACE201_ZOOM=root-slot-approved python3 -I -B tests/fixtures/ocpp201_workspace_zoom/owner.py
```

The 26 pure workspace tests cover the existing capability, storage and request boundaries. The browser fixture requires an isolated checkout, installed Chrome on macOS and existing Node dependencies. Its owned loopback preview serves the actual console shell and product styles. It records source hashes, browser checks and cleanup under `.local/qualification/dev045-zoom-*/report.json`. Both ports closed and the disposable profile was removed.

These are controlled display and recovery checks. Actual run execution, frame provenance, native authorization, database retention, every role and complete accessibility remain separate.

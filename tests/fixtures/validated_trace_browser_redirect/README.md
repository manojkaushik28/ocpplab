# Redirect denial and original-key recovery successor — prepared only

This separate fixture preserves `validated_trace_browser.py/.mjs` and the actual V4 nine-check receipt unchanged. It adds one privacy negative to the same actual workflow; it does not change product code or replay an unrelated matrix. Actual execution is held until Root reviews this probe and freezes siteV5.

```sh
python3 tests/validated_trace_browser_redirect.py --preflight-only
# Only after the separate site/probe release:
EVLAB_VALIDATED_TRACE_BROWSER_REDIRECT=root-slot-approved python3 tests/validated_trace_browser_redirect.py \
  --site ROOT_FROZEN_V5_DIST --site-sha ROOT_FROZEN_V5_MANIFEST_SHA256
```

At the first exact own-origin validated raw POST only, CDP pauses at **Request** stage, verifies the unchanged raw-only exact-path/consent policy, and fulfills a synthetic307 with an empty body and same-origin forbidden Location. The normal API never supplies this response. The fixture never continues that intercepted request to the native server. It correlates the original Network ID with the expected `Network.loadingFailed`, while uncaught runtime errors and raw console output must still be zero.

The forbidden target is separately blocked as a final safety fence if a client regression attempts it. **Any** Network request or Fetch pause at that target fails the qualification; blocking it is not accepted as redirect denial by the product. All original raw-path, response, remote, download, storage, log and current-access checks remain in force.

After the expected rejection, input and consent must clear, the same original key must remain visible, the baseline must remain bound, and owned DB import/body counts must still be zero. The user re-enters the same trace, explicitly acknowledges consent and submits again without starting a new key. Existing header inspection enforces identical key reuse for the successful retry and final deleted-tombstone replay. No retry is automatic.

The remaining saved-report/review/reopen/export/current403/delete/tombstone/storage flow is unchanged. Three observed exact-path raw POST attempts are expected: one synthetic intercepted attempt, one explicit successful retry, and one original-key tombstone probe. Raw outside that exact route remains forbidden; there is no new allowed raw path or server-status fallback.

The report requires eleven ordered checkpoints: ten mandatory checks and the already-unavailable200% zoom marked NotRun. The prior keyboard zoom experiment is removed from this successor; no new zoom mechanism is attempted. The driver retains180-second browser,300-second outer-body and90-second cleanup budgets, the one-GiB floor and the exact nativeV2/117/fresh52 guards. The release marker is separately named to prevent accidental execution under the original browser marker.

Preflight covers twelve Python constructor/port mechanics and twenty-two Node URL/raw-policy/one-shot-selector checks without services, sockets or native execution. Actual redirect defense, original-key recovery and final V5 workflow remain **NotRun** until Root's separate release. This scope cannot establish full AT/WCAG, OS-wide capture, real IAM, native device controls or release acceptance.

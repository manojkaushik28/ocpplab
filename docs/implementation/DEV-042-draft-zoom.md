# Workflow draft recovery at 200% browser zoom

**Description** The mounted Test suites editor recovered a tab draft after genuine browser quota exhaustion. A separate controlled read refusal exercised recovery of an earlier stored draft and its original parent.

## Browser observations

Chrome 159.0.8154.113 used a fresh profile with default zoom set to 200%. The window measured 1,280 pixels wide. The CSS viewport and document were both 640 pixels wide, device pixel ratio was 2 and visual viewport scale was 1. Reduced motion was active. All seven layout samples fit, including the restored invalid JSON state.

The browser passed 28 checks in the actual editor. The controlled preview supplied scoped workspace, account and inventory responses. All requests were reads. No publication, execution or external request occurred.

- The fixture filled only the disposable origin's session storage. Chrome returned `QuotaExceededError` with 5,242,863 filler characters stored. An edit stayed in memory. Pressing Enter on **Retry draft storage** while the quota remained full retained focus and text. Removing the filler allowed the next keyboard retry to save the edited JSON exactly and focus the status as the retry button disappeared.
- The next reload injected a single controlled `SecurityError` for the draft key, then restored the original storage method. Retry revealed the existing draft without replacing the current editor or the saved record. Typing before review preserved the earlier record. Explicit restoration recovered the JSON and parent `original-suite@7` without rewriting the record.
- **Discard stored draft** removed the tab record and kept the current text. A separate malformed JSON draft survived reload and required explicit restoration. The last valid visual graph stayed visible and disabled.
- Seven keyboard focus measurements passed. Tab and Enter operated recovery and discard. The buttons had 3 px outlines. The status messages used Chrome's 1 px focus indicator. Focus reached the editor after restoration.

## Repeat the isolated check

```sh
EVLAB_WORKFLOW_ZOOM=root-slot-approved python3 -I -B tests/fixtures/workflow_zoom/owner.py
```

Use a fresh isolated checkout, installed Chrome on macOS and the existing Node dependencies. The fixture checks the 1 GiB disk floor and uses a disposable browser profile and loopback preview. It bundles the console entry point and serves the actual suite screen with product styles. No native build or API service is required.

The report under `.local/qualification/dev042-zoom-*/report.json` records source hashes, layout and focus samples, read paths and cleanup. The original run closed both ports, removed its profile and left all source pins unchanged. The controlled read refusal does not establish a browser policy transition. Native execution, server synchronization, actual account access and full accessibility remain separate.

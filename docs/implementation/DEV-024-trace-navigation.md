# DEV-024 — Keep frame navigation bound to a saved trace page

Open **Protocol traces**, choose a run and station and apply the filters. The [trace contract](../45_trace_investigation_contract.md) defines the saved identity set, one-hour continuation, seven-day evidence retention and current authorization checks.

A page must match the selected run, station, filters and cursor. The console also checks redaction, page size, counts, gap information and frame identities. Each frame link carries the paused search and saved cursor into the run view. An original related request uses the same return context.

A manual refresh suspends old links immediately. After a failed or interrupted read the prior rows remain visible as stale observations. **Retry same page** rechecks the original cursor and filters. **Refresh latest** starts a new observation. If a continuation expires while open, the viewer clears the old page. Focus moves to **Refresh latest** if an evidence link had focus. A retention gap stays explicit.

**Resume live** uses the scoped event checkpoint. An arrival leaves the current table in place when a frame has focus. **Pause updates** stops polling. A foreign event or denied read clears protected rows. The trace endpoint authorizes every page. The response has no required top-level scope field, so the console checks the scoped endpoint, the selected identities and the event snapshot path.

## Controlled checks

The [fixture](../../tests/fixtures/trace_navigation_zoom/owner.py) serves the actual trace screen on loopback with controlled redacted page and event responses.

```sh
node node_modules/typescript/bin/tsc --noEmit
python3 -I -B tests/trace_recovery_ui_test.py
EVLAB_TRACE_NAVIGATION_ZOOM=root-slot-approved python3 -I -B tests/fixtures/trace_navigation_zoom/owner.py
```

TypeScript and all 25 existing controlled recovery cases passed with bounded response fixtures. Chrome 159.0.8154.113 passed 51 checks, including 14 visible focus checks. At 200% browser zoom with reduced motion, a 1280 × 900 window yielded 640 CSS pixels, device pixel ratio 2 and visual viewport scale 1. Both sampled layouts fit the viewport outside the scrollable table.

The browser verified both saved-page directions and the exact frame and related-request return URLs. It exercised interruption, stale navigation, wrong run, station and action, invalid sequence and count, unredacted data, a gap, an already expired response and a short remaining lifetime while a frame had focus. It also checked live inspection, pause, foreign event scope, denied access and explicit Viewer recovery.

The run made 49 controlled GET requests with no writes, unapproved requests, runtime exceptions or fixture protocol failures. Both ports closed, the disposable profile was removed and source pins stayed unchanged. The local receipt is `.local/qualification/dev024-zoom-51ohsga_/report.json` with SHA-256 `c358bde31f9012a5db5212d161d95a8d2a9bfd16244550afcf6163c7c78f09b1`.

This run checked the rendered trace page and generated frame destinations. It did not open the run detail screen, run native services, exercise real authorization or wait a full hour. Full accessibility remains open.

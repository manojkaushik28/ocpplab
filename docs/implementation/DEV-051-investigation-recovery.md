# DEV-051 — Refresh a station investigation and recover evidence navigation

Open **Virtual stations**, select a station and find **Station investigation**. The [investigation contract](../71_station_investigation_contract.md) describes the local virtual station, its declared OCPP 1.6J configuration and the separate connection and run observations.

**Refresh investigation** removes navigation from the previous observation while the read is pending. A transient failure leaves visibly stale values for reference. Use Tab from the status message to reach **Retry station investigation**. A denied or missing station, another workspace or an inconsistent history clears the prior details. The successful retry restores only links that match the exact current station, run and environment.

Expired evidence keeps the original run metadata and recorded gate. The current gate displays **Blocked** and the log link disappears. The panel also checks the seven-day deadline against the server observation time while open. If the link had keyboard focus when it expired, focus moves to the status message.

An unsupported model schema within OCPP 1.6J shows an unavailable configuration. A station outside that protocol returns a missing-station response. A historical boot result does not imply a current connection or observed uptime. Viewers can inspect authorized evidence. The run admission link requires an eligible model, active station and current write role.

## Controlled checks

The [fixture](../../tests/fixtures/investigation_zoom/owner.py) uses the actual station detail page and pinned console assets on loopback. It supplies controlled session, station, scope and investigation observations. No runs or commands are started.

```sh
node node_modules/typescript/bin/tsc --noEmit
EVLAB_INVESTIGATION_ZOOM=root-slot-approved python3 -I -B tests/fixtures/investigation_zoom/owner.py
```

TypeScript and 55 controlled Chrome checks passed, including 23 visible focus checks. Chrome 159.0.8154.113 used 200% browser zoom and reduced motion. A 1280 × 900 window yielded 640 CSS pixels, device pixel ratio 2 and visual viewport scale 1. All four layouts fit the viewport outside the scrolling table.

The fixture covered a delayed refresh, a transient failure, an exact retry, wrong identities and destinations, incomplete history, 403 and 404 responses, pre-expired and newly expired evidence, a missing model, an incompatible protocol, an archived station, empty history and Viewer access. It made 37 controlled GET requests with zero writes, unapproved requests, runtime exceptions or fixture protocol failures.

Both ports closed, the profile was removed and pinned inputs stayed unchanged. The local receipt is `.local/qualification/dev051-zoom-sb8tjkf8/report.json` with SHA-256 `0ac0b7e8b616154f199d3299d04d4320c0ac4b687d2e764667e631d3a37563fd`.

This run covers mounted UI behavior. Native services, real identity and authority enforcement, destination screens, physical telemetry and full accessibility remain outside the check.

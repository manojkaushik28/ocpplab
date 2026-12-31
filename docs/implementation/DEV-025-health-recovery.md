# DEV-025 — Recover current health observations

Open **Health** in the current workspace. The [internal health contract](../46_internal_health_contract.md) defines the local service, worker, reference, station and problem observations.

Use **Refresh observations** to request a new snapshot. The button keeps keyboard focus. The panel marks earlier observations as historical while loading and after a temporary source failure. Station, run and frame links return only after a successful observation. An access denial or a mismatched workspace removes the previous details. Refresh again after restoring the original account and role. If either has changed, reopen Health.

A retained protocol response can be healthy even when the station is disconnected. The recorded state, original boot and heartbeat, current lease and freshness remain separate. An unverified frame stays unavailable. The panel shows **Unknown** for missing measurements and keeps explicit zero values. A stale negative response retains its original classification.

The local health response has no top-level scope field. The console checks the current route, account and environment on initial load and access recovery. It validates the scoped problem keys and builds navigation from the current workspace and exact resource identities. The service authorizes each health read.

## Controlled checks

The [fixture](../../tests/fixtures/health_zoom/owner.py) serves pinned console assets on loopback and supplies controlled account, environment and health observations. It checks destination paths without opening the destination screens.

```sh
node node_modules/typescript/bin/tsc --noEmit
EVLAB_HEALTH_ZOOM=root-slot-approved python3 -I -B tests/fixtures/health_zoom/owner.py
```

TypeScript and 58 controlled Chrome checks passed, including 22 visible focus checks. Chrome 159.0.8154.113 used 200% browser zoom and reduced motion. A 1280 × 900 window yielded 640 CSS pixels, device pixel ratio 2 and visual viewport scale 1. All four layouts fit the viewport outside the scrollable tables.

The fixture covered overlapping refresh attempts, historical values without links, 503 recovery, stale and negative responses, missing frame evidence and measurements, missing ownership, elapsed freshness, an empty environment, 403 and 404 responses, mismatched scope and problem keys, changed identity or role and Viewer access. It made 53 controlled GET requests and recorded no writes, runtime exceptions, unapproved requests or fixture protocol failures.

Both ports closed, the profile was removed and source pins stayed unchanged. The local receipt is `.local/qualification/dev025-zoom-7a0modg1/report.json` with SHA-256 `afdc56a0c9058dc224811994a0b0ad5c5b10a91b66d0a2dd41f14475fa88f89a`.

This run covers the mounted health UI. Native services, live identity enforcement, external alert delivery, destination screens and full accessibility remain outside this check.

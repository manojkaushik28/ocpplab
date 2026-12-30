# DEV-047 — Recover a fleet inventory query and return to the same filters

Open **Virtual stations**. Enter a station identity fragment, choose a source and apply the query. The list checks the workspace, environment, normalized filters, source availability, returned counts and station identities before displaying a result. **All sources** can show current virtual rows and unknown counts for unavailable sources. A physical-only or proxy-only query shows the corresponding unavailable source without treating its count as zero.

Changing an applied filter or starting a new read suspends station navigation. A failed refresh keeps the prior rows visibly stale. Use Shift+Tab from the status message to reach **Retry current page**. An expired cursor offers **Restart from first page** with the same filters. A denied or foreign result clears the previous observations. **Check access and restart** verifies the original account, environment and role before reloading the first page. If your account or role changed, reopen Fleet inventory.

A station detail link carries the last successful filters. **Return to inventory query** restores those filters on the first page. The cursor stays out of the return URL.

## Controlled checks

The [fixture](../../tests/fixtures/fleet_inventory_zoom/owner.py) serves pinned fleet and station detail pages on loopback. It uses controlled responses for the session, environment, fleet inventory and station detail. It sets the source selection and dispatches a change event. Keyboard events exercise filter entry, navigation, retry and access recovery.

```sh
node node_modules/typescript/bin/tsc --noEmit
python3 -I -B tests/site_cursor_test.py
EVLAB_FLEET_INVENTORY_ZOOM=root-slot-approved python3 -I -B tests/fixtures/fleet_inventory_zoom/owner.py
```

TypeScript and all 11 existing site and fleet cursor checks passed. Chrome 159.0.8154.113 passed 51 checks, including 18 visible focus checks. At 200% browser zoom with reduced motion, a 1280 × 900 window yielded 640 CSS pixels, device pixel ratio 2 and visual viewport scale 1. Three layouts fit the viewport outside the scrolling table.

The fixture followed the station link and returned to the exact query. It covered pending reads, a service outage, inconsistent filters, counts and sources, mismatched or duplicate station rows, a foreign scope, denied access, a changed account or role, same-account recovery and Viewer restrictions. The run made 55 controlled GET requests and recorded no writes, runtime exceptions, unapproved requests or fixture protocol failures.

Both ports closed, the disposable profile was removed and source pins stayed unchanged. The local receipt is `.local/qualification/dev047-zoom-eg_s7fo9/report.json` with SHA-256 `896485d3557fe43873b5bdbf0391cf17fd7d37aad8e8c76859a1f2f7ffe893b8`.

The existing energy and fleet retry browser fixtures now supply normalized inventory responses. Their 41 and 28 checks passed in separate controlled runs. Native services, live authority enforcement, external sources and full accessibility remain outside this qualification.

# DEV-093 — Recover virtual site planning after access or inventory changes

Open **Stations → Simulate EV arrivals and site power** as an Operator or Administrator. Choose a virtual site with up to ten eligible stations. The planner rechecks your identity and environment before reading a selected site's inventory and again before mounting the plan. A Viewer does not see the panel.

A complete snapshot requires the available virtual source, consistent totals, the selected site's full station list, and a matching current site revision and count. If the inventory changes, use **Refresh site snapshot**. The planner discards the previous plan and checks the current configuration. If access is denied, it also clears the site choices. After access returns, refresh and select the site again. When the error message has focus, press Shift+Tab to reach the refresh button.

Start with the [local energy simulation guide](DEV-093-local-energy.md). In the controlled check, one 1,000 W connector served one EV for 60 seconds with a 1,000 W site limit, seed 7 and 30-second steps. The battery capacity was 1,000 Wh, initial energy 0 Wh, target 100 Wh and power limit 1,000 W. Arrival and spread were zero, departure was at 60 seconds and the curve was `0:1000`. The result was 60,000 simulated watt-seconds. Enter on **Next** moved to the second interval. Closing the panel cleared the plan and site choices.

## Controlled browser check

The [fixture](../../tests/fixtures/energy_zoom/owner.py) builds the stations screen in a private directory and serves only its pinned assets on loopback. Chrome receives controlled GET responses for the session, environment, site list and station inventory. It uses a disposable profile with 200% browser zoom, a 1280 × 900 window and reduced motion. Run with the pinned Node dependencies, local Chrome and an available browser slot.

```sh
python3 -I -B tests/energy_simulation_test.py
node node_modules/typescript/bin/tsc --noEmit
EVLAB_ENERGY_ZOOM=root-slot-approved python3 -I -B tests/fixtures/energy_zoom/owner.py
```

Chrome 159.0.8154.113 passed 41 checks. Five layouts measured 640 CSS pixels at device pixel ratio 2 and visual viewport scale 1. The document and controls outside the scrolling tables fit the viewport. Fourteen focus checks covered site selection, errors, reverse Tab to refresh and adding an EV. The fixture sets the native select value and dispatches a change event. Keyboard events open the panel, activate buttons and advance the timeline.

The check exercised missing site rows, inconsistent source counts, unavailable and partial inventory, filtered responses, changed revisions, role loss before and during a read, a denied request, regrant and Viewer visibility. The simulation made zero additional requests. There were no writes, unapproved requests, runtime exceptions or fixture protocol failures. Both ports closed, the profile was removed and pinned inputs stayed unchanged.

The local receipt is `.local/qualification/dev093-zoom-4_o7jra0/report.json` with SHA-256 `d9b03c9703d8ee9131860b767e2f067e4e66d8a6a75ec9b6e121e0f51760fd9e`. The controlled test covers the mounted browser workflow. Native API, database, real access enforcement, real stations and full accessibility qualification remain outside this run.

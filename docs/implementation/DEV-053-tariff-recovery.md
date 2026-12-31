# DEV-053 — Recover a local test tariff or connector association

Open **Configuration → Test tariffs** in the current workspace. The [test tariff contract](../73_test_tariff_cost_contract.md) defines the StationTest profile and exact rounding. The following workflow covers a simulated OCPP 1.6J tariff and one virtual connector.

1. Select **Review revision**. Enter 1,500 Wh and 90,000 ms for an example with INR 8.5/kWh, INR 60/hour, INR 1 per session and 1,800 basis points of exclusive tax. **Preview authored quantities** returns INR 18.00. Editing a quantity or a draft definition clears the old total. An incomplete response leaves no current total.
2. Under **Connector association**, load the current scoped choices and select an exact station and active tariff revision. If a station changes, compare the reviewed revision with the draft and use **Use this reviewed current station revision** to update it explicitly. A missing or retired tariff requires an active selection. An unavailable, incomplete or mismatched response blocks saving while retaining the draft references.
3. Use **Retry exact query** after a failed list read. Press Shift+Tab from the error to reach the retry button. A failed exact revision read clears the previous retirement action. Review the intended revision again after recovery.
4. After a denied read, use **Check current access** to reopen the workspace. The editor clears both panels and leaves the scoped draft and any unresolved original request in tab storage. Viewers can review revisions without authoring controls.

## Controlled browser check

The [fixture](../../tests/fixtures/tariff_zoom/owner.py) builds the actual tariff page and serves pinned assets on loopback. A disposable Chrome profile uses 200% browser zoom and reduced motion. The fixture provides controlled session, role, inventory and tariff responses. Its two preview requests execute the existing exact arithmetic locally. The fixture sets the two native select values and dispatches change events. Keyboard input exercises review, quantities, preview, revision adoption, retry and access recovery.

```sh
node node_modules/typescript/bin/tsc --noEmit
EVLAB_TARIFF_ZOOM=root-slot-approved python3 -I -B tests/fixtures/tariff_zoom/owner.py
```

Chrome 159.0.8154.113 passed 49 checks, including 21 focus checks. Four layouts measured 640 CSS pixels in a 1280 × 900 window with device pixel ratio 2 and visual viewport scale 1. The document and controls outside the scrolling tables fit the viewport. The check covered an incomplete calculation, unavailable and mismatched detail, station revision drift, a missing or retired tariff, partial inventory, inconsistent counts, wrong scope and a 403 followed by Viewer re-entry.

The run made no mutations or unapproved requests. It recorded no runtime exceptions or fixture protocol failures. Both ports closed, the disposable profile was removed and source pins stayed unchanged. The local receipt is `.local/qualification/dev053-zoom-h3jsbo5n/report.json` with SHA-256 `c93999c326ca02732d8b1203782b2b5dbd66fa60b1fbd8e39a4cf50a3490982d`.

This check covers the mounted UI with controlled responses. Native services, real identity enforcement, persistence, sealed estimates, external providers and full accessibility remain outside this run.

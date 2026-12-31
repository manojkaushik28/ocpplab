# DEV-052 — Review and recover a synthetic authorization catalog

Open **Configuration → Test authorization** in the current workspace at `/w/{workspaceId}/e/{environmentId}/test-authorizations`. Use project test aliases only. The [local authorization contract](../72_synthetic_authorization_catalog_contract.md) defines the StationTest profile, the exact OCPP 1.6J selection and the 64-alias limit.

Use **Review revision** to inspect an immutable definition. **Revise** prepares an editable draft from the selected parent after the console checks the returned identity, revision, fingerprint and definition against the listed record. A delayed response cannot overwrite newer edits or reopen a detail after a fresh query. A mismatched or incomplete response removes obsolete controls. Use Shift+Tab from the query error to reach **Retry authorization query**.

After a denied read, **Check current access** reloads the catalog. The prior account's scoped tab draft stays available to that account when write access returns. A Viewer can inspect exact saved revisions. When a run uses a different catalog, explicitly choose one of its aliases. The run form retains an existing exact selection only when both the revision and alias are available.

## Controlled checks

The [browser fixture](../../tests/fixtures/authorization_zoom/owner.py) serves pinned assets on loopback in a disposable Chrome profile. It provides controlled session, environment and catalog reads. The [selection check](../../tests/fixtures/authorization_zoom/selection.mjs) exercises the run selector with controlled DOM ports and no network.

```sh
node node_modules/typescript/bin/tsc --noEmit
node tests/fixtures/authorization_zoom/selection.mjs
EVLAB_AUTHORIZATION_ZOOM=root-slot-approved python3 -I -B tests/fixtures/authorization_zoom/owner.py
```

Chrome 159.0.8154.113 passed 49 checks, including 20 visible focus checks. At 200% browser zoom with reduced motion, a 1280 × 900 window yielded 640 CSS pixels, device pixel ratio 2 and visual viewport scale 1. All four layouts fit the document and controls outside the scrolling tables. Keyboard checks covered review, alias removal and addition, exact query recovery and access re-entry. The fixture held two detail responses until a draft edit or newer query had completed. It then exercised a 403, Viewer review and Administrator draft restoration.

There were 36 controlled GET requests and no writes, runtime exceptions, unapproved requests or fixture protocol failures. Both ports closed, the disposable profile was removed and the inputs stayed unchanged. The local receipt is `.local/qualification/dev052-zoom-6bhsqj27/report.json` with SHA-256 `a74b52d022fc692919cb166d56b1a36ac548d841a0768b79ce56b25edd1e7a86`.

This check covers the mounted catalog and isolated selection logic. Live account enforcement, native services, catalog writes, run admission and full accessibility remain outside this run.

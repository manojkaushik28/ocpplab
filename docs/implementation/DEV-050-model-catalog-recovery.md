# DEV-050 — Review an original model and protect the authored draft

Open **Configuration → Station models**. The [original catalog contract](../70_original_model_catalog_and_prefill_contract.md) covers the three internal OCPP 1.6J virtual templates.

Apply filters before reviewing a template. Changing a filter disables the old rows and closes the previous selection. If the query fails, use Shift+Tab from the error to reach **Retry catalog query**. This repeats the exact filters. A successful list must match the original catalog and the query. Review checks the returned identity, revision, source, definition and SHA-256 fingerprint before enabling either creation path.

Use **Original definition and provenance** to inspect the original data. **Customize as authored model** copies fields into the model editor without an original catalog binding. If the editor already contains changes, choose **Keep my draft** or **Replace draft with this template**. Editing the draft again before confirmation requires a fresh review of the replacement. No save occurs during prefill.

If a catalog request is denied, keep the tab open and use **Check current access**. The catalog hides the authored draft until the same signed-in account has a compatible role in the same environment. A different account or a Viewer must reopen Station models for their current access. The retained draft is local to the open page. Viewers can inspect the original provenance.

## Controlled checks

The [fixture](../../tests/fixtures/model_catalog_zoom/owner.py) serves pinned console assets on loopback. It uses the production catalog definitions with controlled session, role, saved-model and catalog reads. The existing model-recovery fixture now supplies full catalog records with original fingerprints.

```sh
node node_modules/typescript/bin/tsc --noEmit
python3 -I -B tests/model_recovery_test.py
EVLAB_MODEL_CATALOG_ZOOM=root-slot-approved python3 -I -B tests/fixtures/model_catalog_zoom/owner.py
```

TypeScript and all 27 existing recovery cases passed. Chrome 159.0.8154.113 passed 65 checks, including 27 visible focus checks. At 200% browser zoom with reduced motion, a 1280 × 900 window yielded 640 CSS pixels, device pixel ratio 2 and visual viewport scale 1. All four layouts fit the document and controls outside the scrolling tables.

The browser check exercised stale filters, missing and mismatched template details, changed fingerprints, incomplete lists, a service outage, explicit draft retention and replacement, access loss, account and role checks, and Viewer review. A first run found that Tab skipped the access recovery button. Moving the status before the button restored the keyboard path.

The final run made 44 controlled GET requests and recorded no writes, runtime exceptions, unapproved requests or fixture protocol failures. Both ports closed, the disposable profile was removed and source pins stayed unchanged. The local receipt is `.local/qualification/dev050-zoom-1mxrgcep/report.json` with SHA-256 `f1d946659ff6f4ed6b192a5a502d213a1a4fecaef10b27a8af6fd0fb9b150cc1`.

This check covers the mounted review and prefill workflow. Real identity and authority enforcement, native services, creation receipts, station activation and full accessibility remain outside this run.

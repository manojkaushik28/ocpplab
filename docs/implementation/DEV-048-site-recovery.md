# DEV-048 — Recover a virtual site draft and review assignments

Open **Explore → Sites and locations**. The [local site contract](../68_site_lifecycle_and_coordinate_map_contract.md) covers supplied coordinates, current revisions and explicit virtual station assignments.

**Edit** checks the chosen site's identity and workspace. Refreshing the list preserves an open draft. When the site's revision changes or the site leaves the page, saving pauses until you explicitly use **Load current values (discard edits)**. Opening another site cannot overwrite an open edited draft. Closing the editor returns keyboard focus to the site query.

**Manage assignments** checks the target site before and after loading station choices. A failed or incomplete refresh clears the selection. Select stations again only after a successful read. **Unassign selected configurations** restricts the choices to stations currently assigned to the selected site. A changed target requires a fresh site query and review. The same explicit selection retains its original request key within the open page.

If access is denied, keep the tab open and use **Check current access**. Only the original account with a compatible role can recover an open editor in place. Review the current site before saving. A Viewer can inspect the site list and supplied locations.

## Controlled checks

The [browser fixture](../../tests/fixtures/site_recovery_zoom/owner.py) uses pinned assets on loopback and controlled session, environment, site and station reads. The browser uses the real site management module. The fixture sets the assignment mode and dispatches its change event. Keyboard events exercise the editor, station checkboxes, query and access recovery.

```sh
node node_modules/typescript/bin/tsc --noEmit
python3 -I -B tests/site_cursor_test.py
EVLAB_SITE_RECOVERY_ZOOM=root-slot-approved python3 -I -B tests/fixtures/site_recovery_zoom/owner.py
```

TypeScript and all 11 existing site and fleet cursor checks passed. Chrome 159.0.8154.113 passed 67 checks, including 25 visible focus checks. At 200% browser zoom with reduced motion, a 1280 × 900 window yielded 640 CSS pixels, device pixel ratio 2 and visual viewport scale 1. All four layouts fit the document and controls outside the scrolling tables.

The run covered coordinate-free sites, wrong site identity or scope, an edited draft, changed revisions, access loss and recovery, Viewer restrictions, failed station reads, inconsistent counts, partial inventory, attempted cross-site unassignment and a target change during the station read. It made 113 controlled GET requests with no writes, unapproved requests, runtime exceptions or fixture protocol failures.

Both ports closed, the disposable profile was removed and input pins stayed unchanged. The local receipt is `.local/qualification/dev048-zoom-oxli74ux/report.json` with SHA-256 `c6cbe4d8680a111cc703d1b0a325f7a8981fc6cb31027dc91686635b69833d70`.

This run covers mounted recovery and selection. Native services, real identity enforcement, new assignment or save receipts, external maps and full accessibility remain outside this check.

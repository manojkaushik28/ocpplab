# Scheduled runs at 200% browser zoom

**Description** The schedule console identifies which schedule produced each tick, protects the original authoring selections during refresh and checks current account access before changing a schedule.

## Review a schedule and its ticks

Open **Scheduled runs** at `/w/{workspace}/e/{environment}/schedules`. Each recent tick identifies its schedule by name and ID. Only an admitted tick offers its original run link. The schedule list and recent ticks each cover up to 100 records. Admission, execution and cleanup remain separate outcomes.

While a read is pending or fails, old run links are unavailable and schedule changes stay disabled. **Retry schedule read** restores actions only after a valid response. When the schedule list contains 100 rows, a tick may belong to an older schedule. That tick shows its original schedule ID without a run link. A missing parent on a shorter list, a duplicate tick or an invalid run link prevents the response from becoming current. A denied read clears the prior schedule and tick rows. An interrupted enable or disable offers an explicit read without repeating the PATCH.

## Recover authoring choices

**Refresh authoring choices** temporarily blocks creation and changes. When a selected credential disappears, the editor retains its original ID as unavailable. If its generation changes under the same ID, a new draft requires explicit selection of the displayed generation. This check uses observed metadata. The service still determines the current generation and authority at creation.

Operators and Administrators recheck the account, workspace, environment and role before refreshing or submitting. A changed account or role clears old observations and authoring selections. Reload the workspace to start under the current identity. A Viewer can inspect the schedule list and tick history without requesting credentials or authoring inventories.

## Controlled verification

Chrome 159.0.8154.113 passed 33 checks at 200% browser zoom with reduced motion. Three layouts fit a 640 CSS pixel viewport at device pixel ratio 2 and visual viewport scale 1. Seven keyboard focus samples passed.

The browser fixture exercised an admitted tick, an overlap skip and a pending tick. It checked an in-place credential rotation, a replacement credential, a delayed refresh, a mismatched tick parent, a failed read and a denied read. An interrupted disable produced one intercepted PATCH. A later read showed simulated revision 2 disabled. The fixture also verified the Viewer path and a changed principal before a second PATCH. All 99 requests were controlled. The profile was removed, both ports closed and source pins stayed unchanged.

All 35 controlled DOM tests and scoped strict TypeScript checks passed. DEV-039 remains Partial. The browser fixture did not use a live account, scheduler, service grant or database. It did not establish native dispatch or complete accessibility acceptance.

## Repeat the checks

```sh
python3 -I -B tests/schedule_recovery_test.py
node node_modules/typescript/bin/tsc -p tests/fixtures/schedule_recovery/tsconfig.json
EVLAB_SCHEDULE_ZOOM=root-slot-approved python3 -I -B tests/fixtures/schedule_zoom/owner.py
```

Use an isolated checkout with the existing Node dependencies, Chrome on macOS and at least 1 GiB free. Reports are written under `.local/qualification/dev039-recovery-*/` and `.local/qualification/dev039-zoom-*/`.

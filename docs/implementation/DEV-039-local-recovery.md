# DEV-039 scoped local schedule recovery

This delivery changes only the existing schedule console module. The API, schedule creation/activation rules, scheduler tick/fence/lease and misfire/non-overlap semantics, CI provenance, current owner/Administrator authority and protocol budgets remain unchanged. It does not start a scheduler, admit a run, manage a credential or activate a hosted integration.

## Existing interfaces and dependencies

`schedulesScreen(viewer)` and `bindSchedules(refresh)` remain unchanged. The existing `schedules.js` publication needs no new asset, shared route, catalog, grant or migration. The binder now refreshes its own inventory instead of replacing the whole route through `refresh`, preserving draft and recovery state.

The screen independently observes `/schedules` and the existing scoped `/stations`, `/suites?limit=200` and `/credentials` authoring inventories. A Viewer only requests schedules/ticks; it does not read credentials or receive write controls. A failure in one authoring dependency does not erase a successful schedule list. Unavailable observations remain Unknown rather than becoming empty successful lists. Retry and refresh are explicit; no timer or automatic retry is added.

The API's credential list is already owner/workspace/environment scoped. The console offers only unrevoked, finitely unexpired metadata with exact `write` scope, `runs.create` operation and `Operator` role ceiling, matching the existing creation gate. This metadata is a selection aid, never current authority or a dispatch receipt. The server rechecks current ownership, exact grant, generation, scope, station/suite, admission limits and idempotency. The UI neither accepts credential secrets nor substitutes another grant when the selected one expires, rotates or disappears. Missing inventory authority leaves authoring unavailable and provides the existing Developer access link.

## Recovery behavior

- The editor renders during dependency outages. Labels, name, interval, seed and selected original IDs stay in the current tab. Every station, immutable suite and service credential requires an explicit selection; no first option is silently adopted.
- Authoring refresh preserves selected IDs, including an explicit unavailable selected option. It never replaces the selected credential with a newer credential or promotes a stale choice to current authority. Unarchived station and eligible credential membership are checked again before a new POST.
- Before creation, the UI captures one immutable serialized body and UUID. While in flight or uncertain, editing/replacement is locked. **Resolve original schedule request** sends exactly that original path/body/key; inventories can still be read without changing it. A first explicit 400/401/403/404/422 rejection unlocks the retained draft; a denial while resolving an earlier lost response cannot disprove an earlier commit, so the original stays unresolved. Conflicts and malformed/mismatched success receipts also retain uncertainty.
- A confirmed creation stays visible and cannot dispatch again on another submit. Only **Start another schedule draft** permits a separate new record and new request key. The confirmed receipt is separate from a successful inventory refresh, admission, run outcome, evidence or cleanup. Creation still enables future admissions according to the existing API, with the first due time after the requested interval.
- An Enable/Disable action captures the observed schedule ID/revision and intended boolean. It never toggles again or repeats a PATCH automatically after response loss. Explicit rejection, revision conflict or uncertainty locks further schedule changes until a fresh authorized list succeeds. A failed read does not unlock them. A fresh list is a new observation, not fabricated proof that the original ambiguous PATCH committed. Disabling still does not cancel already admitted work.
- Remount, same-scope route change, workspace/environment change and current-auth unavailability deny old continuations. Older overlapping read results cannot replace a newer one. Current-auth loss clears the prior schedule/tick view and disables actions.

Recovery is deliberately in-memory in the current tab; the UI says to keep it open for an unresolved request. Account-scoped persistence across reload/sign-out is not added. No cached source or credential metadata bypasses a server check.

## Accessible feedback

Every form control remains labelled. Stable field error elements are associated through `aria-describedby`; local integer/selection checks and server field errors set `aria-invalid`, show an alert summary and focus the first field after unlocking. Progress and denial use focusable status regions, and the form uses `aria-busy`. Both schedule/tick tables have captions and labelled focusable scroll regions. Admission is explicitly distinct from a passing run, original tick/run links are retained, and no motion is introduced.

## Focused verification and remaining integration

```sh
python3 -I -B tests/schedule_recovery_test.py
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc -p tests/fixtures/schedule_recovery/tsconfig.json
```

The focused closed bundle uses the actual `schedules.ts` handlers and byte-identical existing HTML escaping. Only declared HTTP/auth-notification/context imports and DOM are controlled. Twenty-nine cases cover partial/total inventory outage, Viewer no-credential reads, empty versus Unknown, exact grant/expiry filtering, no silent replacement, failed reads, in-flight/double/uncertain create, same-body/key resolution, first rejection versus replay denial, mismatched receipt, explicit separate creation, field focus, exact revision PATCH, rejection/uncertain refresh barriers, stale overlapping reads, account/scope/remount/route races, and tick/outcome labels. Global and fixture strict TypeScript checks pass.

The permanent wrapper uses the existing owned-group helper, 15-second stage bounds and sustained 1 GiB floor, retaining fresh source hashes, build metadata and child logs under `.local/qualification/dev039-recovery-*`. No service, database, actual credential, scheduler, browser or native build runs in these checks.

## Use the schedule recovery controls

Open **Scheduled runs** at `/w/{workspaceId}/e/{environmentId}/schedules`.
Select an active station, a saved suite and your own unexpired Operator credential
with the `write` scope and the `runs.create` operation. If authoring choices fail
to load, use **Refresh authoring choices**. A failed station read no longer
prevents the console from opening the schedule list.

For an uncertain create, keep the tab open and choose **Resolve original schedule
request**. The form stays locked until the original receipt is confirmed. After
an uncertain enable or disable, use **Refresh schedules and choices** to read
the current revision before deciding whether to make another change.

The [integration check](../planning/evidence/dev039-schedule-recovery.json)
used the actual local-v1.33 API under Node test tooling, PostgreSQL, Chrome and
a disposable Keycloak administrator with MFA. A failed station read left the
empty schedule list available. Retrying preserved the draft and offered one
eligible credential. The test interrupted the first create response after the
server committed. The same body and key returned one receipt for one schedule.

At 375 px, Tab reached the disable action and Enter submitted one PATCH. After
the test interrupted that response, a fresh read showed revision 2 disabled.
The database held one schedule, zero ticks and zero runs. Both test grants
were revoked. Native scheduler and CI faults have separate historical evidence.
All roles, 200% zoom, assistive technology, hosted CI and full release acceptance
remain open.

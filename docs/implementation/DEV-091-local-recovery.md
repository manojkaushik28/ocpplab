# DEV-091 scoped local fleet recovery

This delivery changes only the existing deployment console module and focused tests. It preserves the preview→Create stations→Open deployment entry flow, existing endpoint/body/idempotency and revision contracts, maximum ten configurations, human owner/current-authority requirements and server worker behavior. It creates no connection or protocol traffic, and does not change grants, admission limits, activation or API/schema/catalog/build files.

## Recovery behavior

- Opening the panel loads current scoped site/model/target choices. **Refresh deployment choices** explicitly retries an unavailable inventory in place. Draft fields and selected IDs remain intact; an unavailable or removed selected option is not replaced by another resource. Active-site revision metadata is rechecked by a new preview. Unknown/stale choices never enable creation. Refresh invalidates an advisory preview unless an original creation is already unresolved.
- A successful preview is advisory. Its returned plan must match the requested fields. The UI serializes the exact returned `{plan, fingerprint}` and generates one request key. A changed draft invalidates that preview; a late preview response cannot replace newer input.
- Creation locks replacement editing and guards double clicks. An unknown response retains exactly the original serialized body/key and offers **Resolve original deployment request**. Refreshing choices, losing a response, or an explicit denial during resolution cannot rebind the original request. No POST is automatically retried. A first explicit 400/401/403/404/422 rejection unlocks the retained draft and requires a new preview before a separate submission. Conflicts and unconfirmed receipts retain the original request for inspection/resolution.
- A valid creation receipt is displayed separately from item observations. Its deployment ID is put in **Open deployment** before the follow-up GET. A failed read keeps the ID and confirmed receipt; it never turns a known creation into a new POST or claims item completion. **Refresh current deployment** and **Open deployment** are explicit current-authorized reads.
- Pause/resume/stop/retry-failed capture the exact observed job/revision. One action locks all competing old actions. Failure or uncertainty leaves observations stale, disables actions and stops polling until an explicit fresh read succeeds. It never repeats the old revision automatically. Partial retry invokes the existing retry-failed endpoint, not a new deployment.
- Acknowledged receipt revisions form a private tab-only lower bound for later observations. A GET older than a known receipt stays stale and cannot unlock an old action. This metadata is deny-only: it supplies no action revision or authority. Every action still uses a newly returned scoped job and the server's existing checks.
- Queued/Running progress retains the existing one-second read cadence after successful observations. A failed read does not loop. Panel closure clears the timer and invalidates queued callbacks; reopening explicitly reads the retained ID. Scope/route change, detachment, remount and current-auth loss deny late callbacks and old controls. Current-auth loss clears protected item observations and stops polling. A detached timer that was already scheduled can fire once, but its live guard sends no request and schedules no successor.

The in-memory original body/key, confirmed IDs and revision receipts stay in the current tab only. No credential, authority object, raw evidence, local/session storage or other sensitive persistence is added. Keep the tab open for an unresolved creation. A reload cannot reconstruct a lost uncertain key; use a known original deployment ID or inspect records under legitimate access rather than starting a replacement blindly.

## Original-authority denials

Fleet deployment uses the existing human-account endpoints. A fresh read does not restore missing membership, override owner checks or make a new session equivalent to the original session. Resume/retry may require the original legitimate human session and original source revisions. The UI gives explicit access/conflict guidance: restore legitimate access and inspect the same ID; do not copy authority, switch credentials or recreate work to bypass a denial. An authorized Stop/review of remaining items is a separate server-governed action. Already created configurations are not undone, and a configuration receipt/item state never proves an online connection or successful run.

## Focused checks and integration

```sh
python3 -I -B tests/fleet_recovery_test.py
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc -p tests/fixtures/fleet_recovery/tsconfig.json
```

Thirty-two controls use the actual deployment handlers with controlled request, DOM, authentication notification and timer ports. They exercise inventory outages, exact preview/body/key retention, double clicks, late preview/read/create responses, failed follow-up GET, confirmed ID recovery, panel close/reopen, stopped polling, fresh revision barriers, paused/partial actions, original-authority denial, stale acknowledged revisions, scope/remount/auth loss and retained item/station links. The closed bundle keeps product source unchanged and extracts only the byte-identical existing HTML-escaping helper; no API, worker, credentials, live network or browser is substituted as a claimed success.

The permanent wrapper uses the fixed Node 22.23.2 path, existing owned-group helper, 15-second build/body bounds and sustained 1 GiB floor. Fresh `.local/qualification/dev091-recovery-*/report.json` files retain source hashes, child output and group cleanup. All 32 controls and global/fixture strict TypeScript checks passed. The earlier 31-case checkpoint is preserved separately; the final case adds the acknowledged-revision stale-read guard.

`deploymentPanel()` and `bindDeployment(request)` signatures are unchanged. The module additionally subscribes to the existing `auth.js` unavailable notification for UI clearing only; that existing published module requires no new build entry. Central integration owns the actual current-IAM/API and browser outage/recovery checks, including mounted focus/zoom, worker restart/failed-item execution and every role. This controlled UI proof does not close full DEV-091/SCN-26 release acceptance, real-MFA/native/physical/proxy support or online boot/connection observations.

## Browser recovery on local-v1.33

The [real-MFA browser check](../planning/evidence/dev091-fleet-browser-recovery.json)
used the full local API under Node test tooling and a disposable PostgreSQL
workspace. The test stopped the worker so the operator could inspect a queued
deployment without any station creation.

A failed site read left the draft intact. **Refresh deployment choices** loaded
the current site, model and target. After the server committed the original
request, the test interrupted the response. **Resolve original deployment
request** sent the same body and key. The resulting ID stayed visible when
the first detail read failed. **Refresh current deployment** showed three
queued configurations.

At 375 px, a lost pause response disabled the old actions. The operator
refreshed, saw the paused job and stopped it. PostgreSQL confirmed one job
at revision 3, three stopped items, zero stations and zero runs. The separate
[native worker check](../planning/evidence/dev091-native-fleet-mfa.json)
verified actual creation with the worker enabled.

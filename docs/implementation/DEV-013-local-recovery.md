# Recover a retention sweep in Workspace settings

Open **Workspace settings** at `/w/{workspaceId}/e/{environmentId}/settings`.
The **Evidence retention** panel reads the approved policy, the automatic
sweep setting, the latest completed sweep and the current eligible counts
for run evidence, AI copies and audit records.

An Administrator with current access can choose **Apply approved retention
now** when at least one of those counts is positive. The button sends an
empty object to the existing scoped sweep endpoint. The API still checks the
current membership and MFA requirements. Operators and Viewers can read the
panel and refresh the observation.

## Interpret a sweep

The panel displays the completed batch receipt, then reads current counts.
The receipt and the most recent sweep can differ when an automatic sweep
runs between the two requests. A completed batch can leave eligible work
for another explicit action. The empty state describes the three categories
in the eligibility read. A zero-count receipt describes only the counters
returned by that batch.

If the write response is lost or malformed, the panel keeps the outcome
unconfirmed. Choose **Refresh retention** for a read-only request. A fresh
observation can establish which categories currently have eligible work.
It cannot prove that the previous write committed. A confirmed receipt
survives a failed follow-up read. The panel disables another sweep until a
fresh read succeeds and the current counts permit the action. It never
repeats a write automatically.

If the API reports denied access or requires MFA, the panel clears its
policy and counts. Sign in with the required access and use the workspace
**Refresh** control. The server independently enforces retention deadlines.
Previously downloaded copies remain outside service deletion control.

## Verification

```sh
python3 -I -B tests/retention_recovery_ui_test.py
node node_modules/typescript/bin/tsc --noEmit
```

The 25 focused checks exercise the actual settings handlers through controlled
requests, authorization notifications and DOM events. They cover status and
receipt rendering, disabled and empty states, page departure, a pending
request, failed reads, malformed receipts, response loss, a rejected write,
role restrictions, current access loss and the separation of the sweep
receipt from the latest observation. The tests also check that error details
do not appear in the panel and that retired handlers cannot publish stale
results.

An isolated receipt under `.local/qualification/dev013-ui-*/report.json`
records exact source hashes and bounded process cleanup. The existing
backend retention qualification is separate. Full contrast, assistive
technology and 200% zoom remain open.

## Native settings check

A [disposable Keycloak MFA workspace](../planning/evidence/dev013-native-retention-recovery.json)
held 5,001 synthetic audit records aged 91 days. The native API removed
5,000 in the first batch. Chrome kept that receipt visible when the next
read failed. **Refresh retention** showed one remaining record. The second
batch removed it, but the response was interrupted. A fresh read confirmed
zero eligible records. PostgreSQL recorded exactly two sweeps. The panel
also passed a 375 px layout check.

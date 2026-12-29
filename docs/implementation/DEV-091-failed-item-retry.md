# Recover a partial virtual-station deployment

**Description** Inspect the failed identities, retry only those items under the original deployment and follow their progress without creating a replacement job.

## Review and retry

Open **Fleet** at `/w/{workspace}/e/{environment}/stations`, expand **Deploy virtual stations** and enter the saved ID under **Open deployment**. A **Partial** deployment shows the observed revision, affected identities, failed and created counts, original site revision, model and target. Per-item errors and links to created configurations remain visible.

1. Review the failures and confirm the original site, model and target revisions. A created station remains in place. The server checks the original human session, membership, saved revisions and identity availability before accepting a retry.
2. Choose **Retry failed items**. The panel sends the observed revision to `POST /fleet/deployments/{id}/retry` in the current workspace and environment. A confirmed receipt identifies the queued revision separately from the item observations. Creation of a configuration requires a later worker commit. A separate run is required for a connection.
3. If a response is lost, use **Refresh current deployment** to inspect the original ID. A confirmed receipt survives a failed read-back. An uncertain action stops polling until a fresh read. No retry or station creation is automatically replayed.
4. If the latest revision or original authority conflicts, review the same deployment under legitimate access. A Partial deployment offers only failed-item retry. A stopped or completed deployment cannot be retried. A denied read or action clears protected item information.

The panel checks each failed identity against its original ordinal and prefix. It rejects incomplete or inconsistent Partial responses, including duplicate identities and items with conflicting status, station or error information. A result older than a previously observed or acknowledged revision stays stale. These revision bounds live in the current panel only. Every action remains bound to a current observation and the server's own authorization and revision checks.

## Worker recovery

The worker takes the workspace and deployment locks and completes one queued item in a transaction. A rolled-back attempt leaves the original identity queued. A committed item remains Created even if the worker loses the response. The next eligible worker selects the remaining queued item. A changed membership, source revision or unavailable authority can make remaining items Failed. A new retry requires current authorization and the original approved source and session.

## Focused verification

```sh
python3 -I -B tests/fleet_retry_test.py
python3 -I -B tests/fleet_recovery_test.py
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc -p tests/fixtures/fleet_recovery/tsconfig.json
```

The 25 focused cases exercise the actual console, preview, detail, retry and single-item worker handlers, plus the original transaction and audit helpers. The fixture controls HTTP, DOM, timers, authority, source lookups and database transactions. Restart copies committed fixture state into a fresh store and calls the actual worker step. The test includes interruptions before commit, lost commit responses, stale revisions, identity conflicts, denied access and successful failed-only retry. The existing suite adds 32 UI recovery cases.

The focused runner retains source pins, logs and owned-process cleanup in `.local/qualification/dev091-retry-*/report.json`. A live PostgreSQL restart, native worker loop, real IAM, browser rendering and accessibility remain separate verification. No operation, permission, deployment limit or migration changes are needed.

The [integrated build and controlled checks](../planning/evidence/dev091-dev106-fleet-guides.json)
include the retry panel and the current session-history guide. The retry
cases used controlled transaction ports. Actual worker restart and browser
retry qualification remain open.

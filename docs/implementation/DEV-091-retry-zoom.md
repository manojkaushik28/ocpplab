# Recover fleet deployment retries at 200% browser zoom

**Description** The operator can return to the original deployment after a lost retry response or failed read. The panel preserves the failed-item review when loading current inventory choices.

## Review and recovery

Open **Fleet** at `/w/{workspace}/e/{environment}/stations`. Expand **Deploy virtual stations**, enter the original deployment ID and choose **Open deployment**. A partial result shows the failed identities, any created configuration and the saved revisions.

- **Refresh deployment choices** keeps the selected deployment review visible. **Retry failed items** submits that deployment's current revision. The panel moves keyboard focus to the status when the action is replaced.
- If the retry response is lost, use **Refresh current deployment** to inspect the same ID. Neither a retry nor a replacement creation is submitted automatically.
- An acknowledged retry receipt stays visible when the subsequent read fails. An observation older than the acknowledged revision leaves the prior actions disabled.
- Failed background reads stop polling and keep the prior observations marked stale. Keyboard focus stays with the control being used. A viewer can inspect fleet inventory without deployment controls.

## Controlled browser verification

The mounted console passed 28 checks at Chrome's default 200% zoom with reduced motion. Chrome 159.0.8154.113 used a 1,280-pixel window, 640 CSS pixel viewport, device pixel ratio 2 and visual viewport scale 1. Six layouts and seven visible keyboard focus checks passed.

The first controlled deployment lost its retry response. The operator used an explicit read, then recovered from a failed background poll. The second received a queued receipt followed by a failed read and an obsolete result. The panel preserved the receipt and recovered with a fresh read. A viewer reload displayed the inventory without initiating deployment requests. Chrome intercepted exactly two synthetic retry requests, one per deployment. The fixture served all deployment states in memory.

## Repeat the scoped checks

```sh
python3 -I -B tests/fleet_retry_test.py
python3 -I -B tests/fleet_recovery_test.py
node node_modules/typescript/bin/tsc --noEmit
EVLAB_FLEET_RETRY_ZOOM=root-slot-approved python3 -I -B tests/fixtures/fleet_retry_zoom/owner.py
```

Use an isolated checkout, existing Node dependencies and installed Chrome on macOS. The fixture serves the actual console with product styles over a disposable loopback preview. It records source digests, browser samples and cleanup under `.local/qualification/dev091-zoom-*/report.json`. Both ports closed and the disposable profile was removed.

The browser used controlled responses and did not create stations or run a worker. Native retry under current authority, live identity and connectivity, all roles and full accessibility remain separate.

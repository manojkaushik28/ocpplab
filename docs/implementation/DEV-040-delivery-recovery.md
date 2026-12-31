# Result delivery recovery and reviewed bindings

**Description** The local delivery console separates current subscription settings, observed run results and delivery attempts. A failed credential or history read leaves the other verified observations available.

## Inspect a delivery

Open **Result delivery** at `/w/{workspace}/e/{environment}/webhooks` as a human Administrator with MFA. Select an event to inspect its original run and bounded attempt history. The console verifies the selected event, run, subscription revision and embedded workspace and environment. A mismatched response has no original run link. An expired observation shows retained identity and available attempt metadata.

**Refresh delivery history** replaces stale links and controls. A later refresh supersedes an earlier response. A failed credential read leaves history visible, and a list outage can leave the independently verified event available. An unavailable list has unknown counts. An access change clears the previous observations and actions.

## Review an original binding

Choose an approved destination and your own eligible read credential explicitly. Review the destination revision and displayed credential generation. The console rechecks the current account, scope, MFA, destination and credential before submitting. The service remains authoritative for access and grant generation.

If creation cannot be confirmed, keep the tab open and use **Resolve original subscription request**. The same body and idempotency key are retained across in-page refreshes. A mismatched receipt cannot unlock the original request. A rejected or uncertain enable, disable or replacement requires a fresh history read before another change. The console never repeats a PATCH automatically. A confirmed receipt followed by an older list keeps actions locked until the current subscription is visible.

## Controlled verification

Chrome 159.0.8154.113 passed 44 mounted checks at 200% browser zoom with reduced motion. Three layouts fit a 640 CSS pixel viewport at device pixel ratio 2 and visual viewport scale 1. Five keyboard focus observations passed.

The fixture exercised unavailable credentials, delayed list responses, mismatched event and run IDs, expired payloads, missing list data, changed destination and credential revisions, interrupted creation, a mismatched receipt, explicit same-key resolution, an interrupted disable, reviewed replacement and stale post-save history. It also covered list denial, role loss, MFA loss and account changes.

All 165 requests were intercepted, including three POSTs for one simulated subscription and two PATCHes. The browser and both ports closed, the disposable profile was removed and source pins stayed unchanged. Strict TypeScript passed. DEV-040 remains Partial. No live subscription, actual credential, receiver, signing, delivery or full accessibility claim is established by this run.

## Repeat the checks

```sh
node node_modules/typescript/bin/tsc --noEmit --strict --target ES2022 --module ES2022 --moduleResolution Bundler --skipLibCheck apps/console/webhooks.ts
EVLAB_DELIVERY_ZOOM=root-slot-approved python3 -I -B tests/fixtures/delivery_zoom/owner.py
```

Use an isolated checkout with Node dependencies, Chrome on macOS and at least 1 GiB free. Reports are written to `.local/qualification/dev040-zoom-*/report.json`.

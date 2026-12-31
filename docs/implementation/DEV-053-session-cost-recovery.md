# Retrospective session cost and original estimate recovery

**Description** The session investigation screen shows a test estimate for the exact simulated attempt and connector association. It keeps Unknown totals separate from qualified zero amounts and protects original sealed estimates during recovery.

## Review the exact attempt

Open **Session history**, then the retained attempt at `/w/{workspace}/e/{environment}/sessions/{runId}.{startSequence}`. Under **Retrospective test cost**, choose one active association revision. The original outbound captures supply the quantity and elapsed-time basis. Chart range filters do not change the calculation.

**Preview selected association** checks the session, station, scope, source, selected association and tariff. The existing exact arithmetic verifies Known amounts. A missing association yields Unknown, and a known component of an incomplete calculation is labelled partial. The definitive total stays null. A qualified zero displays its currency and `0.00`.

**Load / retry current associations and saved estimates** clears old totals and stale detail actions. A retired, missing or mismatched revision cannot be sealed. A failed metadata response leaves its count Unknown. Restored selections require a fresh preview.

## Seal and recover an original

Operators and Administrators can choose **Seal this Known estimate**. An interrupted request stays in scoped tab storage. **Resolve exact original estimate save** reuses the original body and key across refreshes or reloads. The receipt must match the original association and evidence fingerprint. Viewers can inspect estimates without sealing or resolving a save.

**Inspect original estimate** verifies the returned metadata and sealed observation. **Download entitled original JSON** requires the current export entitlement. The download uses the same returned record, with no replacement from the current tariff. An expired or denied observation clears the prior amount. Use **Check current access** to reopen the attempt after access is restored.

## Controlled verification

Chrome 159.0.8154.113 passed 44 mounted checks at 200% zoom with reduced motion. Four layouts fit the 640 CSS pixel viewport at device pixel ratio 2 and visual viewport scale 1. Five keyboard focus observations passed.

The fixture used the existing test arithmetic for INR 18.00 and a qualified INR 0.00. It exercised missing and partial estimates, retirement, wrong station and scope, incorrect amount, a lost response, same-key recovery after reload, a wrong receipt, delayed detail, mismatched metadata, denied export, expired evidence and account or role changes. The download check intercepted the anchor and compared the in-memory JSON blob to the original response.

All 138 requests were controlled, including seven previews and three attempts to resolve one simulated save. The disposable profile was removed, both ports closed and source pins stayed unchanged. Strict TypeScript passed. DEV-053 and DEV-049 remain Partial. Native services, actual persistence, real account enforcement, filesystem downloads and full accessibility acceptance remain open.

## Repeat the checks

```sh
node node_modules/typescript/bin/tsc --noEmit --strict --target ES2022 --module ES2022 --moduleResolution Bundler --skipLibCheck apps/console/test_tariffs.ts
EVLAB_SESSION_COST_ZOOM=root-slot-approved python3 -I -B tests/fixtures/session_cost_zoom/owner.py
```

Use an isolated checkout with Node dependencies, Chrome on macOS and at least 1 GiB free. Reports are written to `.local/qualification/dev053-cost-zoom-*/report.json`.

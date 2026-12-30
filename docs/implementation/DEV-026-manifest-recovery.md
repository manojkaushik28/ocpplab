# DEV-026 — Inspect and download a scoped run report

Open **Test runs**, select the run and expand **Versions and source details**. The [report contract](../47_report_manifest_and_delivery_contract.md) describes the included-evidence inspection and its two export formats.

The viewer checks the selected run, workspace, environment, source, manifest revision, gate and frame and comparison inventories before displaying evidence. A diagnostic report may contain incomplete evidence and a Blocked gate. The original execution and present evidence qualification remain separate.

Use **Download JSON report** or **Download JUnit report** with current export access. Both controls stay locked during one preparation. The console checks the exact run path and the returned source details. An inconsistent report produces no file. A temporary failure or denied export leaves an explicit retry available. Press Tab from the report message to reach the format choices.

When a download reports expired evidence, the console removes the old frames, manifest and download controls. **Reload this run** fetches the latest observation. Expired runs retain their historical verdict without downloadable payloads. A Viewer can inspect authorized evidence without an export entitlement.

## Controlled checks

The [browser fixture](../../tests/fixtures/report_recovery_zoom/owner.py) serves pinned run details on loopback. It uses the original manifest projection with controlled, incomplete run results and synthetic JSON and JUnit responses. Chrome saves files into a private fixture directory.

```sh
node node_modules/typescript/bin/tsc --noEmit
EVLAB_REPORT_RECOVERY_ZOOM=root-slot-approved python3 -I -B tests/fixtures/report_recovery_zoom/owner.py
EVLAB_RESULT_ZOOM=root-slot-approved python3 -I -B tests/fixtures/result_zoom/owner.py
```

TypeScript and 39 controlled Chrome checks passed, including 12 visible focus checks. A separate legacy run-detail check passed 19 cases. Chrome 159.0.8154.113 used 200% browser zoom and reduced motion. The 1280 × 900 window yielded 640 CSS pixels, device pixel ratio 2 and visual viewport scale 1. The three sampled layouts fit the viewport.

The fixture rejected a changed report path before any request, foreign identities and scope, inconsistent versions and frame counts, incorrect content type and duplicate or contradictory JUnit properties. It also checked overlapping activation, denied access, a service outage, expiry, explicit reload and Viewer access. The 54 controlled GET requests produced exactly two browser downloads. The saved bytes matched their original responses. Both ports closed, the profile was removed and the source pins stayed unchanged.

The local receipt is `.local/qualification/dev026-recovery-zoom-k5leq3tl/report.json` with SHA-256 `531e70481c90d08b0b12c6527b6d12f6669eb56f0067068021f17382ed0746d7`. The JSON and XML files are under the same directory in `downloads/`.

The controlled run covers the mounted viewer and browser saves. Native services, live export grants, auditing and full accessibility remain outside this check.

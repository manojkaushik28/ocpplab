# Selected private standards bootstrap

**Description:** Prepare the already selected local OCPP 2.0.1 AOT build before Main is compiled, while preserving an intact existing validator and every recorded historical build authority. This bootstrap repairs local installation orchestration; it selects no new baseline or action.

**Status:** Bootstrap sources are integrated. The 17 controlled tests pass. Two independent minimal source fixtures each completed eight actual helper checks: the first with npm 10.9.8, recorded with its tool-version limitation; the second with the declared npm 10.8.2 through the documented scoped command. Both used Node 22.23.2 and Python 3.11.6, downloaded the exact approved original archives and installed the separate locked generator dependencies. Their metadata is in [the scoped bootstrap evidence](planning/evidence/dev045-selected-bootstrap.json). Full fresh-checkout dependency installation, Main/native compilation, application startup, identity/database services and complete acceptance remain **Not run** by these fixtures.

## Repair scope

Main statically imports the private AOT aliases through `ocpp201_validation.ts`. The default native builder requires both alias files even when only the older protocol is wanted. The documented `standards:fetch` command prepares only the approved OCPP 1.6 bundle. Before this repair, `dev_local.py`, clean-build and local-tooling qualification reached Main before those aliases existed in a fresh checkout. The runtime unavailable catch cannot repair unresolved build imports. The qualified owner workspace already contains the private files; that does not establish fresh-install readiness.

## Command and startup behavior

The `standards:prepare-selected` command acquires the existing native-build lock and follows exactly one of these paths:

| Starting condition | Behavior | Network / installation / generation |
| --- | --- | --- |
| No `.local/ocpp201-runtime` path | Check exact approved receipts and separate lock first; run the existing exact candidate fetcher; run the full receipt/archive/schema-vocabulary guard; run the private builder with `--install-deps`; verify the complete output | Only this absent-cache path may invoke the pinned download and private build dependency install |
| Existing intact cache | Verify approved originals, paired authority and full retained inventory; return its unchanged build ID | None |
| Empty, partial, corrupt, symlinked, extra-file or unknown existing cache | Stop with explicit recovery guidance and preserve every existing file | None; no fallback or silent repair |
| `--verify-only`, missing cache | Stop with a preparation instruction | None; no private cache prepared (the build lock may be created) |
| `--verify-only`, intact cache | Verify unchanged cache and report optional existing native build binding | None |

The existing cache includes the exact three original approved archives, not merely a generated bundle. Missing originals make existing cache verification fail closed; routine startup does not fetch replacement files to disguise that condition. The candidate utility's historical name/copy does not change the approved selection receipts. If a download endpoint returns different bytes, preparation stops rather than choosing a newer edition.

`dev_local.py` invokes the helper before Main/browser build and before identity/database startup. `--no-build` passes only `--verify-only`. Direct `api:build` first invokes the same helper. Clean-build and local-tooling qualification prepare the selected sources before their Main compilation and copy only the reviewed `tools/ocpp201-validator` directory as an additional source input. Root runtime dependencies and protocol/catalog activation remain unchanged.

The existing OCPP 1.6 `standards:fetch` step remains explicit in checkout preparation; this new command does not broaden its meaning. The documented order for a new local checkout is:

```sh
python3 scripts/doctor.py --before-install
npm ci --ignore-scripts
python3 scripts/doctor.py
npm run standards:fetch
npm run standards:prepare-selected
npm run dev:local
```

The separately locked build dependencies remain AJV 8.20.0, ajv-formats 3.0.1 and esbuild 0.28.2. Node is a build tool, not a product backend. The optional `--native` validator probe is not needed to produce the aliases and is not run by the bootstrap helper. Neither the corpus nor broad qualification is silently invoked on startup.

## Exact existing-cache checks

The helper reuses `ocpp201_schema_guard.inspect` unchanged to check the three receipt/manifest digests, approved baseline/action chain, three archive and nested artifact inventories, all 128 schema IDs/drafts/hashes, 667 local references, exact reviewed keyword counts and separate locked dependencies. Private bytes remain under ignored local storage.

The retained build manifest is bounded to 256 KB and parsed with duplicate/non-finite field rejection. Its exact policy, original schema inventory, generator versions/options and selected digests must agree. The helper checks its SHA and byte count against `runtime/pinned_build.js`, recomputes the original build ID from the canonical manifest body, and verifies every bounded listed file plus the exact on-disk artifact/runtime inventory. Runtime AOT bytes must equal the retained generated artifact. Original archive, receipt, schema and dependency-lock copies must match the approved inventory; copied source snapshots must match their recorded source pins. Limits remain 160 files, 50 MB per retained file, 70 MB total and an 8 MB runtime bundle. Symlinks, hard-linked files, foreign ownership, writable shared paths, unknown runtime files and path escapes are refused.

Recorded source snapshots are checked **against their original retained hashes**. They are not compared with the current checkout's `package.json`, source versions or generator files. A routine source edit therefore neither regenerates nor invalidates an intact existing runtime. Explicitly building a new private validator remains a separate reviewed operation, followed by API rebuilding and appropriate qualification. This helper does not delete caches, retrofit historical build records or invent a stub validator.

Owned regular filesystem trust is unchanged. Manifest/pin consistency is not independent attestation against an actor who can replace every trusted file. Concurrent hostile filesystem replacement and arbitrary private code transformation remain outside the current qualification claim.

## Native build binding and preservation

The integrated `build_native.py` verifies complete private inputs before compiling any private-alias entrypoint and records a new `ocpp201_private_inputs` object containing the verified manifest SHA, original build ID, runtime AOT SHA and pin-file SHA. It rechecks the same inputs after compilation and before publishing the binary/metadata pair. A changed source/cache discards only the pending binary and retains the prior qualified output.

Historical native build records are never retrofitted. If an existing record has no new binding, verification reports **NotRecorded / HISTORICAL_BINDING_MISSING**, without blocking a legacy `--no-build` binary solely for that absence. Its actual runtime expected-authority check remains authoritative. A present new binding must match exactly; mismatch stops `--no-build` with explicit rebuild/qualification guidance. Matched metadata proves recorded build-input consistency, not schema semantics, protocol behavior, OAuth, transport or release qualification.

An explicit private rebuild can create new expected authority. It must not run against an active qualified installation as automatic recovery. Preserve old artifacts/pins, stop the owned candidate as appropriate, review the replacement, rebuild the matching API and qualify together. Unknown extra cache outputs require review rather than unbounded deletion. The scoped fixture qualification did not change the normal installation or its existing private cache.

## Acceptance matrix and remaining qualification

| Case | Required observation | Current observation |
| --- | --- | --- |
| Missing cache | Receipt/lock preflight → exact fetch → full guard → private install/generation → complete verification, before Main | Actual helper path in both minimal fixtures; Main ordering controlled, Main build Not run |
| Missing `--no-build` cache | Failure without download/install/build/service | Actual verify-only refusal in both fixtures; no private runtime created |
| Existing intact cache / changed current source | Same build ID, no generation/install, every retained file unchanged | Actual default/verify-only reuse and temporary fixture package-version change in both fixtures; source restored |
| Partial/corrupt/unknown/symlink cache | Refusal, unchanged files, no automatic repair | Actual corrupt-AOT refusal without mutation in both fixtures; original bytes/mtime restored. Other branches controlled |
| Receipt/lock/guard/download failure | No generation; actionable original failure | Controlled tests |
| Historical native metadata lacks binding | NotRecorded; no retrofit or refusal solely for absence | Controlled test |
| New native input pins | Exact match accepted; mismatch refuses; compile-time change retains last output | Metadata/ordering tests only; actual compile-race test Not run |
| Fresh source inventory | Reviewed validator tooling copied; ignored cache/dependencies excluded | Each minimal fixture copied and verified 22 necessary source/tool files, no private cache or root node_modules. Full source clone Not run |
| Fresh native API + real accounts/DB | Owned clone, pinned dependencies, selected sources, same-source private/Main build, health and 1.6/201 capability/run/evidence/audit probes | Not run |
| Repeated and `--no-build` startup | Hash/mtime unchanged private cache; native pins stable; no implicit installs; all normal protection hashes unchanged | Helper reruns preserved all 162 cache/work files and 569 private dependency files in each fixture; full application restart Not run |

The two actual generation results produced the same private manifest/build identity from identical source inputs and selected originals. Each verified 128 schemas, 667 local references and the complete 151-file retained artifact inventory. The first preparation took 27.539 seconds under npm 10.9.8; the declared-npm preparation took 44.178 seconds. These are scoped generation observations, not protocol execution or a whole-install performance benchmark. The 17 controlled cases and the eight helper steps per fixture are separate evidence groups and are not combined into a product acceptance count.

The normal installation's seven protected configuration hashes and 159 artifact hashes/mtimes remained unchanged in both fixtures. No root private runtime was copied or regenerated, no root dependency installation occurred, and no native binary or service/database was started. Original private archives and generated code remain excluded from public evidence; only metadata, hashes and outcomes are published.

Next qualify the complete owned fresh source clone with no copied `.local`, secrets, database or build outputs. Use the declared npm toolchain, acquire only already approved exact artifacts through the guarded fetchers, install locked root packages, build Main against the verified private inputs and test actual embedded pin/race/last-good boundaries. Then exercise owned loopback application startup, real local accounts/database and both protocol paths with distinct ports, while preserving normal protection hashes. Any archive mismatch or ownership/rights/access problem stops that clone qualification; it never authorizes a new baseline selection. Existing historical checkpoints remain historical.

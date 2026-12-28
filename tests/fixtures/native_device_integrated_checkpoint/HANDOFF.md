# Integrated native checkpoint tools — prepared, not executed

These are new source-only tools. No final source has been bound, no esbuild/Perry process has run, no fixture body has run, and no service has started. Existing v6 artifacts, the failed first read attempt, product source and fixture snapshots are unchanged. The expected integrated frontier is `local-v1.32`, 133 operations and schema054. A different frontier fails closed and needs review.

`seed.json` pins the already-qualified 68-file Perry/compiler/companion/archive/ws tree, six external tools and invocation links, private aliases, package/lock/build-script inputs, and original read fixture/history. No package install, standards generation, provider switch or normal artifact overwrite occurs. The copied bounded/group helpers are byte-identical to the reviewed existing helpers. The Main build retains the existing 90-second parse inventory and 360-second compiler bounds with a 1 GiB floor and complete process-group cleanup. Main is never run as a noargs smoke because it starts services.

The final source binder requires an explicit released git commit equal to HEAD, exact tracked source bytes and no untracked TypeScript/SQL under the runtime roots. It captures tracked `apps/api`, `packages/contracts` and `apps/assistant-js` TypeScript/SQL, unchanged known dependency inputs, and tool/private inputs. This is a conservative captured inventory; it is not labelled as the actual import count. New unexpected package inputs are refused rather than silently trusted.

During a separately released compile, the exact existing esbuild closure builder parses Main with the two current private aliases. It never executes the bundle. Every actual input must already be captured and hash-equal; otherwise Perry does not start. The new `source-pins.json` records the actual import names/count/pins and bound git commit. The seven-field native metadata must match the qualified Root compiler/LLVM/flags/ws/private-input metadata plus the newly computed binary hash. Neither the old 405 source count nor 349 input count is imposed.

After Root separately reviews the binary, metadata and compile report, `prepare_read.py` materializes a new owned original-read fixture. It preserves the existing real MFA/onboarding/read request/confirmation/idempotency/independent outcome/Viewer/manual/cleanup conditions and original 600/120/10/30/3-second and five-minute limits. It changes only root/namespace/release-marker relocation, exact catalog133/schema54 gates, dynamic actual source inventory, artifact bindings and the four new closed fault categories. The parser still returns only `{phase,fault}`. Exact byte inverse splices and a final diff are emitted for all copied files; old originals are only provenance, never runtime fallback. The v6 descriptor label is replaced coherently in both owner and consumer.

The new read preflight remains separately gated: seven expectation mechanics, actual constructor calls with Popen/socket denied, poison noargs skip, exact artifact/source/tools/protected164 checks. It is not actual command proof. The actual body remains gated after preparation. Source and artifact hashes in its new review are not a release themselves.

Finite elapsed evidence remains the existing whole-owner duration. An exact Boot or RPC elapsed interval is **Unavailable** from the two-field marker. No product clock read, timer, Promise tap or payload is added. A later fixture can separately observe its own admission-to-Ready/failure interval with explicit HTTP/polling overlap if Root requests it; it must not call that Boot/RPC latency.

Use the pinned Python executable under `env -i` with the known local tool paths, HOME and locale only. Each command below requires a separate Root release; placeholders are deliberately not executable acceptance values.

```sh
EVLAB_DEVICE_INTEGRATED_BIND=root-preparation-approved \
  /Library/Frameworks/Python.framework/Versions/3.11/bin/python3.11 -I \
  tests/fixtures/native_device_integrated_checkpoint/bind.py \
  --git-sha FINAL_40_HEX_COMMIT --namespace device-integrated-main-REVIEWED_NAME \
  --package-review-sha REVIEWED_64_HEX_PACKAGE_HASH
```

Then inspect the returned bound `review.json` hash. The compile runner supports a no-build guard:

```sh
EVLAB_DEVICE_INTEGRATED_PREP=root-preparation-approved PINNED_PYTHON -I \
  .local/device-integrated-main-REVIEWED_NAME/compile.py --guard-only --review-sha BOUND_REVIEW_HASH
```

The separately released compile uses the same runner without `--guard-only`, with `EVLAB_DEVICE_INTEGRATED_COMPILE=root-slot-approved`. The actual build command is exactly `scripts/build_native.py --source apps/api/main.ts --output OWNED_OUTPUT --ocpp201-private`.

After artifact review:

```sh
EVLAB_DEVICE_INTEGRATED_READ_PREP=root-preparation-approved PINNED_PYTHON -I \
  tests/fixtures/native_device_integrated_checkpoint/prepare_read.py \
  --namespace native-integrated-read-REVIEWED_NAME \
  --build-namespace device-integrated-main-REVIEWED_NAME \
  --binary-sha APPROVED_BINARY --metadata-sha APPROVED_METADATA \
  --compile-report-sha APPROVED_REPORT --package-review-sha REVIEWED_PACKAGE
```

The returned fixture preflight uses `EVLAB_NATIVE_INTEGRATED_READ_PREFLIGHT=root-slot-approved`; the actual owner uses the distinct `EVLAB_NATIVE_INTEGRATED_DEVICE_READ_IAM=root-slot-approved`. Neither is launched by these tools. Normal services and protected164 remain untouched.

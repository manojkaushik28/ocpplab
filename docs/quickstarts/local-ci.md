# One local CI execution, separate observation

This workflow uses your existing local platform, an explicitly configured scoped
client or the already-built native CLI, and a saved virtual station/suite. It does
not connect a hosted runner or verify a remote commit. Commit/provider/pipeline
labels are caller supplied. Do not put credentials in source, arguments or logs.

## Preserve the original request

Choose the station ID, immutable suite revision, seed, provider, pipeline and
stable execution ID before submission. Preserve that exact request and its
original idempotency key in your private job state. Do not generate a new
execution/key after a lost acknowledgment. The API's existing owner/scope/CI
identity and conflict rules remain authoritative; the example does not implement
server deduplication or an authorization cache.

Admission needs **write** and the exact `runs.create` operation in the chosen
workspace/environment. Observation needs **read** and exact `runs.get`. Use an
explicit short-lived dedicated credential through protected client configuration.
Reports/export entitlement are separate and are not used here. Current authority
is checked by the API on each actual request; an earlier receipt is not a grant.

## Python and TypeScript: retain the receipt first

The checked-in [Python](../../packages/clients/examples/local_ci.py) and
[TypeScript](../../packages/clients/examples/local_ci.ts) files contain executable
two-phase functions. They create no client or request at import time.

Python constructs a frozen `CiSubmission` containing `station_id`,
`suite_revision_id`, `seed`, `provider`, `pipeline_id`, `execution_id`,
`commit_sha` and `request_key`. Call `receipt = submit_ci(lab, request)` once and
retain `receipt['id']` before calling `observe_ci(lab, receipt['id'])`.
TypeScript takes the analogous `CiSubmission` with `stationId`,
`suiteRevisionId`, `seed`, `provider`, `pipelineId`, `executionId`, `commitSha`,
`idempotencyKey`; call `const receipt = await submitCi(lab, request)` and then
`await observeCi(lab, receipt.id)`. Its readonly fields are compile-time guidance,
not a runtime permission or immutability mechanism. The functions construct the
original request body before the SDK's asynchronous token step.

`submit_ci`/`submitCi` make one `runs.create` call. Transport failure or a malformed
admission receipt stops without another request or guessed run ID. After checking
current access and the original execution, any **explicit** caller replay must
use the identical body, logical CI identity and original key. The examples neither
retry automatically nor claim that a transport failure means no run was admitted.
A conflict is not resolved by silently replacing commit/key/execution metadata.

`observe_ci`/`observeCi` only wait on the acknowledged original run ID and apply
the SDK's existing complete-pass guard. A later wait/read/access failure leaves
the earlier receipt with the caller, so recovery does not restart admission.
Python accepts the existing timeout and cooperative cancellation event;
TypeScript accepts timeout/AbortSignal options. A stopped observation does not
cancel the server run. Existing SDK wait defaults and limits remain unchanged.

Use these outcomes in your job wrapper:

- Complete passing execution/evidence/cleanup: success, exit 0.
- `RUN_GATE_BLOCKED`: an obtained terminal result fails the full pass guard,
  including missing evidence or uncertain cleanup; fail the CI gate, exit 1.
- Access, validation, transport, malformed response or wait deadline: unconfirmed,
  exit 2. Inspect the retained original receipt/request rather than resubmitting.

Do not catch errors as an empty passing result. An execution state of Passed or a
2xx admission alone cannot establish a passing evidence gate. The examples do not
provide normative certification, hosted code-host attestation or a new model,
webhook, CI provider or write operation.

## Existing native CLI helper

The [public CI guide](/docs/ci) retains its explicit environment checklist and
`python3 scripts/ci_run.py` command. Configure the token separately in protected
process state and retain the original `EVLAB_CI_REQUEST_KEY` and stable execution
labels. The helper invokes the native `runs create --wait` once, passes the exact
request body/key, and preserves the native 0/1/2 result semantics. Its timeout is
unconfirmed and does not automatically retry or cancel. Native admission and
watch share one process, so an uncertain result may require resolving the original
execution; do not invent a new identity because no complete receipt was printed.
The SDK two-phase example is useful when you need to retain a receipt before any
later observation failure.

## Focused qualification

```sh
python3 -I -B tests/local_ci_examples_test.py
```

Eight Python and eight TypeScript controls run the exact published source with
actual SDK transports replaced by controlled urllib/fetch. They exercise original
request/key, one uncertain attempt, explicit identical replay, receipt retention,
access/conflict errors, failed incomplete gate, mismatched run and cancelled
observation. Explicit replay tests compare client requests; they do not prove a
server inserted only one row. Three existing native-helper controls substitute a
process result/timeout, checking original command/body/key, failed-gate exit 1,
uncertainty exit 2 and pre-process credential refusal. They do not run a native
CLI. A public-page control verifies exact snippets, current operation anchors and
caller-supplied provenance copy.

The wrapper uses pinned Node 22.23.2, recorded source/Python hashes, focused strict
TypeScript, the exact closed SDK/example bundle, 15-second owned child bounds and
the sustained 1 GiB floor. No network/service, native CLI build/execution, live IAM,
server deduplication, hosted code-host, install or runtime/OS matrix ran. Older
actual CI/server receipts remain historical with their original scope. No API,
SDK implementation, schema, generated catalog, installation or normal stack changes.

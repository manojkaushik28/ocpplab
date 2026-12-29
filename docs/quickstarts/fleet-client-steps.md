# Preview, retain and inspect a local fleet deployment

These [Python](../../packages/clients/examples/fleet_deployment.py) and
[TypeScript](../../packages/clients/examples/fleet_deployment.ts) examples use
existing generic SDK calls in separate explicit phases. They install nothing,
read no credentials, poll no service, and make no request when imported. Pass an
already configured scoped client through your existing protected authentication
integration. Keep the same workspace/environment throughout an original request.

## Human authority is required

Fleet deployment endpoints reject manual/service-credential authority, even if
the credential names these operation IDs. A generated descriptor or a read/write
capability is not permission. This guide adds no human-login/token issuance,
credential storage or bypass; if you only have the ordinary manual SDK credential,
an API denial is expected. An approved current human-client bootstrap remains the
caller's responsibility and is not qualified by these controlled examples.

Preview requires a current human Operator/Administrator and the existing
`fleetDeployments.preview` read operation. Inspection uses `fleetDeployments.get`
under current human visibility. Creation uses `fleetDeployments.create` write;
failed-item retry uses `fleetDeployments.retry` write and must still satisfy the
original creator, membership revision, original human-session authority, saved
source revisions and current identity availability. The server rechecks these;
no preview flag, receipt or local revision floor can grant access. Do not replace
credentials or copy authority to bypass a lost original session.

## 1. Review a bounded advisory preview

Supply the exact saved active `siteId` and `siteRevision`, immutable
`modelRevisionId` and internal `targetRevisionId`, a prefix and integer count 1–10.
Python `preview_deployment(lab, plan)` / TS
`await previewDeployment(lab, plan, signal)` makes only the advisory preview POST.
It checks the returned plan, fingerprint, derived identities and bounded fields.

The preview creates no stations or connections. `ready` only reports current
identity availability. Online slots are a separate observation; zero slots does
not turn configuration creation into dispatch. Choosing a model/target does not
prove physical compatibility, connection, boot, charging or a passing test.
Unknown/changed choices and unavailable identities require explicit new review,
not an automatic selection replacement.

## 2. Freeze the original creation request, then submit explicitly

Python `original = prepare_creation(preview, original_key)` / TS
`const original = prepareCreation(preview, originalKey)` captures the exact
`{plan, fingerprint}` and your original idempotency key. This pure step sends no
request. It refuses an unavailable preview; the server still recomputes and checks
admission under its original lock. Do not derive a new key after uncertainty.

Only an explicit `submit_creation(lab, original)` /
`await submitCreation(lab, original, signal)` requests creation. The helper sends
one POST, validates the original queued receipt and returns it **before** any
follow-up GET. Retain its ID/revision first. The receipt count is requested
configuration work, not a completed station/connection count or test gate.

A lost/malformed response leaves the original prepared object with the caller.
There is no re-preview, new key/body, automatic retry or hidden replacement
admission. After checking legitimate access and resolving original work, an
explicit replay must use that same object/body/key. These examples are not a UI
coordinator or an automatic double-click/retry mechanism; existing server
idempotency remains authoritative. Client request-equality tests are not proof
of server deduplication.

## 3. Inspect by the retained original ID

Use Python `inspect_deployment(lab, receipt['id'], minimum_revision=receipt['revision'])`
or TS `await inspectDeployment(lab, receipt.id, receipt.revision, signal)`.
This is one current GET, without polling. A failed read never changes a confirmed
creation into another POST. The local minimum only denies an observation older
than an acknowledged receipt; it does not supply an action revision or prove
current authority. A newer returned revision is valid progress. Unknown/foreign
IDs, wrong item bindings or stale receipt floors fail rather than unlock action.

## 4. Review Partial failed items, then request retry deliberately

Read the original deployment first. Python
`selected = review_failed_retry(observed)` / TS
`const selected = reviewFailedRetry(observed)` requires Partial, binds each
ordinal/identity to the original bounded plan and separates failed identities
from already created station IDs. No request is made by this review.

After the user's explicit decision, call `retry_failed(lab, selected)` /
`await retryFailed(lab, selected, signal)` once. It sends only
`fleetDeployments.retry` for the same deployment with **`{revision: originalRevision}`**.
There is no new idempotency key or If-Match header for this operation; its existing
precondition is the body revision. No caller subset is sent. The server queues
only its current Failed items and retains Created configurations, after its own
original-session/source/identity checks. The returned Queued revision must be
exactly one beyond the observed revision. Retain that receipt before a separate
read using its new revision floor.

A 403/404/409 or interrupted action is not permission to resume, create a new job
or repeat an old revision. Stop, inspect the same original ID under legitimate
current access, and review again before another explicit action. The helpers do
not automatically read/retry after failure, and they do not pretend retrying
restores expired original authority. If the server refuses old authority, use
the platform's existing authorized Stop/review-remaining workflow separately;
already created configurations are not undone. No Stop/Resume or protocol run is
performed here.

## Controlled proof and limits

```sh
python3 -I -B tests/fleet_client_examples_test.py
```

Eight Python and nine TypeScript controls execute these exact examples with the
actual SDK and controlled urllib/fetch. They check 1–10 advisory preview, pure
source plan/items agreement, exact body/key retention after uncertainty, confirmed
ID retention after failed GET, current detail after retry, stale/foreign detail,
failed/created review, exact revision-only retry, malformed receipts, authority
conflict/refusal and TS pre-abort. The closed fixture includes only SDK/example
code and the existing pure plan contract. Pinned Node/source receipts, focused
strict typing, 15-second owned child bounds and the sustained 1 GiB floor are used.

No human/MFA/session authorization, server idempotency, worker configuration
creation, online connection, browser, native client, installed SDK or live network
ran. Historical fleet UI/worker receipts keep their original scope. API, SDK
implementation, catalog, contracts and generated files are unchanged. This is an
explicit caller workflow, not fleet activation or a new write permission.

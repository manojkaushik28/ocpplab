# Validate a recorded trace on your local EV Lab server

**Description:** Explicitly submit raw NDJSON for transient local schema checks,
then inspect, review and export only the saved sanitized fields and report.

The workflow first shipped in the source candidate `local-v1.30` with **117 operations**
and migrations **001–052**. A dedicated native build passed the finite HTTP
workflow below. The preserved normal installation remains `local-v1.28` /
95 operations / schema049; it has not been replaced. Use an explicitly configured
new source installation and matching clients. Whole-feature and release
acceptance remain **Partial**. Separate finite CLI, real-MFA and final V5 browser
checkpoints now pass; their exact scopes and open limits are recorded below.

## Choose the processing boundary

The browser's ordinary **Review locally** remains the default: it reviews envelope
relationships in the browser and sends no raw trace over the network. Saving that
sanitized review through the existing six operations still omits all bodies.

Local server validation is a separate, explicit opt-in. Confirm the displayed
loopback destination and consent to `TransientLocalProcessing` before submitting.
The selected raw text is processed in local server memory, not sent to a model,
third-party validator or live OCPP connection. Raw bodies, original identifiers,
filenames and raw digests are excluded from this feature's saved records, generic
request snapshots and audit bodies. Dropping references is not physical RAM erasure.
The opt-in flow has finite installed-Chrome/native117 qualification using
development identities, separately from the real-MFA client tests.

The approved private artifacts must already be installed locally. Choose the exact
baseline matching the NDJSON header protocol:

| NDJSON protocol | `baselineId` |
| --- | --- |
| `OCPP1.6J` | `ocpp16-ed2-errata-2025-04` |
| `OCPP2.0.1` | `ocpp201-ed4-errata-2026-11-app15` |

Checks cover the selected 1.6 lifecycle subset and the selected 2.0.1 lifecycle
and four local-action payloads. They are not certification, all-protocol coverage,
source authenticity, a live device effect or test acceptance. Private schemas and
validators stay local; this workflow does not authorize their redistribution.

## Submit, inspect, then deliberately review

All paths are relative to
`/v1/workspaces/{workspaceId}/environments/{environmentId}`.
Use current scoped access with the exact operation grants below. Operator or
Administrator access is required for submission/review. Export additionally needs
an active evidence export entitlement. Existing grants do not inherit new IDs.

| Operation | HTTP path | Required input |
| --- | --- | --- |
| `traceImports.validateCreate` | `POST trace-imports/validated` | JSON `{rawNDJSON, consent:"TransientLocalProcessing", baselineId}` and original `Idempotency-Key` |
| `traceImports.projection` | `GET trace-imports/{id}/projection` | No body or query |
| `traceImports.reviewProjection` | `POST trace-imports/{id}/projection/review` | `{acknowledge:"SelectedAllowlistedFieldsAndLocalPayloadSchemaOnly"}` and quoted parent revision in `If-Match` |
| `traceImports.exportProjection` | `GET trace-imports/{id}/projection/export` | Both layers reviewed and current exact export permission |

1. Keep one original key for the logical submission. A successful create returns
   201 and a `Location` for `trace-imports/{id}`. The response contains `record`,
   `projectionReview`, and canonical JSON **strings** named `projection` and
   `report`. New records start in quarantine.
2. Inspect both strings. Projection fields are allowlisted: identities use opaque
   aliases, arbitrary text/customData/signatures/error descriptions are omitted,
   and settings `attributeValue` is always omitted. Numeric telemetry keeps its
   declared unit/multiplier without conversion; missing units are Unknown.
3. Read each report status: `Valid`, `Invalid`, `UnresolvedOriginalAction`,
   `UncheckedLocalLimits` or `NotApplicableErrorPayload`. Schema-invalid or
   unchecked content can remain reviewable in quarantine; it does not become
   Passed. Envelope/projection limitation labels retain their original meaning;
   the separate server report carries the selected payload checks.
4. After inspecting those limitations, explicitly acknowledge the current parent
   revision. This can review both layers atomically. An old envelope-only review
   does **not** review the projection. Viewer can read projected content only
   after **both** layers are Reviewed.
5. Export deliberately. The export is the same sanitized detail object, including
   both JSON strings; it is not raw NDJSON or permission to redistribute private
   artifacts. A previous successful read/review does not confer export permission.

The original six envelope operations retain their old semantics. Their get/export
responses contain no projected payload fields. Select `traceImports.delete`
separately if you need deletion; a grant for the four new IDs does not include it. None of the four new operations
is exposed through MCP, including the read/export operations, even when an API
credential has those grants. No automatic model/agent ingestion is added.

## Source-verified client examples

Use the local [Python](../packages/clients/python/README.md) or
[TypeScript](../packages/clients/typescript/README.md) package installation
instructions. These examples match current source signatures; use a client with
the 117-operation catalog, an explicit loopback source API and a protected token.
Do not put tokens in URLs, source files or command arguments.

Python submission and inspection:

```python
import json, os
from pathlib import Path
from evcharginglab import Client

lab = Client(base_url=os.environ["EVLAB_BASE_URL"], token=os.environ["EVLAB_TOKEN"],
             workspace_id=os.environ["EVLAB_WORKSPACE_ID"],
             environment_id=os.environ["EVLAB_ENVIRONMENT_ID"])
created = lab.call("traceImports.validateCreate", body={
    "rawNDJSON": Path("private-trace.ndjson").read_text(encoding="utf8"),
    "consent": "TransientLocalProcessing",
    "baselineId": "ocpp201-ed4-errata-2026-11-app15",
}, idempotency_key=os.environ["EVLAB_IMPORT_KEY"])
if created["projection"] is not None:  # A replay may instead return a tombstone.
    detail = lab.call("traceImports.projection", id=created["record"]["id"])
    checks = json.loads(detail["report"])  # Inspect; do not treat review as a pass.
```

After inspection and a deliberate acknowledgement:

```python
reviewed = lab.call("traceImports.reviewProjection", id=detail["record"]["id"],
    body={"acknowledge": "SelectedAllowlistedFieldsAndLocalPayloadSchemaOnly"},
    headers={"If-Match": f'"{detail["record"]["revision"]}"'})
exported = lab.call("traceImports.exportProjection", id=reviewed["record"]["id"])
```

The same verified TypeScript call parameters are:

```ts
import { readFile } from 'node:fs/promises';
import { Client } from '@ev-lab/client';
const lab = new Client({baseUrl: process.env.EVLAB_BASE_URL!,
  token: process.env.EVLAB_TOKEN!, workspaceId: process.env.EVLAB_WORKSPACE_ID!,
  environmentId: process.env.EVLAB_ENVIRONMENT_ID!});
const created = await lab.call('traceImports.validateCreate', {
  body: {rawNDJSON: await readFile('private-trace.ndjson', 'utf8'),
    consent: 'TransientLocalProcessing',
    baselineId: 'ocpp201-ed4-errata-2026-11-app15'},
  idempotencyKey: process.env.EVLAB_IMPORT_KEY!,
  signal: AbortSignal.timeout(5000)});
// A fresh bounded signal is supplied for each later call.
```

The native CLI's source contract is `call --operation ID --file PATH` (or `-` for
stdin). Its JSON input envelope contains `body` and `idempotencyKey` for create;
review uses `id`, `body` and `headers:{"If-Match":"\"<revision>\""}`. CLI
qualification includes nine actual calls in the real-MFA client run. Use that
separately qualified 117-operation artifact,
not the preserved normal95 executable. This guide does not provide a normal-stack
replacement or launch command.

## Limits, expiry and recovery

Server ceilings remain **16 MiB raw UTF-8**, **8,192 events**, **64 KiB compact
frame**, **depth24** and **2,000,000 nodes**. The combined sanitized product also
has an atomic 16 MiB bound. There is no partial/truncated successful report.
The create JSON transport ceiling is 33,554,944 bytes; the four response ceilings
are 33,587,200 bytes including JSON wrapping/escaping. These are technical limits,
not storage entitlements. Python's request timeout stays10 seconds; caller aborts
and transport failures do not prove a mutation failed to commit.

- **Unconfirmed create / 503:** check current access and the selected local
  artifacts, then resolve using the original key and product. Do not switch keys
  to resolve uncertainty. The key binds the sanitized product/provenance, not a
  retained raw digest.
- **409:** a revision conflict needs a fresh read and explicit review of the
  current revision. An idempotency conflict means that key belongs to a different
  sanitized product. A baseline mismatch needs the approved matching selection.
- **401 / 403 / scoped404:** stop displaying cached private content and refresh
  access/scope explicitly. A cached document or previously listed operation is
  not a current grant.
- **400 / 413:** malformed/invalid-UTF8 or technically oversized input is rejected;
  inspect the bounded input rather than automatically retrying.
- **410:** content was deleted or expired. The existing `DELETE trace-imports/{id}`
  with the current quoted `If-Match` removes envelope and projection/report bodies.
  Seven-day expiry does the same. Content-free metadata remains; replaying the
  successful original create key returns its original tombstone with both strings
  null and cannot recreate that resource's bodies.

## Finite qualification checkpoint

These local receipts are evidence paths, not public artifacts or a combined
release total. The [integrated evidence index](planning/evidence/local-trace-validation-integration.json)
records source, authority and cleanup boundaries separately.

| Checkpoint | Receipt | SHA-256 |
| --- | --- | --- |
| Native v2 HTTP13, fresh52, development current membership/export SQL | `.local/qualification/dev007-j9g5pobb/mounted-validated-report.json` | `b02c8644f3b95944059d7279ae0ff676a3c6ad19f70146ff6b2417f68ebfabca` |
| Actual PG23/private schemas, atomicity, locks and lifecycle | `.local/qualification/validated-trace-4v76dv1j/report.json` | `6102aa459fcf04b8ddb68aaf5ef4eb29053771c93afd27518cfa707fe9c4eb86` |
| Upgrade21: fresh52,49→52,51→52 and failed-migration rollback | `.local/qualification/validated-trace-upgrade-84c932902302/report.json` | `6ed297673530612c25a45fbd1f5057f8b2a1575e8828de5bd4a990c1e64a8e11` |
| Real-MFA clients12, TypeScript12 and nativeCLI9 | `.local/dev046-journal-iam-qualification/round-95fc32d568d2/report.json` | `7bd5e04f0d8de66448eb41618e7d7e1e463c5ee92055a505eae9ff02cc4ef394` |
| Actual113-born credential continuity10 through51→52/117 | `.local/dev078-preupgrade-trace-credential/round-30f0c97916d0/report.json` | `d38065d449f19c30a5565a2ce03d660ef6cd15b405b745d261c23e3ec8ff9340` |
| Final V5 browser10 mandatory, development identities | `.local/qualification/dev007-q3bukwla/delivery-receipt.json` | `b8864e0e2fa6015c65d7a04f37b25fe628fa8495cffa582c143ed1cc312f83c8` |

The native checkpoint exercises Heartbeat examples in both protocols, invalid
quarantine, both review gates, current denial, restart, complete size/UTF8 rejection,
delete/expiry tombstones and an owned DB/log privacy census. It uses development
identities, not real-IAM or browser acceptance. The expiry-only copied sanitized
product has a declared permitted past birth and crosses the actual DB clock; it
is not a second native-authored trace. No native device-action execution, physical
RAM erasure, OS-wide logging/egress or full payload-variant coverage is implied.

## Additional identity and browser evidence

The separately scoped [real-MFA client evidence](planning/evidence/validated-trace-native-clients-iam.json)
records12 genuine identity/client checkpoints, TypeScript12 and nativeCLI9 calls.
All three exact manual credentials were revoked. An API projection-read grant
works through the API while the corresponding MCP tool remains unavailable; old
envelope MCP reads remain unchanged. Python/CLI/TypeScript transport-limit
corrections have focused evidence; the last TypeScript bounds-only delta is
labelled separately from the live HTTP body. This does not establish every OS.

A separate ten-checkpoint run genuinely issues the old six-operation credential
on native113/schema51, stops that API, applies052 and starts117 on the same owned
issuer/database/API endpoint. The same token retains original get/list/key
behavior but receives403 for new operations. A newly issued projection-only token
reads the new report. Actual disposable IdP-management disable durably revokes
owner credentials; re-enabling does not revive the old token. This is not product
self-disable UX.

### Keep an existing station reader through a local upgrade

The [disposable native upgrade check](planning/evidence/dev088-normal-credential-continuity.json)
used the preserved `local-v1.28` executable with 95 operations and schema 049.
An administrator signed in with MFA, created a workspace and issued a credential
limited to `stations.list`. The test stopped that API, applied migrations 050–054
and started the `local-v1.32` native build with 133 operations against the same
issuer, database and API port. The original token returned the same empty fleet.

The original token received HTTP 403 on trace listing, validation and projection
reads. The denied validation left zero projections. After the administrator
explicitly submitted and reviewed a synthetic heartbeat trace, a separate
`traceImports.projection` credential could read the saved projection. The test
revoked that credential and disabled the original owner in the disposable identity
provider. The original token received 403, then 401 after the owner was re-enabled.

All ten checkpoints passed. The test verified cleanup and 164 protected file
hashes. The normal installation still runs schema 049. This evidence covers one
legacy permission and the native `local-v1.32` target. The subsequent
`local-v1.33` session filter has separate development evidence.

The final V5 actual Chrome workflow passes ten mandatory checkpoints in9.257s on
the qualified isolated site: default no-raw review, explicit opt-in,
375px/reduced motion, keyboard both-layer review, export, current export denial,
deletion/tombstones and observed browser-storage privacy. One synthetic307 is
refused before native storage; explicit retry keeps the original key. No raw
request outside the exact opt-in endpoint or remote/model/MCP request was observed.
These are browser observations, not OS-wide egress or storage capture. Earlier
V4 nine-checkpoint observations remain historical. True200% zoom remainsNotRun;
the installed browser did not apply the keyboard shortcut, and the separate owned
extension-worker probe was unavailable. Full AT/OS-egress and release acceptance
stay open. Owned browser/API/PostgreSQL resources and private inputs were removed.
Normal200-before/after and protected164 checks preserve the old95 installation;
they do not imply normal117 activation. Native device startup remains blocked
beforeReady at OriginalSupervisorStartup/Unavailable; no command, Finish or journal
success follows from this independent trace-validation workflow.

## Manual-credential expiry during transaction completion

The later [expiry-tail correction](planning/evidence/trace-credential-expiry.json)
is a separate one-file authority change. Each original credential query returns a
remaining DB-clock lifetime, anchored before that query to wall and monotonic
time. Both receipts stay conservative and irreversible. Existing checks before
and after COMMIT withhold content if that lifetime has elapsed; a post-COMMIT
denial does not claim that an acknowledged commit was rolled back. Exact grants,
owner checks, locks, query count and request/protocol budgets remain unchanged.

Eleven controlled checks exercise the actual authority and transaction functions,
including held live-content and acknowledged-COMMIT awaits. Eight native numeric
receipt checks and the isolated v3 Main compile pass. A separate36.233s actual
real-MFA/native v3 run then passes four owner and five consumer checkpoints.
It creates a genuine report, reviews both layers, issues an exact projection-read
credential and observes its positive200 read. The selected read then witnesses
all four grant reads, content/live checks and the original COMMIT; a private
backend-PID observation confirms the transaction is idle. Only the original
ReadyForQuery response is held5934.358ms, across actual DB-clock credential expiry.
The native API returns403 without projection/report or export-audit growth. The
single issued credential is revoked. This is one post-COMMIT projection-read
frontier, not natural row-lock or write-expiry coverage, the whole IAM matrix,
normal runtime activation or device startup. Earlier v2 functional receipts
retain their original source scope.

One owned real-IAM v3 attempt stopped after33.2s when the human-session HTTP
check returned503, before the expiry consumer. The owned proxy reported
`OWN_PROXY_TRANSPORT_FAILED` and observed zero COMMIT gates. No product cause or
expiry-tail success is inferred. The evidence links the failed owner receipt and
Root's separate post-exit check of five closed ports, absent Main process group,
data/socket removal and stable protected164 hashes. PG status3 and empty Docker
labels are retained owner witnesses, not fresh observations from that check.
The successful successor changes only the owned proxy's EOF/half-close handling
and mechanics tests:18 controls pass, retaining all original14 bodies. Its own
owner and separate Root cleanup receipts are linked independently; all owned
groups, ports, data, identity resources and private inputs are removed.

Reproduce the controlled check without services:

```sh
python3 tests/trace_credential_expiry_test.py
```

The source-bound native leaf uses the existing bounded build tools and requires
a separately coordinated compiler window. It creates only a fresh owned output:

```sh
EVLAB_TRACE_CREDENTIAL_NATIVE=root-slot-approved python3 -I -B tests/fixtures/trace_credential_expiry/native.py --output .local/trace-credential-expiry-reproduction
```

For the raw-validation operation, a client must also reject a non-loopback base
URL before reading credentials or serializing the body; HTTPS alone is not a
local-processing guarantee. Redirect refusal remains required. The SDK locality
guard has [separate focused evidence](planning/evidence/trace-local-transport.json)
for Python8 and TypeScript10 conditions; it does not retag or repeat the
historical real-MFA client receipt.

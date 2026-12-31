# Saved offline traces from the SDKs and read-only MCP

Use a running local API with catalog `local-v1.29` and the six `traceImports`
operations. These examples save **sanitized envelope relationships only**. Raw
NDJSON must first be reviewed/sanitized in the workspace's Offline trace replay
screen. Download the sanitized envelope JSON; do not send raw traffic, payload
bodies, endpoints, original connection/RPC identities or filenames to this API.
Reviewed means omissions were acknowledged, not protocol validity, source
identity, device effect or test acceptance.

## Create exact credentials

Sign in with your real local account and MFA. Select the intended workspace and
environment in Developer access. For the workflow below explicitly select:

```text
read, write, export
traceImports.create
traceImports.list
traceImports.get
traceImports.review
traceImports.delete
traceImports.export
```

Use an Operator/Administrator account with an existing evidence export
entitlement. Credential issuance verifies the current role, MFA and export grant;
SDK installation or a catalog entry grants nothing. Select an explicit expiry.
Store the show-once token in protected process configuration, never source,
terminal output, URLs or browser storage. Existing credentials do not acquire
these operations automatically. Use a separate read-only credential with only
`read` plus `traceImports.list` and `traceImports.get` for inspection/MCP.
Its Viewer ceiling hides Quarantined imports, even if its issuing human is an
Administrator.

Install the local clients using their [Python](../packages/clients/python/README.md)
and [TypeScript](../packages/clients/typescript/README.md) package instructions.
They are local packages, not published registry dependencies.

## Python

`sanitized-trace.json` below is the canonical sanitized envelope export, not raw
NDJSON. Supply your actual API origin and explicit resource scope through the
shown environment variables. Keep `EVLAB_IMPORT_KEY` unchanged when resolving
an uncertain create; generate a new key only for a new deliberate import.

```python
import json, os
from pathlib import Path
from evcharginglab import Client

lab = Client(base_url=os.environ["EVLAB_BASE_URL"],
             token=os.environ["EVLAB_TOKEN"],
             workspace_id=os.environ["EVLAB_WORKSPACE_ID"],
             environment_id=os.environ["EVLAB_ENVIRONMENT_ID"])
bundle = Path("sanitized-trace.json").read_text(encoding="utf8")
key = os.environ["EVLAB_IMPORT_KEY"]
record = lab.call("traceImports.create", body={"bundle": bundle}, idempotency_key=key)
records = lab.call("traceImports.list")
detail = lab.call("traceImports.get", id=record["id"])
# Inspect the sanitized record and its omissions before explicitly reviewing.
reviewed = lab.call("traceImports.review", id=record["id"],
                    body={"acknowledge": "EnvelopeAndCorrelationOnly"},
                    headers={"If-Match": f'"{record["revision"]}"'})
exported = lab.call("traceImports.export", id=record["id"])
assert exported["format"] == "local-offline-trace-envelope@1"
# Delete only when you deliberately want to remove saved content:
# lab.call("traceImports.delete", id=record["id"],
#          headers={"If-Match": f'"{reviewed["revision"]}"'})
```

The default Python request timeout remains10 seconds. No mutation is retried
automatically. A409 revision conflict requires a fresh get and explicit review
of the current revision. A410 withholds expired/deleted content. Reusing a
successful original create key resolves its original record, including a
content-free tombstone; it cannot recreate deleted or expired bodies.

## TypeScript

```ts
import { readFile } from 'node:fs/promises';
import { Client } from '@ev-lab/client';

const lab = new Client({ baseUrl: process.env.EVLAB_BASE_URL!,
  token: process.env.EVLAB_TOKEN!, workspaceId: process.env.EVLAB_WORKSPACE_ID!,
  environmentId: process.env.EVLAB_ENVIRONMENT_ID! });
const bundle = await readFile('sanitized-trace.json', 'utf8');
const record = await lab.call('traceImports.create', {
  body: { bundle }, idempotencyKey: process.env.EVLAB_IMPORT_KEY!,
  signal: AbortSignal.timeout(5000) });
const detail = await lab.call('traceImports.get', {
  id: record.id, signal: AbortSignal.timeout(5000) });
// Inspect detail before this deliberate acknowledgement.
const reviewed = await lab.call('traceImports.review', { id: record.id,
  body: { acknowledge: 'EnvelopeAndCorrelationOnly' },
  headers: { 'If-Match': `"${record.revision}"` },
  signal: AbortSignal.timeout(5000) });
const exported = await lab.call('traceImports.export', {
  id: record.id, signal: AbortSignal.timeout(5000) });
// Deliberate deletion uses headers: { 'If-Match': `"${reviewed.revision}"` }.
```

Use a fresh bounded signal for each logical request. The example keeps a5-second
caller budget; it does not change any server or protocol deadline. A client
abort is not proof that a mutation did not commit. Resolve an uncertain create
with the original key under fresh access instead of replaying it with a new key.

## Read-only MCP

POST JSON-RPC to the same API origin's `/mcp` with your **read-only** bearer,
`Content-Type: application/json`, `Accept: application/json, text/event-stream`
and `MCP-Protocol-Version: 2025-11-25`. The server returns406 when either
required Accept representation is missing.
Initialize using protocolVersion `2025-11-25`, then request:

```json
{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
```

For an exact list/get-only credential the roster is `traceImports_list` and
`traceImports_get`, each with read-only annotations. Invoke either with
`tools/call`; get takes the saved record ID:

```json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"traceImports_get","arguments":{"id":"<saved-import-id>"}}}
```

Inspect `result.isError` as well as the HTTP status. The complete successful
`structuredContent` matches the original API document; the historical text
representation contains the same JSON. Quarantined content remains unavailable
to the Viewer ceiling. Revoked/expired credentials fail current authentication;
a previously listed tool is no permission receipt. MCP never exposes writes,
even when another credential has write operations. This quickstart does not
implement MCP writes or the deferred D05 paths.

The server retains its8-second internal MCP forwarding budget. Technical caps
remain33,554,496 request bytes for create,33,570,880 response bytes for get and
16,777,216 for export. MCP counts its **whole JSON-RPC entity**, including both
representations/escaping; an oversized complete response is rejected rather
than truncated. Use the original API/SDK document when MCP cannot carry the
whole entity. None of these limits selects an aggregate storage entitlement.

## Explicit integration checkpoint

`tests/offline_trace_sdk_mcp_test.py` is opt-in through
`EVLAB_OFFLINE_SDK_MCP=root-slot-approved`. It attaches to the central owner's
real-Keycloak/native-Main fixture using a private0600 descriptor and separate
human-token file. It creates its own organization through actual onboarding,
issues exact manual credentials via actual HTTP, exercises both SDKs and
read-only MCP, then revokes its credentials. It does not start duplicate IAM
services, SQL-create credentials, synthesize caller grants or retag a controlled
fixture as real authentication. Actual execution is separate from source
preparation and requires the fixture owner's released lifecycle window.

## Recorded local verification

The attached checkpoint passed all11 stages against the frozen native Main
(`a34f3d17…`), catalog113 and fresh schema001..051. A real MFA Keycloak account
onboarded a separate organization through the API, then issued exactly three
manual credentials: six offline operations, read-only list/get, and list-only.
All three were revoked through the actual HTTP credential endpoint afterward.

The actual Python client and Node TypeScript client exercised create/list/get,
revision-bound review, sanitized export, deletion, original-key resolution and
stale-revision denial. The TypeScript consumer passed11 conditions with its
unchanged5-second request signals; Python retained10 seconds. MCP initialized
with the required dual Accept header and preserved its8-second forwarding
budget. Actual list/get returned the complete same API document, Quarantined
content stayed hidden from the Viewer ceiling, narrower grants withheld tools,
and explicit revocation denied subsequent MCP/SDK requests. No MCP write was
invoked.

This is finite local real-IAM/native-backend HTTP evidence. The clients themselves
ran in Python/Node, not Perry; it is not a native-client, device-command,
production-IAM, deferred D05 or full-release qualification. No future raw-input
feature was included: all create requests carried sanitized envelope text.
Earlier helper/setup failures and their source versions remain preserved,
including the import-shadowing and missing MCP Accept failures. The corrected
consumer receipt is `offline-sdk-mcp-actual-http@1` with SHA256
`acb1708ab241ee2023a4cd8b72350b0b82650bb0d61098a067bdb2b3fc1a0c19`.

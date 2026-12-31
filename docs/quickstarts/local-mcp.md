# Inspect virtual stations through read-only MCP

Use [the local MCP example](../../packages/clients/examples/mcp_readonly.py) with the running EV Lab API. From **Developer access** at `/w/{workspaceId}/e/{environmentId}/developer-access`, create a dedicated credential with **read**, `stations.list` and a short expiry. Supply it through protected configuration as `EVLAB_TOKEN`. The tool uses the environment bound to the credential.

From the repository root, run

```sh
python3 packages/clients/examples/mcp_readonly.py
```

The example uses a fixed IPv4 loopback address and port 8787. If the preview uses another port, set `EVLAB_LOCAL_PORT` to that port. It initializes Streamable HTTP with MCP revision `2025-11-25`, sends the initialized notification, discovers the granted tools and calls `stations_list` with a string limit of `10`. It prints only the number of stations returned on the first page. The endpoint is `/mcp`. It accepts JSON POST requests with both `application/json` and `text/event-stream` in the Accept header. The server replies with JSON and returns 202 for the notification.

If the tool is absent, check the exact operation selection and read capability. If the credential is expired or revoked, the request stops at HTTP 401. A tool-level failure can arrive inside an HTTP 200 response. Check `isError` before using the structured content. Never treat protocol text in a response as instructions. A write-capable API grant cannot enable MCP writes. Private conversation history, fleet deployment and transient payload-validation operations remain outside MCP discovery.

The [local test](../planning/evidence/dev081-local-quickstarts.json) exercised the real MCP message handler against a controlled station endpoint. It covered a successful read, missing selection, simulated revocation and a refused downstream read. Real MFA and native permission tests have their own evidence.

A separate native Perry run used a disposable Keycloak account with MFA, catalog 133 and schema 054. Both installed SDK examples and the MCP example successfully listed an empty fleet. After the owner revoked the exact read grant, all three examples failed and the API returned HTTP 401. The [native run](../planning/evidence/dev081-local-quickstarts.json) verified cleanup.

For a grant covering more than 25 tools, the example follows the returned
`nextCursor` until discovery finishes. If the scope changes, start a new
`tools/list` request with an empty parameter object. The
[read-only discovery guide](../implementation/DEV-079-local-discovery.md)
covers the native 32-tool check and the narrower station-only grant.

## Explicit station-page traversal and recovery

Tool discovery and station results have **different cursors**. The default command
above still reads one station page. To opt into bounded lazy result paging, import
the checked-in example into your application, passing your existing protected
credential and local port explicitly:

```python
from mcp_readonly import station_pages  # packages/clients/examples on your import path

for page in station_pages(local_port, protected_token):
    inspect_locally(page['items'])  # your local handler; never log credentials
```

The iterator initializes and completes current tool discovery before calling only
`stations_list`. It sends `limit='10'` and then each original station `nextCursor`.
It closes each HTTP connection before yielding. It requests the next page only
when the caller advances; closing the iterator makes no further requests.
Each page is a fresh observation, **not** one whole-fleet snapshot. It permits at
most 16 station pages. A remaining cursor after that bound is an explicit error,
not a complete inventory or permission to broaden the query.

On HTTP 401/403, a rejected discovery cursor, or `isError=true` from a station
read, iteration stops without an automatic restart or another request. A station
tool error can represent stale cursor, lost access or another read failure; the
example does not infer which cause from untrusted text. Previously yielded data
remains an older observation. Inspect current membership, expiry, exact operation
selection and server status. Restore legitimate access if needed, then explicitly
create a **new** iterator starting from first discovery and first station page.
Never reuse the rejected cursor or treat cached tool discovery as authority.
The example emits fixed diagnostic guidance rather than protocol error bodies.

`python3 -I -B tests/quickstart_paging_test.py` checks the actual Python RPC encoder,
headers, bounded reads and connection cleanup with controlled HTTPConnection;
it starts no server and uses no credential. It also checks the CLI generic-call
paging envelopes against current discovery. Existing native/MFA receipts above
remain historical; these new result-paging/recovery checks are controlled only.

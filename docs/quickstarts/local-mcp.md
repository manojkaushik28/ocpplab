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

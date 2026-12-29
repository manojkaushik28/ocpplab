# DEV-079 scoped read-only MCP discovery

The existing `/mcp` tools service now supports standard `tools/list` pagination. Discovery is still narrowed only by the current scoped credential's capabilities and exact operation set. There is no new domain parameter, endpoint, resource adapter, write tool, grant, consent bypass or external effect.

## Paging and compatibility

A first `tools/list` request uses `{}`. At most 25 tools are returned. Follow `result.nextCursor` by sending `{ "cursor": "the-original-opaque-value" }` until the property is absent. Small grants keep their original single-page `{tools}` response shape. Catalog order is preserved; tools are never silently omitted by a page limit. Multiple clients may interleave pages independently.

The process-local opaque cursor stores only an offset, expiry and a digest binding catalog revision, principal, authority, credential ID/generation, workspace/environment and the exact scopes/operations. It never caches a grant, resource response or permission. The allowlist is recalculated from the current account on every message; HTTP authentication remains upstream, and actual tool calls still forward the current bearer through the existing scoped local API and its authority checks. Scope/grant/catalog changes, restart, one-hour expiry or eviction from the bounded 1000-cursor inventory require fresh discovery. Later pages inherit the original chain expiry instead of extending it. These are discovery bookkeeping limits, not run/traffic budgets.

Tool input discovery now retains the original operation query-schema constraints, including exact filter enums and page/cursor bounds, rather than replacing them all with a generic string limit. Downstream validation remains authoritative. Calls preserve their existing bounded argument checks, eight-second local transport timeout, complete-response byte caps and specialized journal parser/complete-entity guards.

All write operations remain omitted/refused. Fleet deployment and assistant-history tools remain excluded, as do all four transient raw-payload validation/projection operations even when a credential permits their API reads. Read-only hints are descriptive, not a way to bypass the allowlist or current export entitlement. Evidence remains untrusted data, never executable instructions.

## Local client example

`packages/clients/examples/mcp_readonly.py` now follows discovery pages before locating `stations_list`. Its existing initializer, protocol, dual Accept header, ten-second HTTP timeout, two-MiB example response bound, local endpoint and first station-page behavior are unchanged. It refuses duplicate tool identities, repeated/invalid cursors and more than 16 discovery pages rather than presenting a partial catalog as complete. Narrow the exact credential operations or restart discovery after a current-access error. This loop performs only discovery reads; it never retries a mutation or widens the credential.

```sh
python3 -I -B tests/mcp_discovery_paging_test.py
python3 -I -B tests/mcp_discovery_example_test.py
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc -p tests/fixtures/mcp_discovery/tsconfig.json
```

Fourteen actual handler controls and five actual example controls pass. They cover complete ordered paging, interleaving, expiry, changed authority/generation/scope/grant/catalog, small-grant compatibility, exact input schemas, forced private/write denial, original API cursor forwarding, downstream denial and preserved result caps. The actual handler/catalog and example are used; HTTP forwarding and catalog-revision change are explicitly controlled test ports. No sockets, real credentials, service, browser or native build runs. Current-IAM HTTP, native Main rebuild and real external MCP-client acceptance remain Not run.

The permanent handler wrapper uses the existing owned-process helper, 15-second stage bounds and sustained 1 GiB floor, retaining fresh `.local/qualification/dev079-discovery-*/report.json` source hashes/logs and cleanup. The [native Perry check](../planning/evidence/dev079-native-discovery.json)
used a disposable Keycloak MFA administrator and two explicit read grants.
One grant listed 32 selected tools in pages of 25 and 7. The separate
station-only grant received one tool and rejected the first grant's cursor.
The Python example read the empty station list with each grant. After
revocation the original cursor returned HTTP 401. Both grants were revoked
and all disposable resources were removed.

Connected-app OAuth and consent, additional client runtimes and full
DEV-079/SCN-30 acceptance remain open.

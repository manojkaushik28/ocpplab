# DEV-081 local CLI and MCP paging recovery

## Concrete delivery

The public MCP example already followed current tool-discovery pages but offered
only one station result page. `station_pages(port, token)` now provides a separate
lazy bounded station iterator. Existing `list_stations`, default command output,
MCP revision, local address, timeouts and 2 MiB entity bound remain unchanged.
No CLI, server, catalog, schema, grants or credential interface changes.

The iterator sends only the discovered read-only `stations_list` tool with limit
10 and the original returned station cursor. Discovery and resource cursors remain
separate. It validates the page container, explicit nextCursor and maximum ten
items, refuses repeated/invalid cursors and raises after 16 pages if traversal is
unfinished. Connections close before each yield. It makes no request until
advanced; consumer close stops without a request. Rejected discovery gets fixed
restart guidance without printing server error bodies.

Any HTTP access denial or tool-level error terminates the original iterator.
There is no automatic restart, credential fallback, broader query, write, or
inference of a specific stale/source/permission cause from untrusted tool text.
After inspecting current legitimate access, the caller may explicitly construct
a new iterator, which starts fresh discovery and resource paging. Older yielded
pages remain older observations; neither discovery nor pages grant access.

## Published workflow

- [MCP quickstart](../quickstarts/local-mcp.md): existing default plus the explicit
  lazy iterator, bounds and recovery semantics.
- [CLI quickstart](../quickstarts/local-cli.md): current --schema, explicit context,
  first/next JSON envelopes for the existing generic call, error exit and an
  explicit return to the unchanged first-page query after inspecting access.

The CLI input files in the fixture exercise actual `prepareCall` and current
`catalog()`/OPERATIONS. Cursor content is encoded as data, not another query or
operation. String-type refusal, absent body/key and fixed read-only GET discovery
are checked. The two published JSON documents are compared with those exact test
inputs, substituting only the explicit ORIGINAL_NEXT_CURSOR placeholder.

## Reproduce

```sh
python3 -I -B tests/quickstart_paging_test.py
node node_modules/typescript/bin/tsc --noEmit
```

Nine new controlled Python checks run the actual published `rpc` encoder and
station iterator with a controlled HTTPConnection and no socket. They cover
independent cursor domains, lazy traversal, rejection then explicit fresh start,
401/403 stop, static discovery-error guidance, repeated station cursor, consumer
close, explicit finite limit, malformed/oversized page and published JSON parity.
Three controlled TypeScript checks exercise actual CLI input preparation/current
discovery. Five existing discovery-example regressions retain the previous
first-page behavior. Those five are regression coverage, not new acceptance.

The wrapper pins Node 22.23.2 and records Python/source hashes, per-stage outputs,
pre/post source equality and owned process-group cleanup. Each stage is bounded
to 15 seconds with the existing sustained 1 GiB disk guard. The small closed bundle
records actual imported CLI/contracts/jsonschema hashes and refuses API, Main,
keyring, login or ignored-source inclusion. It does not execute a native CLI or
mock a successful native process.

Focused and workspace strict TypeScript passed. No service, real credential,
network, browser, native build, full site build, installed package/OS matrix or
current-IAM workflow ran. Existing historical native/MFA proofs are preserved and
are not extended to new station-result traversal by these controls. No push or
normal-stack change is part of this isolated commit.

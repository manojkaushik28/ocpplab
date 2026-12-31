# Page local CLI station reads deliberately

Use the existing native CLI built for your supported local platform. This guide
adds no build, login, token storage or mutation step. Follow
[local credential setup](/developers/cli#sign-in) first and use explicit workspace,
environment and the local port. A dedicated credential needs **read** and the exact
`stations.list` operation. Never put its secret in a command flag or a request file.

Inspect current discovery without a credential lookup:

```sh
.local/native/lab --schema
.local/native/lab --help
```

Check that `stations.list` is a read-only GET operation with `limit` and `cursor`
queries. Prepare a regular UTF-8 JSON request file, for example `stations-page.json`:

```json
{"query":{"limit":"10"}}
```

Run one read using the original context:

```sh
.local/native/lab call --operation stations.list --workspace WORKSPACE --environment ENVIRONMENT --port LOCAL_PORT --file stations-page.json
```

JSON output contains `items` and `nextCursor`. A successful `items=[]` with
`nextCursor=null` is an empty final page. A failed read or nonzero exit is **not**
an empty result. To request the next page, copy the exact returned cursor into the
JSON string value in the same file, retaining the original limit and context:

```json
{"query":{"limit":"10","cursor":"ORIGINAL_NEXT_CURSOR"}}
```

Use a JSON writer/editor rather than constructing a shell command from response
text. The generic call encodes cursor data as one query value; it cannot introduce
another query field. Repeat the same explicit read command only after inspecting
the preceding successful result. This guide does not run a background scan or
retry a command automatically. Cursor pages are current observations, not a stable
multi-page snapshot.

On a rejected/expired cursor, stop paging and inspect stderr and current access.
After checking current context and grants, an explicit fresh read uses the
**original first-page file without cursor**. On 401/403 or an expired credential,
restore legitimate access through Developer access or the supported sign-in flow
before explicitly starting over. Do not reuse stale cursors, broaden permissions,
change identities silently or treat a previously successful page as a current
grant. Existing CLI error exit 2 remains a retrieval/client failure; it does not
cancel server work or request a write.

`python3 -I -B tests/quickstart_paging_test.py` checks the two JSON envelopes against
the actual CLI `prepareCall` and current catalog, including encoded cursor data
and strict string-query refusal. Those tests use controlled files and no HTTP.
They do **not** execute a native CLI, an OS credential provider or a live account.
Existing native CLI and real-IAM qualifications remain separate. There is no new
CLI/API/catalog interface or automatic recovery policy in this delivery.

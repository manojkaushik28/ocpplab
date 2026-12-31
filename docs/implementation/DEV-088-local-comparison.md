# Compare two offline replays of a reviewed trace

Open **Trace replay** at `/w/{workspaceId}/e/{environmentId}/trace-replay`.
Choose a saved, available **Reviewed** import. The workspace retrieves its
sanitized envelope through the existing scoped read. Select **Compare two
replays** to fold the entire recorded sequence twice from empty state. This
does not move the manual playback cursor. Comparison reports completed
exchanges, errors, pending aliases, orphans and duplicates.

The two passes compare their complete final envelope states. They preserve
recorded order, including unknown clocks and timestamp regressions. A match
means the local folds produced equal final states. It cannot establish device
effects, source authenticity, payload conformance or test acceptance.

## Export and check the same comparison

With export permission, choose **Download replay comparison**. The workspace
checks current entitlement through the existing sanitized envelope export,
compares the returned bundle with the open bundle and checks the display
deadline. After a matching response, it prepares
`trace-replay-comparison.json` and revokes the temporary download URL.

Reopen the same reviewed import. Under **Verify a saved comparison manifest**,
select the downloaded file. The browser computes both folds again and compares
the canonical UTF-8 bytes. A changed digest, clock, mapping, replay revision or
claimed result fails verification. The file must be unmodified and at most
1 MiB. A verified manifest does not extend the display deadline or authorize
export. Comparison and file verification need no additional requests. Opening
the record and requesting a download each require a scoped API read.

The versioned `local-offline-trace-comparison@1` manifest identifies the
`envelope-alias-and-order@1` mapping, `envelope-fold@1` algorithm, omitted-body
policy, protocol, event count, sanitized byte length and SHA-256 of the
canonical sanitized envelope. Its two final states contain counts and pending
aliases. The file excludes raw bodies, raw hashes, account and workspace
identifiers, original connection names and original RPC identifiers. The
comparison has no server-side storage. WebCrypto is required to compute the
digest. Clearing or replacing the local trace invalidates the result. A stale
request cannot restore it after an access loss, expiry or workspace disposal.

## Scoped checks

Run the comparison and original workspace checks with the local Node 22
toolchain and the project dependencies installed.

```sh
python3 -I -B tests/trace_replay_comparison_test.py
python3 -I -B tests/test_offline_trace_workspace.py
python3 -I -B tests/test_offline_trace_ui.py
node node_modules/typescript/bin/tsc --noEmit
```

The 17 focused cases exercise complete folds, regressing and absent clocks,
correlation gaps, private sentinel exclusion, canonical verification, invalid
files, role restrictions, changed exports, stale results, expiry and URL
revocation. Controlled requests and DOM models check the visible controls.
The transport tripwire observes zero attempts. A test-only expiry timer stands
in for the existing display timer. These checks cover local computation and
controlled UI transitions. Actual browser, current-account, accessibility,
operating-system egress and full release qualification remain open.

## Local browser verification

The reviewed trace screen now compares two complete local replays, downloads a versioned comparison after a fresh scoped export, and verifies the downloaded file against a reopened trace. Seventeen focused controls passed. In Chrome with real MFA, both final states matched for a reviewed two-event heartbeat trace. Search, comparison and verification generated zero additional requests. The explicit export used one request.

See the [integrated browser checks](../planning/evidence/dev088-dev106-browser-delivery.json).

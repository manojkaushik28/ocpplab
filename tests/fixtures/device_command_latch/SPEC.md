# Original GetVariables failure observation

The historical controlled reproducer in commit `af9d0c4` exercises the original runtime
at `5c926ec`. Use the existing selected private validation files in
`.local/ocpp201-runtime` and Node 22.23.2 from the repository root.

```sh
node --experimental-transform-types --test tests/fixtures/device_command_latch/run.mjs
python3 -I -B tests/device_command_latch_test.py
```

The loader maps `ws` to the existing in-memory fixture. The controlled
repository, original runtime, selected validator and both transport peers
execute directly. The test holds the outbound proof after verification and
the station after its reply plan. At 2999 ms a reply and a volatile checkpoint
complete. At 3000 ms the original uncertainty records `TIMEOUT`, false
`written` and true `wireReported`. Releasing proof produces a later
`ControlWritten` alongside a frozen unconfirmed outcome and no response.
The test port mirrors the original writer's uncertainty consistency check
and refuses the checkpoint. This reproduces a possible failure ordering
without measuring native elapsed time or executing a retained SQL writer.

## Fresh failure-only fixture

Start with the reviewed [boot fixture procedure](../device_boot_latch/SPEC.md).
After its consumer and owner splice, run this directory's `attach.py` as a
second preparation step before computing inverse proofs or source pins.

```python
consumer, owner = command_attach.candidate_sources(consumer, owner)
```

Copy `command_latch.py` beside the new consumer and `latch.py`. Include both
helper leaves, both preparation sources and their hashes in the new review,
owner inventory and inverse proof. Retain all original limits, release gates
and cleanup checks. The new pin only binds a new candidate. Existing owner
reviews and receipts remain separate.

Only failure at `OriginalCommandCheckpoint` may append `commandSourceLatch`
to the report. The reader reuses the original owned descriptor, directory,
database, pinned executable and deadline checks. One read-only transaction
scopes the observation to the MFA owner, workspace, local environment, run,
station, execution fence, admitted ReadIndicator command and original wire
alias. The sole projected row contains closed fault codes, two uncertainty
flags and bounded counts for this command's entries and directional frames.
The SQL examines necessary private fields inside the database. IDs, hashes,
unlisted codes, raw payloads and exception text stay outside the report.

An absent uncertainty row yields null code and flags. A foreign scope,
missing alias, invalid projection, duplicate evidence, expired budget or
database error yields `Unavailable`. The snapshot may precede later writes
or retention. A false recorded `written` beside `controlWritten=1` identifies
a disagreement at observation time. It cannot establish the precise await,
delivery or success. The controlled Python checks mock the database process
and check SQL shape, attachment and output boundaries.

## Current proof ordering

The current test includes the corrected runtime. It checks four cases.
At 2999 ms the reply is available. At 3000 ms the call stays timed out.
The runtime waits for an already-started write proof under the original
case limit, then records uncertainty with the written flag set. A failed
proof or an exhausted case budget closes the command without a checkpoint.
These are controlled results using volatile storage.

The native local-v1.34 attempt reached Ready and admitted the original
command. Its failure observation showed an outbound request and a station
inbound frame with no control proof or receiver record. The first stored
source fault was STORAGE_UNAVAILABLE. The uncertainty record contained
TIMEOUT, written false and wireReported true. The runtime closed before
Finish or journal retrieval. The exact storage failure remains unresolved.

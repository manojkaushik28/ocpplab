# Original device startup failure evidence

This helper is for a separately reviewed, **fresh** owned read-command fixture.
It makes no product changes. It has no standalone connection command. The
controlled tests use a mocked subprocess, an owned temporary file tree and
synthetic UUIDs. No PostgreSQL, identity provider, Main or device service is
started.

## Observation

Only a failure at `OriginalOwnerReady` can add `bootSourceLatch` to the
consumer report. The helper checks the private descriptor, original round,
database directory, PostgreSQL 18, postmaster port and pinned psql executable.
It reuses the original consumer's live check and both deadlines. One read-only
transaction rejects a foreign data directory before selecting a single row
for the original MFA principal, workspace, local environment, assessed run
and station. The first fault must match the immutable execution fence.

The returned report is either `{"status":"Unavailable"}` or an observed row
with these fields.

- `executionStarted` records whether first-execution metadata exists.
- `firstSourceFault` is a closed code, `Other` for unlisted codes, or null if
  no matching latch was visible at observation time.
- `wireAllocations` and `frameMetadata` count retained wire metadata rows and
  `DeviceFrame` metadata rows for the run. Both counts are bounded at 4096.

No raw payload, IDs, hashes, exception text, credentials or transport bodies
are returned. A read failure cannot replace the original startup failure. A
missing row, late result or invalid output remains unavailable. A null latch
does not prove that no failure occurred. The snapshot may precede a later
commit. Counts establish retained records only, never socket delivery, Ready,
command success, chronology or RPC elapsed time.

The closed codes `MESSAGE_TIMEOUT` and `TIMEOUT` distinguish two possible
first writes. The runtime records the original failure before translating
transport `MESSAGE_TIMEOUT` into `DeviceFault('TIMEOUT')`. Both can yield
`RuntimeBoot` and `RuntimeMessageTimeout`. An earlier source fault can win
the latch, and other timeout paths can use the same codes. The codes alone
cannot identify an exact await or duration. Previously recorded `Other`
values stay ambiguous.

## Attach during fixture preparation

1. Start from the original read fixture sources and use the existing reviewed
   preparation sequence to construct fresh candidate bytes. Choose a new,
   unused `.local/native-integrated-read-<name>` namespace. Preserve all
   previous artifacts and reports. Do not copy a previous round.
2. After the existing consumer pin substitution and **before** computing
   inverse splices and source pins, import `attach.py` with the preparer's
   existing trusted module loader. Supply the prepared consumer and owner
   bytes to `candidate_sources` as below. The helper rejects a mismatched owner
   pin or altered selector. The only owner delta is the new consumer SHA.
3. Copy `latch.py` unchanged into the fresh fixture beside `consumer.py`.
   Keep it outside the historical source inverse map as an additional leaf.
   Include its digest in the new review, the consumer's source list and the
   owner's existing file inventory. Retain the original consumer, owner and
   fixture origins in the inverse proof, including the new insertions. Record
   the exact helper and preparer hashes independently.

```python
consumer, owner = attach.candidate_sources(
    files["consumer.py"].encode("utf-8"), files["owner.py"].encode("utf-8")
)
files["consumer.py"] = consumer.decode("utf-8")
files["owner.py"] = owner.decode("utf-8")
```

4. Recompute the fresh patch, inverse proof and review from the final bytes,
   including the additional leaf before enumerating the fixture files. Use
   the existing qualified preparation with its own fresh receipt and private
   artifacts, then the required unchanged owner preflight. Verify all source,
   tool, artifact and protected-file hashes. No existing review can authorize
   modified bytes. Only Root can release a separately approved new owner.
5. Preserve existing time limits, failure handling, cleanup and evidence
   checks. An original failure remains a failed result even if the extra
   observation succeeds. Check the closed report only. No retry is introduced.

Run the isolated controls with `python3 -I -B tests/device_boot_latch_test.py`.

## Controlled startup checks

Use Node 22 with the repository's installed esbuild. The required alias
routes every `ws` import to the in-memory fixture for this test bundle only.
Run from the repository root with the alias intact.

```sh
node node_modules/esbuild/bin/esbuild tests/fixtures/device_boot_latch/timeout.test.ts \
  --bundle --platform=node --format=cjs \
  --alias:ws=./tests/fixtures/device_boot_latch/memory-ws.ts \
  --outfile=.local/boot-timeout.test.cjs
node --test .local/boot-timeout.test.cjs
```

The checks run actual startup, owned pair, transport, reference, reply guards,
frame verification and failure translation against a fenced volatile repository.
The validation and identity ports use controlled inputs. The test advances
mock timers and the monotonic clock together at the original 3000 ms deadline.

| Boundary | First source fault | Translated startup |
| --- | --- | --- |
| Station inbound capture completes at 3000 ms | `MESSAGE_TIMEOUT` | `RuntimeBoot`, `RuntimeMessageTimeout` |
| Inbound frame proof completes at 3000 ms | `TIMEOUT` | `RuntimeBoot`, `RuntimeMessageTimeout` |

Both cases retain one wire allocation and four frame rows. At 2999 ms each
control continues to initial status, where an explicit test stop prevents
another allocation. These checks cover controlled behavior only. They make
no native timing, private schema, retained database or Ready claim.

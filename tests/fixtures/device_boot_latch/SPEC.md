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

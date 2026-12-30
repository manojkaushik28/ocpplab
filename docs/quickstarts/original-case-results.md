# Read original regression cases and separate latest results from history

Use the checked-in [Python example](../../packages/clients/examples/cases.py) or
[TypeScript example](../../packages/clients/examples/cases.ts) with an existing
scoped client and the exact existing `cases.list` and `cases.results` read grants.
Copy [case_originals.json](../../packages/clients/examples/case_originals.json)
beside the example: it is the source-checked public project catalog/selection
snapshot, not credentials, current results, a permission cache or an external
standards catalog. TypeScript needs `resolveJsonModule: true` when compiling this
example and its JSON import.

```python
from cases import read_case_catalog, read_case_results

scope = {"workspaceId": workspace_id, "environmentId": environment_id}
original = read_case_catalog(lab, scope)
observed = read_case_results(lab, original, "registration-heartbeat")
latest = observed["results"]["latestRun"]       # May be None: no recorded run.
history = observed["results"]["historicalRuns"] # Never substitutes for latest.
```

```typescript
import {readCaseCatalog, readCaseResults} from './cases';

const scope = {workspaceId, environmentId};
const original = await readCaseCatalog(lab, scope, signal);
const observed = await readCaseResults(lab, original, 'registration-heartbeat', signal);
const latest = observed.results.latestRun;       // May be null.
const history = observed.results.historicalRuns; // Separate retained observations.
```

These are two explicit JSON GETs, not an execution loop. No run/suite creation,
review confirmation/withdrawal, cancellation, download, polling or activation is
performed. The same helpers can inspect `internal-charge` or
`authorization-rejection`, selected from the returned original catalog. No
third-party case, normative text, extra protocol or new grant is introduced.

## Original catalog and selection consistency

The finite catalog revision is `evlab-original-regressions@1`: three original
project cases, each revision 1, local OCPP 1.6 station against the internal
reference. The source explicitly disclaims normative conformance/certification.
Definitions, titles, module/template identity and the charging case's required
independent `capture-continuity` check remain intact. They are not executed or
locally resolved by the examples. Changed/missing/duplicated catalog entries,
source, definitions or requirements are rejected instead of silently adopted.

The adjacent public data is checked against the actual pure catalog, suite and
reference contracts. Its expected `definitionSha256` uses the existing canonical
normalized original definition, not arbitrary JSON formatting of the raw catalog
item. Reproduction is `node tests/fixtures/case_sdk_examples/originals.mjs` with
the repository's pinned Node/dependencies; it rewrites only that example data.
A digest/metadata match is not independent proof of all execution sources.

Each retained summary must bind the selected catalog revision and case ID.
`references.latest` / `references.history` label exact full selection metadata as
`MatchesOriginalSelectionMetadata` or `UnavailableOrInconsistent`. The latter
can occur on a legitimately returned blocked run with changed retained metadata;
it is kept visible as historical evidence, without qualifying that selection or
hiding the current denial. Matching metadata still does not prove complete
captures, current human review or physical execution. The full server evidence
gate and original source guards remain decisive.

`selectedScope` is captured caller context. These responses have no server scope
echo, so configure the SDK for that same workspace/environment. Each actual call
requires current server authority, scope and exact operation grant. Stored
catalogs, runs, expected hashes and matching IDs never confer access. The examples
construct only exact local scoped run links from returned original run IDs; they
do not follow links, load frames or request reports.

## Latest is not historical best

`latestRun` is the latest recorded run for this exact case; `historicalRuns` is
separate, newest first. A latest Skipped, Running, failed or expired observation
is not rescued by an older pass. A null latest with empty history means no
returned execution, not Passed, Skipped or a synthesized result. No case is
created to fill a catalog denominator, and no aggregate gate is calculated.

The results endpoint returns at most 20 runs: latest plus at most 19 historical
rows, `historyLimit=20` and an explicit `truncated` flag. It has no cursor, query
filter, total or older-page operation. Twenty rows with `truncated=false` is valid;
truncation cannot be ignored or worked around with an invented page request.
Ordering uses database creation time/run ID. Returned timestamp normalization can
lose database microseconds, so equal visible times cannot safely be re-sorted by
ID. The examples preserve server order and reject duplicates or visibly reversed
times without fabricating missing precision.

Keep `state`, `recordedGate`, current `gate`, evidence availability and cleanup
separate. Automated Passed/recorded Passed can remain current Blocked while the
charging case needs independent review. Expired evidence can retain a historical
Passed state/recorded gate but current Blocked; the metadata link is not evidence
reconstruction or an export entitlement. Original Failed first cause and Uncertain
cleanup are not rewritten because a later cancel was requested. Summary fields
alone are not detailed/manual review evidence or a current qualification proof.

## Failures and checked limits

Wrong/missing scope or case, current revocation, storage errors and transport
failures retain existing SDK semantics. There is no broader search, historical
best fallback, auto retry or hidden current-run read. A changed/unsupported catalog
requires an explicit review of the new contract and example data, not a relaxed
validator. TypeScript forwards AbortSignal; Python uses its existing bounded
synchronous transport without instantaneous cancellation claims. No tokens or
responses are persisted by these examples.

Run `python3 -I -B tests/case_sdk_examples_test.py`. Controlled actual SDK cases
check exact GETs, original public provenance/selection hashes, latest/history
separation, the 20-run cap, empty/expired/pending/skipped results, inconsistent
retained metadata, first cause/cleanup, malformed responses, safe scoped links,
denials and no extra requests. Positive DTOs pass the released schemas and the
public snapshot matches actual pure local contracts. Qualification remains
Partial: no current IAM, PostgreSQL latest/provenance SQL, review attestation,
installed package, browser/native/protocol execution or physical result is proved.

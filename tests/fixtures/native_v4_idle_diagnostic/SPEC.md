# Native v4 original idle-host diagnostic

This is a separate, opt-in owned fixture. It preserves all historical native117
coarse-startup sources and failed rounds, including `round-4b0622bd3bd4`. No old
binary, source manifest or report is re-labelled v4. The artifact override pins the reviewed v4 binary and build metadata.
There is no fallback to v2, v3, Node or a controlled actor.

The owner is a narrow source successor of
`tests/native117_main_idle_journal_iam_test.py`, with copied qualified operational
adapters. It uses the same Kiri endpoint, cached images, PG18/fresh52, real MFA,
HTTP-created organization/model/station/source-suite/device profile/immutable plan
and assessed admission. No controls, command dispatch, Step or effect are executed.
If the original owner reaches Ready, it invokes the real idle Finish route and
reads the retained journal; unattempted authored comparisons must remain
NotReached/Blocked or NotEvaluated, never Passed. The original Viewer/manual-read
and credential-revoke checks remain intact if that frontier is reached.

## Artifact and source boundary

`artifact.json` supplies only Root's separately reviewed v4 paths/hashes and exact
four diagnostic source hashes. The proposed source manifest is 405 inputs with
349 actual imports, catalog117/revision `local-v1.30` and migrations52. Every
source is verified before constructors and through cleanup. The actual binary,
metadata and source-manifest hashes must match; Pending is a hard denial before
the operational helper is imported. The standard v4 compile is independent and
does not authorize this service body.

## Closed observations, separate functional outcome

The sole diagnostic ABI remains `EVLAB_LOCAL_START_DENIED ` followed by JSON with
exactly `{phase,fault}`. The parser keeps the old fixed phase/fault roster and
adds exactly the 17 `STARTUP_BOUNDARIES` from the current reviewed source. It
returns no arbitrary log lines, error messages, stacks, payloads, source IDs,
credentials, caller fields or paths. Its one-MiB log and 64-marker bounds remain.
Unknown phases, extra fields and invalid markers do not become accepted evidence.

The report separates:

- `functionalOutcome`: actual attached consumer return, or Failed/NotRun. Reading
  a stored partial report can never supply a success fallback.
- `actualFunctionalWitnesses`: observed admission/Finish/journal HTTP statuses and
  separately completed queued-receipt/Ready/Finish/journal assertions. Missing
  witnesses stay absent/false; no guessed statuses or synthetic zero counts.
- `diagnosticCollection`: closed parsing/marker count, independently of functional
  success. A collected startup denial remains a failed workflow. A boundary label
  identifies the observed propagation frontier, not an invented root cause.

Partial consumer reports are read only from the exact owned private0600 path,
bounded to one MiB. They retain failure evidence if `run_attached` throws before
returning. Overall `passed` still requires the original whole functional return,
all assertions, exact source/protection equality and complete owned cleanup.

## Limits, privacy and cleanup

All inherited product bounds remain: original three-second RPC, thirty-second
Step/claim, five-minute run, actual Ready wait30s. This fixture changes none of
them. Owner600s, attached consumer120s, HTTP10s, Main readiness30s, compose60s,
one-GiB disk floor, current finite port allocator and conservative tracked process
groups remain unchanged. No SQL mutation creates an admission, source, actor,
Ready state, Finish receipt or journal. Observational SQL is read-only and checks
the exact owned `data_directory`.

Actual bearer tokens and invitation/manual-credential values remain private
memory/private0600 inputs only. Report summaries use fixed purposes/statuses and
closed error categories. Cleanup checks the exact Main group, owned Docker labels,
all ports, PG status3 before data deletion, data/socket absence and private input
removal only after verified cleanup. Normal services, dist, identity settings and
protected164 stay unchanged.

## Preflight and observed results

`parser_tests.py` contains the nine inherited safe-log checks plus six focused
checks for the exact17 roster, partial functional witnesses and the prohibition on
stored-report/diagnostic success substitution. `preflight.py` is an independently
gated one-shot preparation command after artifact binding. It runs only these15
parser tests, recording-only real constructors with both Popen/socket denied, and
a poison-environment noargs skip before helpers. It never executes Main or starts
PG/IdP. Its output must be fresh; no old receipt is overwritten.

The preflight passed all 15 cases. Three additional classification checks passed.
The first workflow stopped at suite creation (503). The second reached queued
admission (202) and failed at `RuntimeIdentityBind` before Ready. See the
[recorded attempts](../../../docs/planning/evidence/dev046-startup-boundary-v4.json).

## Reproduce the v6 idle checkpoint

With the recorded local v6 binary, build metadata and source manifest available,
run these commands from the repository root. Preparation creates a fresh fixture
directory and verifies the original fixture hashes.

```sh
python3 tests/fixtures/native_v4_idle_diagnostic/prepare_v6.py
EVLAB_NATIVE_V6_IDLE_PREFLIGHT=root-slot-approved python3 -I -B .local/native-v6-idle-host-diagnostic/preflight.py
EVLAB_NATIVE_V6_DEVICE_IDLE_IAM=root-slot-approved python3 -I -B .local/native-v6-idle-host-diagnostic/owner.py
```

The [recorded run](../../../docs/planning/evidence/dev046-native-idle-workflow.json)
includes queued admission, Ready, idle Finish, retained journal, invited Viewer
access and a separate journal credential followed by revocation.

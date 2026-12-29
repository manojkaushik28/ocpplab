# Local device commands and saved offline trace review

**Description:** Entry routes, repeatable local checks, permission boundaries and
current delivery limits for the device-command and sanitized trace workflows.

The local-v1.30 build introduced a separately qualified opt-in
local payload-validation workflow. This guide's113/schema51 checkpoint is
historical; see [the current validation guide](95_local_trace_validation_workflow.md)
and [integrated evidence](planning/evidence/local-trace-validation-integration.json).
The normal95/schema49 installation is still preserved.

The historical build exposes `local-v1.29`, 113 environment operations and migrations
001–051. The existing normal installation remains `local-v1.28`, 95 operations
and schema049. The new build has been exercised in isolated installations; it
has not replaced that normal installation. Both DEV-046 and DEV-088 remain
**Partial**. [Current evidence](planning/evidence/device-offline-integration.json)
separates actual native HTTP/CLI checks, controlled tests and unrun acceptance.

## Saved offline traces

Open `/w/{workspaceId}/e/{environmentId}/trace-replay` in a configured new source
build. The page appears under **Explore → Offline trace replay**.

1. Paste your trace into the local reviewer and choose **Review locally**.
   The original text is cleared. All message bodies and error descriptions are
   omitted; connection/RPC identifiers become aliases. Recorded ordering,
   correlations, missing times and timestamp regressions remain explicit.
2. Choose **Save sanitized review** to save only the sanitized envelope bundle
   in the current workspace/environment. It starts in quarantine. An uncertain
   upload can be retried explicitly with its original key and exact bundle.
   While the outcome is uncertain, **Save sanitized review** stays disabled.
   Use **Retry same sanitized upload** in the same tab. A failed list refresh
   after a confirmed save, review or deletion shows the receipt and asks you
   to refresh before acting again.
3. Open the saved import and acknowledge the envelope-only omissions to review
   its current revision. Review does not establish protocol validity, source
   authenticity, device effects or a passing test.
4. Reopen the reviewed import and advance its recorded events locally. Playback
   has no charger connection or protocol dispatch adapter. The browser checks
   the sanitized bundle against the original record before opening or exporting
   it. A digest mismatch blocks the operation.
5. Export requires current export entitlement. Delete requires the current
   revision and removes saved content while retaining content-free lifecycle
   metadata. A replayed original upload key cannot recreate deleted content.

Viewer cannot create/review/delete or see quarantined content. A reviewed read
does not imply export permission. The server rechecks current membership and
exact credential operations; old credentials do not inherit new operations.
Saved evidence expires after seven days. Display timers only clear client
content; they do not establish server expiry or confer permission. Hidden-page,
scope, access, disposal, error and delayed-response checks prevent stale refill.

The [recovery checks](planning/evidence/dev021-dev022-dev078-dev088-workflows.json)
used controlled responses in Chrome at 200% zoom. The browser retried one
uncertain upload with the same key and sanitized request body, recovered the
confirmed receipt after a failed list read and reopened the reviewed trace.
Stepping through the two events and comparing both local replays made no
additional requests.

All paths below are relative to
`/v1/workspaces/{workspaceId}/environments/{environmentId}`:

| Operation | Method and path | Input |
| --- | --- | --- |
| `traceImports.create` | `POST trace-imports` | `{ "bundle": "<sanitized envelope JSON text>" }`, original `Idempotency-Key` |
| `traceImports.list` | `GET trace-imports` | No body/query; newest 200 metadata records, explicit truncation |
| `traceImports.get` | `GET trace-imports/{id}` | Returns metadata and sanitized bundle text |
| `traceImports.review` | `POST trace-imports/{id}/review` | `{ "acknowledge": "EnvelopeAndCorrelationOnly" }`, quoted `If-Match` revision |
| `traceImports.export` | `GET trace-imports/{id}/export` | Reviewed content and current export entitlement |
| `traceImports.delete` | `DELETE trace-imports/{id}` | No body; quoted `If-Match` revision |

Technical limits remain 16 MiB sanitized input, 8,192 records, 64 KiB frames,
depth24 and two million parsed nodes. The outer JSON upload has a separate byte
bound to allow string escaping. These are safety bounds, not a commercial quota.
Safe payload projections and selected-schema validation are approved for an
opt-in local-only extension, specified in
[the transient validation design](specs/local_trace_payload_validation.md). They
are not mounted operations yet. Full OS egress capture, every-client coverage
and complete accessibility/release acceptance remain outstanding. An all-bodies-omitted bundle is not a runnable differential test.

## Device commands and journals

The source routes under **Workspace** are:

- `/w/{workspaceId}/e/{environmentId}/device-commands` — initialize the approved
  local profile, author an immutable command-only comparison plan, supply genuine
  station/source-suite revisions, admit an assessed session and explicitly
  confirm a selected case. Original admission, command acceptance and observed
  device effect remain separate. GetVariables is a write operation because it
  sends protocol traffic. There are no physical/external targets or fake actors.
- `/w/{workspaceId}/e/{environmentId}/device-journal` — explicitly load a run's
  retained journal under fresh current access. This does not create a history.
  A failed/unavailable owner can be inspected without automatic restart. Missing,
  expired or incomplete source does not become a cached successful result.

The command panel requires a fresh observation of a live, running owner in
the execution phase. A finished timestamp, cleanup or a blocked gate keeps
dispatch disabled. Hiding the workspace clears readiness and earlier
confirmation controls. **Finish** also clears the previous observation.
An exact receipt for the same run opens the retained journal selector.
If the response is lost, refresh the original run and inspect its journal
before taking further action.

The [console checks](planning/evidence/dev046-dev081-console-and-quickstarts.json)
verified these behaviors with controlled responses. The native command
failure described below remains open.

On the new source build, an operator can open an assessed local session, wait for Ready, finish it while idle and read its journal. The native test verified this sequence with real MFA, then checked the journal as an invited Viewer and with an independently issued read credential. It revoked that credential after the read.

From the environment API root, use `POST ocpp201-device/tests` with the original plan and key, wait for the original owner to reach Ready, then use `POST ocpp201-device/runs/{id}/finish` with `{}` and `GET ocpp201-device/runs/{id}/journal`. The idle journal records the unattempted case as `NotReached` and the assessment as `Blocked`. Development-only identities receive `403 DEVICE_RESULT_AUTHORITY_REQUIRED`.

The earlier SetVariables attempt exceeded the three-second RPC limit at 3,716.143 ms. The separate GetVariables attempt stopped at Boot after admission and before command dispatch. All four command paths still need native execution and effect checks. [GetVariables attempt](planning/evidence/dev046-native-read-attempt.json). The [idle workflow evidence](planning/evidence/dev046-native-idle-workflow.json) records the exact runs.

The [combined native checkpoint](planning/evidence/dev046-integrated-native-read.json)
used catalog 133 and schema 054. With real MFA, the session was admitted with
HTTP 202. BootNotification then timed out before Ready. The command, Finish and
journal were never reached. The timeout classification identifies the failing
stage. The elapsed time within individual RPC exchanges remains unmeasured.

### Follow-up Boot observation

The [diagnostic-only native build](planning/evidence/dev046-boot-observation.json)
received HTTP 202 and stopped before Ready with `RuntimeEvidenceUnavailable`.
The observer exports a record only for `RuntimeMessageTimeout`. This attempt
produced no timing record, so the peer and reply-guard timing remain unknown.
GetVariables, Finish and journal retrieval did not run. The test verified cleanup
and all 164 protected files.

### Current native startup on local-v1.33

The [current native build](planning/evidence/dev046-native-current-boot.json)
compiled with 360 imports and passed the disposable Keycloak MFA check.
The original session returned HTTP 202, then timed out during Boot before
Ready. A scoped read found one wire allocation and four retained frame
records. The first stored fault fell outside the diagnostic allowlist.
Those counts leave the peer reply, guard completion and elapsed RPC time
unknown. GetVariables, Finish and journal retrieval did not run.

### Original GetVariables admission on the next native build

The [next isolated run](planning/evidence/dev046-native-command-uncertain.json)
reached Ready with a live owner. The server admitted the original
GetVariables command with HTTP 202. The first observations of uncertainty
preceded the written record. The final observation showed one written and
one uncertain record, zero responses, zero case checkpoints and zero result
rows. The runtime reached Terminal and released the online slot. Execution
release was still pending at the last read. Finish and journal retrieval
did not run.

The [controlled startup checks](../tests/fixtures/device_boot_latch/SPEC.md)
separate transport and guard expiry at 3,000 ms. The earlier Boot timeout
remains ambiguous. This session passed startup, so its failure-only Boot
observer was inactive.

### Local-v1.34 command proof ordering

The [current native attempt](planning/evidence/dev046-native-proof-order.json)
again reached Ready and admitted GetVariables. The retained request appeared
at both peers. The first source fault was `STORAGE_UNAVAILABLE`. The command
recorded `TIMEOUT` with a reported wire send and no completed write proof.
The station recorded no control receipt or reply plan. The runtime closed
before the checkpoint. Finish and journal retrieval did not run.

Four controlled tests cover the pending-proof ordering fix. They retain the
original three-second deadline and reject late replies. The actual attempt
left the storage cause unresolved.

## Repeat the finite native checks

Use the approved local standards setup and pinned development dependencies
described in [local execution](17_local_execution_delivery.md). No OAuth, SMTP,
model credentials or normal installation replacement are needed for these
development-identity fixtures:

```sh
python3 scripts/build_native.py --output .local/device-offline-main/control-api
python3 scripts/build_native.py --source apps/cli/main.ts --output .local/device-offline-main/lab
EVLAB_MOUNTED_DEVICE_OFFLINE=root-slot-approved python3 tests/mounted_device_offline_test.py
EVLAB_NATIVE_DEVICE_OFFLINE_CLI=root-slot-approved python3 tests/native_device_offline_cli_test.py
EVLAB_DEVICE_MIGRATION_UPGRADE_PG=root-slot-approved python3 tests/device_offline_migration_upgrade_test.py
```

These explicit test markers release owned disposable fixtures. They are not
identity credentials or authorization bypasses. Each fixture uses separate
ports/data and stops/removes its owned resources. The CLI test exercises actual
`--schema`, help and 17 generic calls; the upgrade test verifies 49→51 legacy
preservation and atomic rollback of a deliberately failing copied migration.
Real IAM, normal activation and full release acceptance are separate.

For an already configured qualified local API, inspect the dedicated CLI's
`--schema` and `--help` before using `call --operation ID --file PATH`. The input
envelope carries `id`, `body`, original `idempotencyKey` and declared `headers`,
including a quoted `If-Match`. Credentials remain in protected configuration or
the OS store; `--as` is only for explicitly enabled local development fixtures.

## Additional actual client and role checks

The frozen 113-operation native build also passed a separate real Keycloak MFA
workflow with an owned onboarded organization and three manually scoped
credentials. Python exercised all six trace operations, original-key resolution,
revision checks and deletion. TypeScript exercised its actual five-second abort
boundary. Read-only MCP exercised exact tool discovery, list/get response parity,
quarantine and role restrictions, narrower operation grants and current
revocation. All three credentials were revoked and the private temporary
configuration and disposable services removed. This is finite consumer evidence,
not an assertion that every client or release condition has passed.

A separate five-case actual Chrome workflow checked Viewer restrictions, export
entitlement revocation, membership revocation/recovery, actual database-clock
expiry and refreshed expired tombstones with content removal. It used
development identities; it does not establish full assistive technology support.
Reports and source hashes are recorded in the
[integration evidence](planning/evidence/device-offline-integration.json).

A historical real-IAM reader attempt against
an older controlled source returned `503 DEVICE_RESULT_SOURCE_UNAVAILABLE`;
that result is retained rather than represented as a successful journal. A
later native idle workflow passed with the original owner and retained journal. Command timing remains open.

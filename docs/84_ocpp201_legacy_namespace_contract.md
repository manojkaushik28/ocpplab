# OCPP 2.0.1 and legacy operation boundaries

**Description:** Keep original 1.6 resources, credentials, projections and
automation behavior stable when independently qualified 2.0.1 rows share the
workspace database. New version-specific operations confer explicit authority;
old operation grants do not gain new protocol effects or exports.

**Status: Partial — explicit selectors/dispatch are implemented, with finite
mixed-version mountedHTTP and real-account client checks.** The
[HTTP34](planning/evidence/dev045-journal-http.json),
[developer9](planning/evidence/dev045-journal-developer.json) and
[fresh legacy/201 workflows](planning/evidence/dev045-fresh-install.json)
retain their exact cases; broader automation/profile/release coverage remains
open. This extends the explicit namespace rule in
[the control contract](79_ocpp201_control_and_journal_contract.md).

## Resource selection and writes

Legacy model readers select `OCPP 1.6J`. Legacy station readers and mutations
select stations whose bound model is in that version. Legacy suite readers and
parent selection reject explicit later-protocol definitions. Run selection
recognizes original 1.6 snapshots with absent historical version labels while
rejecting explicit later protocol, model protocol, baseline, profile, engine and
suite-format markers. A missing old label does not rewrite historical evidence.
Unknown explicit later-version context never receives a legacy DTO.

Apply selection before a projection, family revision, side effect, audit or
idempotent receipt is resolved. Wrong-version detail IDs return scoped Not Found;
mixed parents cannot create a legacy child in a 201 model/suite family. Legacy
cancel, archive/restore, metadata/site-assignment and schedule selectors cannot
mutate/admit a 201 station or run. Exact current operation checks still apply.

The shared queue dispatches by admitted protocol/baseline/engine into the correct
executor. An unavailable/unknown executor fails closed with no protocol traffic.
Workspace queued/executing/online reservations, quotas, generic recovery and
retention keep their whole-workspace denominators across versions.

## Evidence, continuation and derived features

Legacy frame/report/trace/session/cost/readiness/health/investigation/analytics
projections retain their original meaning. They do not rename TransactionEvent
to a 1.6 action or infer numeric transactions, ready state, energy or cost.
Independent 201 evidence uses its own reader and retained-source policy.

Filter initial, cursor/resume, bootstrap/head, gap and delivery selectors
consistently. Old enabled webhook/assistant/schedule/authorization operations
cannot export or act on new-version rows through frozen legacy grants. Pending
wrong-version automation items must be denied before dispatch, not merely
excluded from future enqueue queries. Later cross-version features need an
explicit qualified operation/DTO; shared capacity and retention are not hidden.

## Required verification

Use genuine legacy and selected 201 rows in the same disposable scope. Check
legacy list omission and detail denial, historical unlabeled 1.6 preservation,
mutation/audit/receipt/lineage refusal, continuation and cursor behavior, shared
capacity and correct worker dispatch, non-fabricated session/cost/readiness,
automation/export isolation and current grant denial during waits/replays.
Qualify new 201-only grants separately from old, rotated and pending-consent
operation ceilings. Retain existing legacy response/request schemas and exact
client behavior. No new protocol capability is enabled by this document.

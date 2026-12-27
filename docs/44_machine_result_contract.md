# Consistent machine results and local verification status

**Description:** DEV-023 freezes the local result contract across the current API, JSON/JUnit exports and native verification command. A consumer can distinguish a qualified result, a valid blocked result and a failure to obtain an authorized result.

Status: **Backend qualified; complete rendered acceptance pending.** The frozen source passed 302 engineering tests and 266 standalone native checks. Focused browser export/revocation review is recorded separately; full release acceptance is unchanged.

## One result observation

Read the run, required inventory, comparisons, original captures, diagnostics and retention disposition from a consistent database observation. A report cannot combine an older passing summary with newer missing evidence, or stale counts with newly recorded results. Preserve current authorization and explicit export entitlement. Export auditing must not claim a successful export when the report transaction fails.

Preserve `schemaVersion: 1` and existing fields. Add an explicit versioned local verification policy and bounded blocker codes, documenting their meaning. Identify when the observation was evaluated. Older supported client revisions remain supported. Historical execution, first recorded termination cause, cleanup, worker-loss recovery, current evidence completeness and current gate remain independent fields.

## Gate and process status

Exit **0** requires a terminal Passed execution, Complete cleanup, a passing current gate, available complete original evidence and every applicable required comparison passing. Missing, inconclusive, skipped required, foreign, substituted, expired or unproven work cannot satisfy the policy. Preserve documented legacy compatibility without inventing typed applicability for historical rows.

Exit **1** means an authorized current terminal result was obtained and its verification gate is blocked. This includes Failed, TimedOut, Cancelled, InfrastructureError and Skipped, plus an originally Passed result whose current evidence no longer qualifies.

Exit **2** means the command could not obtain and evaluate an authorized current terminal result: invalid input, denied/foreign/revoked authority, unavailable API, invalid response or an expired watch deadline. A watch deadline never automatically cancels the admitted run. An expired report returns the existing gone response; obtaining a current blocked run and downloading an unavailable report remain distinct operations.

No supported path may silently convert an unknown/malformed result into exit 0. Commands produce machine-readable output and a safe bounded error. Keep the result/run link available for investigation without printing credentials or unredacted payloads.

## JSON and JUnit

JSON preserves the exact recorded comparison values and evidence links, the sealed required inventory and explicitly labelled planned-only entries. Do not synthesize timestamps, frames or comparisons for unexecuted work. Include stable check identity and the independent cleanup/recovery facts when they were recorded.

JUnit distinguishes observed mismatch (`failure`), unavailable comparison evidence (`error`) and a planned unexecuted/skipped entry (`skipped`). A separate gate testcase remains an error for every blocked gate, including an otherwise empty selection. Declared negative protocol outcomes can pass only with their actual matching original evidence. Escaping must preserve valid XML without carrying disallowed control characters or unsafe content. Required gate status cannot be inferred from the absence of failed business comparisons alone.

## Verification matrix

Exercise actual local native runs for Passed, Failed, Cancelled, Skipped and infrastructure failure; controlled owned deadline/lease aging may exercise TimedOut/recovery and must be labelled. Include an actual optional-empty response for Inconclusive, absent/substituted required comparisons, incomplete or expired capture, cleanup uncertainty and current authority/export denial. Obtain the same resource through API, JSON, JUnit and native CLI and compare their independent facts and exit status.

Use a deterministic disposable-database interleaving to check report consistency while evidence changes. Verify current expiry/retention and audit behavior, exact native binary/source/schema revisions and actual XML parsing. Keep original fixture data private. Full release SCN/AC/DX and complete rendered accessibility acceptance remain separate until executed.

No new owner decision or provider activation is required.

## Recorded delivery

The [qualification record](planning/evidence/dev023-machine-results.json) pins the actual native catalog `local-v1.11`, read verification policy `local-result-verification@1`, source/binary revisions and the twenty result-specific engineering tests. The six malformed/unqualified response variants are native-client negative fixtures inside that count, not passing product executions. Older checkpoint scripts now observe the actual rebuilt native catalog rather than mislabelling a later rerun.

[Browser evidence](planning/evidence/dev023-browser-review.json) includes parsed actual JSON/JUnit files, scoped entitlement revocation, focused denial, refreshed controls and neutral mobile panels. A one-off loading stall recovered with reload and did not reproduce on the next navigation; its cause and complete rendered accessibility remain open in DEV-024. Evaluation timestamps describe the database observation, not a global cross-request instant or remote download-delivery receipt. The export audit records server preparation; it does not prove network delivery.

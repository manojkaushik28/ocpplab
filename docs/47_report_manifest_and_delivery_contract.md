# Coherent human reports, artifact manifests and bounded downloads

**Description:** DEV-026 lets an investigator inspect one coherent run/evidence observation and obtain an entitled JSON or JUnit artifact whose source, versions, counts, completeness and gate are explicit.

Status: **Implemented and qualified for the bounded local backend, with focused approved browser review. Full task/release acceptance remains open.** DEV-023 already supplies consistent export transactions, current verification and native process status. DEV-024 supplies exact retained-frame navigation. This task completes human-view consistency, manifests and browser delivery/recovery without enabling public sharing.

## Inspection and export are distinct operations

Keep the existing scoped run detail and frame read permissions. Introduce an explicitly declared optional evidence-inclusion query on run detail, gated by an environment capability for the updated console. Obtain run summary, required comparisons, diagnostics, capture inventory and included retained frames from one database observation. A human inspection must not combine an older passing gate with newer missing frames. Invalid/duplicate query arguments fail rather than widening the request. Ordinary run detail remains compatible when inclusion is omitted.

Use only the same retained, redacted captures already available through the authorized frame-read route. Inclusion grants no export entitlement, new role or foreign-resource access. Recheck current membership/authority; expired evidence stays unavailable. Keep unsupported/legacy metadata explicit. Bound any included evidence collection and identify truncation, with counts and an incomplete gate rather than a silently complete partial array.

Export continues through the existing `runs.report` operation and explicit current export entitlement. Preserve DEV-023 repeatable-read scope/grant/evidence preparation and the real-clock expiry check. A report audit records successful server preparation; it cannot assert that a browser saved the file or that an external recipient received it. Missing entitlement, current-access denial, expiry or audit failure cannot produce an authorized success artifact.

## Versioned source manifest

Keep compatible JSON `schemaVersion: 1`. Add a versioned manifest without changing existing verdict or verification meanings. Identify:

- Inspection/export kind and an export preparation identity linked to its audit request where applicable.
- Workspace, environment and original run; virtual station and internal reference source labels.
- Actual baseline, engine, policy, selected model/target/suite revisions and redaction revision. Missing legacy values remain unavailable.
- The evaluation/preparation time, historical execution state, first cause, cleanup and current verification gate.
- Actual retained/returned frame and comparison counts, expected sealed inventory where available, original provenance/completeness, expiry or truncation and bounded blocker codes.
- Exact scoped run/frame source references. A reference is not a share grant and resolves only under current access.

Share one manifest/completeness projection between human inspection and JSON/JUnit export. Expose original wire-inventory completeness and comparison-recording completeness separately from the existing all-passing qualification aggregate. A recorded mismatch after all required work can have complete evidence and a Blocked result; a missing/inconclusive comparison or missing original frame cannot. Preserve the original historical verdict and passing-gate policy. Separate per-request times/preparation identity from the source facts when comparing artifacts. JUnit adds escaped manifest/version/count/source properties and keeps existing failures, inconclusive errors, planned skipped cases and the required gate error. A green-looking zero-test result remains impossible.

An available but incomplete diagnostic report may contain retained evidence with explicit gaps, `evidenceComplete: false` and a Blocked gate. It cannot claim full capture or qualify the run. Evidence expiry returns Gone; no payload is reconstructed. Existing downloaded copies are outside server revocation control.

## Human interface

Use the shared neutral components. Display source, versions, count/completeness and historical versus current result together, with an expandable detailed manifest. Preserve original first-cause, cleanup/recovery and assertion classifications. Keep exact frame disclosures and trace/health return context. An expired/missing original frame retains its explicit unavailable state.

Use a coherent included-evidence observation when the API advertises it; preserve the existing console path while an older qualified API remains active. A Viewer can inspect permitted evidence; download controls require the explicit export entitlement. No public sharing action or grant creation is introduced.

## Browser delivery

Bound the complete authorized download, including body reading. Preserve focus, expose progress/failure and permit an explicit retry. Reject an unexpected format or unreadable/oversized response safely. Do not create a file from an error response, automatically replay a failed request or substitute synthetic evidence. A response or body interruption cannot produce a success notification.

After preparing a browser download, say that the download was requested. The UI cannot prove a filesystem save from an anchor click. Qualification must register the browser download event, retrieve the actual file path, parse JSON/XML and compare source facts with the permitted API observation. Redact payloads before persistence and retain scoped aliases; no credentials, raw unknown diagnostics or protected normative schema bodies enter artifacts.

## Qualification

Exercise actual native pass/fail/skip/cancel/timeout/infrastructure and incomplete/expired evidence. Use a deterministic owned pruning interleaving to prove the human included-evidence read cannot mix summary and frames. Compare manifest source facts across inspection, export, parsed JUnit and native clients. Preserve version compatibility and reject invalid query/manifest inputs.

Through the approved disposable browser workflow, verify actual JSON/JUnit saves, the human manifest, entitlement denial/revocation, expired links, format/body failure, explicit retry and keyboard focus. Check desktop/mobile and neutral themes. Keep whole-release SCN-17/AC-17, actual 200-percent zoom and unexecuted complete accessibility acceptance open. Public sharing, external recipients and provider activation retain their separate gates.

## Recorded implementation checkpoint

The native API now supplies optional coherent included evidence, a shared `local-evidence-manifest@1` projection and bounded compatible JSON/JUnit artifacts. Recording completeness, original wire inventory and passing qualification are explicit independent facts. A fully recorded mismatch stays Failed/Blocked while retaining complete evidence. Missing, expired, truncated, unproven and unexecuted work cannot claim complete evidence.

[Reproducible native qualification](planning/evidence/dev026-report-manifests.json) records **368 engineering tests and 266 standalone native checks**, catalog `local-v1.14` and immutable migrations through 035. [Focused browser review](planning/evidence/dev026-browser-review.json) records actual parsed JSON/JUnit saves, failed complete evidence, inconsistent/interrupted bodies with no observed download, explicit saved retry, current export revocation, expiry and unavailable-frame focus, plus desktop/mobile neutral themes. UI labels distinguish recording completeness from passing qualification. A health-test timing race found during regression was corrected by waiting for the initial status exchange before controlled aging; no production health semantics or baseline were weakened.

Run `python3 scripts/qualify_artifacts.py` to rebuild/reproduce the backend checkpoint. Browser source/fixture/file hashes and limitations are retained separately. Whole SCN-17/AC-17, actual 200-percent zoom and complete rendered accessibility remain pending. No public sharing, external delivery or provider activation is claimed. Continue automatically to [DEV-027 offline forms](48_offline_playground_contract.md).

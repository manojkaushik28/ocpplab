# Required assertions, incomplete evidence and terminal outcomes

**Description:** DEV-021 makes the expected assertion inventory explicit and keeps an observed failed assertion, an inconclusive observation, an unexecuted check and an intentionally skipped selection distinguishable. A terminal run, its cleanup and its current evidence gate remain separate facts.

Status: **Backend qualified; complete rendered acceptance pending.** The current source passed 266 engineering tests and 260 standalone native checks. Focused approved browser review is recorded separately; full release acceptance is unchanged.

## Stable required inventory

Derive a bounded assertion manifest from the exact resolved executable suite. Each expected check has an immutable local check ID, one-based authored step, title and required applicability. Seal it with the original suite, selected inputs and execution policy at admission. One selected input set remains the existing local execution unit; no hidden matrix fan-out is introduced.

New recorded checks identify their manifest entry and distinguish Passed, Failed and Inconclusive. Their original expected/actual values and original frame reference remain intact. A mismatch with adequate evidence is Failed. Missing or unusable evidence is Inconclusive and cannot be treated as a successful business comparison. Existing boolean verdicts remain available for compatible clients; legacy rows are labelled as historical boolean records without inventing missing applicability/check IDs.

Read projection reports required/recorded/missing/non-passing counts and the IDs of unrecorded required checks. Pending work remains pending; after a terminal interruption an unrecorded check is Not run, with the actual interruption reason. It has no invented payload, observed timestamp or successful verdict. Preserve committed checks across interruption and recovery.

## Intentional no-selection behavior

The exact new request field is `caseSelection: "none"`; it cannot be combined with `caseId` or explicit `inputs`. Omission preserves default/supplied-input behavior. An explicit bounded no-case selection records a durable Skipped run with complete no-effect cleanup, blocked gate and a clear no-selected-cases reason. Validate current actor, station, immutable suite and scope first. It opens no protocol socket and acquires no executing/online slot. A single admission still represents one input set or an explicit empty selection; it never starts a batch.

Skipped required work cannot satisfy release readiness. Its planned entries may be displayed as skipped projections, explicitly distinguished from recorded execution results. An explicitly empty selection is not silently interpreted as a passing default case. Omitted selection keeps the existing explicit/default-input compatibility behavior.

## Completeness and classification

A current passing gate requires every required manifest entry exactly once, matching local check ID and authored step, a recorded passing comparison, valid same-run evidence, complete original capture inventory and complete cleanup. Extra, missing, duplicate, inconclusive, skipped or foreign references block the gate. Preserve the existing original RPC pairing/provenance and retention checks; a count alone is insufficient.

Ordinary completed comparisons classify Passed or Failed. An unavailable execution dependency/evidence boundary classifies InfrastructureError; deadline expiry is TimedOut; authorized cancellation is Cancelled; explicit no-selection is Skipped. Cleanup and release gating cannot rewrite the historical execution outcome. Current evidence expiry can invalidate the gate without pretending the original run never happened.

Run and step deadlines use actual wall time, independently of the synthetic fixture clock. Enforce the admitted run budget at database dispatch boundaries as well as in the local coordinator. Check execution completion before cleanup; cleanup retains its separate existing thirty-second bound. Terminal commits require the current live fence. Late response/capture/assertion attempts cannot rewrite a terminal outcome or acquire a new lease.

## Qualification and history

Exercise matched negative cases, ordinary mismatch, missing/duplicate/foreign assertion inventory, unavailable proof, no selected cases, cancel/timeout/dependency classification and late completion ordering against actual native API/runner/database boundaries. Only disposable clusters may be aged, interrupted or faulted. Retain source/build/policy revisions and identify controlled fixture aging separately from real elapsed-time observations.

Additive migration must retain existing rows and historical verdicts unchanged. Legacy applicability stays explicitly unavailable. Verify API, report, native CLI, events and UI expose the same classification and gate. Complete keyboard/mobile/error/recovery/reduced-motion/zoom and whole-release acceptance stay separate until actually executed.

## Proposed observable result fields

| Field | Meaning |
| --- | --- |
| `checkId`, `stepIndex`, `required` | New-policy manifest identity and applicability; unavailable on untouched legacy rows |
| `resultStatus` | Recorded `Passed`, `Failed` or `Inconclusive`; a legacy boolean is labelled `Legacy` |
| `assertionCoverage` | Counts and policy identity for the admitted required inventory, separate from raw frame completeness |
| `unrecordedChecks` | Explicit planned `Pending`, `NotRun` or `Skipped` projections; no invented result row, payload or timestamp |
| `state`, `cleanup`, `gate` | Historical execution outcome, cleanup observation and current evidence qualification |

The run detail will show a compact required/recorded/non-passing summary, original recorded check results and a separate unexecuted-work section. Reports and native clients carry the same fields. Empty selection remains visibly Skipped/Blocked, rather than a green zero-check summary. Exact request/response schemas will be frozen before implementation and verified with native requests.

## Recorded implementation evidence

The [source/build qualification](planning/evidence/dev021-assertion-classification.json) records the complete local regression and actual native unavailable-proof/late-write fixtures. The [focused browser review](planning/evidence/dev021-browser-review.json) records the skipped and inconclusive screens, original source link, desktop/mobile themes and keyboard table access. Actual 200-percent browser zoom and complete reduced-motion/contrast/screen-reader acceptance remain pending. A schedule-list race discovered by the real identity regression was corrected with a repeatable-read snapshot; an admitted tick cannot be combined with an older summary in one response.

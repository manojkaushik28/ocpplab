# Typed suite authoring, inputs and original declarative exchange

**Description:** DEV-019 completes the bounded local authoring contract: validate an original declarative suite, save immutable revisions, choose typed inputs or one declared finite case, execute the sealed definition and inspect typed assertions against captured evidence. The enhanced visual graph remains DEV-042.

Status: **Local backend qualified; focused browser review passed; full accessibility/release acceptance pending.** [Engineering evidence](planning/evidence/dev019-typed-suite-authoring.json) records 250 engineering tests and 260 native checks. [Browser evidence](planning/evidence/dev019-browser-review.json) records actual draft validation, download/import/save, selected-case execution, typed proof navigation and read-only outage feedback.

## Authoring and revisions

Keep the existing saved-suite GET/POST/revision routes and legacy request canonicalization. Add a read-only scoped `POST /suites/validate` operation that returns a normalized definition and finite input/case summary without persisting, publishing or dispatching anything. Saving is publication of an immutable local executable revision; drafts cannot run. Import uses bounded pasted original JSON and the same validator/save contract. Export downloads the authorized loaded definition, without execution evidence or credentials. JSON parse errors retain the draft; server errors identify safe structural field paths and expected coverage.

The new explicit format is `local-suite@2`. Existing definitions remain readable and executable under their original meaning. Up to 32 ordered steps, eight named integer parameters and sixteen explicitly listed cases are supported. No scripts, interpolation, network addresses, loops, hidden cross-products or concurrent graph edges are accepted.

## Inputs and finite cases

A parameter has an ASCII identifier, `Wh` or `ms` unit, integer minimum/maximum/default and bounds inside the approved local step range. Numeric step values and numeric assertion operands may reference exactly one declared parameter with `{ "parameter": "name" }`; string substitution is forbidden. Wait and latency limits require `ms`; energy values require `Wh`. Supplied inputs must be declared integers inside their bounds. Validate all defaults and each listed case before saving, then validate the exact resolved input set again before admission.

A case has a unique bounded ID and a bounded input object. Its omitted inputs use declared defaults. The finite matrix is the explicitly enumerated case list, at most sixteen; its expanded input records are included in the admission manifest. A run selects one case with `caseId`, or uses defaults/explicit `inputs`. Case selection and explicit overrides cannot be combined. A single admission executes one selected input set; it never silently fans out or bypasses the two-run ledger. Schedules keep their existing default-input behavior until a separate scheduling contract offers case selection.

Seal original suite/revision, resolved inputs, selected case, expanded finite cases and executable definition at admission. Dispatch verifies that seal before opening a connection. Legacy history is not rewritten; an unsealed new-policy queued job sends no protocol frame.

## Typed assertions and negative outcomes

Add `assert` with a discriminated `assertion` object. Payload assertions compare one selected safe response field against a bounded primitive; state assertions compare declared counterpart state fields; latency assertions compare the actual original request-to-response capture wall interval with a bounded millisecond limit. Envelope assertions distinguish normal CALLRESULT from CALLERROR, and schema assertions refer to the original response verdict. A response reference is a one-based preceding action step, never an arbitrary message/run identifier or future step. Each assertion keeps its original capture sequence; absence or ambiguous correlation cannot pass.

Supported payload fields are explicitly listed per local action and exclude credentials/idTag values. State fields are registration, connector state, active-transaction presence, aggregate energy register and counterpart phase. Latency is the observed capture interval including the local capture/handler boundary, not a claim of physical network latency. It cannot use synthetic logical ticks.

Selected single-action steps may declare `expectError` from the existing OCPP error-code allowlist. A passing negative expectation requires the matching, persisted original schema-valid CALLERROR. A normal response fails that expectation. Transport silence, capture failure or an unrelated error cannot satisfy it. Expected negative business/RPC outcomes end normal workflow actions but permit trailing typed assertions; cleanup remains bounded and separate. Start/stop ownership follows DEV-018, including conservative uncertainty and no blind replay.

## Validation and accessibility

Reject unknown fields, unsupported action/assertion kinds, undeclared or wrong-unit parameters, unsafe prototype/property paths, excessive matrices/waits and invalid resolved ordering before save/admission. Preserve exact idempotent retries and immutable earlier revisions. Scope, role, revocation and retention behavior use existing control contracts.

The neutral editor exposes JSON import/export, non-persisting validation, parameter/case documentation, actionable errors and the same immutable save flow. Structured edits synchronize immediately; invalid raw JSON retains the last usable structured view without enabling stale saves. Reorder/remove/add retain focus and announce changes. Run admission exposes optional case/input fields with explicit one-case execution wording.

## Qualification

Exercise actual native API/runner capture boundaries for all offered assertion types, matched and mismatched negative results, input/default/case resolution, unknown/unit/range/order denial, immutable round-trip and same-key replay, scoped validation/read-only/foreign denial, CLI/client parity, lost assertion persistence and unsealed dispatch. Compare JSON import/export with the actual saved normalized definition. Reuse prior charging/connection/transport/privacy/authority regressions; source/compiler checks alone cannot establish feature completion. Full rendered accessibility and SCN/AC/DX release acceptance remain separate.

Input overrides are normalized by declared key order before idempotency comparison. Six concurrent retries with reordered equivalent keys produce one admission/audit; changed values with the original key conflict. The normal local app was refreshed with real-account authentication and unchanged protected provider/SMTP/AI configuration.

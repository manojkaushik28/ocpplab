# Offline protocol forms, field diagnostics and reusable examples

**Description:** DEV-027 provides private schema-derived request forms and original synthetic examples for the 28 OCPP 1.6 request actions in the approved local artifact. It validates edited CALL/response envelopes without opening a protocol connection or creating an execution.

Status: **Implemented and qualified for the bounded local API/UI workflow. Complete rendered and release acceptance remains open.** Runtime execution remains the separately qualified seven-action internal subset. Availability of an offline schema does not claim execution support, behavioral qualification or certification.

## Private action discovery

Add a declared read-only `protocol.actions` operation at the scoped `GET protocol/actions` route. Require current environment access, including service-operation authorization. Advertise a new environment capability only when this handler is implemented. Preserve compatibility for older qualified APIs and the separate public synthetic preview.

Read the approved, checksum-verified private schema cache through the existing validator. Produce a bounded application-owned form projection: action identity, baseline and schema checksum reference, top-level field names, types, required flags, finite choices, string bounds/formats and an original synthetic example. Complex arrays and objects use labelled JSON editors with nested-path diagnostics. Do not return raw schemas, schema titles/descriptions, normative document text or external references. Do not bake the private projection into public assets, OpenAPI examples or generated skills.

Offer an action only when its derived example passes the actual pinned validator. Cover all 28 request schemas; missing, changed, unsupported or unprojectable artifacts return an explicit unavailable error rather than an invented supported form. Empty-payload actions have a clear no-fields state. Record the form/example policy revision, artifact reference and the distinct seven-action runtime list.

## Examples and validation

Generate original synthetic values, fixed logical timestamps and reserved example URLs; never fetch a URL in a payload. Include the minimum required nested structure plus at least one item for required repeated structures so examples are useful. Validate every offered example against its original pinned schema before returning the catalog. Examples are not captured traffic or executable tests.

Preserve the existing `protocol.validate` operation and compatible `valid`, `errors`, `baseline`, `offline` and `behavioralQualification` fields. Add structured bounded diagnostics with safe schema-owned field paths, rule identifiers and application-owned messages. Missing properties identify the missing field. Nested array indices retain their location. Unknown attacker-supplied names and values must not enter diagnostics; use a safe containing/root path. Never echo raw validator messages, payload values, secrets or normative schema bodies. Keep the 64 KiB/structural envelope limits. CALLRESULT requires its original action; CALLERROR validates its envelope and is explicitly distinguished from payload-schema validation.

The validation handler is a computation only. It must not allocate a station/run/reservation/job, write captured frames, open a WebSocket, fetch payload URLs or invoke a model. Invalid/malformed/unsupported input stays unsent. A valid schema verdict cannot claim a behavioral result. Existing transport and execution limits remain unchanged.

## Human workflow

Use the shared neutral tokens and compact labelled controls. A private action selector loads its original example into generated fields and the full CALL JSON editor. Identify the exact baseline/reference and offline-only scope. Required fields, finite choices, numeric types and nested JSON are understandable without protocol traffic. Empty actions show an explicit empty state.

Synchronize fields and JSON through explicit actions so changing editing modes does not silently discard hand edits. Selecting a different original example visibly replaces the draft. Reject incompatible/unknown fields when loading JSON into a selected form; the JSON editor can still validate supported responses using an explicitly supplied original action. Local required-field and malformed-JSON checks precede API validation. Full pinned validation stays authoritative on the local API.

Show safe field-specific failures, focus the error summary and link errors to the corresponding field or JSON editor. Retain the draft on network failure and allow explicit retry. Clear stale success immediately after an edit. Keep loading, no-fields, denied, source-unavailable and retry states explicit. No Send action or target selector is present.

Allow downloading and reloading a versioned reusable synthetic example file. Keep drafts in memory; no automatic browser storage, server persistence or share grant is introduced. A saved file records the form/example revision, baseline, action and edited frame, and is labelled user-authored synthetic input, not captured or redacted evidence. Import is bounded, checks the format/baseline/action and never executes or automatically submits validation. Warn users within this save/import flow to use synthetic values; do not claim automatic redaction of their draft. Preserve a plain JSON-frame editing path.

The public preview retains its explicitly synthetic envelope-only behavior and never obtains private schema metadata. Source unavailability in the signed-in platform cannot fall back to the public example/shape verdict as a pinned schema success.

## Verification and completion

Exercise the actual native API with all 28 generated positive examples, required-field failures, nested types/enums/formats, extra/unknown names, unsupported actions, malformed envelopes, oversize/deep input and response correlation requirements. Compare safe structured paths without reflecting secret sentinels. Verify Viewer read access, current membership revocation, foreign environments and service-operation narrowing. Inspect retained workspace counts before/after and an owned network canary to prove no protocol/external dispatch.

Use focused approved browser review for field/JSON synchronization, import/download round trip, empty actions, errors and focus, network failure with retained edits, current-access denial and explicit retry. Parse an actual browser-saved example. Check mobile and neutral themes. Keep actual 200-percent browser zoom and complete rendered accessibility/SCN-23/AC-23 acceptance open until executed.

Implementation order: private projection/diagnostics → declared contracts and native API tests → generated form/JSON/example UI → focused rendered qualification → task/status/evidence updates. No additional owner decision is identified. External send, artifact redistribution, provider activation and deployment keep their existing separate gates.

## Recorded implementation checkpoint

The private scoped `protocol.actions` operation now supplies **28 schema-derived request forms, 76 top-level fields and original synthetic examples**. All 28 examples and 41 missing-required-field subcases pass their expected actual native pinned-validator checks. `protocol.validate` returns bounded structured safe field diagnostics, including nested array locations, without payload/unknown-name reflection. Its frame budget remains 64 KiB with bounded HTTP wrapper overhead; other control bodies retain the 16 KiB limit. Offline validation creates no execution/capture records and does not fetch payload URLs.

The neutral interface has required fields, collapsible optional fields, nested JSON editors, explicit field/JSON synchronization, current-draft verdicts, safe diagnostic focus and versioned synthetic example download/import. Public preview and older compatible APIs retain their separate explicit behavior. No Send action, target dispatch, automatic draft storage or raw normative schema publication was added.

[Affected-boundary native qualification](planning/evidence/dev027-offline-playground.json) records **130 engineering tests**, catalog `local-v1.15` and 37 declared operations. This is separate from the historical DEV-026 368-test/266-native-check checkpoint; the totals are not cumulative and its full transport matrix was not rerun here. [Focused browser review](planning/evidence/dev027-browser-review.json) records an actual parsed saved/imported file, schema errors and focus, exact field/JSON synchronization, actual API interruption with retained draft and explicit recovery, current membership denial/recovery, and 1280/390/320-pixel light/dark review. A nested diagnostic overflow at 320 pixels was corrected and rechecked.

The older shared-database automatic-retention test was isolated into its own guarded fresh cluster after accumulated fixture history affected its timing. It still verifies the actual automatic scheduler and frame deletion; it does not claim a large-history performance qualification. Run `python3 scripts/qualify_playground.py` to rebuild/reproduce the affected-boundary checkpoint. Whole SCN-23/AC-23, actual browser zoom and complete rendered accessibility remain open. Continue automatically to [signed-in workflow and repeat runs](49_signed_in_workflow_and_rerun_contract.md).

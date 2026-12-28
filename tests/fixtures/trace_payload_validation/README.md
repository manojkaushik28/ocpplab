# Local private payload-validation leaf

Run `python3 -m unittest discover -s tests -p offline_trace_payload_validation_test.py` after preparing the existing selected private standards. The test needs at least 1 GiB free disk space. It does not generate, fetch or alter those standards.

The adapter receives a branded canonical envelope and a server-owned transient payload array in the same event order. It derives ordinal, action and message kind from the envelope. The caller must construct both from the same submitted raw trace; this API is not a source-authenticity capability and accepts no client validation report.

The actual existing `Schemas` class checks the seven selected 1.6 request/response pairs. The existing `Ocpp201Validation` and receipt-bound `Device201Validation` check the nine selected 2.0.1 pairs. Boundary rechecks surround each synchronous batch. Private filesystem paths, schema bodies, validation messages, field paths and payload values never enter the returned metadata. The 1.6 issue spelling `OccurenceConstraintViolation` is normalized to the fixed report category `OccurrenceConstraintViolation`; the validator and its rejection policy stay unchanged.

Twenty focused checks cover actual private schema validity across 32 selected schemas, missing/type/additional-property failures, original-action absence, CALLERROR non-applicability, protocol/count/brand binding, local engine limits, non-JSON/getter/cycle rejection, immutable safe outputs, unchanged input, and failure of either boundary recheck. The recheck-failure tests temporarily intercept only the genuine class boundary to throw a secret sentinel, restore it in `finally`, and never supply schema-success results.

The separate aggregate entry adds twenty checks for own-data-only request fields, explicit local consent, protocol/baseline binding, BOM/final-newline consistency, aligned actual 2.0.1 schema checks, omission of raw sentinels and deterministic sanitized digests. Payload arrays are cleared in `finally`, including failed validation. This entry checks the internal transient product rather than a mounted route, current grant or persistence transaction.

The build uses the exact installed private-validator/build aliases. It rejects undeclared application inputs and auth/config/Main imports before executing the body. Function/global tripwires reject transport, subprocess and timer calls; this is a controlled no-call witness rather than OS network capture. Imported `ocpp16.ts` also defines a transport class, which is never constructed by this adapter.

The first run exposed the installed jsonschema 1.5.0 URN child-context failure; it was kept as an unavailable engine outcome. The separately qualified `ocpp16-schema-context.ts` correction is now an explicit closed import. The adapter still calls the actual `Schemas.failureCode` API and does not access private fields or use a parallel schema validator.

Node private-schema validation is distinct from Perry qualification, wire/protocol conformance, original trace authenticity, current workspace authorization, device execution and test acceptance. Those claims do not follow from this leaf.

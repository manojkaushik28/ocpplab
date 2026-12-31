# Controlled safe-field projection fixture

The new pure leaf is unimported by Main/catalog and accepts only raw NDJSON text.
It first uses the existing importer and returns that actual branded envelope.
Its separate safe-fields document is not wire-schema validation, original-source
proof, current authorization, conformance or device-effect evidence. A decoded
projection has shape/coherence only; aliases do not authenticate raw identities.

Public interface:

- `buildTracePayloadProjection(rawNDJSON)` returns `{envelope, projection}`.
- `decodeTracePayloadProjection(value, envelope)` requires a branded envelope.
- `canonicalTracePayloadProjection(projection)` requires the decoder/builder brand.

The projection fixes coverage to `SelectedAllowlistedFieldsOnly`, validation to
`WireSchemaNotValidated`, and device effect/test acceptance to `NotEvaluated`.
Every original ordinal remains represented, including pending, duplicate and orphan
exchanges; an unattributed reply carries no attributed payload. The existing
envelope carries declared observation clocks and correlation/gaps unchanged.

| Family | Retained selected fields | Omitted or aliased |
| --- | --- | --- |
| Boot/Heartbeat | closed registration/reason enums, declared UTC, integer interval | vendor/model/serial/firmware identities use opaque aliases |
| Status | closed status/error enums, numeric connector/EVSE, declared UTC | arbitrary information/vendor text/custom fields omitted |
| Authorize | closed token type/status and UTC expiry | token/parent/group token values aliased |
| 1.6 Start/Stop/MeterValues | numeric connector, meter numbers/decimal lexemes, UTC, closed reasons/sample enums | transaction/reservation/token identities aliased; implicit meterStart/Stop unit remains Unknown |
| 201 TransactionEvent | event/trigger/charging/stopped enums, seqNo/offline/EVSE, UTC, selected meters | transaction/token identities aliased; no energy/cost/physics calculation |
| Reset/Availability | closed request/status enums and numeric target | extras omitted |
| Get/SetVariables | numeric EVSE, closed attribute type/status | component/variable/instance values aliased; attributeValue always Omitted |
| CALLERROR | closed protocol-specific RPC code or Omitted | description/details always omitted |

Sample numeric data has an explicit `ParsedNumber` or unchanged `DecimalText` tag.
Numbers must be finite and within the safe-number magnitude; decimals are bounded
64-character lexemes with finite magnitude. Declared units/multipliers are retained
without conversion; absent/unrecognized units are Unknown. Signed 1.6 sample data
never becomes a numeric value. Signatures, customData, endpoints, credentials,
arbitrary text and unknown keys are never copied. Arrays retain one-based source
slot indices with null slots for unusable elements, not silently renumbered data.

Equality aliases are transient, per connection, typed identity domain and first
occurrence. Raw identities never become hashes, field names or output text.
The decoder rejects skipped aliases, invalid syntax and cross-domain/connection
reuse; it cannot assert that a caller's alias equals a particular original value.

The original 16 MiB input/8192-record/depth24/2M-node/frame65536/line66560 limits
remain. The serialized `{envelope,projection}` also has an atomic 16 MiB ceiling;
projection expansion fails, never truncates. The decoder rejects accessors,
symbol/non-enumerable extra keys, foreign prototypes, sparse arrays and malformed
closed fields without treating caller-supplied status as proof.

Run `python3 tests/trace_payload_projection_test.py`. Its 69 independent assertions
exercise both protocol lifecycles, local actions, privacy, real importer bounds,
serializer expansion, malformed coherence, hostile thrown proxies and no current
clock sampling. Exact bundles have three Node inputs (including fixture), two
browser inputs (leaf + importer), and no browser imports/Node globals. Test-only
module/global tripwires report zero transport/timer attempts. This is not OS-level
egress capture, wire-schema validity, actual HTTP/IAM, persistence or native proof.

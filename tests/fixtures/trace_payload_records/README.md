# Shared payload-record contract

`python3 tests/trace_payload_records_test.py -v` checks the four-module browser closure, strict TypeScript, actual JSON response schemas and 62 pure synthetic DTO vectors with transport/timer tripwires. It imports no API, private validator, credentials or configuration.

The four operation IDs are `traceImports.validateCreate`, `traceImports.projection`, `traceImports.reviewProjection` and `traceImports.exportProjection`. They are types/schema mappings here, not catalog or route registration. The acknowledgement is `SelectedAllowlistedFieldsAndLocalPayloadSchemaOnly`.

`decodeTracePayloadReport(input, envelope)` and `decodeTracePayloadDetail(input, envelope)` require an actual branded envelope. The decoder checks exact fields, protocol/baseline/engine/profile combinations, event ordinal/action/kind, status/issue rules, selected namespace/action/request-or-response schema IDs, bounded SHA-256 shapes and repeated-schema hash consistency. `UncheckedLocalLimits` retains its selected identity. Original-action absence and CALLERROR keep null identities; CALLERROR never becomes schema-valid. This checks report coherence, not private artifact authenticity, current authority, protocol behavior or device effects.

Available details contain canonical projection/report JSON strings. The combined envelope/projection/report has the same 16 MiB UTF8 bound as the server's transient producer, before HTTP escaping. The separate response transport bound allows doubled JSON-string escaping and bounded record metadata. No client clock is sampled or treated as an access grant.

`decodeTracePayloadCreateResponse(input, envelope?)` accepts an available detail only with the envelope. An original-key replay after expiry/deletion uses `decodeTracePayloadTombstone(input)`: both content fields must be null and the parent must be Expired or Deleted. This parser cannot reconstruct an envelope or authorize renewed content. Projection get/export remain a service responsibility and must reject unavailable evidence. A reviewed projection requires a reviewed parent; an envelope-only review can leave its projection quarantined. Export schemas require both reviews, while actual current export authority remains a separate server check.

The original envelope DTO, six envelope operations and their schema objects are unchanged. Existing actual private-validator and SDK/MCP receipts are separate; these synthetic contract vectors cannot replace them.

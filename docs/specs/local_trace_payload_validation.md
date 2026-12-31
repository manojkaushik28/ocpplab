# Opt-in local trace validation and safe payload projections

**Description:** Validate an explicitly submitted raw trace in local server memory
against the selected private schemas, then retain only its envelope aliases,
allowlisted payload fields and bounded validation metadata.

**State: implemented local workflow; full DEV-088/release acceptance remains Partial.** On 28 December 2026
the owner selected the opt-in local-server flow. The existing browser-only review
and envelope format remain the default. This document extends
[DEV-088](../tasks/DEV-088.md) and the
[envelope specification](trace_import_replay.md); it does not qualify execution,
select another baseline or authorize hosted/raw/model data delivery.

## User workflow and privacy boundary

The user explicitly chooses local server validation and acknowledges transient
raw processing before submitting. The browser identifies the local destination
and explains that only sanitized projections are saved. An ordinary local
**Review locally** action sends no raw input to the server.

Raw NDJSON is accepted only by a dedicated authenticated, bounded local route.
It is processed in memory, excluded from generic request/idempotency snapshots,
audit bodies, filenames, error excerpts, diagnostics and temporary files. No
model, third-party validator or live OCPP transport is invoked. The server drops
raw references after completion, cancellation or failure; this is not a claim of
immediate physical RAM erasure. The feature remains unavailable in hosted mode.

The server constructs the projection and schema report itself. It never accepts
a client-provided `valid:true`, schema receipt or projection as proof of original
payload validation. The existing envelope DTO keeps its original omitted-body
meaning. A separate versioned document holds the safe fields and schema checks.

Raw input and the new payload report are excluded from model/agent transports by
this feature. Existing explicitly granted envelope-only access contains none of
the new projected payload values. No automatic assistant ingestion is added.

## Pure projection contract

`buildTracePayloadProjection(rawNDJSON)` first invokes the existing bounded
sanitizer and returns its branded envelope plus
`local-offline-trace-safe-fields@1`. A strict decoder binds every projection entry
to the corresponding envelope ordinal/action/message kind. It permits only a
closed action-specific field map, known enums, bounded finite numeric/decimal
telemetry, validated UTC values and opaque equality aliases.

Transaction, token, component, variable and device identifiers are aliased within
their connection domain. Arbitrary text, endpoints, credentials, customData,
signatures, error descriptions and unknown fields are omitted. Settings
`attributeValue` is always omitted, including numeric-looking passwords.
Missing units remain Unknown; declared units and multipliers are retained
without applying conversions or inventing observed physics. Orphans and unknown
original response actions remain explicit. The document claims
`SelectedAllowlistedFieldsOnly` and `WireSchemaNotValidated`; the server's
independent schema checks are a separate layer.

The parser's existing 16 MiB / 8,192-record / 64 KiB-frame / depth-24 / two-million-node
ceilings remain unchanged. Output is bounded and never truncated into a complete
claim. A technical projection rejection leaves no partially successful import.

## Private schema checks

Use only the approved OCPP 1.6 edition 2 / April 2025 baseline and the selected
OCPP 2.0.1 Edition 4 / November 2026 / appendices 1.5 baseline/actions. Recheck their
private artifact provenance at the request boundary. No schema bodies, generated
private validators or normative documents enter public/browser output.

Each event records a bounded closed verdict: selected request/response schema
Valid, Invalid, original action Unresolved, error-envelope-only, or local
validation limit Unchecked. Technical engine limits must not become an invented
normative-schema rejection. Report only pinned schema identities/hashes and
static issue categories, never private payload values or untrusted field names.
Schema validity does not establish source authenticity, full protocol behavior,
charger effects or test acceptance. Invalid/unchecked traces can be reviewed in
quarantine with their exact limitations visible; they cannot become passing
execution evidence.

## Source API and lifecycle

These four operations are mounted in source catalog local-v1.30 (117 total),
with migration052. They extend the earlier qualified 113-operation envelope
artifact. All paths are environment-scoped; the normal installation remains
unchanged until its separate activation.

| Operation | Method/path | Boundary |
| --- | --- | --- |
| `traceImports.validateCreate` | `POST trace-imports/validated` | Operator/Administrator, explicit transient-local consent, selected baseline, raw text, original key |
| `traceImports.projection` | `GET trace-imports/{id}/projection` | Current exact read; Viewer requires both parent and projection review |
| `traceImports.reviewProjection` | `POST trace-imports/{id}/projection/review` | Exact write, projection-omission acknowledgement and quoted current `If-Match` |
| `traceImports.exportProjection` | `GET trace-imports/{id}/projection/export` | Both reviews and current exact export entitlement |

Validate/create commits the existing sanitized envelope record and the immutable
safe report atomically. A separate digest-bound key family prevents accidental
collision with the existing envelope-create operation. Its fingerprint covers
the canonical sanitized validation product and selected provenance, excluding
volatile processing timestamps; no raw digest or second raw body is retained.
Equivalent sanitized products resolve the original resource. A conflicting
retained product under the same original key is rejected.

The projection-review operation can review both layers atomically when the
parent is still quarantined. An envelope-only review does not implicitly review
new payload fields. Revisions protect both paths. The existing delete/expiry
boundary removes projected content along with envelope content; only permitted
content-free lifecycle metadata remains. Content-birth guards prohibit payload
recreation after deletion or expiry. Seven-day evidence and 90-day audit retention remain
unchanged. No commercial storage allowance is selected here.

Authorization is fresh at admission and before commit/read/export. Old exact
credentials cannot inherit these operations. No queued/synthetic execution,
physical target, proxy route or native device command is started. Unknown
commit/response outcomes preserve the original key and never imply success.

## Implementation and acceptance order

1. Pure allowlisted projection/decoder with secret-sentinel, alias/correlation,
   malformed/bounded and no-transport tests.
2. Private selected-schema adapter and static metadata, with no raw exception or
   value echo and explicit unchecked/invalid distinctions.
3. Atomic scoped persistence, current authority, keys/revisions/review,
   expiry/delete/export and rollback/response-loss tests.
4. Dedicated local-only HTTP reader before generic snapshot handling; reviewed
   catalog/client limits, privacy exclusions and neutral opt-in UI.
5. Actual native/private-schema/PG/client/browser workflow and affected frozen
   checkpoint. Verify raw sentinels are absent from DB, logs, snapshots, public
   assets and returned projections. Retain failed attempts and unrun branches.

A pure projection test alone does not establish implemented/accepted API support.
The integrated finite evidence below remains separate from full client/accessibility/
OS-egress/release acceptance and native device control timing.

## Historical finite preparation evidence

The pure projection has69 controlled privacy/correlation/bound checks; the
consent component has45 controlled lifecycle checks; the dedicated
then-unmounted reader has59 controlled stream/locality checks. The actual private
selected validators pass32 schema vectors,20 adapter checks and20 aggregation
checks under Node. The installed OCPP1.6 validator required a scoped compatibility
context for idless children under the verified bundle's original URN roots;
that context preserves source bytes/identities and fails closed for unsupported
references/nested identifiers. A separate native Perry leaf verifies that
compatibility seam. It is not a general schema-reference resolver.

These checks do not establish mounted HTTP, atomic persistence, current IAM,
client distribution, actual browser acceptance or full native raw-processing
support. See the [preparation evidence](../planning/evidence/local-trace-validation-preparation.json).

## Integrated local delivery

The isolated native117/schema52 artifact passes13 actual HTTP groups, including
both selected protocol baselines, complete request bounds, malformed UTF8,
restart and DB/log privacy census. The service passes23 actual PostgreSQL cases;
fresh52 and49→52/51→52 migration paths pass21 checks including failed053 rollback.
Real-MFA client12 checks include Python, TypeScript12, nativeCLI9, exact manual
ceilings, current revocation and denied MCP payload access. Scoped actual Chrome
checks cover consent, saved fields, both reviews,375px/reduced motion, export
revocation, deletion and original-key tombstones. These are local finite groups,
not certification, hosted deployment, every-client or full accessibility proof.
Final V5 browser10 mandatory checks include request-stage synthetic307 denial
before native storage, same-original-key manual recovery and observed browser
storage privacy. Actual113-born credential continuity passes10 checks through
51→52 using the same issuer/database/API port and original token; new operations
remain denied without explicit issuance. A [separate native migration check](../planning/evidence/dev088-normal-credential-continuity.json)
passed ten checkpoints for a `stations.list` token issued on catalog 95 and
schema 049. The same token retained station access and received 403 for trace
operations on catalog 133, schema 054, local-v1.32. A separate projection grant
was required. Both credentials were revoked in the disposable fixture.
Actual200percent zoom, full AT/contrast and OS-egress remain open. Normal95/schema49
is not replaced, and device startup remains blocked beforeReady. See
[the workflow guide](../95_local_trace_validation_workflow.md) and
[integrated evidence](../planning/evidence/local-trace-validation-integration.json).

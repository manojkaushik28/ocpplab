# Independent OCPP 2.0.1 baseline and lifecycle plan

**Description:** DEV-044 identifies a reproducible official 2.0.1 candidate and the separate validation, behavior and evidence work needed before DEV-045 can expose a virtual lifecycle. OCPP 1.6 evidence does not qualify this protocol.

Status: Partial. The baseline and first internal actions are selected in immutable receipts. The historical read-only preparation passed101 checks; subsequent [native validator qualification](75_ocpp201_native_validation_contract.md), [five-action/journal integration](88_ocpp201_journal_projection_contract.md) and [fresh installation](planning/evidence/dev045-fresh-install.json) have their own evidence. The selected five-action subset is active locally. Full behavior/profile/release acceptance remains open; the [four approved device actions](specs/ocpp201_device_controls.md) use a separate extension and do not broaden the original profile.

## Exact candidate and local use

The [official OCA download register](https://openchargealliance.org/my-oca/ocpp/) lists Edition 4, November 2026 errata and Part 2 appendices v1.5. The [candidate manifest](standards/ocpp201-baseline-candidate.json) records three downloaded archive hashes, every top-level and nested artifact hash, 128 JSON draft-06 schema identities and five proposed request/response pairs. The bundled and standalone errata/appendix PDFs match; their package readme files differ and remain separately identified.

Originals stay unchanged under ignored `.local/standards/ocpp201-candidate`. CC BY-ND 4.0 notices were observed in the eight distinct bundled PDFs; the introductory cover and disclaimer were rendered and visually checked. The JSON files have no detected per-file license text. This inventory does not grant redistribution rights. Public distribution of official PDFs, schema bodies or derived normative assets remains excluded pending its own review. The approved 1.6 local-use disposition is unchanged.

## Proposed initial behavior

| Action | Separate implementation and original fixture work |
| --- | --- |
| BootNotification | Station identity and boot reason, accepted/pending/rejected branches, retry interval, time observation and registration-dependent eligibility. |
| Heartbeat | Registration prerequisites, current-time response and connection/timeout evidence; keep logical simulation time distinct from transport time. |
| Authorize | Typed token and status handling, accepted/rejected observations, redaction and qualification; no inferred certificate or Plug and Charge capability. |
| StatusNotification | Explicit EVSE/connector mapping, timestamp and connector status; connection state and connector state remain separate observations. |
| TransactionEvent | Started/Updated/Ended events, station-generated transaction identity, sequence ordering, trigger reasons, meter units and interruption/reconnection rules. A 1.6 StartTransaction/StopTransaction conversion cannot establish correctness. |

Before implementation, map each selected request/response schema and relevant Part 2/Part 4 behavior/errata clause to original positive, negative, rejection, timeout, reconnect and interrupted-transaction fixtures. Record reviewed exclusions and optional branches explicitly. Device-model, remote command, charging profile, certificate, ISO 15118 and physical interoperability claims require later dedicated scope.

## Separate validation and evidence

Load only checksum-verified candidate schemas through an independent draft-06 validator with bounded inputs and local references. Do not reuse the draft-04 1.6 validator or an unreviewed schema conversion. Qualify the selected validation vocabulary against actual originals, malformed payloads and version-mismatch cases on native Perry before wiring the adapter.

Use a separate protocol/version capability registry, WebSocket subprotocol, internal counterpart and suite compatibility rules. Preserve existing limits until an explicit decision changes them: 64 KiB maximum text frame, eight outstanding requests, and the selected 30-second step timeout. Local implementation remains inside the owned internal-reference target; external target access is a separate feature boundary.

Seal baseline, action/schema hashes, selected behavior policy, original fixtures and connection epoch in immutable run provenance. Invalid, missing, duplicate, wrong-version, interrupted or uncertain evidence must block qualification. UI, reports, CLI, SDKs and delivery observations must identify the actual protocol and current evidence gate. Existing 1.6 runs and historical results retain their own provenance.

## Implementation order and acceptance

1. Complete the artifact/notice/errata inventory and obtain exact-baseline selection under D02. Expand the private-artifact publication guard before enabling any new asset pipeline.
2. Qualify independent native draft-06 parsing/validation and version isolation with every selected schema and reviewed boundary vocabulary.
3. Implement BootNotification, heartbeat and status prerequisites, then authorization and TransactionEvent sequencing in the internal counterpart.
4. Execute original positive, rejected, reconnect, timeout and interrupted scenarios through actual native transport. Verify capture/redaction, cleanup and durable restart behavior.
5. Connect explicit version selection to original suite/case authoring and current evidence surfaces. Regenerate advertised capabilities only after runtime qualification.

A manifest, download or successful compile cannot establish protocol support. Full SCN-01/SCN-19, AC-01/AC-19, accessibility, release and later certification acceptance remain separately tracked.

## Verified preparation and pending selection

Run `python3 scripts/ocpp201_candidate.py --fetch` to fetch or verify the exact three candidate archives in ignored local storage. Without `--fetch`, the command verifies existing originals offline. Changed upstream/cache bytes, omitted members, unsafe/duplicate/symlink paths, expanded-size overflow, schema identity/draft changes and inconsistent standalone comparisons fail. This command never selects or loads a runtime baseline.

`python3 scripts/qualify_ocpp201_candidate.py` records the [read-only checkpoint](planning/evidence/dev044-candidate-preparation.json). Eleven candidate/fault/publication tests, 79 existing source/HTTP checks and eleven viewer tests passed. A fresh disposable download verified the actual official artifacts; its cache was removed. The publication guard now also excludes known 2.0.1 originals and nested/reformatted schema bodies while allowing original product examples and inventory metadata. Native API code/binary remains the qualified DEV-043 build.

**Owner decision pending:** select this exact Edition 4 / November 2026 errata / appendices v1.5 candidate for local internal-counterpart implementation under D02. Recommended: select it, retain unchanged local originals and keep public redistribution excluded. This selection alone does not implement a validator, approve optional profiles or claim protocol support. Complete action/behavior review and D03 selections remain before their applicable execution.

## Owner baseline selection follow-up

The owner selected this exact pinned candidate for local internal implementation. The [selection receipt](standards/ocpp201-local-selection.json) pins the unchanged candidate manifest and archive hashes. This closes the local 2.0.1 pin choice under D02; it does not select optional actions/profiles, approve public redistribution or enable runtime support. The candidate verifier remains a read-only inventory function and never selects a runtime baseline itself. D03 action scope and independent validator/adapter evidence remain required.

## Selected first internal 2.0.1 actions

The owner approved BootNotification, Heartbeat, Authorize, StatusNotification and TransactionEvent for the first local virtual station/internal counterpart. The [D03 action-selection receipt](standards/ocpp201-internal-action-selection.json) records the separate approval. Independent native draft-06 validation and positive/rejection/timeout/reconnect/interruption/capture/recovery tests precede support claims. This does not enable external/physical/hosted access or other optional/device profiles.

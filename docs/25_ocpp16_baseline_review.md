# Approved OCPP 1.6J baseline: provenance and local usage review

**Description:** This document closes DEV-004 for the user-approved local R0 baseline. It connects every available request/response schema and the seven implemented lifecycle actions to official artifact digests and specification clauses, records the local usage boundary, and provides repeatable artifact and publication checks.

Reviewed: 2026-12-24 UTC. Engineering review completed by Codex. The user approved this exact local baseline on 2026-12-23 UTC; this review does not assert external legal sign-off, OCA approval or certification. Complete behavior, profile, scenario and release acceptance remain separate tasks.

## Selected artifacts and review outcome

The baseline remains **OCPP 1.6 edition 2 FINAL, 2017-09-28**, with the original OCPP-J 1.6 specification and **April 2025 core and JSON errata, released 2025-04-30**. The [original approved manifest](standards/ocpp16-baseline-candidate.json) is unchanged. Its historical filename does not mean approval is pending.

The original archive SHA-256 is `2a1d80284ca60449e85951fc55bc0538b5d45bd6f97c6d9228745acacb52c11b`. The [engineering review inventory](standards/ocpp16-local-review.json) pins all **64 files**: six PDFs, 56 JSON schemas and two SOAP WSDLs. The original manifest pins the 62 extracted PDF/JSON artifacts; the supplemental inventory accounts for the two SOAP WSDLs directly from the same verified archive. SOAP is excluded from this JSON transport baseline. No replacement archive, third-party schema mirror or certification test pack was introduced.

All 56 source schemas declare draft-04. Fifty-five carry 2019:12 identifiers; StopTransaction carries 2025:04. The bundle/errata release date must not overwrite individual schema IDs. The complete downloaded package is inventoried, while selected JSON clauses and their errata drive local implementation. All three supplied errata sheets have a numbered-section inventory; SOAP entries and unimplemented feature effects remain outside local behavior acceptance.

Source: [OCA official download index](https://openchargealliance.org/my-oca/ocpp/). The current official 1.6 link still resolves to the approved download identity. Local archive, extracted artifact and schema identities are verified without silently selecting newer upstream bytes.

## Local usage and publication disposition

| Material or use | Engineering disposition |
| --- | --- |
| Original local PDFs | Preserve publisher notices and unmodified bytes under ignored `.local/standards/`. All six PDFs contain CC BY-ND 4.0 notices; notice pages are recorded in the review inventory. |
| Original local JSON schemas | Use verified originals for the already approved local runtime. None of the 56 files carries an explicit per-file license statement. Do not infer a schema redistribution grant from a PDF notice or from another implementation's license. |
| SOAP WSDLs | Pin original archive identities and note the license comments. Do not load them in the selected JSON runtime or infer SOAP support. |
| Public website, browser assets, SDKs and repository source | Include original implementation, synthetic examples and provenance metadata. Exclude official schema/PDF/WSDL copies and archive downloads. The API provides validation results rather than schema bodies. |
| Distributed images, mirrors, generated normative validators or modified standards | Outside this local disposition. D02 remains open before any such distribution or new protocol baseline. No owner approval is invented here. |
| OCA cases, logos and certification | No proprietary test cases were copied. Do not claim OCA affiliation, formal conformance, certification or accreditation from these tests. |

The publisher describes open protocol implementation separately from specification copyright in its [OCPP introduction, PDF page 4](https://openchargealliance.org/wp-content/uploads/2026/04/Introduction-to-OCPP.pdf). The [CC BY-ND 4.0 legal code](https://creativecommons.org/licenses/by-nd/4.0/legalcode.en), especially sections 2 and 3, governs covered material, adaptation, attribution and endorsement. These sources support the recorded boundary; they do not establish that every schema has the same license. The OCA website terms page was not retrievable during this review, and no additional permission or assent was inferred.

This completes the engineering disposition needed for the approved local implementation. External legal/rights review and permission to redistribute official material have not been granted by this document.

## Action-to-clause provenance

All section and PDF-page references below resolve to the pinned core edition. PDF pages count the physical PDF pages from one, including front matter. The machine-readable review resolves each request and response to its individual schema filename/digest and payload clause, and each core/JSON document to its full digest. DataTransfer has both protocol directions. For other rows, chapter 4 describes charge-point initiation and chapter 5 central-system initiation.

| Action | Behavior section and PDF page | Request / response payload clauses | Current product capability |
| --- | --- | --- | --- |
| Authorize | 4.1 (PDF p. 37) | 6.1 / 6.2 | Internal lifecycle subset |
| BootNotification | 4.2 (PDF p. 37) | 6.3 / 6.4 | Internal lifecycle subset |
| CancelReservation | 5.1 (PDF p. 50) | 6.5 / 6.6 | Offline schema validation only |
| ChangeAvailability | 5.2 (PDF p. 50) | 6.7 / 6.8 | Offline schema validation only |
| ChangeConfiguration | 5.3 (PDF p. 50) | 6.9 / 6.10 | Offline schema validation only |
| ClearCache | 5.4 (PDF p. 51) | 6.11 / 6.12 | Offline schema validation only |
| ClearChargingProfile | 5.5 (PDF p. 52) | 6.13 / 6.14 | Offline schema validation only |
| DataTransfer | 4.3 (PDF p. 39), 5.6 (PDF p. 52) | 6.15 / 6.16 | Offline schema validation only |
| DiagnosticsStatusNotification | 4.4 (PDF p. 39) | 6.17 / 6.18 | Offline schema validation only |
| FirmwareStatusNotification | 4.5 (PDF p. 39) | 6.19 / 6.20 | Offline schema validation only |
| GetCompositeSchedule | 5.7 (PDF p. 52) | 6.21 / 6.22 | Offline schema validation only |
| GetConfiguration | 5.8 (PDF p. 53) | 6.23 / 6.24 | Offline schema validation only |
| GetDiagnostics | 5.9 (PDF p. 53) | 6.25 / 6.26 | Offline schema validation only |
| GetLocalListVersion | 5.10 (PDF p. 54) | 6.27 / 6.28 | Offline schema validation only |
| Heartbeat | 4.6 (PDF p. 40) | 6.29 / 6.30 | Internal lifecycle subset |
| MeterValues | 4.7 (PDF p. 40) | 6.31 / 6.32 | Internal lifecycle subset |
| RemoteStartTransaction | 5.11 (PDF p. 54) | 6.33 / 6.34 | Offline schema validation only |
| RemoteStopTransaction | 5.12 (PDF p. 55) | 6.35 / 6.36 | Offline schema validation only |
| ReserveNow | 5.13 (PDF p. 56) | 6.37 / 6.38 | Offline schema validation only |
| Reset | 5.14 (PDF p. 57) | 6.39 / 6.40 | Offline schema validation only |
| SendLocalList | 5.15 (PDF p. 57) | 6.41 / 6.42 | Offline schema validation only |
| SetChargingProfile | 5.16 (PDF p. 58) | 6.43 / 6.44 | Offline schema validation only |
| StartTransaction | 4.8 (PDF p. 42) | 6.45 / 6.46 | Internal lifecycle subset |
| StatusNotification | 4.9 (PDF p. 43) | 6.47 / 6.48 | Internal lifecycle subset |
| StopTransaction | 4.10 (PDF p. 48) | 6.49 / 6.50 | Internal lifecycle subset |
| TriggerMessage | 5.17 (PDF p. 60) | 6.51 / 6.52 | Offline schema validation only |
| UnlockConnector | 5.18 (PDF p. 61) | 6.53 / 6.54 | Offline schema validation only |
| UpdateFirmware | 5.19 (PDF p. 62) | 6.55 / 6.56 | Offline schema validation only |

The JSON transport map separately records connection, RPC envelope, correlation, error, heartbeat and reconnect clauses and links [DEV-002 evidence](23_native_transport_qualification.md). The approved 64 KiB frame, eight-outstanding-request, queue/history and 30-second step bounds are local product policies. Their approval does not turn them into normative OCPP defaults. Availability of 28 schema pairs does not mean the product implements all 28 actions or the full Core feature profile.

## Errata reviewed and behavior work retained

| Selected effect | Review finding and follow-up |
| --- | --- |
| Celsius spelling; JSON errata 2.1 supersedes 2.2 | Retain both `Celsius` and legacy `Celcius` in the supplied MeterValues/StopTransaction validators. The native fixture proves both and rejects an invented unit. Do not edit the source schemas. |
| JSON errata 2.3–2.6, 3.2 and 3.8 | Check corrected list nesting, integer intervals/retries, optional stop reason and nested extra-property rejection against the pinned draft-04 schemas. SendLocalList and UpdateFirmware checks are validation-only. |
| Message IDs and errors; JSON errata 3.1, 3.7, 5.1 and 5.2 | Use current ID guidance rather than the superseded draft. Preserve the 1.6 wire spellings `OccurenceConstraintViolation` and `FormationViolation`; do not apply a breaking editorial rename. Complete transport semantics remain DEV-015. |
| Pre-registration calls; JSON erratum 3.10 | The erratum recommends RPC `SecurityError` for non-Boot calls before acceptance. Current ReferenceState uses that error. Full registration state-machine acceptance remains DEV-016/017. |
| Core errata 3.2–3.3 | Feature-profile tables are normative. The implemented seven-action subset cannot be described as complete Core conformance. |
| Registration, transactions, timestamps and authorization | Clause provenance is complete. Complete selected-profile rejection, timeout/retry, date/time and identifier semantics remain DEV-015/016/017/018/021. |
| Meter configuration, transaction boundaries, status transitions and units | The existing bounded Wh fixture remains narrower than the whole standard. Configuration-driven sampling, complete status transitions, stop data and broader measurement semantics remain DEV-017/018 and later feature tasks. |
| Other errata and SOAP | Every numbered section is indexed in the review. Effects on unimplemented profiles and SOAP are retained for the affected feature review, not accepted through this task. |

The detailed review groups refer to exact errata section IDs and artifact digests. Baseline pinning does not repair or qualify all these behaviors and does not promote an AC/SCN result.

## Reproducible verification and evidence

Run from the project root:

```sh
npm run standards:fetch
python3 scripts/qualify_standards.py
```

The first command reuses or downloads only the approved archive, checks the reviewed manifest identity and verifies archive members before extraction. The qualification uses the pinned native Perry compiler and original local schemas. It rebuilds the website, performs real loopback HTTP checks and writes a result under ignored `.local/qualification/dev004-*/`. It does not contact external chargers, activate providers, migrate the application database, publish assets or change Git history. If the cache is missing, fetch it first; qualification itself does not fetch newer artifacts.

The completed run is retained in [DEV-004 qualification evidence](planning/evidence/dev004-standards.json):

- Full archive, 62 cached artifacts, 56 schema IDs, 28 action pairs and seven implemented-action references verified.
- **22 native Perry checks passed**, covering baseline identity, inventory and selected schema/errata/error-spelling regressions.
- **Eight boundary/fault tests passed**, including altered archive/schema/PDF, missing action provenance, renamed/reformatted/embedded/repacked schema and publication symlink detection.
- Website build and type checking passed with the guard applied before replacing the previous site.
- **Six real HTTP boundary tests passed**, including direct and encoded attempts to request the local standard cache. Public-route checks passed.
- Repository/public-output scans found no official artifact copies or schema bodies. Local originals remain Git-ignored. Source hashes and native binary identity are recorded with the result.

The publication guard checks known artifact fingerprints, original schema markers and nested archives; it rejects symlinks. It cannot recognize every possible transformed derivative, so code review still owns that boundary. The guard needs only committed metadata during a website build, not the local standards cache or a network connection.

DEV-004 is complete for the approved local R0 engineering scope. **DEV-005 — make local tooling reproducible** is next. Later versions, public redistribution, full profile qualification and whole-product readiness remain separate work.

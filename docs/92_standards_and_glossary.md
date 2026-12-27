# Protocol standards baseline and glossary

**Description:** This document identifies the approved local OCPP 1.6J baseline, distinguishes the other candidate protocol editions, and defines the main charging, roaming and testing terms used throughout the requirements.

Status: STD-01 local baseline approved on 2026-12-23; artifact/provenance engineering review completed on 2026-12-24. Other baselines remain candidates from the 2026-12-22 publication-metadata review, with artifact pinning required before the affected implementation. Owner: Protocol lead. The [STD-01 review](25_ocpp16_baseline_review.md) pins all 64 archive files and maps 28 request/response pairs, including the seven implemented lifecycle actions. Local approval does not approve public redistribution. No official schema/document or third-party test pack is copied into repository source or public assets.

## Standards register

| ID | Protocol and candidate edition | Errata / schema revision disposition | Authoritative reference | Approval gate |
| --- | --- | --- | --- | --- |
| STD-01 | OCPP 1.6 edition 2 FINAL plus OCPP-J 1.6, official complete bundle | Core/JSON errata 2025-04, released 2025-04-30; 56 draft-04 schemas, 62 original manifest entries and all 64 archive file identities in the [review inventory](standards/ocpp16-local-review.json) | [OCA official download index](https://openchargealliance.org/my-oca/ocpp/) | Local baseline approved 2026-12-23; local engineering usage/provenance review complete 2026-12-24. Public redistribution and per-action runtime acceptance remain separate |
| STD-02 | OCPP 2.0.1 Edition 4 | Candidate errata 2026-11 and Part 2 appendices v1.5; exact included schema revision/digests unverified | [OCA official download index](https://openchargealliance.org/my-oca/ocpp/) | Required before R1 adapter |
| STD-03 | OCPP 2.1 Edition 2 | Candidate errata 2026-11 and Part 2 appendices v2.1; schema revision/digests unverified | [OCA official download index](https://openchargealliance.org/my-oca/ocpp/) | Required before R2 adapter |
| STD-04 | OCPI 2.1.1, documentation revision to be selected from official history | Do not assume later-module schemas apply; immutable commit and derived validator revision pending | [Official OCPI history](https://github.com/ocpi/ocpi/tree/release-2.1.1-bugfixes) | Required before R2 2.1.1 |
| STD-05 | OCPI 2.2.1-d2 candidate | Linked PDF title says d2 but document-version text says 2.2.1-d3-pre1; reconcile with official source before pinning. Generated validators need separately versioned mapping | [Official linked PDF](https://evroaming.org/wp-content/uploads/2024/11/OCPI-2.2.1-d2.pdf) | Required before R1 OCPI |
| STD-06 | OCPI 2.3.0 edition 1 candidate, published v2.3.0 package | Core/module packaging and edition 2 status require explicit choice; pin commit/document/schema derivation, not branch tip | [Official release matrix](https://github.com/ocpi/ocpi/#compatibility-matrix) | Required before R2 2.3.0 |

OCA's [edition announcement](https://openchargealliance.org/new-editions-of-the-ocpp-2-1-and-2-0-1-now-available/) identifies the 2.x edition candidates. The [official OCPI repository](https://github.com/ocpi/ocpi/) separates core and optional module editions; its edition-2 status must be resolved at approval time. Neither a latest-page label nor a generated OpenAPI file overrides a selected normative specification. The completed local STD-01 review does not approve or complete the remaining 2.x/OCPI pins.

## Required pin manifest before implementation

For each STD record attach publisher, protocol version, document title/edition/date, errata identifier/date, source URL, immutable commit or downloaded artifact identity, file integrity checksum, schema filenames/revision, local validator version and license/access/redistribution disposition. Checksum use here is ordinary file integrity verification. Record specification clauses for each implemented action/module, fixture and negative case. A missing field is a failed readiness gate; do not insert invented revisions. STD-01 now has a completed engineering disposition for approved local original-file use, with redistribution excluded. Before distributing official material, derivatives or licensed test packs, obtain the responsible rights review for that use. Original synthetic fixtures are not copied test packs.

Schema validation alone does not prove business semantics, ordering, timeout behavior, callback completion or interoperability. Each coverage row needs adapter-specific behavior tests, negative cases and lifecycle evidence. Treat OCPP 1.6 StartTransaction/StopTransaction independently from 2.x TransactionEvent; each 2.x edition receives its own review. OCPI object ownership, HTTP method, interface role and callback direction must all be recorded.

## Certification boundary

Reports state tested version/edition/profile, fixture, engine build, conditions and limitations. They are product validation evidence and do not confer formal OCPP/OCPI certification or accreditation. Any formal certification program, mark or laboratory claim requires separate authorization and applicable official process. No payment, settlement or legal-compliance claim follows from a synthetic test.

## Glossary

| Term | Meaning in this product |
| --- | --- |
| CSMS | Charging station management system, external enrolled test target or bounded internal reference counterpart |
| OCPP-J | OCPP JSON messaging over WebSocket; 1.6J is the selected 1.6 transport |
| CALL / CALLRESULT / CALLERROR | OCPP request, successful response envelope and error envelope; wire success is distinct from business acceptance |
| CPO / eMSP | Charge point operator / e-mobility service provider sandbox role |
| OCPI | Open Charge Point Interface, used for roaming exchanges |
| EVSE / connector | Supply-equipment unit / connector; internal topology maps through a version-specific adapter |
| Target | Explicitly approved test counterpart and immutable configuration revision |
| Fixture | Original synthetic input/response/timing set pinned to a test |
| Run snapshot | Immutable suite/target/engine/schema/fixture/input/seed/limits manifest |
| Correlation | Links among action/run/connection/transaction/frame/exchange; IDs have scope |
| CDR | Charge detail record; test evidence, not financial settlement |
| Logical clock | Deterministic test time, independent of wall-time network deadlines |
| Unknown / Stale | No evidence yet / observations older than configured freshness threshold |
| Infrastructure Error | Execution-system failure, distinct from an observed failed business assertion |
| Monorepo / Moonrepo | One repository for apps/packages / an optional task tool, not synonymous |

## Reference-document discovery limits

The expanded public crawl indexes protocol mirrors, action/type/schema pages and client operations but does not approve their normative correctness or licensing. Marketing and older guides disagree on some version/extension labels; resolve them against the actual selected official artifact before implementation. Proprietary booking schemas, security-profile compatibility and ISO 15118-adjacent actions require distinct scope decisions. No reference case count, third-party certification pack or generated API enum becomes qualified coverage automatically.

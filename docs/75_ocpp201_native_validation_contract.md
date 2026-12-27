# OCPP 2.0.1 pinned-schema validation under native Perry

**Description:** DEV-044 evidence and the qualified boundary of an independent native validator for the exact selected OCPP 2.0.1 schemas. It defines private build generation, source guards, typed version/action validation and the remaining checks before DEV-045 can advertise an adapter capability.

**Status: Partial — the independent native validator and its guarded five-action service integration have recorded finite qualification.** The historical [validator report](planning/evidence/dev044-native-validator.json) records167 tests and1844 separate native schema checks. Subsequent [journal/HTTP/client evidence](88_ocpp201_journal_projection_contract.md), [fresh source-only installation](planning/evidence/dev045-fresh-install.json) and [normal activation](planning/evidence/dev045-journal-activation.json) establish their separate local integration checkpoints. Full draft-06 compatibility, full OCPP2.0.1 support/certification and broader profiles are not established.

## Existing owner selections and scope

The owner already selected `ocpp201-ed4-errata-2026-11-app15`: Edition 4 dated 2025-12-03, November 2026 errata and Part 2 appendices v1.5. The [baseline receipt](standards/ocpp201-local-selection.json) pins the unchanged [candidate manifest](standards/ocpp201-baseline-candidate.json). The separate [action receipt](standards/ocpp201-internal-action-selection.json) approves BootNotification, Heartbeat, Authorize, StatusNotification and TransactionEvent for an owned local virtual station/internal counterpart.

Those selections require no repeated owner approval. Historical pending-selection wording in the [baseline preparation](66_ocpp201_independent_baseline_contract.md) and [behavior review](74_ocpp201_behavior_review_preparation.md) does not reopen the later recorded decisions. Optional/device profiles, external/physical/hosted access and normative redistribution remain outside these receipts. Schema validation does not complete the remaining behavior/errata mapping or lifecycle qualification.

## Observed feasibility

An isolated corpus was executed under both Node and native Perry 0.5.1665 on Darwin arm64. Python `jsonschema` 4.24.0 with its format checker supplied an independent oracle; additional draft-06 edge cases have original explicitly expected outcomes. The three official archives and all 128 schema bytes were verified offline against the selected inventory. Original schemas were neither rewritten nor converted to another draft.

| Comparison | Native Perry | Node comparison | Meaning |
| --- | --- | --- | --- |
| Checks using the pinned 2.0.1 originals | 1,844/1,844 matched | 1,844/1,844 matched | All 128 schemas have a minimum positive case and root faults; numeric-bound cases cover the existing vocabulary. This is finite coverage, not every possible payload. |
| Approved five request/response pairs | 858/858 matched | 858/858 matched | A subset of the 1,844 checks, including nested required/type/enum/array/string and date-time cases. Do not add it again to the total. |
| Additional/general and version checks | 95/96 matched | 95/96 matched | 56 general draft-06 cases, eight cross-payload checks against 1.6 schemas and 32 schema-ID registry checks. General vocabulary alone is 55/56. |
| Overall Ajv standalone corpus | 1,939/1,940 matched | 1,939/1,940 matched | Zero Node/native validity differences; one shared general semantic discrepancy remains. |
| Installed `jsonschema@1.5.0`, same corpus | 722 matched; 1,218 discrepancies | 68 matched; 1,872 discrepancies | Blocked for this unchanged 2.0.1 baseline. Successful compilation/registration does not establish validation. |

The installed library fails original URN/`$id` and local-reference handling differently across runtimes. Node rejects all 128 original schema registrations; Perry reports registrations successful but does not correctly resolve their local references. Its tested date-time checks also accept invalid calendar dates, hour 24 and an invalid timezone offset. These findings do not revoke the independently qualified 1.6 runtime or authorize a shared-library replacement.

The Ajv alternative uses private build-only pins `ajv@8.20.0`, `ajv-formats@3.0.1` in **full** mode and `ajv-draft-04@1.0.0` for the independent 1.6 comparison instance. Their complete transitive lock/integrity records are in the evidence. Node generates and bundles standalone validators at build time; the resulting code executes under native Perry. The inspected runtime bundle contains neither `eval(` nor `new Function(`, and requires no Node product service or runtime schema compiler. This follows the documented [standalone build model](https://ajv.js.org/standalone.html).

The one discrepancy is a synthetic draft-06 reference object with a sibling type constraint. Draft-06 requires reference siblings to be ignored; the tested Ajv configuration rejects the instance in both runtimes, even with `ignoreKeywordsWithRef:true`. All **667 actual references have no siblings**, so that shape is absent from the exact originals. The boundary stays explicit: neither package claims nor the passing original-schema cases establish a general-purpose draft-06 validator. See [draft-06 reference semantics](https://json-schema.org/draft-06/json-schema-core).

## Guarded prerequisite evidence and its limits

A later isolated prototype exercised the proposed source guard, deterministic generation and native startup gate. Its `.local/dev044-integration/report.json` records **28/28 test methods**, **1,844/1,844 retained pinned-schema comparisons**, 23 native cold starts and 20 native mutation/boundary refusals, all before validation entry. It verified 128 schemas, 667 local references and 142 source/archive/schema/receipt/lock/bundle file pins. The 1,844 cases reuse the earlier finite corpus; they are not 1,844 new cases, and method, startup and refusal counts must not be added into a payload total.

| Prerequisite track | Observed result | Boundary |
| --- | --- | --- |
| Guarded private validator | 28 test methods passed; 1,844 retained schema cases matched | Exact receipt/archive/schema/vocabulary/refusal and cold-start prototype only; not a product service or transport parser. |
| Error metadata experiment | 865 comparisons; zero Node/native or minified-Node metadata differences | 858 retained five-pair cases, six targeted validation cases and one synthetic sanitizer case. Only 864 have boolean oracle comparisons. This is a separate binary, not an extension silently applied to the guarded prototype. |
| Generic native WebSocket transport | 10/10 bounded cases passed | Owned loopback transport prerequisites only; no OCPP actions, adapter, product API integration or full transport matrix. |
| Tracked independent native validator | Qualified in its own report | 167 tests plus 1,844 separate schema checks; private build, typed context/diagnostic and source/startup boundary only. API adapter was outside that historical checkpoint; later integration is linked above. |
| Approved five-action runtime at this historical validator checkpoint | Not run in that checkpoint | Negotiation, admission/dispatch, CALLERROR policy, protocol state, lifecycle/capture/redaction/cleanup/recovery and capability advertisement remain separate DEV-045 work. |

The guard refused changed receipts, archives, schema bytes, vocabulary/reference forms, dependency lock and generator source, including every reference sibling. Two independent generation runs produced identical bundle, manifest and build ID. Fresh native startup refused missing, altered, stale, foreign and symlink artifacts, including replacement of both the bundle and its filesystem manifest. Original normative bytes and inspected prototype pins remained unchanged. These results establish the tested prototype boundary only.

The separate metadata experiment read and copied `function.errors` synchronously after each validation, including nested references and invalid-to-valid reset. It returned only bounded categories, known keywords and schema-owned paths; raw messages, data, schema, parameters and additional-property keys were absent. It inspected at most 32 errors, returned at most eight issues and bounded paths to 256 characters/16 segments. The actual generator remains fail-fast (`allErrors:false`); an 80-entry synthetic error list separately exercised sanitizer bounds. Async/concurrent interleaving is not qualified.

The separate [generic WebSocket evidence](planning/evidence/dev045-transport-feasibility.json) covers native server and client text exchanges with extension negotiation/decline, actual compressed frames in both directions, a selected decoded 65,536-byte boundary, a bounded 71,680-byte refusal and malformed compressed input. No OCPP action executed. Fragmentation, concurrency/backpressure, sustained pressure, invalid UTF-8, broader context/window combinations and product lifetime/recovery remain Not run. These ten transport cases are independent prerequisites, not ten additional schema or five-action acceptance cases. They do not close the complete transport behavior matrix.

The later tracked build has its own [qualification report](planning/evidence/dev044-native-validator.json), reviewed below. Its pass does not retroactively change the prototype reports or establish protocol execution. The qualified DEV-053 normal application checkpoint remains separate.

The proposed wire-code mapping is a local policy direction, not a normative keyword precedence rule or an implemented CALLERROR emitter. The experiment did not execute protocol actions. Its callable private-generated-code marker survived actual bundling/minification, but that result does not prove shared publication scanners exclude the artifact.

The prototype startup module is statically linked: pure helper/constants initialization occurs before the gate; validation-function entry is gated. Compiled expected manifest/build authority prevents changed files from becoming new authority, but replacing the trusted binary itself is outside this file guard. `lstat` followed by bounded read/hash does not qualify concurrent filesystem replacement races. Source verification occurs at CLI startup, not before each call; persistent service lifetime, live revocation and admission/dispatch rechecks remain integration requirements. Clean lock-pinned installation was used; arbitrary post-install dependency edits were not independently attested against registry tarballs.

| Private prototype artifact | SHA-256 |
| --- | --- |
| Guard/startup report | `01bd073724b58761c5743a2096021c62f7a134f36c23763bf6e54cb417f6ff48` |
| Guarded build manifest | `01ca3e9a3067e517f0e383a5b847999224c44d8e54ca0302463dc87c7e7eeaac` |
| Guarded native binary | `23f9e9767e729e9ace8f928777c60e72e09e84e5bbc4c86cee48122fc9c6a46e` |
| Error-metadata report | `b9df2e7fe908c6798821395cab0eafef23bcad3a6d4d7feb9a54a83decbd2ba0` |
| Separate error-metadata native binary | `d7476e677cf2ff9f8f32c40664d693014f5ae71ed0b33a9c0d7fcc58194256d9` |

The complete original reports, source pins, limitations and reproduction instructions remain private under `.local/dev044-integration/`. They contain no permission to distribute normative schemas or generated validators. Promotion changes paths/source hashes and requires regeneration and qualification; none of these historical prototype hashes identifies the tracked build below.

## Qualified tracked independent native build

The [DEV-044 report](planning/evidence/dev044-native-validator.json), recorded on 26 December 2026, qualifies the tracked guard, build-only tooling, declarations, `Ocpp201Validation` class and dedicated native qualification entrypoint. All original schema copies, generated implementations, compiled expectations and manifests remain under ignored `.local/ocpp201-runtime/`; no normative body or generated validator becomes a public asset. Node generates the implementation at build time; execution uses Perry 0.5.1665 on Darwin arm64 without a Node product service, runtime compiler or schema fetch.

| Check group | Recorded outcome |
| --- | --- |
| Counted tests | 167 passed: 79 unit, 28 source/startup, eight typed validation, 14 publication, 11 candidate inventory, 16 legacy charging and 11 documentation viewer tests. |
| Native schema corpus | 1,844 comparisons passed across all 128 originals. The 858 selected five-pair cases are a subset, not an additional total. These are finite validator cases, not protocol executions. |
| Other required commands | Strict TypeScript, private corpus generation, generated-client consistency, site/routes and documentation build passed. They are recorded commands, not additional counted tests. |
| Guard/startup | 151 artifact files bound; 23 native cold starts and 20 boundary refusals, all refused before validation entry. Historical prototype counts remain separate. |
| Preserved normal checkpoint | API/CLI/reference binaries, normal site manifest and protected configuration unchanged; live API still reported the internal OCPP 1.6J subset. |

The typed class distinguishes the full pinned schema inventory from the five approved action-name pairs. Explicit protocol, baseline and schema/action-direction context is required even where payload shapes overlap versions. Rejected schema input returns the first generated assertion's locally mapped code, static product text and bounded sanitized diagnostics; it does not emit an OCPP CALLERROR frame. Semantic constraints absent from schema bounds remain separate behavior policy.

The actual native recheck fixture first validated successfully, changed an owned copied schema, then observed `ARTIFACT_SOURCE_MISMATCH`. Validation stayed closed with `PRIVATE_ARTIFACT_UNAVAILABLE`, including after restoring the bytes, until an explicit successful recheck. The validation-call counter stayed at one throughout the denied calls and rose to two only after the restored recheck. This qualifies that class behavior; it does not implement service admission/dispatch lifetime or live policy revocation.

A separate actual native UTF-8 boundary case serialized an original astral-character payload to exactly **65,536 bytes**, independently confirmed in Python. It reached schema validation and was correctly schema-rejected for an additional property. Adding one ASCII character produced **65,537 bytes** and `PAYLOAD_FRAME_LIMIT` without another schema call. This proves the selected byte-admission boundary, not that an arbitrary 64 KiB payload is schema-valid or that transport parsing is integrated. Non-JSON values and selected structure/depth limits were also refused before validation.

The 14 publication tests cover selected original marker/escape, actual private artifact, bundled/minified and bounded archive/path scenarios. Metadata paths remain allowed. This finite scanner cannot recognize every arbitrary transformation/encoding and grants no normative redistribution permission. Trusted native binaries and an owned filesystem are assumed; concurrent replacement races and full dependency supply-chain attestation remain outside the qualification.

| Tracked qualified artifact | SHA-256 |
| --- | --- |
| Build manifest | `89aeba6f63eff0d4935dbad806f912f6a7986b6c167ed1653360557106659571` |
| Dedicated native validator | `68efcec5c0366b4ac07b95d31ad98e732e32ea6148eb1d9beec7c9f7c4062bc2` |
| Private generated bundle | `63cc59ecea85f4e4ee478a1da4fc3e7b192576e3bd3e5ecb520cef09c85c0138` |
| Separate build-only dependency lock | `ba94d343b501d9d6613d443b91db8b4a6cee3bfcdc915e8e6d6cfc475b1b07ea` |

The report binds build ID, all source inputs, generator/dependency options, corpus metadata and individual command/log hashes. Reproduce the independent checkpoint through the tracked [tooling instructions](../tools/ocpp201-validator/README.md); its central harness intentionally requires the recorded qualified DEV-053 artifacts and running normal API to verify preservation. The historical reproduction commands below reproduce historical feasibility only.

## Baseline-only guard requirements

These remain the required validator and future adapter boundaries. The tracked independent build supplies the finite source/startup/typed qualification above; API service integration and five-action execution were outside that independent validator checkpoint; later finite integration is linked above. The guard must run before generation and before any resulting native validation-function entry; static module initialization is distinguished from validation execution. Unexpected material is rejected, never repaired or silently normalized into a different schema.

| Guard | Required behavior |
| --- | --- |
| Owner selection chain | Match the baseline and five-action receipts, selected baseline ID and candidate-manifest hash. Do not infer approval from a downloadable archive or a package description. |
| Archives and nested artifacts | Verify all three exact archive lengths/hashes and the exact nested schema-container inventory using bounded, safe member handling. Reject changed bytes, omissions, duplicate/unsafe/symlink paths and expanded-size overflow. No moving baseline fetch or remote schema retrieval is part of validation. |
| Schema inventory | Require exactly the 128 recorded schema names, byte lengths and hashes; exact draft-06 declaration; exact unique `$id` inventory; and complete recorded request/response pairs. The executable action registry exposes only the approved five pairs after adapter qualification. |
| References | Permit only the recorded local references and their existing targets. Check every reference resolves within its exact original schema. Require each reference object to have the reference key alone; reject siblings before compilation rather than exercising the known unsupported general shape. |
| Vocabulary and shape | Match the pinned inventory and the reviewed schema-node locations/types. Do not treat arbitrary property/definition names as vocabulary keywords. Permit recorded annotations as annotations; reject newly introduced assertion vocabulary, shapes or reference forms before generation. |
| Generated artifacts | Bind original schema hashes, generator/options, exact dependency lock, generated bundle hash and native source/binary hashes in a private build manifest. Reject missing, stale, mixed-baseline or tampered artifacts. Package upgrades require fresh generation and native qualification. |
| Runtime boundary | Accept only bounded instances for compiled, version-qualified actions. Do not accept caller-supplied schemas, compile at runtime, follow external references, coerce types, fill defaults or remove additional fields. Retain the selected 64 KiB frame bound and existing reviewed structural/collection/depth limits. Any new parser bound must be specified and qualified before adapter use. |

The recorded original vocabulary contains `$schema`, `$id`, local references, definitions, properties, required, types, enum, additionalProperties/items, min/maxItems, maxLength, minimum/maximum, defaults and annotations. Its only format is **date-time**, with 38 occurrences. Const, contains, propertyNames, exclusive numeric bounds and combinators are absent from the originals; selected synthetic probes of them do not add those keywords to the baseline-only allowlist. Full occurrence counts and per-schema hash/ID inventory references are preserved in the evidence.

Use separate draft/version build instances, schema-ID registries and native action/function maps. Generated filenames alone are insufficient because response names overlap. Route by the explicitly negotiated protocol and admitted baseline/action, with no fallback to a similarly named schema. Some original BootNotification responses, heartbeat payloads and empty status responses validate in both versions. Those observations are **structural overlap**, not failed wrong-version rejection. Future wrong-version tests must change negotiated/admitted version context and prove dispatch/capture rejection even when the payload shape happens to overlap.

## Format and numeric policy

Keep format assertions enabled with `ajv-formats` **full**, not fast mode or ignored formats. The isolated tests reject invalid leap/calendar dates, hour 24, missing/invalid timezone data and malformed timestamps. This is selected boundary evidence, not the entire RFC 3339 test space. Remaining clock/conditional OCPP behavior follows the separate behavior contract. The difference between [full and fast modes](https://github.com/ajv-validator/ajv-formats) matters because fast mode simplifies range checking.

String lengths count Unicode code points, not bytes or grapheme clusters. Native cases include original-schema astral boundaries, surrogate pairs, isolated-surrogate parity, combining marks and joiners. Isolated-surrogate parity does not decide the production transport's Unicode acceptance policy. Reject malformed transport text under its separately reviewed parser policy. Number/integer/boolean/string distinctions and existing minimum/maximum boundaries remain strict; schema-valid sampled values do not establish meter accuracy or exact cost eligibility.

## Historical feasibility pins and reproduction

| Artifact | Observed SHA-256 |
| --- | --- |
| Candidate manifest | `d990a144dfc340b3cea0426b9a71d416afd2aa39d0e1abe585286fbf0afd9c94` |
| Baseline-selection receipt | `e43d44cd564500c2725073318a499183ccd3dfea04d9a31358a3fb923b4f4d6d` |
| Five-action receipt | `53bcf00416dddc47675c1351929503cec36731645471c66a3bd975eee0d85311` |
| Private full generated bundle | `c995d400ab0b6f0554baf3e52a2dd7c093763ea395d160472000167a0651b968` |
| Private full native validator probe | `77b8262def914a8c905424934689e89f8e5adf33644e4ac068b2ed3a94a9b4a1` |

The evidence records complete archive, dependency, generator, corpus, source and binary pins. Private copies and generated source remain under ignored `.local/dev044-validator/`; the original archive cache remains `.local/standards/ocpp201-candidate`. They are not public documentation assets. The private README and driver provide reproduction; with the pinned artifacts present, run from the project root:

```sh
npm ci --prefix .local/dev044-validator/deps --ignore-scripts --no-audit --no-fund --cache .local/dev044-validator/npm-cache
PYTHONDONTWRITEBYTECODE=1 python3 .local/dev044-validator/prepare.py
node .local/dev044-validator/generate-ajv.mjs
PYTHONDONTWRITEBYTECODE=1 python3 scripts/build_native.py --source .local/dev044-validator/probe.ts --output .local/dev044-validator/native-probe
PYTHONDONTWRITEBYTECODE=1 python3 scripts/build_native.py --source .local/dev044-validator/ajv-all-probe.ts --output .local/dev044-validator/ajv-all-native-probe
PYTHONDONTWRITEBYTECODE=1 python3 .local/dev044-validator/qualify.py
```

The driver executes four independent comparisons in parallel and checks observed input pins before/after execution. A zero process exit means the report completed; inspect the explicit Partial/Blocked statuses and discrepancies. Original schema bytes are never published or edited. This checkpoint contains original metadata/case outcomes only and grants no redistribution permission for schemas, PDFs, generated validators or certification scripts.

## Remaining adapter integration and acceptance

The independent tracked validator boundary above is qualified. DEV-045 must still complete the following before changing executable capability surfaces:

1. Complete the remaining Part 2/Part 4/errata-to-behavior trace and the separately approved internal adapter. Preserve the qualified 1.6 path, source provenance and historical receipts.
2. Integrate explicit negotiated/admitted protocol, baseline and action context, with no payload-shape fallback. Qualify actual network/subprotocol rejection even when schemas structurally overlap; typed context tests alone do not supply that result.
3. Define validator-instance lifetime and artifact rechecks at service admission/dispatch boundaries. Carry sealed baseline/action/schema/build/policy provenance into persisted runs and captures. Qualify clean restart, revocation, retention and source-unavailable behavior within the service.
4. Implement and qualify the reviewed parser, first-error CALLERROR mapping and protocol state/lifecycle policy. Exercise same-direction CALL scheduling and original positive/rejected/timeout/reconnect/interruption/cleanup/recovery evidence. Keep unsupported profiles explicit.
5. Run the integrated native/API/client/source/retention/restart and accessibility checks on a frozen isolated adapter build. Recheck publication boundaries for any new packaging/export path. Only then may catalogs and product screens identify the exact executable subset.

**API adapter integration and five-action execution were Not run in this historical independent validator checkpoint.** Later local integration has its own evidence linked above. Full draft-06, full OCPP 2.0.1, certification, physical/external/hosted activation and full release/accessibility acceptance remain **not established**. The passing independent validator build and generic WebSocket probes cannot substitute for these results.

Primary references actually consulted: [jsonschema documentation](https://github.com/tdegrunt/jsonschema), [draft-06 core](https://json-schema.org/draft-06/json-schema-core), [draft-06 validation](https://json-schema.org/draft-06/json-schema-validation), [Ajv schema versions](https://ajv.js.org/json-schema.html), [Ajv standalone generation](https://ajv.js.org/standalone.html), [format integration](https://ajv.js.org/guide/formats.html) and [ajv-formats](https://github.com/ajv-validator/ajv-formats). Local dependency source and the exact private original artifacts were inspected; no alternate normative baseline was fetched.

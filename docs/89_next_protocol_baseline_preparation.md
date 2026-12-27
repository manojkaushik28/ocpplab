# Next protocol baselines: dependency and provenance preparation

**Description:** Read-only preparation for the next unapproved OCPI/OCPP artifact choices, with primary-source publication metadata, access observations and the decisions still required before implementation.

**Status: Preparation only. Checked 26 December 2026 UTC. No new baseline selected, normative archive acquired, validator generated, protocol executed or support claim enabled.** Full artifact pinning, usage review and qualification remain Not run. This proposal changes no task, decision receipt, runtime, catalog or normal configuration.

## Follow the actual dependency order

The canonical [task register](planning/tasks.json), [task specifications](planning/task_specs.json) and individual contracts distinguish these gates:

| Task | Next relevant requirement | Gate and disposition |
| --- | --- | --- |
| [DEV-046](tasks/DEV-046.md) | Additional 2.0.1 device actions after DEV-045/043 | D03 action/profile choice on the already selected 2.0.1 baseline. It does not require OCPP 2.1 or a new D02 version choice. Reset, availability, configuration and diagnostics are not selected by the first-five-action receipt. |
| [DEV-061](tasks/DEV-061.md) | Resolve and pin OCPI 2.2.1 for first bilateral roaming work | The next unapproved baseline dependency under D02. Resolve the d2/d3-pre1 document ambiguity, then bind role/module/method sources before adapters. |
| [DEV-083](tasks/DEV-083.md) | Later OCPP/OCPI editions and optional profiles | Depends on DEV-045 and DEV-061. STD-03 OCPP 2.1 and STD-04/06 later OCPI choices remain separate D02/D03 work. |
| [DEV-084](tasks/DEV-084.md) / [DEV-085](tasks/DEV-085.md) | OCPP 2.1 / independent OCPI 2.1.1 and 2.3.0 behavior | Follow the above selection and their own implementation dependencies; no inherited validator, lifecycle or test result. |

The owner already selected local OCPP 1.6 and the exact OCPP 2.0.1 candidate. The [2.0.1 selection receipt](standards/ocpp201-local-selection.json) is authoritative for that pin. The [standards README](standards/README.md) has been corrected to distinguish that existing approval from historical candidate preparation and later scoped qualification. Neither the old preparation status nor these new candidates reopen the approved pin.

## OCPI 2.2.1: concrete first candidate and unresolved labels

The [EVRoaming download page](https://evroaming.org/ocpi-downloads/) links the document as **OCPI 2.2.1-d2**. It is directly readable without submitting a form. The [linked PDF](https://evroaming.org/wp-content/uploads/2024/11/OCPI-2.2.1-d2.pdf) has conflicting publication labels: the cover title is d2, but its document-version text and running label identify **2.2.1-d3-pre1**. Its version-history row dates d2 to **2023-09-07**. The history dates the underlying 2.2.1 final specification to **2021-10-06**. These are document metadata, not an inferred release date from the URL's upload directory.

Relevant PDF locations are physical page 1 (cover), physical page 10 / printed page 1 (notice), and physical page 11 / printed page 2 (history). Publisher web PDF text was checked; independent local page-image verification and full-byte integrity acquisition were not completed in this metadata-only preparation. The label conflict remains unresolved, as already recorded for STD-05.

The notice identifies **CC BY-ND 4.0**. The official repository's [2.2.1 copyright notice](https://raw.githubusercontent.com/ocpi/ocpi/release-2.2.1-bugfixes/copyright.asciidoc) identifies the same license. This records the published notice; it does not approve public redistribution of derived validators, normative text, artwork or third-party OpenAPI assets. Any later acquisition should retain originals unchanged under ignored storage and record applicable per-file notices separately.

A different source is the official `release-2.2.1-bugfixes` branch. Read-only [GitHub commit metadata](https://api.github.com/repos/ocpi/ocpi/commits/release-2.2.1-bugfixes) resolved its observed head to **`ca8c04c5c8cc10ad1be2a82f61b19377d98e2a67`**, dated **2026-05-28T16:38:28Z**. That later commit is a review candidate, not the d2 release and not a permanent meaning for a moving branch name. Its changes require explicit comparison before inclusion in a baseline.

The [older official 2.2.1 GitHub release metadata](https://api.github.com/repos/ocpi/ocpi/releases/tags/2.2.1) reports a publication timestamp of **2021-07-07T14:19:34Z** and an `OCPI-2.2.1.pdf` asset. This differs from the later PDF's final-history date; do not silently equate that older asset with d2 or guess that these dates describe identical bytes. No asset was acquired or hashed here.

## Later candidates: identify them without advancing their gate

| Candidate | Verified current publication metadata | What is still missing locally |
| --- | --- | --- |
| OCPP 2.1 Edition 2 | The [OCA download index](https://openchargealliance.org/my-oca/ocpp/) lists the complete Edition 2 package, **Errata 2026-11**, and **Part 2 appendices v2.1**. OCA's [edition announcement](https://openchargealliance.org/new-editions-of-the-ocpp-2-1-and-2-0-1-now-available/) is dated **2025-12-04**; the [initial 2.1 announcement](https://openchargealliance.org/ocpp-2-1-is-now-available/) is dated **2025-01-23**. | Exact bundle/errata/appendix bytes, contained document dates, schema dialect/IDs and hashes, per-file notices and selected roles/actions. The month label is not an exact errata publication day. No download token was treated as an integrity checksum. |
| OCPI 2.3.0 Edition 2 | The [official release](https://github.com/ocpi/ocpi/releases/tag/2.3.0-ed2) and [release metadata](https://api.github.com/repos/ocpi/ocpi/releases/tags/2.3.0-ed2) identify tag **`2.3.0-ed2`**, published **2026-11-23T16:07:27Z**, with `OCPI-2.3.0-ed2.pdf` (6,006,322 bytes). The release describes Payments and Invoice Reconciliation in its package. | Full document/commit pairing, exact package/module applicability, complete notices and local integrity verification. GitHub advertises SHA-256 **`930b8c53a9f22298195996e2d3235577eef409523e33264606635fb14c9acdb8`** for that asset; this is publisher metadata, **not our independently verified download hash**. |

The OCPI website's [download page](https://ocpi-protocol.com/downloads/) still includes older 2.2.1/current-release wording and the original 2.3.0 availability date, **2025-02-21**. The official repository now has a newer edition-2 release. Its [README](https://github.com/ocpi/ocpi) also distinguishes core, Payments and Bookings release branches; some descriptive matrix rows lag the release listing. Preserve these differences in the inventory rather than choosing a baseline by whichever page says latest. Booking, payment, hub, energy and other optional-module choices are not selected here.

## Access and license observations

OCA's [download entry page](https://openchargealliance.org/download-ocpp/) offers account and no-account paths. The current index is publicly readable, but this browser fetch did not resolve its three 2.1 download endpoints to inspectable payloads. No account, personal information, form or acceptance was submitted, and no archive was fetched. Website [account terms](https://openchargealliance.org/terms-of-service/) do not establish per-file distribution rights. The exact 2.1 bundle notices still need inspection; do not import the rights disposition of our 1.6 or 2.0.1 originals.

The EVRoaming PDF and official public GitHub metadata require no sign-in for the reads performed. License inspection of the 2.2.1 notice is an access/provenance fact, not approval of every module/package or derived asset. The [current 2.3.0 copyright source](https://github.com/ocpi/ocpi/blob/2.3.0/release/core/copyright.asciidoc) is an additional notice location to inspect with the exact later candidate. No third-party implementation, commercial test tool or generated Swagger file was adopted as the normative baseline.

## Next owner decision and review recommendation

The earlier owner choice is **D03 for DEV-046's additional 2.0.1 device-action subset**. That is a concrete action/profile decision on the existing selected baseline; the first-five-action approval does not cover it. The coordinating implementation review will ask one bounded action-subset question using the existing DEV-046 contract when ready. This document does not select reset, availability, configuration, diagnostic or firmware behavior.

For the next D02 baseline, the recommendation is to start DEV-061's **publisher-linked OCPI 2.2.1-d2 candidate**, preserve both conflicting labels and compare later official bugfixes separately. Do not track branch HEAD, silently rename the document, or jump to OCPP 2.1 before its prerequisites. This is a review recommendation, not an approval request or owner selection.

**No OCPI baseline is ready for owner approval yet.** First reconcile the document ambiguity and acquire/inventory legitimate exact originals, notices and independently computed hashes. Only then present the concrete candidate manifest and remaining usage questions for exact D02 selection. No publisher message, account registration or terms acceptance was performed here. Later OCPP 2.1/OCPI editions and optional-module choices remain pending.

## Preparation still required before any implementation

1. Acquire only the legitimate publisher source set once its access path and intended local use are clear. Store originals unchanged privately, with retrieval time, source/redirect URL, exact title/edition/date, byte count and independently computed SHA-256 for every file. Include errata/appendices and exact repository commit where relevant.
2. Reconcile d2 versus d3-pre1 and distinguish an official release asset from later bugfix sources. Record exclusions, contradictory labels and unresolved questions explicitly; no silent repair or branch-tip substitution.
3. Inventory document notices, images, examples, schema/OpenAPI provenance and any derivative-generation constraints. Review publication boundaries before making generated assets public. No blanket rights approval is inferred from a free download.
4. Propose exact bilateral CPO/eMSP role, module, method and direction rows for the first local counterpart. Discovery/Credentials and selected data/command modules need original positive, negative, authorization, expiry, paging and final-effect cases. Hubs and optional extensions stay separate D03 choices.
5. Design the version-specific validator mapping and Perry compatibility probes before handler work. Preserve original synthetic fixtures and independent source/behavior evidence; no 2.0.1 WebSocket validator or 1.6 session/cost DTO substitutes for OCPI HTTP semantics.
6. Obtain exact D02/D03 dispositions, then implement and qualify the applicable task. Protocol tests, native compatibility, HTTP/UI/client parity, physical/external operation and full task acceptance remain **Not run** for these new candidates.

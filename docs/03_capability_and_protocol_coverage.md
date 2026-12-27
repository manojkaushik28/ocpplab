# Protocol and capability coverage

**Description:** This document identifies the OCPP and OCPI versions, roles, actions and modules proposed for testing. It distinguishes planned, partial, verified and excluded coverage and states the evidence required before a support claim may be published.

Status: Draft. Owner: Protocol lead. **Verified support: none.** This table is the canonical claim source. Public views must be generated from accepted rows; missing evidence is never verified. Revision 1, 2026-12-22.

## Row contract and status

A coverage row records protocol version, standard pin, platform role, direction, action/module, profile, support status, proposed release and acceptance evidence. Planned = proposed with no passing evidence; Partial = a precisely bounded tested subset after review; Verified = passing edition-specific tests plus reviewer approval; Excluded = intentional scope decision; Inapplicable = no such feature for the selected edition/topology. No implementation means no Partial rows today. Runtime evidence is pending for every planned row. [Baseline register](92_standards_and_glossary.md) owns edition/errata/schema identities; a version label alone is insufficient.

## OCPP action coverage

S = station; C = reference/test CSMS. “S→C; C→S reply” refers to the initiating request and paired response. Simulator and reference roles are exercised together; external CSMS use is not enabled in R0. All R0/R1/R2 entries remain Planned until accepted. “Core subset” below is a selected product action subset, not the complete OCA Core certification profile. Split every asynchronous initiating action and report into separate direction-specific rows before claiming either.

| Version / pin | Platform roles | Direction | Action / profile | Status | Release | Required evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1.6J / STD-01 | S simulator + C reference | S→C; C→S reply | BootNotification; core subset | Planned | R0 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 1.6J / STD-01 | S simulator + C reference | S→C; C→S reply | Heartbeat; core subset | Planned | R0 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 1.6J / STD-01 | S simulator + C reference | S→C; C→S reply | StatusNotification; core subset | Planned | R0 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 1.6J / STD-01 | S simulator + C reference | S→C; C→S reply | Authorize; core subset | Planned | R0 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 1.6J / STD-01 | S simulator + C reference | S→C; C→S reply | StartTransaction; core subset | Planned | R0 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 1.6J / STD-01 | S simulator + C reference | S→C; C→S reply | MeterValues; core subset | Planned | R0 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 1.6J / STD-01 | S simulator + C reference | S→C; C→S reply | StopTransaction; core subset | Planned | R0 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 2.0.1 / STD-02 | S simulator + C reference | S→C; C→S reply | BootNotification; core subset | Planned | R1 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 2.0.1 / STD-02 | S simulator + C reference | S→C; C→S reply | Heartbeat; core subset | Planned | R1 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 2.0.1 / STD-02 | S simulator + C reference | S→C; C→S reply | StatusNotification; core subset | Planned | R1 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 2.0.1 / STD-02 | S simulator + C reference | S→C; C→S reply | Authorize; core subset | Planned | R1 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 2.0.1 / STD-02 | S simulator + C reference | S→C; C→S reply | TransactionEvent (Started/Updated/Ended); core subset | Planned | R1 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 2.0.1 / STD-02 | S simulator + C reference | C→S; S→C reply | GetBaseReport; selected device-report subset | Planned | R1 | SCN-19; immediate response distinct from completed report |
| 2.0.1 / STD-02 | S simulator + C reference | S→C; C→S reply | NotifyReport; selected device-report subset | Planned | R1 | SCN-19; requestId, report sequence and completion evidence |
| 2.1 / STD-03 | S simulator + C reference | S→C; C→S reply | BootNotification; core subset | Planned | R2 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 2.1 / STD-03 | S simulator + C reference | S→C; C→S reply | Heartbeat; core subset | Planned | R2 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 2.1 / STD-03 | S simulator + C reference | S→C; C→S reply | StatusNotification; core subset | Planned | R2 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 2.1 / STD-03 | S simulator + C reference | S→C; C→S reply | Authorize; core subset | Planned | R2 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |
| 2.1 / STD-03 | S simulator + C reference | S→C; C→S reply | TransactionEvent (edition-specific lifecycle); core subset | Planned | R2 | SCN-01 or SCN-19; exact frame/schema and charge lifecycle required |

| Version | Role/direction | Optional action family/profile to assess | Status | Release/evidence gate |
| --- | --- | --- | --- | --- |
| 1.6J | C→S | RemoteStartTransaction/RemoteStopTransaction, Reset, ChangeAvailability | Planned | R1; SCN-19 per action incl. rejection and missing ack |
| 2.0.1 | C→S | RequestStartTransaction/RequestStopTransaction, Reset, ChangeAvailability | Planned | R1; SCN-19 using 2.x rules |
| 2.1 | C→S | Remote control, reset, availability per pinned edition | Planned | R2; SCN-19; do not copy 2.0.1 results |
| Each of 1.6J, 2.0.1, 2.1 | S/C, both directions as specified per action | Reservations; local auth/list; configuration/device management; diagnostics/logs; firmware; smart charging | Planned assessment; excluded from initial core claim | R1/R2 only after a separate row per version/action/direction/profile, SCN-19 |
| 2.1 | S/C, profile-specific | Bidirectional energy/DER and supported ISO 15118-related synthetic behavior | Planned assessment | R2; SCN-14 and standards-linked profile fixtures |
| 1.6J | S/C | 2.x TransactionEvent and device-model semantics | Inapplicable | Use 1.6 transaction/configuration actions |
| 1.6 SOAP / older OCPP | S/C | All | Excluded | Outside selected JSON versions |

The grouped optional rows are assessment backlog, not executable coverage rows. Approval requires expansion into separate rows with fixture, clause, profile limits and negative evidence. Smart charging does not imply physical power control or ISO 15118 conformance. [Official OCA protocol overview](https://openchargealliance.org/protocols/open-charge-point-protocol/) establishes the version families; exact behavior must be reviewed against STD-01/02/03 artifacts.

## OCPI module and interface coverage

CPO and eMSP sandbox peers can each expose sender/receiver interfaces allowed by the selected module. The directions below are product proposals requiring edition-specific method verification. Discovery and credentials are bilateral. CPO normally owns Locations/Tariffs/Sessions/CDRs, eMSP owns Tokens and initiates Commands; pull requests travel toward the owning interface and supported pushes travel to its counterpart. Payload ownership and HTTP request direction are distinct. Every released version needs SCN-07 onboarding-to-CDR and SCN-08 callback tests.

| Version / pin | Role / interface direction | Module or action | Profile | Status | Release / evidence |
| --- | --- | --- | --- | --- | --- |
| 2.1.1 / STD-04 | Both peers → discovery owner | Versions / endpoints | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.1.1 / STD-04 | Both peers ↔ peer | Credentials bootstrap / rotate / revoke | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.1.1 / STD-04 | CPO sender ↔ eMSP receiver | Locations / EVSEs / Connectors | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.1.1 / STD-04 | eMSP sender ↔ CPO receiver | Tokens | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.1.1 / STD-04 | CPO sender ↔ eMSP receiver | Tariffs | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.1.1 / STD-04 | CPO sender ↔ eMSP receiver | Sessions | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.1.1 / STD-04 | CPO sender ↔ eMSP receiver | CDRs | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.1.1 / STD-04 | eMSP → CPO; callback CPO → eMSP | Commands | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.2.1 / STD-05 | Both peers → discovery owner | Versions / endpoints | Bilateral sandbox subset | Planned | R1; SCN-07/08/13, version-specific fixtures pending |
| 2.2.1 / STD-05 | Both peers ↔ peer | Credentials bootstrap / rotate / revoke | Bilateral sandbox subset | Planned | R1; SCN-07/08/13, version-specific fixtures pending |
| 2.2.1 / STD-05 | CPO sender ↔ eMSP receiver | Locations / EVSEs / Connectors | Bilateral sandbox subset | Planned | R1; SCN-07/08/13, version-specific fixtures pending |
| 2.2.1 / STD-05 | eMSP sender ↔ CPO receiver | Tokens | Bilateral sandbox subset | Planned | R1; SCN-07/08/13, version-specific fixtures pending |
| 2.2.1 / STD-05 | CPO sender ↔ eMSP receiver | Tariffs | Bilateral sandbox subset | Planned | R1; SCN-07/08/13, version-specific fixtures pending |
| 2.2.1 / STD-05 | CPO sender ↔ eMSP receiver | Sessions | Bilateral sandbox subset | Planned | R1; SCN-07/08/13, version-specific fixtures pending |
| 2.2.1 / STD-05 | CPO sender ↔ eMSP receiver | CDRs | Bilateral sandbox subset | Planned | R1; SCN-07/08/13, version-specific fixtures pending |
| 2.2.1 / STD-05 | eMSP → CPO; callback CPO → eMSP | Commands | Bilateral sandbox subset | Planned | R1; SCN-07/08/13, version-specific fixtures pending |
| 2.3.0 / STD-06 | Both peers → discovery owner | Versions / endpoints | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.3.0 / STD-06 | Both peers ↔ peer | Credentials bootstrap / rotate / revoke | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.3.0 / STD-06 | CPO sender ↔ eMSP receiver | Locations / EVSEs / Connectors | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.3.0 / STD-06 | eMSP sender ↔ CPO receiver | Tokens | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.3.0 / STD-06 | CPO sender ↔ eMSP receiver | Tariffs | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.3.0 / STD-06 | CPO sender ↔ eMSP receiver | Sessions | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.3.0 / STD-06 | CPO sender ↔ eMSP receiver | CDRs | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |
| 2.3.0 / STD-06 | eMSP → CPO; callback CPO → eMSP | Commands | Bilateral sandbox subset | Planned | R2; SCN-07/08/13, version-specific fixtures pending |

| Version | Optional module/topology | Status | Proposed disposition / evidence |
| --- | --- | --- | --- |
| 2.1.1 | ChargingProfiles / HubClientInfo as 2.2+ modules | Inapplicable | No backport implied; any extension needs distinct agreement |
| 2.2.1 | ChargingProfiles; HubClientInfo and hub topology | Planned assessment | R2 profile gate, SCN-20; bilateral release does not imply hub support |
| 2.3.0 | ChargingProfiles; HubClientInfo and hub topology | Planned assessment | R2 separate edition-specific review, SCN-20 |
| 2.3.0 | Bookings separately packaged module | Excluded from initial releases | Optional module, not baseline core coverage; DEC-08 |
| 2.3.0 | Payments separately packaged module | Excluded | Outside initial product scope |
| 2.3.0 edition 2 | Invoice Reconciliation | Planned assessment only | Do not claim while edition approval/pin is unresolved |
| All | Proprietary booking/extensions | Proposed optional R2 extension; not enabled | FR-EXT-001 and SCN-40; separate schema/namespace and approval, never inherited as standard OCPI coverage |

Module inventory and edition packaging must follow the [official OCPI repository](https://github.com/ocpi/ocpi/); a moving branch is not an implementation pin. [Official download descriptions](https://ocpi-protocol.com/downloads/) distinguish optional modules. See DEC-03 for revision uncertainty. No claim of formal certification, production roaming interoperability or partner endorsement follows from these proposed rows.

## Version and role qualifications

OCPI 2.1.1 uses its own legacy discovery/credential representation; do not require the 2.2+ endpoint `role` field in its wire payload. Sender/receiver labels in this planning matrix describe semantic ownership, not a promise of that field in every version. The version-specific adapter must prove the distinction in SCN-07. See the [official version endpoint specification](https://github.com/ocpi/ocpi/blob/2.3.0/release/core/version_information_endpoint.asciidoc).

Coverage approval records a row key (version + role + direction + action/module + profile), normative clause, schema/validator revision, supported subset, positive/negative fixture and actual AC artifact/reviewer. Grouped optional profiles remain assessment backlog and cannot become a broad “supported” label. Later editions require their own action/role review rather than inheriting R1 results.

## Reference discovery versus qualified coverage

[Reference page inventory](12_reference_page_inventory.md) indexes individual action/type/schema and API reference pages discovered during the crawl. [Feature audit](95_reference_feature_audit.md) records source contradictions and exclusions. None of these URLs is a normative artifact pin, accepted test pack, new supported action or certification claim. Add action rows only after the selected official edition, role, direction, schema and fixture review. Model catalog metadata, agent tool discovery, energy-control requests and booking transitions do not bypass this requirement. EEBUS, Modbus, OICP, driver payments and production charging remain outside this review's target implementation.

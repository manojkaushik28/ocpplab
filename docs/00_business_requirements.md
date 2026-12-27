# Business requirements document

**Description:** This document describes the business needs the EV charging test platform must address, the people who benefit and the outcomes that demonstrate value. Each requirement has a clear title, description, business value, owner, release boundary and acceptance criteria.

Status: Draft. Business owner: Product owner (named approver pending).

## Product and scope

A self-service validation workspace for CSMS engineering, charger firmware and roaming integrations. Teams use repeatable tests to approve releases, onboard sandbox partners, reproduce incidents and inspect lab chargers. The reference CSMS is a test counterpart with declared coverage. Production charging operations, driver apps, card payment processing, settlement and formal certification are excluded. Reports describe tested behavior and do not confer certification.

## Actor responsibilities and decisions

| Actor | Responsibility | Decision and outcome |
| --- | --- | --- |
| CSMS engineering | Register approved staging builds, maintain fixtures | Accept a regression result or investigate linked evidence |
| OEM/firmware engineering | Maintain virtual models and assigned lab devices | Approve tested firmware behavior or reproduce a defect |
| QA/release management | Own suites, thresholds and release gates | Approve a build from complete evidence or block release |
| CPO/eMSP integration | Own sandbox party identities and peer contracts | Approve onboarding or identify a failed exchange |
| Workspace administration | Manage membership, environments, quotas, retention | Grant bounded access and control cost |
| Platform operations | Own availability, capacity and recovery | Restore service and identify infrastructure failures |

## Proposed product indicators

No baseline exists. Collect opt-in, pseudonymous workspace events during the first four pilot weeks; exclude synthetic public-demo sessions and report cohort size, p50/p90 and missing events. Product owner approves targets after the pilot; these are hypotheses, not commitments.

| Indicator | Definition and baseline collection | Proposed target |
| --- | --- | --- |
| First completed run | Membership accepted → first Passed seeded run; separately report time to any terminal outcome and infrastructure-error rate | p50 ≤10 min, p90 ≤20 min |
| Reproduce failure | Failure evidence opened → matching repeatable failure reproduced | p50 ≤15 min for supported fixtures |
| Automated release checks | Checks executable by CI / agreed release-check inventory | ≥70% for R1 pilot suite |
| Partner approval time | Complete sandbox configuration submitted → reviewer decision; separately record waiting on peer | p50 ≤1 business day for R1 pilot |

## Business outcome register

Each requirement states what the business needs, who benefits and what outcome would demonstrate success. Functional rules belong in the [domain specifications](04_functional_requirements.md). Must/Should/Could describe priority within a proposed release; they do not record approval. The descriptions below stand on their own and do not require the reader to know the API or protocol implementation.

### BR-01 — Self-service test onboarding

- Description: Engineering teams need a guided way to start testing without first setting up their own charging backend. The platform must provide a ready-to-use test workspace, a virtual station and an internal test backend so a new user can complete and inspect a first charging test.
- Business value: Reduce setup effort and help new users confirm that the testing workspace is usable.
- Business owner/actor: CSMS engineer.
- Expected business outcome: A new user completes a first charging test and understands where to inspect its result.
- Priority: Must.
- Proposed release: R0.
- Scope and constraints: Seeded internal counterpart only.
- Business acceptance criteria: A new member can complete a test using the supplied station and backend, see whether it passed and open the supporting evidence without configuring an external endpoint.

### BR-02 — Repeatable charging station validation

- Description: Charger manufacturers and firmware teams need to check whether a station behaves as expected during connection, authorization and charging. The platform must support repeatable test conditions and a clearly described reference backend so teams can compare results between test attempts and firmware releases.
- Business value: Find charging behavior defects before a release reaches a customer or a field charger.
- Business owner/actor: OEM/firmware engineer.
- Expected business outcome: Teams can repeat the same checks, identify changes in behavior and retain evidence for firmware review.
- Priority: Must.
- Proposed release: R0 simulated behavior; R1 physical firmware validation.
- Scope and constraints: R0 models do not execute or validate a real firmware binary. Physical firmware claims require an assigned R1 lab device; reference CSMS coverage remains bounded.
- Business acceptance criteria: A team can repeat the same charging checks and compare the resulting session evidence. Physical firmware validation is accepted only for an assigned lab device in the released lab scope.

### BR-03 — Release readiness assessment

- Description: QA and release managers need a consistent basis for deciding whether a CSMS or charger release is ready. The platform must organize agreed checks into versioned test suites and present a clear overall result, individual failures and the evidence behind each decision.
- Business value: Replace manual, inconsistent release checks with a repeatable review process.
- Business owner/actor: QA/release manager.
- Expected business outcome: A release reviewer can approve or block a build using complete, understandable test evidence.
- Priority: Must.
- Proposed release: R0; CI in R1.
- Scope and constraints: An expected protocol rejection can pass a negative test.
- Business acceptance criteria: A reviewer can see an overall release-check result, identify each unmet expectation and inspect the evidence used to approve or block the build.

### BR-04 — Workspace and project access control

- Description: Organizations need to let multiple teams use the platform without exposing one team’s test data or allowing unauthorized changes. The platform must separate workspaces, projects and environments and give each user or service only the access needed for its assigned work.
- Business value: Support collaboration while protecting team ownership and sensitive test information.
- Business owner/actor: Workspace administrator.
- Expected business outcome: Members can work within their approved scope while private records and actions remain inaccessible outside it.
- Priority: Must.
- Proposed release: R0.
- Scope and constraints: All records, direct links and exports enforce authorization.
- Business acceptance criteria: A member can access only the workspaces, projects and environments granted to that identity. Attempts to view or change another team’s records are refused without exposing private data.

### BR-05 — Authorized test execution

- Description: Organizations need confidence that the platform sends test traffic only to systems they are allowed to use. Every test destination must be registered, associated with an approved environment and authorized before a user or automated process can run against it.
- Business value: Prevent accidental testing of production, unrelated or unapproved systems.
- Business owner/actor: Security owner.
- Expected business outcome: Every executed test can be traced to an approved destination and the person or service permitted to use it.
- Priority: Must.
- Proposed release: R0 internal; external R1.
- Scope and constraints: No discovery or exploitation features; default-deny external egress.
- Business acceptance criteria: A test cannot start or continue sending new actions when its destination or executing identity lacks current approval. The reason for refusal is visible to the permitted operator.

### BR-06 — Physical lab charger validation

- Description: Charger manufacturers and lab operators need to test real devices alongside virtual stations. The platform must let them register assigned lab chargers, connect them to an approved test backend and inspect device responses and charging-session evidence.
- Business value: Identify hardware and firmware integration problems under controlled lab conditions.
- Business owner/actor: OEM/lab operator.
- Expected business outcome: An operator can validate an assigned physical charger and clearly distinguish its evidence from simulated results.
- Priority: Must.
- Proposed release: R1.
- Scope and constraints: Assigned devices, staging environments and operator permission required.
- Business acceptance criteria: An assigned lab charger can connect to its approved test backend, complete the selected checks and produce clearly labeled physical-device evidence through one command path.

### BR-07 — Roaming partner onboarding

- Description: CPO and eMSP integration teams need to verify that a new roaming partner can exchange the information required for a charging service. The platform must guide a sandbox integration from version discovery and credential exchange through charging-session and charge-detail-record exchange.
- Business value: Reduce onboarding delays and identify the exact integration step that needs correction.
- Business owner/actor: CPO/eMSP integrator.
- Expected business outcome: A partner reviewer can decide whether the agreed roaming integration is ready using an end-to-end test report.
- Priority: Must.
- Proposed release: R1.
- Scope and constraints: Sandbox identities; no settlement or card payments.
- Business acceptance criteria: A sandbox partner can complete the agreed discovery, registration, data exchange and final charging-record checks, and a reviewer can identify any step that did not complete.

### BR-08 — Unified test evidence and failure investigation

- Description: Engineers need to understand why a test failed without collecting unrelated logs from several systems. The platform must bring the test result, charging state and related protocol exchanges into one ordered view and connect each failed check to the evidence that explains it.
- Business value: Reduce the time needed to investigate a regression or reproduce a reported problem.
- Business owner/actor: CSMS/QA engineer.
- Expected business outcome: An engineer can find a failed check, compare expected and actual behavior and inspect the relevant exchange.
- Priority: Must.
- Proposed release: R0.
- Scope and constraints: Sensitive values redacted and evidence scoped.
- Business acceptance criteria: An engineer can open a failed check, compare expected and actual values and inspect the linked request, response and charging state without searching unrelated logs.

### BR-09 — Automated testing and CI integration

- Description: Engineering teams need to run the same validation checks from the console and from their automated release processes. The platform must expose consistent, permission-controlled test operations and machine-readable results so routine checks can run without manual intervention.
- Business value: Increase repeatable release coverage and reduce manual work in build pipelines.
- Business owner/actor: QA/CI owner.
- Expected business outcome: Automation can start a test, retrieve a reliable result and block a release when required checks do not pass.
- Priority: Must.
- Proposed release: R0 API; R1 CI.
- Scope and constraints: Service identities inherit scoped permissions and quotas.
- Business acceptance criteria: A repeated submission does not accidentally create a second logical run. The build process can obtain a complete machine-readable result and block release when required checks are not satisfied.

### BR-10 — Test environment health monitoring

- Description: Users need to know whether the systems involved in a test are available and whether the displayed status is current. The platform must show the health of station, backend and roaming paths separately, including cases where no observation exists or previous information has become stale.
- Business value: Avoid confusing a broken test environment with a defect in the system under test.
- Business owner/actor: Platform operator.
- Expected business outcome: Users can identify an unavailable path and see the observations and age behind its displayed status.
- Priority: Must.
- Proposed release: R0 internal; R1 external.
- Scope and constraints: No healthy claim without fresh evidence.
- Business acceptance criteria: A never-observed path shows Unknown; an old observation shows Stale with its last-seen time. A fresh failure identifies the affected path and does not claim that unrelated paths are unhealthy.

### BR-11 — Usage limits and cost visibility

- Description: Workspace administrators need to understand and control how much capacity and storage their teams consume. The platform must show usage, warn as agreed limits approach and prevent work that would exceed the approved budget.
- Business value: Keep testing predictable and prevent unexpected resource consumption.
- Business owner/actor: Workspace administrator.
- Expected business outcome: Administrators can explain current usage, enforce limits and identify why a request was refused.
- Priority: Must.
- Proposed release: R0 limits; R2 commercial.
- Scope and constraints: Prices, plan names and SLAs pending.
- Business acceptance criteria: An administrator can see consumption and remaining capacity. Work above an approved limit is refused before execution, and reserved capacity is released after its bounded cleanup.

### BR-12 — Public product discovery and guided onboarding

- Description: Prospective users need a clear explanation of what the product does, which capabilities are available and how to begin. The public website must provide accurate capability information, a synthetic charging demonstration and a direct path into the appropriate onboarding step.
- Business value: Help engineering teams evaluate the product and begin testing with realistic expectations.
- Business owner/actor: Prospective engineering user.
- Expected business outcome: A visitor can understand the product scope, try the sample workflow and continue into a first workspace test.
- Priority: Must.
- Proposed release: R0.
- Scope and constraints: Only tested coverage may be presented as verified.
- Business acceptance criteria: A visitor can understand the available and planned capabilities, try a labeled sample charging workflow and continue to the relevant onboarding step after sign-in.

### BR-13 — Field incident reproduction

- Description: Support and QA teams need a way to reproduce a reported charging problem using an authorized field trace. The platform must turn the trace into a sanitized, repeatable test bundle that can be played offline and compared with another run.
- Business value: Make incidents easier to investigate without exposing sensitive values or contacting a live system during replay.
- Business owner/actor: Support/QA engineer.
- Expected business outcome: A team can reproduce the relevant event sequence, inspect the resulting behavior and compare two attempts.
- Priority: Should.
- Proposed release: R2.
- Scope and constraints: Ordering preserved; outbound traffic disabled.
- Business acceptance criteria: An authorized trace can be sanitized and replayed repeatedly without live network traffic. Sensitive values are absent from the saved bundle and a comparison explains the resulting differences.

### BR-14 — CSMS build comparison

- Description: CSMS teams need to see whether a new backend build changes charging behavior compared with a known build. The platform must run equivalent tests against two approved builds and show meaningful differences in responses and state while accounting for expected variable values.
- Business value: Detect regressions and explain behavioral changes before promoting a backend release.
- Business owner/actor: CSMS release owner.
- Expected business outcome: A reviewer can distinguish expected variation from a meaningful difference between the two builds.
- Priority: Should.
- Proposed release: R2.
- Scope and constraints: Physical command execution is single-target.
- Business acceptance criteria: A reviewer can compare two approved backend builds using equivalent virtual-station tests and see meaningful differences separately from explicitly allowed variable values.

### BR-15 — Charging and roaming record reconciliation

- Description: Integration teams need to confirm that a charging transaction and its roaming records describe the same event. The platform must compare energy, timing, tariff references and test totals across the charger transaction, roaming Session and charge detail record.
- Business value: Find inconsistent or duplicated records before approving a cross-system integration.
- Business owner/actor: CPO/eMSP QA engineer.
- Expected business outcome: A reviewer can confirm agreement between linked records or identify the precise value that does not reconcile.
- Priority: Should.
- Proposed release: R1 basic; R2 expanded.
- Scope and constraints: Test arithmetic only, no settlement.
- Business acceptance criteria: A reviewer can confirm agreement or identify a named difference across the linked charging and roaming records, including duplicate records, tariff references, energy and test totals.

### BR-16 — Site and EV energy simulation

- Description: Site and charger engineering teams need to evaluate how multiple arriving electric vehicles share limited charging power. The platform must model vehicle arrival, state of charge and site constraints so teams can assess charging behavior and the supported energy-control functions under repeatable conditions.
- Business value: Evaluate power-sharing decisions before using them in a physical installation.
- Business owner/actor: OEM/site simulation engineer.
- Expected business outcome: A simulated site stays within its declared limits and explains the allocation and energy delivered to each vehicle.
- Priority: Should.
- Proposed release: R2.
- Scope and constraints: Energy-flow profiles need version-specific review.
- Business acceptance criteria: A simulated site remains within its declared power limits, accounts for energy delivered to its vehicles and clearly identifies any energy-control behavior that is not supported.

### BR-17 — Private network test execution

- Description: Some customers need to run tests against lab systems that are reachable only from their own network. The platform must support an explicitly enrolled runner in that network and keep its work restricted to the customer’s approved environments, destinations and workload limits.
- Business value: Support private lab testing without granting the central platform unrestricted network access.
- Business owner/actor: Enterprise/platform operator.
- Expected business outcome: A customer can run approved checks locally, retrieve scoped evidence and stop the runner’s access when required.
- Priority: Should.
- Proposed release: R2.
- Scope and constraints: Enrolled runner, scoped lease and revocable credentials.
- Business acceptance criteria: A registered customer-network runner can execute only its permitted jobs and destinations. Expired or revoked access prevents new work and loss of the runner produces an honest partial result.

### BR-18 — Evidence-based failure explanations

- Description: QA engineers need help understanding complex test failures and deciding what to inspect next. The platform may provide a read-only assistant that explains a failed check using the user’s permitted run evidence and drafts suggested scenario changes for human review.
- Business value: Reduce investigation effort while keeping engineers in control of test changes and execution.
- Business owner/actor: QA engineer.
- Expected business outcome: An explanation cites its evidence, states its limitations and performs no test action or configuration change.
- Priority: Could.
- Proposed release: R2.
- Scope and constraints: Assistant is read-only; suggestions require human review.
- Business acceptance criteria: Every factual explanation points to permitted test evidence and states missing evidence. Suggested scenario changes remain drafts for a person to review; no test or configuration action is performed.

### BR-19 — Load and resilience testing

- Description: Performance engineers need to understand how an approved test system behaves as connection volume grows or controlled failures occur. The platform must support bounded load plans and repeatable fault conditions, then report achieved load, response times, errors and recovery behavior.
- Business value: Identify capacity and recovery limits before a release or integration is accepted.
- Business owner/actor: Performance engineer.
- Expected business outcome: A team can measure the system under its agreed load budget and stop the experiment when a defined threshold is crossed.
- Priority: Should.
- Proposed release: R2.
- Scope and constraints: Ramp/hold/cooldown, budgets and stop thresholds required.
- Business acceptance criteria: A load experiment records its intended and achieved workload, latency, errors and recovery. A crossed stop threshold halts growth and preserves the evidence needed to inspect recovery.

### BR-20 — Protocol request validation and playground

- Description: Integration engineers need a practical way to understand, validate and try supported protocol requests. The platform must help them compose a request for a selected version, find validation errors, save a synthetic example and, when permitted, inspect the result from an approved test counterpart.
- Business value: Reduce errors caused by hand-written requests and make supported protocol behavior easier to investigate.
- Business owner/actor: Integration engineer.
- Expected business outcome: An engineer can correct an invalid request before sending it and inspect the correlated response to an authorized request.
- Priority: Should.
- Proposed release: R0 offline; live R1.
- Scope and constraints: Version schemas and authorized counterpart required.
- Business acceptance criteria: R0 identifies invalid fields and saves valid synthetic examples without a live send. R1 sends only to an approved counterpart and connects the response or callback to the request.

### BR-21 — Platform operation and recovery

- Description: Platform operators need to keep the test workspace usable and recover it when a component stops or stored data must be restored. The platform must preserve committed evidence, identify interrupted work and provide clear recovery procedures and audit records.
- Business value: Limit disruption and maintain trust in the test history after operational failures.
- Business owner/actor: Platform operator.
- Expected business outcome: Operators can restore service and explain which tests completed, which were interrupted and which require follow-up.
- Priority: Must.
- Proposed release: R0 local; R1 hosted.
- Scope and constraints: No hosted SLA until approved.
- Business acceptance criteria: After a supported restart or restore, committed test evidence remains available and interrupted work is identified. Operators can follow the documented steps to recover without silently repeating physical actions.

### BR-22 — Enterprise deployment and governance

- Description: Enterprise administrators need to evaluate whether the platform fits their identity, deployment, data-location and audit requirements. The platform must define and verify the selected enterprise deployment profile before presenting those capabilities as available.
- Business value: Enable an informed enterprise adoption decision based on explicit, tested commitments.
- Business owner/actor: Enterprise administrator.
- Expected business outcome: An approved deployment profile demonstrates the agreed access, data-location and audit controls without implying unapproved commercial terms.
- Priority: Could.
- Proposed release: R2.
- Scope and constraints: Commercial terms and region selection require approval.
- Business acceptance criteria: The selected enterprise profile demonstrates its agreed identity, data-location, audit and export controls. Unapproved deployment options, prices and service commitments are not presented as available.

## Expanded product backlog from the reference review

The following outcomes were added at the user’s request on 2026-12-22. They are documented planning scope, not an expansion of the accepted R0 runtime or a claim of implementation. See the feature audit and development roadmap.

### BR-23 — Fleet inventory and geographic investigation

- Description: Operators need a coherent way to locate and investigate stations across test sites. The platform must distinguish managed, virtual and proxy-path inventories and connect site maps, station details, sessions and evidence without losing workspace context.
- Business value: Reduce investigation time and prevent actions on the wrong station or test path.
- Business owner/actor: Fleet/lab operator.
- Expected business outcome: An operator locates a station by site or state and reaches the relevant session or frame.
- Priority: Must.
- Proposed release: R1.
- Scope and constraints: Test and assigned lab inventories only; this does not introduce a production charging service.
- Business acceptance criteria: A user filters a permitted site, opens a station and follows its session and logs; inaccessible sites and unmeasured values are not exposed or shown as zero.

### BR-24 — Catalog-based fleet deployment and lifecycle control

- Description: Test engineers need repeatable station configurations and bounded bulk setup rather than manually recreating a fleet. The platform must offer reviewed model metadata, asynchronous deployment progress and recoverable partial results.
- Business value: Reduce setup effort while keeping resource use and target selection predictable.
- Business owner/actor: Simulation engineer.
- Expected business outcome: A bounded fleet is created from a versioned model and failures can be retried without duplicate stations.
- Priority: Should.
- Proposed release: R2.
- Scope and constraints: Existing R0 single-station scope and approved limits remain unchanged; models do not claim hardware equivalence or endorsement.
- Business acceptance criteria: A bulk request shows intended identities and capacity before admission; pause, stop, partial failure and retry identify which configurations actually exist.

### BR-25 — Equivalent developer clients and discoverable interfaces

- Description: Developers need to automate every released operation through a consistent API, command line and supported language clients. Documentation, client generation, credentials, errors and operation polling must agree with the same versioned contract.
- Business value: Make integration predictable and remove differences between browser and automated workflows.
- Business owner/actor: Application/CI developer.
- Expected business outcome: An approved operation produces the same scoped result through UI, CLI and SDK.
- Priority: Must.
- Proposed release: R1 CLI; R2 SDK.
- Scope and constraints: Only released API operations are exposed; client packages, platforms and versions require qualification.
- Business acceptance criteria: A developer discovers an operation, authenticates with a scoped credential, handles an asynchronous result and obtains the same verdict and evidence as the console.

### BR-26 — Delegated agent access with explicit action authority

- Description: Teams need to let coding agents inspect test resources and, where separately enabled, perform precisely authorized operations. The platform must provide workspace consent, read-only and selected write scopes, revocation and inspectable action outcomes.
- Business value: Enable agent-assisted work without turning documentation or protocol data into permission.
- Business owner/actor: Workspace administrator and coding-agent user.
- Expected business outcome: A delegated agent performs only the operations and resource scopes explicitly granted to it.
- Priority: Should.
- Proposed release: R2.
- Scope and constraints: Read-only remains the initial MCP direction. Write MCP and an operator assistant are proposed expansion capabilities; no external or physical execution is authorized by this document.
- Business acceptance criteria: Read-only grants cannot discover or execute write tools. An enabled write requires bound confirmation, current role/target checks and audit; revocation prevents further dispatch.

### BR-27 — Read-only fleet questions with verifiable answers

- Description: Users need to ask questions about stations, sessions, faults and roaming data without manually joining several screens. Answers must use only permitted observations, show understandable tables or charts and link back to the underlying records.
- Business value: Make fleet investigation accessible while preserving evidence quality and access boundaries.
- Business owner/actor: Fleet analyst and support engineer.
- Expected business outcome: A user can verify an answer and continue investigating the cited station or session.
- Priority: Should.
- Proposed release: R2.
- Scope and constraints: Read-only analytics is distinct from action-taking assistants; no arbitrary model-generated SQL or unrestricted database connection.
- Business acceptance criteria: No data is distinguished from zero. Ambiguous questions prompt clarification, foreign-workspace records are excluded and charts link to the records supporting their values.

### BR-28 — Self-service hosted access and account administration

- Description: Teams need public self-signup with email/password, Google and GitHub sign-in from the first hosted release, secure session control and a clear distinction between personal preferences, organization settings and workspace access. Administrators need to manage membership without accidentally granting access to unrelated data.
- Business value: Enable a usable hosted pilot with understandable access and recovery.
- Business owner/actor: Account holder and workspace administrator.
- Expected business outcome: A member joins the correct workspace, manages sessions and can request accountable account or data deletion.
- Priority: Must.
- Proposed release: R1 hosted.
- Scope and constraints: Local development identities stay local. Self-hosted Keycloak is selected; provider application configuration, regions and legal policies must be ready before hosting. Tenant isolation remains workspace-scoped.
- Business acceptance criteria: A new hosted user can register without an invitation or manual admission and reach isolated workspace setup. Invitation to an existing workspace, sign-in recovery, session revocation and membership removal have testable outcomes; account and workspace changes cannot silently affect unrelated tenants.

### BR-29 — Transparent platform subscriptions and usage entitlements

- Description: Customers need to understand service usage, included capacity and the effect of changing a subscription. The platform must calculate explainable usage and estimates, enforce approved entitlements and hand subscription management to a configured billing integration.
- Business value: Prevent unexplained charges and keep commercial access aligned with product limits.
- Business owner/actor: Commercial owner and workspace administrator.
- Expected business outcome: A customer can reconcile usage with the selected offering and understand plan-change consequences.
- Priority: Should.
- Proposed release: R2 commercial.
- Scope and constraints: This is platform-service billing, not driver payments, electricity settlement or payment-card processing. Prices, plans, provider, taxation and SLAs are not adopted from the reference.
- Business acceptance criteria: Duplicate usage events do not double charge; estimates state assumptions and currency; unconfigured billing cannot claim payment success or activate paid entitlements.

### BR-30 — Versioned product learning and integration guidance

- Description: Visitors and developers need original, task-oriented product guides that match actual releases. Product pages, tutorials, API reference, client examples, resources and change notices must help users choose a working next step.
- Business value: Reduce onboarding mistakes and prevent unsupported feature claims.
- Business owner/actor: Developer relations and product content owner.
- Expected business outcome: A user follows a version-correct guide to a usable released workflow and can identify its limitations.
- Priority: Must.
- Proposed release: R0 core guides; R1/R2 expanded portal.
- Scope and constraints: Only explicitly published customer content; internal requirements, competitor articles, test packs and unlicensed media are not published.
- Business acceptance criteria: Every available client has a tested quickstart and compatibility information. Planned capabilities, examples, unsupported integrations and proprietary extensions are clearly distinguished.

### BR-31 — Sandbox booking and reservation coordination

- Description: Integration teams need to rehearse reservation and booking extensions without treating a proprietary service contract as a standard roaming module. The platform must model bounded reservation transitions and show which party, time window and charging evidence justify each outcome.
- Business value: Find reservation races and extension-integration defects before partner rollout.
- Business owner/actor: Roaming integration engineer.
- Expected business outcome: A reviewer can reproduce an extension workflow and distinguish booking state from actual station reservation or charging state.
- Priority: Could.
- Proposed release: R2 optional extension.
- Scope and constraints: Sandbox-only, separately approved extension namespace/schema; no production booking business, driver payment or implied official OCPI module.
- Business acceptance criteria: Duplicate or conflicting state changes cannot create multiple reservations; expiry, cancellation and fulfillment retain evidence and cannot claim that a charger acted without an observed result.

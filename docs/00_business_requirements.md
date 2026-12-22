# Business requirements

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
| First completed run | Membership accepted → first terminal seeded run; measure Passed separately | p50 ≤10 min, p90 ≤20 min |
| Reproduce failure | Failure evidence opened → matching repeatable failure reproduced | p50 ≤15 min for supported fixtures |
| Automated release checks | Checks executable by CI / agreed release-check inventory | ≥70% for R1 pilot suite |
| Partner approval time | Complete sandbox configuration submitted → reviewer decision; separately record waiting on peer | p50 ≤1 business day for R1 pilot |

## Business outcome register

Each entry owns business acceptance; detailed functional behavior is in the [domain specifications](04_functional_requirements.md). Must/Should/Could indicate priority within the proposed release, not approval.

### BR-01 — Reach a first test result quickly

- Business owner/actor: CSMS engineer.
- Need and outcome: Prove a complete charge without provisioning an external endpoint.
- Priority: Must. Proposed release: R0.
- Constraints: Seeded internal counterpart only.
- Business acceptance: A new member completes a seeded run and opens its frames.

### BR-02 — Validate station behavior repeatably

- Business owner/actor: OEM/firmware engineer.
- Need and outcome: Compare firmware behavior against a declared test counterpart.
- Priority: Must. Proposed release: R0.
- Constraints: Simulation is explicitly identified; reference CSMS has bounded coverage.
- Business acceptance: Boot, authorize, meter and stop create one correlated session.

### BR-03 — Make release readiness evidence based

- Business owner/actor: QA/release manager.
- Need and outcome: Decide whether a build meets versioned release checks.
- Priority: Must. Proposed release: R0; CI in R1.
- Constraints: An expected protocol rejection can pass a negative test.
- Business acceptance: A deterministic failed assertion links expected/actual values to a frame.

### BR-04 — Protect each team’s test assets

- Business owner/actor: Workspace administrator.
- Need and outcome: Delegate work while preserving organization/project/environment isolation.
- Priority: Must. Proposed release: R0.
- Constraints: All records, direct links and exports enforce authorization.
- Business acceptance: Cross-workspace reads and writes are denied without disclosing records.

### BR-05 — Keep test traffic within authorized boundaries

- Business owner/actor: Security owner.
- Need and outcome: Allow engineering tests only against explicitly enrolled targets.
- Priority: Must. Proposed release: R0 internal; external R1.
- Constraints: No discovery or exploitation features; default-deny external egress.
- Business acceptance: An unapproved target cannot be scheduled or reached.

### BR-06 — Validate physical lab devices safely

- Business owner/actor: OEM/lab operator.
- Need and outcome: Inspect real device behavior and upstream interoperability.
- Priority: Must. Proposed release: R1.
- Constraints: Assigned devices, staging environments and operator permission required.
- Business acceptance: An assigned charger boots through an approved route with one command path.

### BR-07 — Approve roaming partners with evidence

- Business owner/actor: CPO/eMSP integrator.
- Need and outcome: Verify bilateral onboarding through final charge detail exchange.
- Priority: Must. Proposed release: R1.
- Constraints: Sandbox identities; no settlement or card payments.
- Business acceptance: Discovery, credentials, module sync, session and CDR produce a reviewable report.

### BR-08 — Explain failures from one timeline

- Business owner/actor: CSMS/QA engineer.
- Need and outcome: Reduce time spent collecting scattered logs.
- Priority: Must. Proposed release: R0.
- Constraints: Sensitive values redacted and evidence scoped.
- Business acceptance: An assertion opens ordered linked request, response and state evidence.

### BR-09 — Automate routine release checks

- Business owner/actor: QA/CI owner.
- Need and outcome: Consume one stable API from UI and automation.
- Priority: Must. Proposed release: R0 API; R1 CI.
- Constraints: Service identities inherit scoped permissions and quotas.
- Business acceptance: Idempotent run requests yield one run and CI receives a machine verdict.

### BR-10 — Observe readiness without false confidence

- Business owner/actor: Platform operator.
- Need and outcome: Distinguish healthy, unknown, stale and broken paths.
- Priority: Must. Proposed release: R0 internal; R1 external.
- Constraints: No healthy claim without fresh evidence.
- Business acceptance: An unseen target is Unknown and ages to Stale after the configured window.

### BR-11 — Bound cost and resource consumption

- Business owner/actor: Workspace administrator.
- Need and outcome: Control station time, concurrency, storage and runner demand.
- Priority: Must. Proposed release: R0 limits; R2 commercial.
- Constraints: Prices, plan names and SLAs pending.
- Business acceptance: A run above limits is rejected before transport and usage is visible.

### BR-12 — Discover the product truthfully

- Business owner/actor: Prospective engineering user.
- Need and outcome: Understand scope, try synthetic data and reach onboarding.
- Priority: Must. Proposed release: R0.
- Constraints: Only tested coverage may be presented as verified.
- Business acceptance: A visitor steps through the browser demo and preserves quickstart intent at sign-in.

### BR-13 — Reproduce a field incident privately

- Business owner/actor: Support/QA engineer.
- Need and outcome: Transform an authorized trace into a repeatable offline case.
- Priority: Should. Proposed release: R2.
- Constraints: Ordering preserved; outbound traffic disabled.
- Business acceptance: A sanitized bundle replays offline and compares two runs.

### BR-14 — Compare CSMS builds fairly

- Business owner/actor: CSMS release owner.
- Need and outcome: Detect meaningful state and payload differences under identical fixtures.
- Priority: Should. Proposed release: R2.
- Constraints: Physical command execution is single-target.
- Business acceptance: Two approved builds share a seed/clock and yield a normalized diff.

### BR-15 — Reconcile charging and roaming outcomes

- Business owner/actor: CPO/eMSP QA engineer.
- Need and outcome: Verify charger energy and money-related test records across protocols.
- Priority: Should. Proposed release: R1 basic; R2 expanded.
- Constraints: Test arithmetic only, no settlement.
- Business acceptance: A changed tariff or duplicate CDR is detected with linked evidence.

### BR-16 — Evaluate site energy behavior

- Business owner/actor: OEM/site simulation engineer.
- Need and outcome: Explore arrivals, state of charge and power sharing.
- Priority: Should. Proposed release: R2.
- Constraints: Energy-flow profiles need version-specific review.
- Business acceptance: The simulated site respects limits and reports unsupported flows explicitly.

### BR-17 — Test within a customer network

- Business owner/actor: Enterprise/platform operator.
- Need and outcome: Run bounded checks near opted-in lab systems.
- Priority: Should. Proposed release: R2.
- Constraints: Enrolled runner, scoped lease and revocable credentials.
- Business acceptance: Expired lease cannot execute; loss of runner produces an honest result.

### BR-18 — Explain failed assertions with sources

- Business owner/actor: QA engineer.
- Need and outcome: Understand failures and review suggested scenario changes.
- Priority: Could. Proposed release: R2.
- Constraints: Assistant is read-only; suggestions require human review.
- Business acceptance: Every explanation cites authorized frames and performs no action.

### BR-19 — Assess scale and recovery predictably

- Business owner/actor: Performance engineer.
- Need and outcome: Measure bounded load and resilience on enrolled test targets.
- Priority: Should. Proposed release: R2.
- Constraints: Ramp/hold/cooldown, budgets and stop thresholds required.
- Business acceptance: A threshold crossing stops growth and captures recovery metrics.

### BR-20 — Compose protocol examples efficiently

- Business owner/actor: Integration engineer.
- Need and outcome: Validate and exercise supported actions with generated forms.
- Priority: Should. Proposed release: R0 offline; live R1.
- Constraints: Version schemas and authorized counterpart required.
- Business acceptance: Invalid payload stays unsent and an allowed request shows correlated response.

### BR-21 — Operate and recover the service reliably

- Business owner/actor: Platform operator.
- Need and outcome: Deploy, restore and audit the engineering workspace.
- Priority: Must. Proposed release: R0 local; R1 hosted.
- Constraints: No hosted SLA until approved.
- Business acceptance: Restart/restore retains committed evidence and exposes interrupted runs.

### BR-22 — Serve enterprise governance needs

- Business owner/actor: Enterprise administrator.
- Need and outcome: Evaluate private deployment, identity, residency and audit needs.
- Priority: Could. Proposed release: R2.
- Constraints: Commercial terms and region selection require approval.
- Business acceptance: An approved deployment profile has tested identity, export and residency controls.

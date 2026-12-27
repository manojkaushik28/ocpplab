# Sandbox reservations and qualified energy-control testing

**Description:** This specification covers separately approved proprietary reservation workflows and energy-limit experiments. It keeps extension schemas, protocol acceptance and observed physical behavior distinct and does not introduce production booking, billing or unrestricted energy control.

Status: Proposed R2 expansion. No runtime support or proprietary extension is implemented. All operations inherit workspace/target permissions, budgets, redaction and protocol artifact gates.

## FR-EXT-001 — Sandbox booking extension lifecycle

- Description: Test a separately versioned booking extension with explicit party, reservation and charging correlations.

- Release / business need: R2 optional extension; [BR-31](../00_business_requirements.md#br-31--sandbox-booking-and-reservation-coordination).
- Prerequisites and inputs: Approved schema/profile, sandbox party or assigned target, versioned request, evidence and bounded budget.
- Rules and success behavior: Create/get/list/update a proposed reservation with a bounded time window, transition it through confirmed/rejected/cancelled/failed/no-show/fulfilled states, and retain the reason/evidence for each transition. A booking acceptance is not a charger reservation acknowledgment. Enforce concurrency/version checks and idempotency; keep extension identity separate from official OCPI.
- Permission: Explicit sandbox extension or energy-operation scope plus current workspace/target authorization; no external/physical grant is inferred.
- Failure and recovery: Conflicting, expired or replayed transitions are rejected or return the original result; no captured/live record is overwritten by a sample.
- Data effects: Booking/extension revision, state transitions, idempotency and observed station/session references.
- Dependencies: [development roadmap](../96_development_roadmap.md), selected artifacts and contracts; verification via SCN-40 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Idempotent/conflicting/expired requests preserve the correct state; an acknowledgment never substitutes for final reservation or observed-power evidence.

## FR-EXT-002 — Scoped energy limits and observed power

- Description: Test supported input-limit operations and inspect the actual power observations that follow them.

- Release / business need: R2 qualified energy profiles; [BR-16](../00_business_requirements.md#br-16--site-and-ev-energy-simulation).
- Prerequisites and inputs: Approved schema/profile, sandbox party or assigned target, versioned request, evidence and bounded budget.
- Rules and success behavior: Set/clear a bounded power or current limit only for a reviewed action/profile and assigned virtual/lab target. Show queued, protocol response and observed power separately; include units, validity window, timezone, clock and meter freshness. Preserve gaps, inclusive/exclusive query windows and normalization provenance. Hardware writes require the existing distinct lab grant; no unrestricted site control is introduced.
- Permission: Explicit sandbox extension or energy-operation scope plus current workspace/target authorization; no external/physical grant is inferred.
- Failure and recovery: Unsupported unit/profile, expired target grant or missing power data cannot become successful enforcement; an accepted profile is not proof that measured power complied.
- Data effects: Control-operation revision, profile/limit window, response, normalized meter observations and evidence links.
- Dependencies: [development roadmap](../96_development_roadmap.md), selected artifacts and contracts; verification via SCN-40 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Idempotent/conflicting/expired requests preserve the correct state; an acknowledgment never substitutes for final reservation or observed-power evidence.

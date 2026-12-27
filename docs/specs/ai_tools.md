# Read-only fleet insight and confirmed operator assistance

**Description:** This specification separates read-only fleet questions and conversation history from the proposed action-taking operator assistant. Answers require permitted evidence; mutations require independently authorized and confirmed operations.

Status: Expanded requirements requested 2026-12-22. The local read-only native ADK JavaScript worker and private insight job/UI subset is implemented and loopback-qualified; full AI/conversation/operator acceptance remains unfinished. R0 scope remains unchanged. All records inherit [permissions](../08_security_and_permissions.md), [lifecycles](../07_data_and_lifecycles.md), [quality targets](../05_non_functional_requirements.md) and the [development roadmap](../96_development_roadmap.md). The reference is discovery evidence, not a normative protocol source or automatic approval.

See the [developer delivery contracts and acceptance matrix](../16_developer_delivery_contracts.md) for the read-only fleet-chat response contract, conversation/revocation examples and separation from independently selected operator writes. The [native JavaScript delivery guide](../28_native_adk_js_fleet_insight.md) records the implemented subset, executed engineering checks and remaining configured-model/conversation/operator work.

## FR-AI-001 — Read-only fleet questions with tables and charts

- Description: Answer fleet, session, fault and roaming questions from current permitted observations with inspectable data references.

- Release / business need: R2; [BR-27](../00_business_requirements.md#br-27--read-only-fleet-questions-with-verifiable-answers).
- Prerequisites and inputs: Question, selected workspace/environment, evidence/query allowlist, time range and read budget.
- Rules and success behavior: Use constrained typed queries or reviewed read-only views through a scoped service; never run unrestricted generated SQL. Return prose, accessible tables/charts and cited deep links with time/denominators. Ask for clarification when scope is ambiguous and show No data rather than zero.
- Permission: Intersection of current readable resources; no provider/model credential reaches the browser.
- Failure and recovery: Unavailable query/model, stale observations and missing data are explicit; trace prompt injection cannot add tools or widen scope.
- Data effects: Redacted question/answer metadata, query/evidence provenance and optional budget counters.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-32 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: A known fixture answers correctly with valid citations; foreign-workspace sentinel data is absent; missing observations yield No data and no write operation executes.

## FR-AI-002 — Scoped conversation history and AI budgets

- Description: Let a user continue and manage an investigation conversation without mixing tenants, stale permissions or secret data.

- Release / business need: R2; [BR-27](../00_business_requirements.md#br-27--read-only-fleet-questions-with-verifiable-answers).
- Prerequisites and inputs: User-owned conversation, selected workspace, approved retention/model provider and token budget.
- Rules and success behavior: Support suggested questions, new/recent conversations, follow-up context, streaming/cancel and delete. Reauthorize citations and retrieved data on each turn. Account for configured AI usage without copying a reference plan allowance; redact before persistence or model delivery.
- Permission: Conversation owner within current workspace scope; sharing requires a separate explicit policy.
- Failure and recovery: Revoked evidence is not reused from prior turns; budget exhaustion preserves the draft and explains the limit; partial streaming output is marked incomplete.
- Data effects: Conversation/message references, retention metadata, evidence citations and usage records.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-32 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Switching workspace or revoking a resource prevents reuse in follow-ups; cancelled/partial output cannot be presented as a complete verified answer.

## FR-AI-003 — Operator assistant with reviewed action proposals

- Description: Provide an investigation side panel that can propose selected operations and execute only a precisely confirmed authorized action.

- Release / business need: R2 proposed write expansion; [BR-26](../00_business_requirements.md#br-26--delegated-agent-access-with-explicit-action-authority).
- Prerequisites and inputs: Current page context, permitted read evidence, enabled tool subset and per-action confirmation.
- Rules and success behavior: Start read-only; identify the station/target, proposed command, effect and uncertainty before enabling a write. Use the same bound-confirmation/API rules as agent writes, with server checks before dispatch. No autonomous arbitrary shell, credentials in prompts or implicit physical control.
- Permission: Current role, explicit tool consent, target grant and confirmed operation scope.
- Failure and recovery: Unsupported or denied actions remain recommendations; changed state invalidates confirmation; partial/uncertain command outcome is not claimed successful.
- Data effects: Action proposal/confirmation, operation and evidence references, audit.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-33 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: A reset/unlock proposal cannot run without matching confirmation; changing the target or revoking access stops it; read-only fleet chat remains incapable of action.

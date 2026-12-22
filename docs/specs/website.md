# Public website and console handoffs

Status: Draft. Proposed owner: Product/design owner. Release qualifiers are binding boundaries once approved.

All entries inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Success persists the listed data effects and returns an authorized resource/evidence link; mutation records an audit event. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-WEB-001 — Publish truthful capability pages

- Release / business need: R0; [BR-12](../00_business_requirements.md#br-12--discover-the-product-truthfully).
- Prerequisites and inputs: Public visitor; published coverage artifact and approved original content.
- Rules and success behavior: Serve Home, Product/Features, Protocols, Solutions, Developers/Docs, Integrations, Plans enquiry, Security, FAQ/resources/contact and console entry. Derive support labels from accepted coverage evidence. Planned areas remain labeled; no vendor claims without approval.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Unverified claims cannot publish as supported; unknown legal/commercial content stays pending.
- Data effects: Publication revision, metadata, sitemap and coverage references.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-25 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given no accepted protocol evidence, when pages render, then coverage is planned and no certification claim appears.

## FR-WEB-002 — Run an isolated synthetic demo

- Release / business need: R0; [BR-12](../00_business_requirements.md#br-12--discover-the-product-truthfully).
- Prerequisites and inputs: Public visitor without account; bundled synthetic 1.6J frames.
- Rules and success behavior: Browser-only Boot → Authorize → Charge → Stop supports play/step/reset, correlated timeline, elapsed logical time and optional assertion failure. Printable sample report clearly marked synthetic. No live control endpoint or token required.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Broken preview shows a retry state; reset returns initial fixture and removes prior selection.
- Data effects: Browser-local demo state only.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-25 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given no sign-in and no live API, when stepped through, then a full synthetic session and linked failed assertion can be inspected.

## FR-WEB-003 — Preserve onboarding and console context

- Release / business need: R0; [BR-01](../00_business_requirements.md#br-01--reach-a-first-test-result-quickly).
- Prerequisites and inputs: Visitor/member; selected scenario/version quickstart and safe return intent.
- Rules and success behavior: Keep workspace/environment switcher persistent. On authentication recheck access and resume approved seeded onboarding; never accept arbitrary external return URLs. Active navigation contains only usable release areas. Preserve list filters/deep-link selection on return.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Expired session returns through sign-in; denied deep link shows permission state without record details.
- Data effects: Safe intent, workspace selection and navigation state.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-01 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a chosen supported quickstart, when access is confirmed, then the user lands on that workspace step with target visible before run.

## FR-WEB-004 — Handle enquiry and contact submissions honestly

- Release / business need: R0; [BR-12](../00_business_requirements.md#br-12--discover-the-product-truthfully).
- Prerequisites and inputs: Public visitor; minimal contact fields and approved delivery destination.
- Rules and success behavior: Validate server-side, bound rate and size, show field errors and delivery outcome. If delivery integration is absent, show unconfigured status before submission; do not display success for unsent mail. No analytics without approved consent design.
- Permission: applicable role and environment scope in the [RBAC matrix](../08_security_and_permissions.md); target/device assignment where relevant.
- Failure and recovery: Delivery rejection or timeout presents truthful retry/status without leaking submitted content.
- Data effects: Minimal enquiry record under approved retention if configured.
- Dependencies: scoped workspace and evidence contracts; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-25 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given delivery is unconfigured, when contact page opens, then that state is visible and no submission claims success.

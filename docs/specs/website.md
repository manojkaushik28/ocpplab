# Public website, demo and console onboarding

**Description:** This specification defines the behavior of public capability pages, the browser-only demo, enquiries and the transition into a private workspace. It also defines context preservation and repeat-run behavior so visitors and members have a clear next step.

Status: Draft. Proposed owner: Product/design owner. Release qualifiers are binding boundaries once approved.

Private-console portions inherit [permissions](../08_security_and_permissions.md), [data conventions](../07_data_and_lifecycles.md) and [NFRs](../05_non_functional_requirements.md). Public static/demo views are browser-local and require no workspace API or audit record; configured enquiry endpoints record only approved minimal delivery data. Private console mutations record the scoped audit event and authorized resource link. Transport or storage failure never implies successful execution. Canonical permissions are not restated as independent role definitions here.

## FR-WEB-001 — Public website and verified capability information

- Description: Publish clear product, protocol, solution and developer information with relevant examples and next actions. Derive availability claims from reviewed product evidence and identify planned capabilities without implying delivered support or certification.

- Release / business need: R0; [BR-12](../00_business_requirements.md#br-12--public-product-discovery-and-guided-onboarding).
- Prerequisites and inputs: Public visitor; published coverage artifact and approved original content.
- Rules and success behavior: Serve Home, Product/Features, Protocols, Solutions, Developers/Docs, Integrations, Plans enquiry, Security, FAQ/resources/contact and console entry. Derive support labels from accepted coverage evidence. Planned areas remain labeled; no vendor claims without approval.
- Permission: Public access without a workspace role; no access to private records or live transports.
- Failure and recovery: Unverified claims cannot publish as supported; unknown legal/commercial content stays pending.
- Data effects: Publication revision, metadata, sitemap and coverage references.
- Dependencies: applicable public content/demo or authenticated handoff contract; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-25 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given no accepted protocol evidence, when pages render, then coverage is planned and no certification claim appears.

## FR-WEB-002 — Browser-only charging demo and sample report

- Description: Let an anonymous visitor play, step through and reset a synthetic charging session with correlated messages and an optional failed check. Keep the demonstration inside the browser and identify its report and data as examples.

- Release / business need: R0; [BR-12](../00_business_requirements.md#br-12--public-product-discovery-and-guided-onboarding).
- Prerequisites and inputs: Public visitor without account; bundled synthetic 1.6J frames.
- Rules and success behavior: Browser-only Boot → Authorize → Charge → Stop supports play/step/reset, correlated timeline, elapsed logical time and optional assertion failure. Printable sample report clearly marked synthetic. No live control endpoint or token required.
- Permission: Public access without a workspace role; no access to private records or live transports.
- Failure and recovery: Broken preview shows a retry state; reset returns initial fixture and removes prior selection.
- Data effects: Browser-local demo state only.
- Dependencies: applicable public content/demo or authenticated handoff contract; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-25 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given no sign-in and no live API, when stepped through, then a full synthetic session and linked failed assertion can be inspected.

## FR-WEB-003 — Sign-in handoff, workspace context and repeat runs

- Description: Preserve a visitor’s selected quickstart through sign-in and maintain workspace, environment and evidence context while navigating the console. Starting another run must use an editable, reauthorized draft rather than silently reusing outdated permissions or configuration.

- Release / business need: R0; [BR-01](../00_business_requirements.md#br-01--self-service-test-onboarding).
- Prerequisites and inputs: Visitor/member; selected scenario/version quickstart and safe return intent.
- Rules and success behavior: Keep workspace/environment switcher persistent. On authentication recheck access and resume approved seeded onboarding; never accept arbitrary external return URLs. Active navigation contains only usable release areas. Preserve list filters/deep-link selection on return.
- Permission: Public entry intent is allowed; private console destination requires current workspace/environment membership and the action-specific RBAC grant.
- Failure and recovery: Expired session returns through sign-in; denied deep link shows permission state without record details.
- Data effects: Safe intent, workspace selection and navigation state.
- Dependencies: applicable public content/demo or authenticated handoff contract; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-01 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given a chosen supported quickstart, when access is confirmed, then the user lands on that workspace step with target visible before run.

## FR-WEB-004 — Contact, demo request and plan enquiry forms

- Description: Provide public enquiry forms only with truthful configuration and delivery states. Validate input on the server when delivery is configured, apply bounded submission handling and never show a successful submission for a message that was not sent.

- Release / business need: R0; [BR-12](../00_business_requirements.md#br-12--public-product-discovery-and-guided-onboarding).
- Prerequisites and inputs: Public visitor; minimal contact fields and approved delivery destination.
- Rules and success behavior: Validate server-side, bound rate and size, show field errors and delivery outcome. If delivery integration is absent, show unconfigured status before submission; do not display success for unsent mail. No analytics without approved consent design.
- Permission: Public access without a workspace role; no access to private records or live transports.
- Failure and recovery: Delivery rejection or timeout presents truthful retry/status without leaking submitted content.
- Data effects: Minimal enquiry record under approved retention if configured.
- Dependencies: applicable public content/demo or authenticated handoff contract; release prerequisites in the [scope plan](../01_scope_and_release_plan.md); verification via SCN-25 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Given delivery is unconfigured, when contact page opens, then that state is visible and no submission claims success.

## Repeat-run handoff

Run again creates a new editable configuration draft from the previous snapshot, preserving suite/fixture/seed/target references while visibly resolving their current availability and permissions. It creates no run until an Operator confirms the displayed environment, target and limits. Use a new idempotency key for the new logical run; accidental retry of the same confirmation reuses that key. Deleted/retired revisions or revoked targets produce actionable validation errors rather than silently substituting newer inputs. Viewers may inspect the old snapshot but cannot execute the draft.

## FR-WEB-005 — Complete original product and learning information architecture

- Description: Publish an original, maintainable customer information architecture covering available product areas, developers, resources, integrations and commercial enquiries.

- Release / business need: R0 core; R1/R2 expanded content; [BR-30](../00_business_requirements.md#br-30--versioned-product-learning-and-integration-guidance).
- Prerequisites and inputs: Publication allowlist, release coverage, original/licensed assets, owners and configured destinations.
- Rules and success behavior: Provide feature/protocol comparison, solution and integration guides, developer subpages, searchable docs, changelog, FAQ, approved security/legal/company/contact and original resources/author metadata. Add copyable accessible examples and optional machine-readable docs without exposing internal specs. Pricing calculators require approved rates; customer/partner/certification claims require evidence.
- Permission: Public approved content; content owners publish reviewed revisions.
- Failure and recovery: Unconfigured bookings/forms/billing stay unavailable truthfully; retired guides redirect to their matching version; missing pages do not become fake working routes.
- Data effects: Published page/schema versions, ownership and claim-to-evidence links.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-39 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Every active navigation/CTA reaches a usable page; examples match the released contract; no copied article, unsupported protocol badge or private document appears.

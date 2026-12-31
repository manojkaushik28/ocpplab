# Hosted accounts, organization access and platform commerce

**Description:** This specification defines the hosted account journey, scoped organization/workspace administration, roaming identity, platform subscriptions, usage accounting and privacy controls. It does not authorize production charging, driver payments or any unconfigured commercial commitment.

Status: Account/organization implementation brought forward for local delivery by the user on 2026-12-23; see [identity delivery evidence](../19_identity_and_tenant_onboarding.md). External social-provider qualification and full SCN-34 acceptance remain pending. Commerce remains proposed. All records inherit [permissions](../08_security_and_permissions.md), [lifecycles](../07_data_and_lifecycles.md), [quality targets](../05_non_functional_requirements.md) and the [development roadmap](../96_development_roadmap.md). The reference is discovery evidence, not a normative protocol source or automatic approval.

## FR-ACC-001 — Hosted account and session lifecycle

- Description: Provide the personal account flows needed before any remote pilot can use the platform.

- Release / business need: R1 hosted; [BR-28](../00_business_requirements.md#br-28--self-service-hosted-access-and-account-administration).
- Prerequisites and inputs: User-selected self-hosted Keycloak and qualified supported OpenID Connect integration, approved legal/privacy text, public registration or existing-workspace invitation, and safe return intent. Use the [identity comparison and qualification plan](../13_identity_service_comparison.md) before accepting the Keycloak integration; product and email/password plus Google/GitHub launch methods are approved, but provider application configuration, version pins and runtime qualification remain open.
- Rules and success behavior: The first hosted release supports public self-signup without invitation or manual admission, as selected by the user on 2026-12-22. Implement registration/sign-in/recovery, verification and bounded onboarding, session inventory/revocation and profile/preferences through supported interfaces of self-hosted Keycloak, selected by the user on 2026-12-22; Perry enforces application permissions separately. The first hosted release offers verified email/password plus Google and GitHub sign-in through Keycloak, approved by the user on 2026-12-22. MFA is required for hosted administrators and optional for other members, as approved on 2026-12-22, across email/password, Google and GitHub sign-in. New workspace creators must enroll and satisfy MFA before administrator access; role promotion must enforce the same gate. A new account enters isolated workspace setup; existing workspace access still requires explicit membership. Local identities stay unavailable remotely. Keep account deletion separate from deleting shared workspace records and communicate irreversible effects.
- Permission: Account owner for personal changes; server checks workspace access separately.
- Failure and recovery: Expired invite, revoked session, denied provider consent, unavailable provider, missing/unverified email and recovery failure have explicit safe outcomes; unauthenticated links reveal no private record existence. Matching email addresses never silently merge accounts; linking to an existing account requires proof of control through a supported flow.
- Data effects: Keycloak issuer/subject mapping, linked-provider subject references, consent/session metadata, preferences and deletion request audit. Social login grants no repository or unrelated provider-data access.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-34 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Public signup/sign-in works through email/password, Google and GitHub with verified contact email and isolated workspace admission; duplicate-email/linking and provider failures have safe outcomes. Administrator access is denied without the required MFA assurance across all three login paths, including creator onboarding and promotion; non-administrators can enroll voluntarily. A revoked browser session cannot read/reconnect/export; recovery does not reveal foreign account data; deletion does not orphan shared workspace administration.

## FR-ACC-002 — Organization and workspace administration

- Description: Distinguish personal settings, commercial organization grouping and workspace membership without weakening the existing tenant boundary.

- Release / business need: R1 hosted; [BR-28](../00_business_requirements.md#br-28--self-service-hosted-access-and-account-administration).
- Prerequisites and inputs: Account, organization grouping, workspace memberships, member roles and revision.
- Rules and success behavior: Provide organization name/slug metadata, workspace switching, member invitation/change/removal and non-secret IDs. An organization grouping never implies access to every workspace. Preserve last-administrator rules and current role names; API paths keep verified workspace/environment scope.
- Permission: Current workspace administrators manage only assigned memberships; personal preferences remain account-owned.
- Failure and recovery: Stale updates conflict; removal revokes resource access and queued authority; unavailable invitation delivery is not shown as emailed.
- Data effects: Grouping/membership revisions, invitation lifecycle and audit.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-34 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: A member with access to one workspace cannot enumerate another through organization pages; removing the last administrator is denied; a promoted administrator must satisfy required MFA before administrative access is granted.

### Local guided setup

The first signed-in visit without a workspace opens Organization, Workspace, Team and Finish. Existing workspace members keep their workspace chooser. Invitation acceptance and explicit sign-in return destinations take priority over onboarding.

Organization and Workspace collect the existing four fields. A single authenticated, idempotent request creates the organization, first workspace and Local lab environment after administrator MFA. Verify the returned membership before showing Team. The service generates workspace identifiers. Finish shows the real address. Hosted organization slug metadata and commercial plan selection have separate release dependencies.

Team supports optional recipient-bound links for Viewer and Operator roles. Reject duplicates before submission. Show each successful link individually and let the user skip invitations. A refresh must not repeat a create request or regenerate a link. A failed or uncertain invitation must remain distinguishable from a confirmed result. Never persist invitation secrets in the draft.

## FR-ACC-003 — Roaming party business identity

- Description: Maintain the business metadata and party roles used by version-specific sandbox roaming credentials.

- Release / business need: R1; [BR-28](../00_business_requirements.md#br-28--self-service-hosted-access-and-account-administration).
- Prerequisites and inputs: Country/party identifiers, business name, optional approved website/logo and active role mappings.
- Rules and success behavior: Validate identifiers against the pinned edition; preview what will be exchanged. Distinguish party identity from account billing address and host organization slug. Changing active identity requires a reviewed partner/configuration revision, not an unnoticed rewrite.
- Permission: Roaming administrator for assigned party/environment.
- Failure and recovery: Conflicting party roles or incompatible country-code mapping block exchange with field diagnostics; an unpersisted logo is never advertised as saved.
- Data effects: Party/configuration revisions, peer associations and audit.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-37 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: The exact reviewed identity appears in handshake fixtures for its edition; changing it cannot silently invalidate existing partner state.

## FR-ACC-004 — Platform subscription and entitlement lifecycle

- Description: Connect approved platform offerings to a truthful subscription-management flow without handling driver payments.

- Release / business need: R2 commercial; [BR-29](../00_business_requirements.md#br-29--transparent-platform-subscriptions-and-usage-entitlements).
- Prerequisites and inputs: Approved offering/price versions, entitlement catalog, currency, billing provider and authorized organization administrator.
- Rules and success behavior: Support plan comparison, subscription/plan-change/cancellation, invoices and external billing portal handoff only after configuration. Stage entitlements according to verified provider events and effective dates. No copied competitor prices, package names or SLA promises.
- Permission: Commercial administrator for the billing group; access checks remain workspace-specific.
- Failure and recovery: Unavailable provider, delayed/replayed events and payment failure do not falsely activate a paid plan; explain downgrade impact before scheduling it.
- Data effects: Subscription/provider references, entitlement versions and billing event audit; no payment-card data.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-35 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Duplicate provider events have one effect; cancellation/upgrade dates and entitlements agree; unconfigured UI cannot claim a purchase or successful payment.

## FR-ACC-005 — Explainable service usage and budget estimates

- Description: Meter platform usage consistently and show estimates tied to declared units, periods and policy versions.

- Release / business need: R2 commercial; [BR-29](../00_business_requirements.md#br-29--transparent-platform-subscriptions-and-usage-entitlements).
- Prerequisites and inputs: Approved meters for virtual runtime, proxy runtime, roaming requests/storage and optional AI input/output; event identities, period and rates.
- Rules and success behavior: Define start/stop clocks, rounding, units, late-event reconciliation and included versus excess consumption. Separate observed usage, estimate, invoice and quota. Enforce admission budgets independently of billing; missing data is unknown.
- Permission: Permitted usage readers; billing-group administrators review commercial estimates.
- Failure and recovery: Deduplicate retries/restarts; flag delayed measurements and disputed calculations; no invented total or reference quota is adopted.
- Data effects: Versioned usage ledger, reconciliation and estimate snapshots.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-35 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Replay/restart does not double count; a known fixture explains every unit and rounding step; unresolved measurements cannot become a final invoice.

## FR-ACC-006 — Privacy controls and accountable data lifecycle

- Description: Provide understandable privacy choices, retention behavior and deletion/export workflows before public hosting.

- Release / business need: R1 hosted; R2 commercial extensions; [BR-28](../00_business_requirements.md#br-28--self-service-hosted-access-and-account-administration).
- Prerequisites and inputs: Approved privacy purposes, retention policy, account/workspace relationships and deletion authority.
- Rules and success behavior: Keep optional analytics consent separate from required protocol/audit/billing records. Define account deletion versus shared-record ownership, artifact/export expiry, backup retention and approved legal exceptions. Publish an owned security-contact process only when configured.
- Permission: Data owner and authorized administrator; deletion consequences require explicit review.
- Failure and recovery: Incomplete purge/recovery remains visible; consent failure disables optional analytics, never core evidence or required audit.
- Data effects: Consent/version, deletion/export operations, retention and audit records.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-34 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Opt-out stops optional analytics; expired/revoked exports fail; account deletion does not erase another member’s shared records or claim completion before required stores are handled.

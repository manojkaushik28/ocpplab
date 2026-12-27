# Self-hosted identity services for EV Charging Lab

**Description:** This review compares Ory, Kanidm, Keycloak, authentik and ZITADEL for the first hosted release. It explains their signup experience, integration boundaries, operational work and suitability for our approved public self-signup model.

Status: Research reviewed 2026-12-22. The user selected comparison before choosing a product, explicitly including Ory and Kanidm. After this comparison, the user selected self-hosted Keycloak on 2026-12-22. Public self-signup remains approved; Keycloak is not installed or integrated. This is a documentation assessment, not a runtime benchmark, completed integration or deployment approval. Sources are moving official documentation/repositories; exact release artifacts must be pinned and checked before implementation.

## Selected product and rationale

The user selected **Keycloak for the first hosted release**, following the recommendation below. **Ory Kratos plus Hydra remains a reviewed alternative** when complete ownership of the authentication screens justifies additional integration work. Keycloak documents self-registration, recovery and themed account screens in one identity product. Ory separates identity flows from OAuth/OIDC issuance and lets us build a more customized experience. These are engineering judgments about the work our platform needs, not measured speed, resource or security rankings. [Keycloak administration](https://www.keycloak.org/docs/latest/server_admin/index.html), [Ory Kratos](https://github.com/ory/kratos), [Ory Hydra](https://github.com/ory/hydra).

Keep Kanidm under consideration, but do not count its public no-invitation signup as available without release evidence: the inspected upstream signup request is open, while its stable onboarding documentation describes credential enrollment for an existing account. This is a qualification gap, not a claim that an implementation is impossible. [Signup request](https://github.com/kanidm/kanidm/issues/2287), [Kanidm credential onboarding](https://kanidm.github.io/kanidm/stable/accounts/authentication_and_credentials.html).

## Requirements that drive the comparison

The approved first hosted experience must let a visitor register without an invitation or manual admission, complete verification and enter isolated workspace setup. Joining an existing workspace still requires membership. Account recovery, session revocation, safe return navigation, shared-workspace administration and privacy flows are part of [FR-ACC-001](specs/product_access.md#fr-acc-001--hosted-account-and-session-lifecycle) and SCN-34 in the [acceptance register](10_delivery_and_acceptance.md). Local seeded users remain local.

Perry remains the application API/runner runtime. An identity service runs separately and integrates over supported interfaces; its own implementation language does not replace Perry. Workspace membership, resource permissions, target policy, subscription entitlement and audit remain application responsibilities. Provider organization/group claims cannot automatically grant access to existing platform tenants. Identity selection also does not settle future developer-token, connected-app or machine-client policies.

## Product comparison

The fit and effort columns are project-specific judgments. Documented capabilities still require configuration and acceptance tests.

| Candidate | Registration and account experience | Integration and operational work for our platform | Assessment |
| --- | --- | --- | --- |
| Keycloak | Documented public registration, account recovery, account console and themed login/account screens | Separate identity service and database operations; configure OIDC clients, flows, email and themes; Perry integration still unqualified | Selected first-release baseline; bounded customization without building every identity screen |
| Ory Kratos + Hydra | Kratos provides registration, verification, recovery, settings and sessions; custom UI is central to the model | Kratos handles identities; Hydra supplies the OIDC/OAuth provider through login/consent integration; we own UI and orchestration across services | Main alternative for deep product UX control; additional engineering and operational boundaries |
| Kanidm | Passkey-oriented account experience and optional self-service email recovery; no-invitation public signup is not verified in this review | OIDC integration is documented; qualify signup before proposing any custom provisioning bridge; separate backup/restore procedures | Consider where its identity model fits; not a ready first-release signup assumption |
| authentik | Enrollment, authentication and recovery are configurable flows, with branding and email stages | Configure and maintain flows/policies; operate the documented server/worker and database architecture; verify public enrollment without invitations | Credible alternative when administrators value configurable identity flows |
| ZITADEL | Documented end-user registration, hosted login or custom UI; organization-oriented identity model | Operate identity API, current login service and PostgreSQL/proxy topology; explicitly map identity organizations to application membership | Credible B2B candidate; additional topology and license review before selection |

## Ory: strong custom UX, multiple responsibilities

Kratos centralizes registration, login, recovery, verification and profile flows. Hydra supplies OAuth2/OIDC issuance and connects to identity management through a login/consent application. For our current OIDC direction, evaluate **Kratos plus Hydra and the required UI/integration layer**, not Hydra alone or an assumption that Kratos alone is an OIDC issuer. [Kratos repository](https://github.com/ory/kratos), [Hydra repository](https://github.com/ory/hydra).

This gives us room to apply the green design system to all identity screens, but we must implement the supported browser-flow contracts, flow errors, accessibility, email templates and end-to-end login/logout behavior. Reference React/Next.js UIs and SDK examples are not proof of Perry compatibility. Do not add a Node application backend to make an example work. A Kratos-only session architecture is another possible design, but would need an explicit review of the current OIDC integration boundary.

Ory describes its open-source core as Apache-2.0 and distinguishes it from enterprise features and support. Its current Kratos repository lists features such as enterprise SSO/SAML, SCIM and guaranteed patch/support services separately. Do not infer that Ory Network screenshots or every commercial capability ship in a community self-hosted build. Pin required features against the selected edition; Kubernetes, Keto and Oathkeeper are not automatically required just because they are available. [Open-source model](https://www.ory.com/docs/oss/getting-started), [Kratos self-hosting and edition boundaries](https://github.com/ory/kratos#self-host-ory-kratos).

## Kanidm: verify signup before choosing

Kanidm documents OIDC integration, passkeys, credential enrollment and optional email recovery, which is disabled by default. Recovery of an existing account is distinct from creating a new public account. The inspected upstream signup issue and maintainer discussion do not establish a shipped no-invitation registration flow. Validate the selected stable release and current issue/release status before deciding; the retrieved issue page may lag upstream changes. [OIDC integration](https://kanidm.github.io/kanidm/stable/integrations/oauth2.html), [Credentials and recovery](https://kanidm.github.io/kanidm/stable/accounts/authentication_and_credentials.html), [Signup discussion](https://github.com/kanidm/kanidm/discussions/3920).

A custom signup bridge would introduce account provisioning, verification, duplicate/retry handling and abuse controls that need separate design and testing. Do not expose an administrative CLI or broad provisioning credential to visitors. Prefer an existing supported signup flow if the selected release provides one. Kanidm has its own backup/restore process; its documentation requires restoring with the server version that produced the backup. The repository identifies MPL-2.0 licensing. [Backup and restore](https://kanidm.github.io/kanidm/stable/backup_and_restore.html), [Kanidm repository](https://github.com/kanidm/kanidm).

## Other candidates

**Keycloak:** The administration guide covers self-registration, email-related flows, recovery and themes; the official site describes account management, MFA and sessions. The source repository reports Apache-2.0. We still need to operate and qualify its database, service configuration, updates and restore path. A realm is not automatically one EV Charging Lab workspace; tenancy mapping requires application design. [Administration guide](https://www.keycloak.org/docs/latest/server_admin/index.html), [Capabilities](https://www.keycloak.org/), [License](https://github.com/keycloak/keycloak/blob/main/LICENSE.txt), [Operations guides](https://www.keycloak.org/guides).

**authentik:** Its flow model covers enrollment, authentication and recovery, with configurable branding. The documented Compose setup includes database configuration and server/worker operation; its default Docker-socket mount relates to outpost management and should not be inherited without a need. The repository uses MIT for the general code with explicit enterprise and other exceptions. Confirm needed functionality in the selected community build. [Flow concepts](https://docs.goauthentik.io/core/concepts/), [Branding](https://docs.goauthentik.io/customize/branding/), [Installation](https://docs.goauthentik.io/install-config/install/docker-compose/), [License boundaries](https://github.com/goauthentik/authentik/blob/main/LICENSE).

**ZITADEL:** Its documentation covers self-registration and organization structures. The current Compose guide describes a Go identity API, separate Next.js login service, proxy and PostgreSQL; that login service is an identity dependency, not a Perry backend replacement. The repository's current licensing policy reports AGPL-3.0-only with specified exceptions, and commercial licensing is offered separately. Record the chosen artifact's license disposition rather than assuming an older Apache label still applies. [User onboarding](https://zitadel.com/docs/guides/integrate/onboarding/end-users), [Organizations](https://zitadel.com/docs/guides/manage/console/organizations-overview), [Deployment components](https://zitadel.com/docs/self-hosting/deploy/compose), [Licensing policy](https://github.com/zitadel/zitadel/blob/main/LICENSING.md).

No price, throughput, memory ranking, feature-parity guarantee or support SLA has been measured or selected. License identifiers above describe upstream sources, not a legal conclusion about our integration. Every self-hosted option still needs an operational owner, infrastructure, email delivery, updates and backups.

## Qualification plan before implementation acceptance

For the selected Keycloak integration, pin stable service/UI artifacts, client libraries, configuration and license records. Reuse the same acceptance flow for every evaluated candidate:

1. Register a fresh synthetic account without an invitation or manual admission; verify email and safe retry/duplicate behavior. No existing tenant becomes visible.
2. Sign in through supported OIDC authorization-code interfaces using established libraries, then initialize an isolated workspace exactly once. Verify required client protections through supported configuration and integration tests.
3. Invite that account into a second workspace, switch scope and prove that foreign reads/actions and identity-supplied arbitrary roles do not grant access.
4. Exercise recovery, expired links, delivery failure and explicit success/error states without leaking foreign-account data.
5. Revoke sessions and membership; verify the existing NFR-05/SCN-34 revocation contract across API calls, streams and reconnects. Logout from one application is not assumed to revoke every credential automatically.
6. Enforce the approved administrator-required, other-member-optional MFA policy across email/password, Google and GitHub. Verify creator onboarding, role promotion, voluntary enrollment and recovery on the selected browser matrix. Specific factors and recovery policy still require qualification.
7. Apply our green branding, visible focus, keyboard access, responsive layouts and reduced-motion rules to the actual signup/login/recovery screens.
8. Verify identity outages, recovery delivery and isolated backup/restore without reviving revoked access; record update/rollback responsibilities.
9. Verify the chosen token-validation or introspection path with an established supported library under the pinned Perry runtime. Native HTTP qualification now passes with modern LLVM object tools; the hosted token/client integration still needs independent runtime qualification.
10. Record observed results, edition gaps, service dependencies and operational effort before accepting SCN-34. No candidate currently has passing integration evidence in this repository.

These checks refine the existing hosted-access work in PC-06; they do not move hosted authentication into local R0 or mark any runtime acceptance scenario passed. See [roadmap](96_development_roadmap.md), [security](08_security_and_permissions.md) and [operations](11_deployment_and_operations.md).

## Selection outcome and remaining gates

On 2026-12-22 the user selected “A — Keycloak (recommended).” Keycloak is the approved self-hosted identity product for the first hosted release. The user subsequently approved email/password plus Google and GitHub sign-in at launch on 2026-12-22. Exact version/artifact pins, supported Perry integration, provider application configuration, MFA methods/recovery, session policies, email delivery and operational readiness remain to be resolved. The user approved required MFA for administrators, including new workspace creators, and optional MFA for other members on 2026-12-22; this applies across all three sign-in methods. The comparison is retained as the selection rationale. No runtime acceptance has passed. This choice does not approve deployment or paid support and does not change Perry, PostgreSQL, public signup or local R0 identities.

# Public website requirements

**Description:** This document defines the public pages, their purpose and the actions a visitor should be able to take. It explains how product information, protocol coverage, the synthetic demo, developer content and enquiry forms lead into a truthful onboarding experience.

Status: UI/UX direction and implementation plan approved 2026-12-22; publication and capability qualification pending. Owner: Product/design. Functional behavior is canonical in [website spec](specs/website.md); screen contract and layouts are in [journeys](02_user_journeys.md).

## Sitemap and page intent

| Route | Intent and original content | Conversion / next step |
| --- | --- | --- |
| `/` | Engineering testing outcome, precise coverage labels, nearby synthetic virtual charging preview, release-validation example, planned roaming example, developer entry | Start testing → onboarding; technical demo enquiry secondary |
| `/product` and `/product/:capability` | Stations, runs, routing/traces, roaming, health, automation with own UI preview or evidence sample | Relevant seeded quickstart/demo, coverage and docs |
| `/protocols` and `/protocols/ocpp/:version`, `/protocols/ocpi/:version` | Role/direction/profile and verified/partial/planned labels from coverage source | Released seeded example and official standards; unreleased version plan |
| `/solutions/:guide` | CSMS regression, OEM validation, bounded scale, incident reproduction, partner onboarding | Relevant example/report and supported workflow |
| `/developers`, `/docs`, `/docs/quickstart`, `/docs/api`, `/changelog` | Customer-facing instructions/API/error help; locally qualified CLI/SDK/read-only MCP guides with explicit distribution boundaries | Keep selected scenario/version through sign-in |
| `/integrations` | Generic profiles and verified approved integrations only | Generic profile demo or enquiry; no implied endorsement |
| `/demo`, `/sample-report` | Browser-only synthetic OCPP 1.6J; play/step/reset, linked failure and printable report | Start testing with seeded intent |
| `/plans` | Usage units and plan enquiry; no invented prices, plan names or SLA | Configured enquiry delivery or explicit unconfigured state |
| `/security`, `/faq`, `/resources/:slug` | Approved security overview, bounded scope, guides and report/certification distinction | Documentation, enquiry or console |
| `/contact`, `/request-demo` | Minimal validated enquiry with truthful delivery status | Real success only after accepted delivery |
| `/login` / console entry | Authenticate and resume safe selected intent | Authorized environment and next setup step |
| `/privacy`, `/terms` | Legal text only after approval | Pending until approved; never fabricated compliance |

Persistent navigation: Product, Protocols, Solutions, Developers/Docs, Plans and Console. Desktop console within one click; mobile in main menu. Shared terminology: virtual station, test run, route, roaming partner, trace. Keep internal decision logs, quotas under review, architecture and unpublished protocol claims out of public docs. Label simulated versus physical and synthetic versus captured evidence explicitly.

## Content and publication contract

Use original design tokens, typography choices, icons/diagrams and synthetic previews generated from our own UI. No benchmark brand names, screenshots or copied composition/assets. No vendor/partner endorsement until approved. Every supported protocol label resolves to a reviewed coverage row and accepted lifecycle evidence. Prior to runtime evidence, all version pages use planned language and the demo remains sample data. Optional modules never inherit support from a core version label. A product report is not formal certification.

Metadata includes descriptive title/description, canonical URL after domain approval, sitemap and robots rules. Index public approved pages; exclude authenticated paths, private exports and preview environments. Structured data must reflect real organization/product facts. Analytics remains off until purpose/consent approval. Forms use server validation and minimal data retention. Security/legal pages need owner approval before publication.

Success is measured through the BR-12 visitor journey and opt-in product indicators; conversion analytics implementation itself is pending. Accessibility/responsiveness follows NFR-04. All CTAs must reach usable pages or honestly describe unavailable delivery; no false signup or demo confirmation.

## Public documentation boundary

The internal offline requirements viewer is an engineering artifact, not the public product documentation portal. Publish customer guides/API examples from an explicit allowlist; never expose the whole repository docs directory. robots rules are indexing instructions, not access control: private console routes, preview deployments and exports still require their own access policy. With no approved enquiry delivery integration, R0 shows the unconfigured state and does not accept a pretend submission. A configured delivery endpoint uses a destination-limited public service integration separate from test-target egress.

## Approved UI/UX implementation direction

The [UI/UX baseline](93_ui_ux_guidelines.md) specifies shared visual tokens, page hierarchy, honest CTA progression and the synchronized synthetic preview. Navigation expands only with usable content. Customer-facing static HTML must remain understandable if animation or the WASM preview cannot load.

## Expanded information architecture and visual direction

The user's Codex screenshot instruction on 2026-12-24 supersedes the earlier green highlight direction. Use the neutral palette, flat surfaces, grayscale selections, monochrome primary actions and line icons specified in [UI/UX guidelines](93_ui_ux_guidelines.md). Green remains a semantic success/charging color. [Reference audit](95_reference_feature_audit.md) identifies the full page/capability inventory; [roadmap](96_development_roadmap.md) sequences original Product, Protocols, Solutions, Integrations, Developer API/SDK/CLI/MCP/skills, searchable docs, resources/authors, changelog, security/legal, contact and configured plan pages. Existing preview routes are not evidence that those clients/services work. No competitor installer, price, media or unverified vendor claim is published.

The local customer setup guide is `/docs/local-setup`. It distinguishes the qualified macOS ARM64 prerequisite-equipped checkout from a fresh operating system or cross-platform installer claim. `/contact`, `/request-demo` and `/plans` expose truthful availability; the local callback adapter remains disabled by default and external delivery still requires D11 routing/provider configuration.

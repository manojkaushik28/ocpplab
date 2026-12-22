# Public website strategy

Status: Draft. Owner: Product/design. Functional behavior is canonical in [website spec](specs/website.md); screen contract and layouts are in [journeys](02_user_journeys.md).

## Sitemap and page intent

| Route | Intent and original content | Conversion / next step |
| --- | --- | --- |
| `/` | Engineering testing outcome, precise coverage labels, nearby synthetic virtual charging preview, release-validation example, planned roaming example, developer entry | Start testing → onboarding; technical demo enquiry secondary |
| `/product` and `/product/:capability` | Stations, runs, routing/traces, roaming, health, automation with own UI preview or evidence sample | Relevant seeded quickstart/demo, coverage and docs |
| `/protocols` and `/protocols/ocpp/:version`, `/protocols/ocpi/:version` | Role/direction/profile and verified/partial/planned labels from coverage source | Released seeded example and official standards; unreleased version plan |
| `/solutions/:guide` | CSMS regression, OEM validation, bounded scale, incident reproduction, partner onboarding | Relevant example/report and supported workflow |
| `/developers`, `/docs`, `/docs/quickstart`, `/docs/api`, `/changelog` | Customer-facing instructions/API/error help; CLI/SDK/MCP only when released | Keep selected scenario/version through sign-in |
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

# Product-led public website and developer entry contract

**Description:** DEV-029 connects the public homepage, available product areas, protocol boundaries and local developer tools to truthful customer guides and real account access. The public preview explains one workflow; it never supplies private account data or claims complete protocol qualification.

Status: Implemented and bounded-qualified: 72 tests and focused isolated rendered review; full release/publication acceptance remains open. Specification was written before implementation. Palette: **codex-neutral@1**, following the owner's latest screenshot instruction. The earlier green-primary task wording is superseded; green is reserved for semantic success/charging status. Publication, approved legal/security text, commercial terms and external booking/delivery remain separate work.

## Pages and progression

The homepage leads with the charging-validation outcome, Open Platform and Read Quickstart. Its original synchronized synthetic preview connects station status, session values and correlated messages through Connect → Authorize → Start → Meter → Stop → Inspect. Keep the synthetic label adjacent to the preview and a static sample-report link visible before JavaScript loads. No Book a Demo action is offered without a configured booking flow.

Product overview links to useful, original guides for virtual stations, test runs, evidence, the offline playground, fleet tools and automation. Each guide describes the current local workflow, its input/output, exact limits, unavailable capabilities and a next step. Generic public links lead through `/platform`; they never invent a workspace ID or expose private data. The authenticated UI remains the source for actual results.

Developers has dedicated SDK, native CLI, read-only MCP and agent-skill pages. Examples use repository-local install/build commands and explicit workspace/environment/token placeholders. Packages are not advertised as registry-published. MCP is read-only even for API write credentials; generated skills convey instructions and no authority. Optional Google ADK JavaScript fleet insight is disabled until configured. Do not imply arbitrary model-provider compatibility or live-provider qualification from an offline probe.

Public documentation includes a clear first-account/first-run guide, scoped API entry, troubleshooting and a curated local changelog. Explain actual developer credential issuance, catalog discovery, idempotency, pagination, report completeness and current authorization. Remove obsolete claims that implemented local clients are merely planned. Do not publish internal specifications, raw official schemas, test credentials, private configuration, development-fixture login instructions as normal onboarding, or unavailable installer commands.

## Scope and claim contract

OCPP **1.6J internal execution** is a seven-action lifecycle: BootNotification, Heartbeat, StatusNotification, Authorize, StartTransaction, MeterValues and StopTransaction. The **28-request offline validator/form catalog** is a separate private, no-dispatch feature and is not a 28-action interoperability claim. The current local-v1.28 catalog is generated in the customer reference with95 environment operations, including exact journal reads and explicit credential-operation selection; source-backed checks must fail on drift. The selected internal OCPP2.0.1 workflow runs BootNotification, Heartbeat, Authorize, StatusNotification and TransactionEvent with a terminal journal and JSON export. Its four newly selected device actions remain in integration and are not advertised as active. OCPP2.1 and OCPI versions remain planned. External CSMS, physical devices, formal certification and full release acceptance remain outside the current claim.

Capture retention, historical result and current passing gate are separate. Reports require export entitlement; browser save success is not an API promise. A saved configuration is not a connection, and an admitted run is not a passing verdict. Public illustrative reports remain explicitly synthetic and are never real tenant evidence.

## Layout, interaction and failure states

Reuse shared neutral tokens, typography, line icons, monochrome primary buttons and subtle borders. Keep public descriptions readable with generous spacing; preserve the compact signed-in components. Guides use a short intro, local-availability label, task sequence or original preview, explicit boundaries and clear next actions. Cards have descriptive links; tables have captions and accessible horizontal scrolling on narrow screens. Add heading anchors for real cross-page references.

Examples are readable without JavaScript. Copy controls are progressively enabled only when a clipboard implementation exists, announce success only after a resolved write, and provide manual-selection recovery on rejection. Mobile navigation has visible keyboard focus, accurate expanded state and Escape recovery. No marketing action invokes a write API or secretly activates a provider. Reduced-motion playback and unavailable-WASM behavior are qualified separately in DEV-030; the static path remains available now.

## Verification and completion boundary

Build the actual site and request every allowlisted public route over HTTP. Parse links and fragments against generated output; fail on broken destinations, placeholder actions, duplicate IDs, empty metadata, invalid heading structure or private-route/asset leaks. Exercise meaningful claim assertions against the live catalog/protocol source and generated local client commands, including negative publication probes. Record source hashes and exact tests rather than aggregating historical counts.

Approved browser review covers desktop and 320/390 mobile layouts, light/dark themes, keyboard navigation, real page-to-page progression, copy recovery and the distinction between synthetic previews and private access. Use a disposable `.localhost` preview with no private API forwarding. Do not read or mutate owner cookies/accounts. Actual browser zoom, complete screen-reader/contrast acceptance, hosted publication and unavailable feature/booking/provider paths stay open unless exercised. Continue automatically to DEV-030 after this bounded checkpoint.

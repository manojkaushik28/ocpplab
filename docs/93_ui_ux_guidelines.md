# Product UI and UX implementation baseline

**Description:** This document records the user-approved visual direction, public page hierarchy, operational screen layouts, reusable components and interaction acceptance criteria for the first release. It connects the public explanation to the station-to-evidence workflow without implying that a prototype is a released platform.

Status: Approved for implementation by the user in this conversation on 2026-12-22. Applies to R0 website, synthetic demo and browser console. Domain behavior remains canonical in the existing specifications. The final product name is EV Lab, approved by the user on 2026-12-22. Public domain, enquiry integration, legal text, hosted authentication and released protocol claims remain separate decisions.

## Visual system

The December 29 references guide spacing, type scale, navigation and account settings. The workspace uses linked summaries, visible filter counts and status labels to connect each observation to its source. EV Lab uses its own icon, system sans-serif lettering, station and evidence workflows. The supplied reference shows light mode. The dark palette below is an EV Lab design choice. The browser and offline viewer use the same base colors.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| Canvas | #F7F8F9 | #181A1D | Background behind content |
| Sidebar | #F2F3F4 | #1C1E21 | Navigation rail |
| Surface | #FFFFFF | #222428 | Main content and fields |
| Raised | #FFFFFF | #2B2E33 | Cards and dialogs |
| Text | #1B1E22 | #F1F3F5 | Headings, labels and icons |
| Secondary | #5D6166 | #B2B6BC | Help text and supporting values |
| Divider | #E1E3E5 | #3C4046 | Rows and section boundaries |
| Selected | #E4E6E8 | #383C42 | Current destination |
| Hover | #EDEFF1 | #30343A | Pointer feedback |
| Primary action | #212529 | #F0F2F4 | Buttons and links |
| On primary | #FFFFFF | #1B1E22 | Button text |
| Field edge | #7E8389 | #858B93 | Input boundary |
| Keyboard focus | #3165A6 | #94BFFF | Outline on the focused control |
| Code | #F2F4F6 | #1B1D21 | Payloads and examples |

Use the system sans-serif stack for text and the EV Lab wordmark. Use monospace for payloads, code and identifiers. The single-line 22 px name uses weight 650 with tight letter spacing and sits next to the approved 30 px icon. At narrow widths use an 18 px name and 24 px icon. Reserve green, red and amber for status and pair each color with text. Use a 2 px focus outline with a 2 px offset, reduced to 1 px for form fields. The active invalid field uses the error color. Keep links in running text underlined.

The desktop console has a 276 px rail with a station shortcut, grouped navigation and a bottom account control. Use 18 px line icons, 14 px labels and 38 px minimum rows. The active row has a soft blue background and a trailing vertical marker. Show the person's name and role on separate lines. Keep the name available to assistive technology when visually truncated. The navigation scrolls independently. At 801–1050 px use a 240 px rail. At 800 px and below keep the section selector, account and theme controls accessible in the top area.

Share tokens, buttons, labeled fields, menus, tabs, badges, tables, alerts, dialogs, drawers, code panels and loading/empty/error/success states across public previews and the console. Shared components must not couple a public synthetic fixture to private APIs. Per-release capability labels come from a public allowlist, not from navigation presence.

## Public pages and hierarchy

| Route | Layout and next action |
| --- | --- |
| `/` | Outcome headline, short description, two usable actions, synthetic workflow preview, station/run/evidence feature previews, truthful coverage, sample report, quickstart and footer |
| `/product`, `/product/:capability` | Problem, own interface preview, workflow, availability/limitations and relevant guide/demo |
| `/protocols`, version pages | Exact version/role/action subset, planned versus qualified scope, reviewed request/response and documentation link |
| `/demo` | Expanded isolated demo with play/pause, step, reset, optional failure and sample report |
| `/sample-report` | Synthetic run scope, findings, expected/actual and linked message evidence; printable |
| `/developers`, `/docs` and customer guide routes | Task-based quickstart and available API guidance; explicit publication allowlist excludes internal requirements |
| Solutions/integrations | Relevant workflows; generic profiles until specific claims are qualified |
| Plans/contact/request-demo | Only approved commercial content; submission/booking enabled only with configured delivery |
| Security/FAQ/legal | Accurate scope; owner-approved security/legal content before publication |
| `/login` | Safe quickstart intent and real Keycloak account access; engineering fixture identity mode is separate |

Public navigation starts with Product, Protocols, Developers and Docs, plus visible Sign in and one primary action. Add Solutions/Plans when useful approved content exists. Initial hero: “Validate charging workflows before field testing.” Description: “Create virtual stations, run repeatable checks, and investigate failures through correlated protocol evidence.” Use Try Demo and Read Quickstart until a usable console exists; Open Platform becomes primary when it works. Book a Demo requires a working delivery/booking flow.

## Synthetic preview workflow

The preview uses generic virtual station LAB-AC-001 and our own station row, connector badge, session summary and message list. Keep “Simulated preview · synthetic data · no live charger connection” visible. All data is bundled and browser-local; it cannot send charger commands.

1. Connect: boot request/result and connector Available update together.
2. Authorize: request/result and authorization progress update together.
3. Start: transaction begins and connector becomes Charging.
4. Meter: power/energy and matching messages update together.
5. Stop: final meter/transaction evidence appears and connector returns to Available.
6. Inspect: completed sample result links to frames; optional failed assertion opens its expected/actual evidence.

Provide Play/Pause, Step and Reset. Stop on completion. Respect reduced-motion preference: no automatic playback; show a coherent completed state with manually selectable steps and text. Short transitions explain changes; no essential information depends on motion. Announce stage changes without announcing every frame or moving focus.

## Operational screen layouts

Use the neutral canvas behind raised panels, subtle borders and restrained shadows. Keep the compact workspace header and visible environment switcher. Use blue for navigation selection and interactive emphasis, with #255C99 on #EDF5FF in light mode and #98C7FF on #23364B in dark mode. Reserve the dark primary action for the next task. Include text alongside status colors.

The overview counts only the loaded virtual stations. Distinguish Ready, Connecting, Check connection and Idle. The station counts filter the table and combine with name or ID search. The connection bar summarizes the same loaded records. Expose the first-page limit when another page exists. A filtered empty list offers a clear route back to All stations. The full inventory keeps its own server filters.

Run history filters the current page by execution state. Show the count per group and the number visible on this page. Keep cleanup and evidence gate separate from execution. A failed, timed-out or infrastructure-error run belongs in Needs review. The filter never changes the selected workspace or submits a run. Keep pagination and refresh available even for an empty filter.


Private route prefix remains `/w/:workspace/e/:environment`; preserve workspace/environment/target context, filters and evidence selection. Desktop navigation collapses on mobile. Frame drawers become full detail routes with a return link. Do not expose Routing/Roaming as active R0 areas.

| Screen | Content and action |
| --- | --- |
| Overview | Workspace and environment, loaded station counts by connection, searchable station table, fleet inventory, test runs and evidence links |
| Onboarding/create station | Environment → generic model/protocol → internal target → review; inline quota and field feedback |
| Charging/stations | Shared inventory components, search/filter, source, connection, connector state, protocol and last seen; avoid duplicate unexplained destinations |
| Station detail | Identity, connection/target, connectors, active/recent session and messages; run suite and filtered trace links |
| Suites/editor | Versioned suites, typed steps/assertions, validation before publication |
| Run configuration | Suite revision, station/target snapshot, seed and budgets visible together |
| Run list/detail | Cases → expected/actual → frames; verdict, cleanup and evidence completeness independent; permissioned cancel/export/run-again |
| Traces/frame | Correlated request/response, direction, timestamps, validation/redaction context and retained filters |
| Playground | Offline example/edit/validate/save in R0; no live send |
| Health | Internal path freshness, last evidence and investigation link |
| Settings | Role-aware access, approved target policy, limits, retention and audit |

Loading uses stable placeholders. Empty states explain the next permitted action. Errors retain inputs and provide recovery. Success reflects a confirmed result. Permission/quota restrictions explain the restriction without revealing inaccessible data. Distinguish paused display, disconnected stream, disconnected station, stale evidence and failed test. Live updates preserve focus/order. An incomplete capture is never a successful test verdict.

## Implementation order and acceptance

1. Reconcile approved decisions; pin dependencies and official protocol artifacts for affected work; verify Perry browser/native and PostgreSQL compatibility.
2. Build shared tokens/components and representative accessible forms/tables/detail panels.
3. Deliver the station → complete charge → run → assertion → frame → report path (S0/S1).
4. Build public pages and isolated synthetic preview from the same components (S2).
5. Complete R0 screens, recovery, retention, offline Playground and internal Health; attach runtime evidence before release.

Target WCAG 2.2 AA. Check keyboard first-run and evidence navigation, visible focus, labeled errors, screen-reader announcements, dialogs/focus return, contrast, reduced motion and 200% zoom. Check 360/768/1440 px layouts, narrow 320 px overflow and touch controls. Scroll code/tables within their own region. Verify pass/fail/empty/denied/disconnected states, no public-demo live requests and truthful CTA destinations. These are acceptance criteria, not completed results.

## Expanded screen planning

[Roadmap](96_development_roadmap.md) adds site/maps, fleet session/power, model/deployment jobs, visual workflows/case catalogs, proxy/roaming administration, developer clients, hosted account/apps/usage and AI investigation to the later screen plan. They use the shared neutral tokens with semantic status colors, source/context labels, unknown-data semantics, visible focus and complete state contracts. They do not enter active R0 navigation while unavailable. Fleet chat is visibly read-only; an operator assistant has a separate reviewed action proposal and confirmation flow.


## Screenshot-direction implementation checks

Verify shared light/dark tokens, neutral actions, keyboard focus, inline errors, sidebar groups and account placement. Review public homepage, real-data console and offline viewer at desktop and 390/320 px widths. Keep keyboard navigation, loading/error recovery, table/code scrolling and reduced-motion behavior. Actual 200% zoom remains a separate unexecuted acceptance item until verified in a browser; changing CSS dimensions does not establish zoom support.

## Offline protocol editing

The signed-in playground uses schema-derived required fields, collapsible optional fields and labelled nested JSON editors. Field/JSON synchronization is explicit; edits clear stale verdicts. Error summaries focus and link to the edited source, and long nested paths wrap at 320 pixels. Saved synthetic examples state that user input is unredacted and do not claim captured evidence or execution. Keep the private 28-request schema catalog distinct from the seven-action internal runtime and the public envelope-only synthetic preview.

DEV-033 checks supporting text on the selected surface, keyboard focus and control edges in each theme. Token arithmetic is supplementary to rendered/state review.

## Fleet inventory query and source states

The live inventory uses the shared neutral controls and table components. Source availability stays outside the scroll region and separates successful virtual records from unavailable physical/proxy sources and unknown counts. Unknown faults never receive a healthy/zero badge. Saved virtual topology and observed connection/last-seen remain distinct.

Unapplied filter changes disable paging and explain the displayed query. Successful explicit query/paging actions focus their status; source failure retains clearly stale rows/source summaries with exact Retry. History restoration and request generations prevent a delayed older response from overwriting the newer query or leaving controls locked. A same-scope detail-return link preserves filters. The 320px dark layout keeps document width bounded and horizontal data overflow in a named keyboard-focusable region. Complete AT/contrast/actual zoom/motion acceptance remains open.

## Site configuration, private preferences and location navigation

Use the same neutral tokens for compact site queries, revision-aware editing and explicit station selection. Missing coordinates retain the full list workflow; original offline grid clusters describe only loaded current-page sites. Offer an equivalent keyboard cluster index and named horizontally scrollable table. Source summaries identify unknown/unavailable managed inventory separately from zero matches.

Loading choices clears the explicit selection. Changing the station query invalidates old choices. Site archive errors retain edits and focus the guard; successful saves focus their status. Personal favorites use the human account's preference revision and never confer operational access. Preserve prior map/list/source observations as stale during a query outage; exact Retry replaces them only with an authorized successful observation. Focused desktop/320px dark checks passed; full AT/contrast/actual zoom/motion and complete role/state acceptance remain open.

## Session history and original measurements

Show whole matching retained-attempt counts separately from loaded-page counts. Preserve exact query context on session-detail return, and keep lifetime energy separate from the selected capture range. A scatter chart, accessible table and JSON inspector share the same original measurements; unknown power and price remain explicit and known zero remains visible. Capture/acknowledgment wall timestamps and supplied protocol timestamps are separate clocks. Never interpolate gaps or derive instantaneous power from energy/configured capacity.

Unapplied ranges disable export. An entitled download rechecks authority and refreshes chart/table/JSON from the same returned observation; the selected metric persists. Mobile detail navigation selects Sessions. Source outages retain visibly stale rows/denominators and an exact Retry. Frame links open and focus the original inline capture. Focused desktop/320px/theme/keyboard/download/recovery checks passed; complete pointer/AT/contrast/actual zoom/motion/roles/states remain open.

## Original simulator model selection

Keep original template review, unchanged saved-model creation and authored customization explicit. Label declared topology/power and physical Unverified status. Source attribution and an original schematic remain readable without an image dependency. Viewers inspect; authorized writers create with stable replay keys. Exact station prefill must fail closed if its model is unavailable. Read-only outages explain stale query results; creation outages preserve uncertain command identity. Focused desktop/320px/themes/keyboard/replay/handoff/recovery checks passed; full rendered acceptance remains open.

## Station investigation and observation prerequisites

Keep declared virtual configuration, current connection readiness and historical captures in labelled sections. Show normalization and unavailable device data explicitly; neither configured power nor a prior Accepted boot proves a physical/live state. Retain current versus original gates and metadata/evidence expiry separately. Exact run/session/log links preserve station scope.

Use a compact 20px investigation heading, 24px desktop and 16px mobile padding, wrapping refresh controls and a named keyboard-scrollable run table. Read-only users inspect without start controls. Source errors retain visibly stale results and exact Retry; explicit refresh/recovery focuses status. Focused native/browser desktop/light/dark/320px/recovery/navigation checks passed. Complete AT/contrast/actual zoom/motion/every-client/role/state acceptance remains open.

## Synthetic authorization and public disclosure order

Keep catalog review, immutable save, exact run selection and actual run-cache observations separate. Retain original request identity through an uncertain write and reload; lock editing until the original receipt is resolved. Source failure marks prior results stale, unavailable stores have Unknown counts, and read-only users receive inspection controls only. Alias rows and cache/journal tables have named keyboard-scrollable regions. Validation/save/review feedback focuses its actual status or heading.

At the collapsed public header, disclosure links follow their trigger in natural DOM/tab order. Desktop restores its original inline slot. Escape closes and returns trigger focus; a breakpoint change must not leave focus on a hidden control. Focused public Chrome 200% Tab/ShiftTab/Escape and reduced-motion preview checks passed. Automatic desktop-link-to-collapsed-trigger focus transfer was not deterministic in one observed transition and is not fully qualified. Private authorization desktop/light/dark/form recovery checks pass; 390px private review remains Not run because the requested override did not apply. Full accessibility acceptance remains open.

## Retrospective test tariffs and cost hierarchy

Tariff authoring, exact connector binding, authored arithmetic examples and retained-session calculations are explicit separate flows. Preserve original request identity across uncertain commits and reload; lock editing until the original receipt is resolved. Unknown sources retain null totals and plain reasons; a known rounded zero includes its quantity and rounding explanation.

Show the Known total and component breakdown before quantity/capture summaries. Collapse source-basis, component-state and exact-JSON inspectors by default. Keep long original fingerprints inside the 390px card, visually separate secondary summary text and keep wide arithmetic tables in named keyboard-scrollable regions. Use compact 20px panel headings, 24px desktop and 16px mobile padding and the existing neutral tokens. Focused actual 390px and 200% browser checks are recorded in DEV-053 evidence; complete AT/contrast/motion/roles/states acceptance remains open.

## Shared component baseline

The owner-approved standalone icon `apps/website/public/brand/ev-lab-icon-v2.png` is the product mark and favicon. It contains no lettering. The adjacent EV Lab name is a separate accessible brand label. Render the original alpha silhouette through a current-color mask for light/dark themes; do not recreate or substitute another mark.

Use the single EV Lab wordmark on the website, console, identity pages and offline viewer. The portal follows the system theme until the user selects a preference. Show a moon to switch to dark and a sun to switch to light. The separate Keycloak origin follows system appearance. The offline viewer stores its own preference.

### Account and organization setup

Sign-in combines a short product introduction, a dedicated access panel and links to the demo, the sample report and the quickstart. At widths up to 800 px, stack the access panel before the links. Show enabled providers only. Leave password entry and recovery to Keycloak. Use a single heading with a short introduction on workspace selection, invitations, organization setup and account settings. Center the content in a column up to 760 px wide. On the account page, group the signed-in name and email under Details and two-factor authentication under Security. Use thin row dividers, right-aligned values at desktop widths and stacked rows at 620 px and below. Keep profile edits and authenticator management in Keycloak. Use the current account response for all values.

On `/onboarding` use a single 512 px column with the EV Lab mark, theme control and sign out. Show four labelled progress segments for Organization, Workspace, Team and Finish. Mark the current step with `aria-current="step"` and move focus to its heading. At widths up to 480 px, wrap the progress indicator into two rows and stack email and role fields. Use the shared light and dark tokens, a full-width primary action and quiet secondary controls.

Keep labels visible above 44 px controls. Show errors beneath each associated field and focus the first invalid control. Validate names at 2–120 trimmed characters and accept two-letter country codes. Preserve the account-scoped draft and original request key across navigation and administrator MFA. After an uncertain create response, lock the submitted details and offer an explicit retry of the same request. On a confirmed validation error, return to the relevant step and allow corrections.

The Team step offers optional private invitation links. Show the recipient and role, make each link individually copyable and explain that the sender shares it privately. Finish shows the workspace address returned by the service and an Open workspace action. Use the current lab access model. Commercial plan selection and payment depend on D06.

Shared fields have 42px minimum height, 10px corners, visible neutral boundaries and labels; checkbox/radio controls remain compact rather than inheriting full-width text-input styling. Invalid fields pair semantic borders with text errors; disabled controls retain legible labels. Use native input/select/textarea/button elements, fieldset/legend for related choices, and associated labels/error descriptions. Placeholder text never replaces a label.

Dialogs use native modal dialog/showModal, an accessible heading, explicit close control, contained scrolling, 18px corners (16px on narrow screens), quiet backdrop and compact spacing. Preserve Escape, focus containment and return to the opener. Forms keep primary/secondary actions grouped and avoid closing on failed submission. Narrow dialogs remain inset and readable; larger inspection workflows may use an explicitly labelled full-screen variant. Never replace semantic controls with clickable generic divs.

Workspace navigation groups actual destinations into Operations, Testing, Evidence, Configuration and Workspace with consistent 18px decorative line icons, regular-weight labels, rounded selected rows and a bottom account control. Every available destination, including Offline trace replay, must appear in desktop and mobile navigation. Keep mobile/desktop labels and selected states aligned. Use EV Lab destinations and permissions.

Acceptance: inspect branded header/sidebar/favicon, representative text/JSON/checkbox fields, a modal open/close cycle, keyboard focus, light/dark themes and narrow layouts. Source/token checks are not a claim that every existing screen or assistive-technology combination is qualified.

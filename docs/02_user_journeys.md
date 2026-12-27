# User journeys and screen flows

**Description:** This document explains how visitors, engineers and administrators move through the platform to complete their work. It connects each journey to its screens, main actions, failure paths and expected outcome, with initial layouts for the main product views.

Status: Draft. Owner: Product/design. Workflow IDs below are canonical here. State models are in [data and lifecycles](07_data_and_lifecycles.md); routes are proposed contracts, not implemented screens.

## Journey register

| ID | Title | Description | Primary actor | Main flow and decision | Failure and recovery | Acceptance evidence |
| --- | --- | --- | --- | --- | --- | --- |
| WF-01 | Complete a first charging test | A first-time engineer uses the supplied environment, virtual station and reference backend to complete a charging test and inspect its evidence. The journey starts at the product site and retains the selected quickstart through sign-in. | CSMS engineer | Home → synthetic demo → Start testing → sign-in → seeded workspace/environment → choose 1.6J model/internal target → create station → boot → run seeded charge | Preserve safe quickstart intent through sign-in; invalid model stays editable; rejected boot opens response and retry settings; unavailable reference CSMS shows infrastructure failure | SCN-01; one transaction and complete trace, no external URL required |
| WF-02 | Investigate a failed release check | A QA engineer opens a failed check, compares expected and actual values and inspects its correlated messages. Returning to the run or list preserves the original selection and filters. | QA engineer | Run list with filters → run detail → failed case → expected vs actual → correlated frame drawer → return to same run/list filters | Missing frame shows evidence gap; forbidden deep link denies without metadata; expired session resumes after reauthorization | SCN-03; actionable failure, stable context |
| WF-03 | Connect and validate a physical lab charger | A lab operator registers an assigned charger and uses the approved reference or staging connection to inspect its behavior. Route review and rollback keep the device on one authorized command path. | Lab operator | Admin registers target and assigned lab charger → operator drafts route → reviewer approves → drain/apply → charger boot → inspect physical session | Unassigned device denied; bad destination blocked; upstream outage disconnected; rollback to approved prior revision after drain | SCN-06; single command path, immutable route evidence |
| WF-04 | Onboard a roaming partner | A CPO or eMSP integrator establishes a sandbox peer, validates the agreed modules and reviews Session and CDR evidence. Each step shows whether it succeeded, failed or is waiting on its counterpart. | CPO/eMSP integrator | Choose role and party → enroll peer → discover versions/endpoints → approve destinations → credential exchange → sync Locations/Tokens/Tariffs → Session → CDR → review | Incompatible version stops before exchange; page failure resumes checkpoint; callback acceptance waits for final result; rotation failure retains known state | SCN-07/08/13; module and final-outcome evidence |
| WF-05 | Cancel a run and inspect cleanup | An operator stops queued or active work and follows the resulting cleanup. The interface identifies released capacity and any physical or transaction state that still needs reconciliation. | Test operator | Open active run → confirm environment/target → cancel → watch cleanup → inspect terminal outcome | Queued cancellation avoids dispatch; active charge performs safe bounded stop; absent ack records uncertainty; restart reconciles leases | SCN-09; Cancelled plus independent cleanup status and reclaimed slot |
| WF-06 | Administer workspace access and limits | A workspace administrator invites members, approves test destinations and manages limits and retention. The journey makes denied changes, quota exhaustion and access revocation visible. | Workspace administrator | Settings → invite least-privileged member → enroll approved target → configure limits/retention → review audit | Last-admin removal denied; quota exhaustion visible before run; revocation invalidates sessions/exports | SCN-04/05/17; bounded delegated access |
| WF-07 | Compare builds or run a bounded load experiment | A performance engineer selects the approved targets and fixtures, reviews the comparison rules or workload budget and runs the experiment. The result explains differences, stop thresholds and recovery behavior. | Performance engineer | Choose approved simulated targets/fixtures → review normalization or load budget → run → compare evidence | Physical fan-out denied; missing budget rejected; threshold stops ramp and captures recovery | SCN-12/24; reproducible bounded result |
| WF-08 | Automate a released operation | A developer discovers a scoped API operation, authenticates through the selected client and follows its asynchronous result into console evidence. | Developer/CI owner | Choose operation/version → scoped token or CLI login → submit with idempotency → poll/watch → inspect/export result | Lost response recovers by operation ID; expired/revoked token or client mismatch fails explicitly | SCN-28/29; identical API/client result and denial evidence |
| WF-09 | Delegate an agent safely | A member grants one workspace and read scope, inspects tool results and optionally reviews an independently enabled action proposal. | Agent user/admin | Consent to workspace/read scope → discover/call → inspect evidence → optional bound confirmation → operation → revoke app | Read grant cannot call writes; changed target/expired confirmation denies dispatch | SCN-30/31/33; grant, confirmation, operation and revocation audit |
| WF-10 | Investigate a fleet question | An analyst asks a scoped question and verifies tables/charts against the cited station/session records. | Fleet analyst | Select scope/time → ask or clarify → cited answer → station/session/frame → follow-up → manage history | No data, stale values, query failure, budget exhaustion and revoked context explicit | SCN-32; valid citations, denominators and no cross-workspace data |
| WF-11 | Manage account and service usage | A hosted member manages personal sessions while an authorized administrator reviews workspace membership, usage and configured subscription changes. | Member/billing administrator | Sign in → personal or workspace settings → review scope/usage → configured plan portal → observe verified entitlement effect | Missing provider, stale role, duplicate billing event and deletion ownership conflict do not claim success | SCN-34/35; session/access and reconciled entitlement evidence |

## Route, action and state map

Only the authenticated console paths below begin `/w/:workspace/e/:environment`. Shared shell provides persistent switchers, breadcrumb, target/source labels, connection-stream state and permission-aware navigation. Every route rechecks membership on load and on mutation. R0 navigation includes Overview, Charging, Virtual Stations, Test Runs, Traces and Settings. R0 includes internal Health and offline Playground; live sends remain R1. Public Home, Features and Demo paths in the table do not use the workspace prefix. Add destinations to active navigation only when the release acceptance is met. Routing/Roaming and live playground are absent until released. No dead navigation placeholders.

| Screen / route | Requirement / primary action → next step | Loading / empty | Error / permission |
| --- | --- | --- | --- |
| Home `/` | FR-WEB-001/002/003; Start testing → onboarding; Try demo → `/demo` | Static content; preview loading label; sample unavailable message | Preview retry; public content needs no membership |
| Features `/product` | FR-WEB-001; explore capability → version page/demo/guide | Static sections; unverified coverage labeled planned | Missing evidence cannot become supported claim |
| Public demo `/demo` | FR-WEB-002; step/play/reset → sample report or onboarding | Initial boot step and clear sample label | Demo failure reset; no live send permission |
| Overview `/overview` | FR-WEB-003, FR-OBS-002; Run seeded check → configuration | Stable skeleton rows; first-run CTA | Target unavailable/Unknown/Stale explicit; viewer cannot run |
| Onboarding `/onboarding` | FR-WS-001, FR-SIM-001; select environment/model/target → station | Load allowed environments; seeded first choice | Denied membership recovery; form errors retain values |
| Charging `/charging` | FR-SIM-001/005; inspect inventory → station detail | Search/filter; no devices → create virtual station for operator | Physical/simulated labels always shown; creation restricted |
| Virtual stations `/stations` and `/stations/new` | FR-SIM-001/002; create/connect → station detail | Models and approved targets load; empty explains next action | Field errors; quota/target denial before submit |
| Station detail `/stations/:id` | FR-SIM-002/003; start suite → run configuration | State and trace loading separately; no session yet | Connection failed opens boot/transport reason; action permissions inline |
| Suites `/suites`, `/suites/:id/edit` | FR-RUN-001; edit typed steps/fixtures → validate/publish → run configuration | Seeded suite; no custom suites → create for Operator | Invalid step, unbounded matrix or unsupported action blocks publication; Viewer read-only |
| Run configuration `/runs/new` | FR-RUN-001/002; review snapshot and limits → start | Load suite revisions/fixtures; empty offers seeded suite | Input/authorization/quota errors retain draft |
| Run list/detail `/runs`, `/runs/:id` | FR-RUN-003/004, FR-OBS-001; inspect case → frame; cancel → cleanup | Stable rows and live updates; no runs → seeded run | Terminal verdict distinct from stream disconnect; cancel guarded by role |
| Traces `/traces?run=…` and `/frames/:id` | FR-OBS-001/003; inspect/filter/export → linked run | No frames yet vs filtered empty distinct | Capture gap, expired retention and denied export explicit |
| Settings `/settings` | FR-WS-002/003/004; members/targets/limits | Load current policy; no external targets is valid | Admin-only changes; revoked target blocks future run |
| Routing `/routes/:id` (R1) | FR-RTR-001/002; review/apply → live trace | Draft/unassigned state | Reviewer required; outage/drain/rollback progress |
| Roaming `/partners/:id` (R1) | FR-OCPI-001–005; next onboarding step → exchange evidence | No peers → enroll sandbox; waiting callback | Show exact failed step and last confirmed credential state |
| Playground `/playground` | FR-API-002; R0 validate/save offline → R1 authorized send | Choose supported schema; empty example | Invalid payload stays unsent; live action operator-only |
| Health `/health` | FR-OBS-002; inspect path → latest evidence | Unknown until evidence exists | Stale age and disconnected stream separately labeled |

## Low-fidelity layouts

Layouts indicate content hierarchy, not approved visual branding. Tables retain focused row order during live updates; narrow screens use cards/detail routes. Frame drawer becomes a full detail screen on mobile with a return link preserving query/filter state.

```text
HOME                               FEATURES
Logo Product Protocols Docs Plans   Same persistent public navigation
Testing outcome + coverage labels  Capability overview + scope labels
[Start testing] [Request demo]      Stations | Runs | Routing* | Roaming*
Interactive sample: [Play][Step]    Synthetic preview + relevant next action
Release example → sample report    Coverage links → developer quickstarts
Roaming example marked planned     * planned until acceptance
Developer quickstart + footer      Footer with console entry

OVERVIEW                           VIRTUAL STATION DETAIL
Workspace ▼ Environment ▼          Workspace ▼ Environment ▼
Nav | Environment + target status  Nav | Station name [SIMULATED] [1.6J]
    | [Run seeded check]               | Target + model revision
    | Recent runs: verdict/duration    | Connection | Connector | Session
    | Stations: source/last seen       | [Connect] [Run suite]
    | Unknown/Stale health detail      | Live trace + stream status

RUN RESULTS
Workspace ▼ Environment ▼
Run / suite revision / target / seed / elapsed / verdict
[Cancel if active] [Run again] [Export if permitted]
Cases and assertions | Expected vs actual
                     | Linked redacted frame + schema result
                     | Connection/transaction/source timestamps
Cleanup state and evidence completeness; return to preserved filters
```

UI acceptance includes keyboard-only first run, visible focus, field error association, reduced motion, screen-reader announcements without focus theft, 360 px and 1440 px layouts, accessible tables and status labels. See NFR-04 and SCN-25.

## Later page families and shared interaction contract

The expanded screen plan is in [the development roadmap](96_development_roadmap.md). Proposed families include site/map and session/power pages; catalog/deployment jobs; workflow/case editors; proxy backend/device/profile/session controls; roaming Catalog/sync/delivery/workflow/generator; account/security/apps/credentials; usage/subscriptions; and read-only fleet chat plus a separately enabled operator panel. Add no route to active R0 navigation merely because it is documented. Each released page needs loading, empty, partial/stale, error, denied, confirmed-success and recovery states, preserved list/query context and a mobile keyboard-accessible alternative.

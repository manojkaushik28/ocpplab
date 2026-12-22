# User journeys and screen contract

Status: Draft. Owner: Product/design. Workflow IDs below are canonical here. State models are in [data and lifecycles](07_data_and_lifecycles.md); routes are proposed contracts, not implemented screens.

## Journey register

| ID / actor / goal | Happy path and decision | Failure branch and recovery | Evidence / outcome |
| --- | --- | --- | --- |
| WF-01 / first-time CSMS engineer / first charge | Home → synthetic demo → Start testing → sign-in → seeded workspace/environment → choose 1.6J model/internal target → create station → boot → run seeded charge | Preserve safe quickstart intent through sign-in; invalid model stays editable; rejected boot opens response and retry settings; unavailable reference CSMS shows infrastructure failure | SCN-01; one transaction and complete trace, no external URL required |
| WF-02 / QA engineer / failed release check | Run list with filters → run detail → failed case → expected vs actual → correlated frame drawer → return to same run/list filters | Missing frame shows evidence gap; forbidden deep link denies without metadata; expired session resumes after reauthorization | SCN-03; actionable failure, stable context |
| WF-03 / lab operator / physical onboarding | Admin registers target and assigned lab charger → operator drafts route → reviewer approves → drain/apply → charger boot → inspect physical session | Unassigned device denied; bad destination blocked; upstream outage disconnected; rollback to approved prior revision after drain | SCN-06; single command path, immutable route evidence |
| WF-04 / CPO/eMSP integrator / sandbox onboarding | Choose role and party → enroll peer → discover versions/endpoints → approve destinations → credential exchange → sync Locations/Tokens/Tariffs → Session → CDR → review | Incompatible version stops before exchange; page failure resumes checkpoint; callback acceptance waits for final result; rotation failure retains known state | SCN-07/08/13; module and final-outcome evidence |
| WF-05 / operator / cancel run | Open active run → confirm environment/target → cancel → watch cleanup → inspect terminal outcome | Queued cancellation avoids dispatch; active charge performs safe bounded stop; absent ack records uncertainty; restart reconciles leases | SCN-09; Cancelled plus independent cleanup status and reclaimed slot |
| WF-06 / administrator / manage workspace | Settings → invite least-privileged member → enroll approved target → configure limits/retention → review audit | Last-admin removal denied; quota exhaustion visible before run; revocation invalidates sessions/exports | SCN-04/05/17; bounded delegated access |
| WF-07 / performance engineer / compare or load | Choose approved simulated targets/fixtures → review normalization or load budget → run → compare evidence | Physical fan-out denied; missing budget rejected; threshold stops ramp and captures recovery | SCN-12/24; reproducible bounded result |

## Route, action and state map

All console paths below begin `/w/:workspace/e/:environment`. Shared shell provides persistent switchers, breadcrumb, target/source labels, connection-stream state and permission-aware navigation. Every route rechecks membership on load and on mutation. R0 navigation includes Overview, Charging, Virtual Stations, Test Runs, Traces and Settings. Health may appear when internal observations are usable. Routing/Roaming and live playground are absent until released. No dead navigation placeholders.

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
| Run configuration `/runs/new` | FR-RUN-001/002; review snapshot and limits → start | Load suite revisions/fixtures; empty offers seeded suite | Input/authorization/quota errors retain draft |
| Run list/detail `/runs`, `/runs/:id` | FR-RUN-003/004, FR-OBS-001; inspect case → frame; cancel → cleanup | Stable rows and live updates; no runs → seeded run | Terminal verdict distinct from stream disconnect; cancel guarded by role |
| Traces `/traces?run=…` and `/frames/:id` | FR-OBS-001/003; inspect/filter/export → linked run | No frames yet vs filtered empty distinct | Capture gap, expired retention and denied export explicit |
| Settings `/settings` | FR-WS-002/003/004; members/targets/limits | Load current policy; no external targets is valid | Admin-only changes; revoked target blocks future run |
| Routing `/routes/:id` (R1) | FR-RTR-001/002; review/apply → live trace | Draft/unassigned state | Reviewer required; outage/drain/rollback progress |
| Roaming `/partners/:id` (R1) | FR-OCPI-001–005; next onboarding step → exchange evidence | No peers → enroll sandbox; waiting callback | Show exact failed step and last confirmed credential state |
| Playground `/playground` | FR-API-002; validate offline → R1 authorized send | Choose supported schema; empty example | Invalid payload stays unsent; live action operator-only |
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

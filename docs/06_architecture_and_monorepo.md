# System architecture and monorepo design

**Description:** This document explains the proposed system components, their responsibilities and the contracts between them. It also describes repository boundaries, tooling choices and build dependencies that must be agreed before application implementation.

Status: Perry selected by the user; Browser-first R0 delivery is approved; DEC-02 remains open for complementary dependency choices and version pins. Owner: Engineering lead. The repository now includes a website/synthetic console UI foundation, npm lockfile and Perry compatibility probes. A native local API foundation exists; the complete control API, runner and R0 acceptance remain unfinished. No Moonrepo configuration is selected. Docker Compose on one server is approved as the first hosted deployment model; no deployment has been implemented or operated.

## System context and boundaries

```mermaid
flowchart LR
  Visitor[Public visitor] --> Website[Website and isolated synthetic demo]
  Member[Member or service identity] --> Console[Console or CLI]
  Console --> API[Permissioned control API]
  API --> Store[(Scoped relational data and evidence objects)]
  API --> Jobs[Durable jobs and leases]
  Jobs --> Runner[Scenario runner and simulation]
  Runner --> Ref[Internal reference CSMS]
  Runner -. R1 approved only .-> Target[Enrolled staging CSMS or OCPI peer]
  Lab[Assigned lab charger] -. R1 .-> Route[Reviewed pass-through]
  Route -. one upstream .-> Target
  Runner --> Evidence[Redaction and evidence ingestion]
  Route --> Evidence
  Evidence --> Store
```

R0 deployable processes: website, console, API and runner. Reference CSMS is a runner component reached through local protocol transport; it is a test implementation, not a production service. Durable relational state and evidence blobs may share a local volume under separate scoped prefixes. R1 pass-through becomes a distinct process only after route/connection ownership review; private runner is R2. Public demo executes bundled synthetic state in-browser without live API actions.

## Selected compiler and remaining stack choices

The user selected **Perry** on 2026-12-22. Application code will use TypeScript with the Perry toolchain. The user reaffirmed on 2026-12-22 that native backend API/runner services must also use Perry and that compatibility investigation comes first. The proposed Node.js product backend was declined; existing Node-based tooling/tests remain development tools. The earlier React/Next.js proposal is not an accepted implementation choice. The public website and console will be browser-first in R0; native desktop clients are deferred. PostgreSQL is approved for persistent application state. Complementary libraries, package tooling and exact version pins remain open under DEC-02.

Perry documents native executable targets and a browser Web/WASM target. The selected product target must be checked against the pinned compiler and its actual supported browser/platform versions; a native binary and a browser build have different deployment and API-access boundaries. [Official Perry documentation](https://docs.perryts.com/), [platform overview](https://docs.perryts.com/platforms/overview.html).

Before the first application slice, verify a minimal HTTP endpoint, OCPP-J WebSocket request/response correlation, selected database persistence, explicit runtime schema validation, timeout/cancellation and the chosen UI target with that compiler version. Use established TLS/identity libraries through their supported interfaces. A claimed npm compatibility list is not evidence that our complete dependency graph works. The language/runtime limitations also require review of schema validators that generate code dynamically; TypeScript annotations alone do not validate protocol payloads. [Official Perry limitations](https://docs.perryts.com/language/limitations.html).

These are functional compatibility checks, not a change to the approved protocol coverage. No physical, external or new platform target is implied by choosing the compiler. PostgreSQL was approved by the user on 2026-12-22; exact server/client versions and package tooling remain to be pinned. Other storage technologies are not selected by that approval. Concrete install/build commands and cache inputs will include the pinned Perry version, target, compiler flags, schemas and selected dependency lockfile.

| Owning path (proposed) | Boundary and interface |
| --- | --- |
| apps/website | Public pages/customer docs/demo; consumes approved coverage projection, never internal requirements wholesale |
| apps/console | Authenticated workspace UI; consumes same versioned API as automation |
| apps/api | Identity, membership, targets, quotas, run admission, event/query/export API and audit |
| apps/runner | Job lease, suite engine, simulated clock, station model and reference CSMS; writes through scoped evidence adapter |
| packages/ocpp | Edition-specific schema adapters, OCPP-J framing/correlation and reviewed action handlers |
| packages/ocpi (R1) | Peer/module/version adapters and contract validation, not enabled in R0 |
| packages/contracts | API/event schemas and generated types; no database internals exposed |
| packages/ui | Accessible shared primitives and replaceable original design tokens |
| packages/test-fixtures | Synthetic model/suite/trace/golden fixtures with deterministic manifest |
| docs | Canonical requirements and acceptance. No external benchmark assets or research trail |

## Integration contracts and ownership

[Automation spec](specs/automation.md) owns HTTP/events; [data](07_data_and_lifecycles.md) owns identifiers/lifecycles; each domain owns functional rules. API transaction commits run admission + usage reservation + outbox event atomically. Runner claims one lease epoch; stale workers cannot commit later effects. Events deliver at least once; durable consumers dedupe by event ID. Relational state is authoritative; search index and projections are rebuildable. Evidence capture is redacted before durable persistence. Transport ingress carries connection epoch, sequence, scope, run and target revision; runner never chooses tenant scope from a frame payload.

## Task graph and local commands

Choose one package manager/lockfile and pin runtime/tool versions in approved configuration. Root commands must be `dev`, `lint`, `typecheck`, `test`, `build`, `test:e2e` and `docs:check`, invoked through the selected package manager. Root `dev` starts storage/API/runner/console/site and seeds synthetic data once. The first slice must document exact install/seed/dev/verify commands and `.env.example` placeholders, never credentials.

Dependencies: contracts → protocol adapters/test fixtures → API/runner → console; UI → website/console; published coverage projection → website. Build checks contracts/types before dependents. Cache inputs include source, config, lockfile, runtime/compiler version and approved public build settings; outputs include dist artifacts and generated types. Cache lint/typecheck/unit tests only when deterministic. Dev, migrations, seed, network integration, e2e with mutable state, protocol verification and deployment are uncached. No secrets or private traces in shared caches. Affected-project checks include reverse dependencies; CI runs broader checks for contract/schema/lockfile changes. Use Moonrepo only if DEC-02 explicitly selects it; “monorepo” does not mandate a tool.

Risks: prototype-only identity could mislead users about authentication; keep development identities explicit and reject them outside local mode. Large captures need bounded buffers and evidence-gap reporting. Schema redistribution must pass license review. New deployable services must justify ownership, failure recovery and operational cost before creation.

## Documentation tooling versus product services

The offline viewer under `docs/_viewer` is documentation tooling and does not select the application stack or expose a CSMS/API. Its Python builder and browser script are already present; application paths above remain proposals. R0 control-service implementation must supply the complete discovery/mutation surface in the automation spec, plus schema fixtures and redaction-before-storage evidence. An internal reference loop needs no public listener. R1 direct lab ingress and pass-through have separate, explicitly enrolled network boundaries; customer-network runners remain R2.

Fixture logical time controls internal simulation only. Outbound real-network and physical-device timing uses wall time; the engine records both. The evidence ingestion adapter validates the original wire object in volatile memory, then redacts and persists the original validation verdict separately from the transformed display payload. The relational outbox/lease model cannot guarantee exactly-once external physical effects; ambiguous sends are reconciled, not automatically repeated.

## Initial local identity mode

R0 local development uses the user-approved seeded Admin, Engineer and Viewer identities. These map to Administrator, Operator and Viewer permissions and remain scoped through the same control API as future authenticated users. The development identity selector is disabled outside explicit local mode; hosted sign-in must be implemented before any remote exposure.

## Persistent application storage

Use the user-approved PostgreSQL database for workspace membership, target and suite revisions, run snapshots/results, job leases, reservations, audit metadata and durable event/outbox state. The evidence-object interface remains separate: local files may hold redacted artifacts under scoped references, without treating that as a second authoritative application database. PostgreSQL compatibility checks must cover the actual Perry client behavior needed by S0/S1. No ORM or database hosting service is implied.

## Initial UI host integration

The first implementation uses Python build tooling for semantic static public pages, shared CSS tokens, a TypeScript DOM bridge and a Perry-compiled WASM workflow state engine. The bridge supplies numeric FFI functions and never grants the synthetic demo access to live transports. The pinned compiler emits a global widget CSS reset even for a numerical-FFI app; the asset builder excludes that widget-only reset with an asserted marker so it cannot disable host-page scrolling. All generated output stays under ignored dist/. The loopback asset preview is development tooling, not a replacement application API.

Native PostgreSQL queries/rollback passed on the isolated synthetic cluster. Native HTTP now works after qualifying modern LLVM object tools. Local console/API station persistence is implemented; the runner and full authenticated control surface are not accepted as complete R0. No new product runtime is introduced. Public console examples use `/demo/workspace/*`, synthetic browser-session fixtures and explicit labels; the opt-in local stack also serves API-backed `/w/pilot/e/local` Overview/Stations screens; other private sections remain unavailable. See [implementation status](94_implementation_status.md).

## Expanded logical boundaries

The public review adds detailed logical contracts, not new deployable services by default. Developer operation metadata generates docs/CLI/SDK/MCP descriptions; all clients call the same scoped control API. Fleet/site/session projections remain source-labeled. Workflow editor and declarative files share one versioned schema. Roaming delivery queues preserve object/peer revisions and independent outcomes. Read-only analytics uses scoped constrained queries rather than an unrestricted model/database connection; action tools are a separate confirmed interface. Commercial usage/entitlement events cannot grant workspace access. Optional booking/energy adapters have distinct capability/standard gates.

Prepare packages only when their owning roadmap package starts: contracts/codegen, developer clients/tools, model/catalog fixtures, workflow schemas, scoped analytics, delivery/usage projections and optional extension adapters. Do not introduce 13 services for 13 documentation domains. PostgreSQL remains authoritative for scoped metadata/jobs/outbox; browser synthetic examples remain outside that application database. [Roadmap](96_development_roadmap.md) owns dependency order and compatible artifact/client generation requirements.

## Selected hosted identity service

The user selected self-hosted Keycloak on 2026-12-22, after comparing Ory, Kanidm and other alternatives. Run it as a separate identity service and use supported OpenID Connect interfaces from the Perry application boundary. Keycloak handles registration, authentication and account lifecycle; the Perry API authorizes current workspace membership and every private resource/action. Bind account mappings to the validated issuer and subject; matching an email or accepting a user-supplied workspace/role claim does not confer tenant access. Exact versions, client-library compatibility, sign-in policy, deployment topology and operational readiness still require qualification. See the [identity comparison and acceptance plan](13_identity_service_comparison.md). No real identity integration exists yet.

## Approved first hosted topology

Docker Compose on one server is the user-selected initial hosted delivery model. Keep the logical identity, API, runner, persistence and reference-CSMS boundaries even when co-located. This does not resolve native Perry HTTP/WebSocket compatibility or constitute deployment evidence. Server maintenance/failure can interrupt the service; qualify off-host recovery and resource contention before release. AWS in India is selected for future hosting; compute service, account/server identification, exact region, sizing and later scaling are deferred. Local R0 is the current delivery priority; hosted readiness is not a local development gate. See the [deployment plan](11_deployment_and_operations.md).

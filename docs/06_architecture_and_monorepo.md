# Architecture and monorepo

Status: Proposal; DEC-02 blocks stack selection. Owner: Engineering lead. Existing repository has LICENSE and .gitignore, no application, lockfile, Moonrepo configuration or approved deployment topology.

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

## Proposed stack decision

Candidate A: TypeScript throughout, React-based website/console, Node API/runner, PostgreSQL, local filesystem evidence storage with object-store interface. Candidate B: TypeScript UI with Python API/runner and PostgreSQL. A reduces cross-language contract duplication; B may suit existing protocol expertise. Neither is selected. Adopt established WebSocket/HTTP, TLS, identity and schema-validation libraries after license/maintenance review; no custom security primitives. Framework/runtime versions and package manager must be pinned by DEC-02 before scaffolding. A JavaScript-oriented .gitignore alone is not a stack decision.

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

## Task graph and local commands (contracts, not executable today)

Choose one package manager/lockfile and pin runtime/tool versions in approved configuration. Root commands must be `dev`, `lint`, `typecheck`, `test`, `build`, `test:e2e` and `docs:check`, invoked through the selected package manager. Root `dev` starts storage/API/runner/console/site and seeds synthetic data once. The first slice must document exact install/seed/dev/verify commands and `.env.example` placeholders, never credentials.

Dependencies: contracts → protocol adapters/test fixtures → API/runner → console; UI → website/console; published coverage projection → website. Build checks contracts/types before dependents. Cache inputs include source, config, lockfile, runtime/compiler version and approved public build settings; outputs include dist artifacts and generated types. Cache lint/typecheck/unit tests only when deterministic. Dev, migrations, seed, network integration, e2e with mutable state, protocol verification and deployment are uncached. No secrets or private traces in shared caches. Affected-project checks include reverse dependencies; CI runs broader checks for contract/schema/lockfile changes. Use Moonrepo only if DEC-02 explicitly selects it; “monorepo” does not mandate a tool.

Risks: prototype-only identity could mislead users about authentication; keep development identities explicit and reject them outside local mode. Large captures need bounded buffers and evidence-gap reporting. Schema redistribution must pass license review. New deployable services must justify ownership, failure recovery and operational cost before creation.

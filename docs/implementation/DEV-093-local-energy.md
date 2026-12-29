# DEV-093 — Local EV arrival and energy-sharing candidate

The local EV planner implements the offline plan and timeline in FR-SIM-007. It uses a saved virtual topology snapshot and a page-only plan.

## Run a local simulation

Open **Fleet inventory** at `/w/{workspaceId}/e/{environmentId}/stations` as an Operator or Administrator. Create an active site and assign up to ten simulated stations with saved connector mappings and internal targets. For a legacy model without saved topology, create a current virtual model and use that revision for the station configurations.

Expand **Simulate EV arrivals and site power**, choose the site and confirm the snapshot. Enter a site limit in watts, a seed, a duration and a step in seconds. Add a vehicle for each connector. Specify arrival, spread, departure, battery capacity, initial and target energy, maximum power and a charging curve. A single segment such as `0:1000` means a 1,000 W demand from zero state of charge.

For two simultaneous arrivals, use a 1,000 W site limit and a 120-second horizon with 60-second steps. Give both vehicles a 50,000 Wh battery, zero initial energy, 40,000 Wh target, zero arrival and spread, departure at 120 seconds and a 1,000 W limit. On two connectors rated for at least 1,000 W each, **Simulate locally** shows 2,000 W requested and 1,000 W allocated. The first interval delivers 60,000 simulated watt-seconds. Use the slider or next and previous buttons to inspect each interval.

Changing inputs clears the result. Refreshing the site or closing the panel clears the plan. The [browser and database checks](../planning/evidence/dev093-local-energy.json) verified this flow with development accounts, including no simulation requests and zero runs.

## Recover a changed site

In the [native API and Chrome check](../planning/evidence/dev093-native-energy-recovery.json),
a disposable Keycloak MFA administrator selected a site with two virtual
stations. The first inventory read failed. During the next read, an
authorized site edit changed the revision. Both attempts kept the planner
closed. **Refresh site snapshot** then loaded the current revision.

The two-EV simulation allocated 1,000 W of 2,000 W requested and delivered
60,000 watt-seconds in the first minute. The timeline advanced at 375 px.
Changing an input cleared the result. The browser sent zero API requests
during simulation. Both stations stayed NeverConnected and no run started.

## Mount API

```ts
import {mountEnergySimulation} from './energy_simulation.js';
const controller = mountEnergySimulation(container, {
  scopeKey, // current workspace/environment identity supplied by the outer panel
  access: 'Planner', // Planner | ReadOnly | Denied | Unavailable | Stale
  snapshotAt, // canonical UTC ISO string, shown verbatim
  site: {id, revision, label}, // or null when unavailable
  connectors: [{id, label, limitW}], // explicitly selected saved simulated topology
  initialPlan // optional; exact local plan, never an executable device plan
});
controller.readPlan();
controller.simulate();
controller.setContext(nextContext); // clears the old draft and result
controller.dispose();
```

`EnergySimulationContext`, `EnergyPlanningAccess` and `EnergySimulationController` are exported from the console module. IDs use64-character bounded ASCII identifiers (`A-Z`, `a-z`, digits, dot, underscore, hyphen; first character alphanumeric). The outer panel supplies only its authorized saved simulated topology/internal-target snapshot, labels recorded connection state separately and owns refresh. A virtual station need not be online. This component never promotes a snapshot into traffic permission. More than10 selected connectors is an error; it does not choose a passing subset. Imported plans may lower connector caps but cannot exceed/substitute snapshot connectors.

Planner mode provides explicit site power, seed, logical horizon/step and editable EV arrival/energy/curve rows. ReadOnly uses only the supplied immutable original plan. Denied, Stale and Unavailable cannot calculate a result. Context changes discard old local state; no storage or network callback exists. The component includes a manual interval scrubber, previous/next buttons, exact numeric tables, target outcomes and a step-shaped visual summary. There is no autoplay. Inputs have labels, tables have captions, feedback is announced and invalid submission receives focus without erasing input. Shared neutral layout/table-scroll classes are reused; no global/scoped CSS changes are required.

## Closed logical model

`packages/contracts/energy_simulation.ts` exports `parseEnergyPlan`, `simulateEnergyPlan`, their readonly DTOs, revision strings and `EnergyPlanError`. Plans use `local-ev-energy-plan@1`, `flow: ChargeOnly`, unsigned32-bit seed, integer seconds, watts and watt-hours. Power/duration limits are explicit inputs. The seeded LCG is a reproducibility tool, not cryptographic randomness or an empirical arrival distribution. EVs are canonicalized by ID before seeded offsets/tie priorities; input row order does not change results.

A connector serves one eligible EV at a time, ordered by seeded arrival and deterministic tie priority. Other EVs wait. The site uses integer max-min allocation after EV/curve/connector caps; a stable tie order assigns any one-watt remainder. Queued EVs do not demand power on an already occupied connector. Energy is exact integer watt-seconds (`1 Wh = 3600 Ws`); no efficiency/loss, thermal, voltage or bidirectional/DER model is implied. Initial/target energy are whole Wh within battery capacity. Piecewise curve thresholds use SOC basis points and must map exactly to whole watt-seconds; unsupported fractional boundaries are rejected, never silently rounded.

The logical interval splits at arrivals, departures, regular steps and curve/target boundaries. A fractional final charging second is conservatively clamped to the boundary and leaves unused allocation; there is no sub-second redistribution. SOC display is truncated to0.01%; exact battery/delivered watt-seconds remain available. Departures stop charging and unmet targets remain explicitly Unmet. An empty plan is Empty, never a charging success.

Technical computation bounds are64 KiB input,10 vehicles,10 connectors,8 curve segments per EV,24 hours of logical time and2048 intervals. Power/capacity values are bounded at1,000,000 W/Wh so all products and sums remain safe integers. A conservative preflight work bound accounts for all event cuts; excess plans are rejected, not truncated. The24-hour logical horizon does not extend the actual five-minute run or any current execution/capacity budget. These computation bounds are not deployment allowances.

Every result is `OfflineLogicalSimulation`, includes engine/plan seed and units, and reports `measuredPowerW: null` and `protocolDispatch: false`. Requested/allocated watts, simulated delivered energy and measured power are separate concepts. No physical, version-specific smart charging, DER, billing, certification or real charger outcome is claimed.

## Focused verification

Reproduce with `python3 tests/energy_simulation_test.py` using the existing pinned Node22 tooling and closed esbuild graph. The suite uses the actual engine and actual component handlers, with controlled DOM ports. It checks35 cases: known sharing/integration results, queues, arrivals/departures, charging curves, exact target clamp, deterministic seeds/canonical order, immutable results, rejection of malformed/coerced/accessor/unsupported/unbounded inputs,100 original generated-plan invariant checks, context/connector isolation, readonly/manual timeline behavior, input preservation and zero fetch/socket attempts. Product source transforms: zero. The builder refuses any module outside the exact two product modules and three fixture modules. Both owned build/test groups are bounded at15 seconds with the existing1 GiB disk floor and conservative cleanup helper.

The first suite passed35/35 in0.477 seconds including the build. Global TypeScript is checked separately. This is functional Node/browser-component tooling, not a performance result. Real browser keyboard/screen-reader/200% zoom/mobile/reduced-motion acceptance, mounted current-authority snapshots, durable storage, native backend compatibility, protocol profiles and real measurements remain Not run or separate Root-owned gates. No service or native build is part of this slice.

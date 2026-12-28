# DEV-093 — Local EV arrival and energy-sharing candidate

Base: `3a64611`, isolated branch `codex/dev093-local-energy`. This slice implements the bounded offline plan/timeline in FR-SIM-007. It does not mount routes, persist a plan, connect a station, issue an OCPP command or measure power. Shared discovery, current authority, scoped snapshot selection and later integration remain Root-owned.

## Mount API

```ts
import {mountEnergySimulation} from './energy_simulation';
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

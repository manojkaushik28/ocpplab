# Read and preview local test tariffs with the SDKs

Use the executable [Python](../../packages/clients/examples/test_tariffs.py) or
[TypeScript](../../packages/clients/examples/test_tariffs.ts) functions with an
already configured local SDK client. Importing them performs no requests or
credential lookup. This is the existing **StationTest / OCPP 1.6J** arithmetic
subset, not a bill, tax advice, agreed-at-start pricing or an OCPI exchange.
ProxyTest/RoamingTest adapters and real charging are outside this workflow.

Each request needs current **read** authority in the selected workspace and
environment and its exact operation: `testtariffs.list`, `testtariffs.get`,
`testtariffs.preview` or `sessioncost.preview`. Select only the functions you need
when issuing a dedicated, explicitly expiring credential through Developer access.
These examples require no write or export grant. Existing API membership, role,
source-retention and operation checks remain decisive on **every** call; response
metadata and an earlier successful read never confer access. Keep credentials,
full observations and response bodies out of logs or model prompts.

## Select a saved immutable revision

Pass `scope = {'workspaceId': workspace_id, 'environmentId': environment_id}` in
Python, or `{workspaceId, environmentId}` in TypeScript, from the same explicit
configuration used to create `lab`. It only checks response binding, not grants.

```python
from test_tariffs import list_local_tariffs, inspect_tariff

window = list_local_tariffs(lab, scope, query='')
# This is one window, up to 200 items. Preserve matchedCount and truncated.
# Select an actual original revisionId deliberately, not an inferred "latest".
tariff = inspect_tariff(lab, scope, original_revision_id)
```

```typescript
import {listLocalTariffs, inspectTariff} from './test_tariffs.js';

const window = await listLocalTariffs(lab, scope, '', signal);
const tariff = await inspectTariff(lab, scope, originalRevisionId, signal);
```

The list has no cursor. Do not loop a truncated window as if it were another page
or claim a complete inventory. Detail binds the returned original revision and
WorkspaceTest scope. Retired revisions and `currentHead=false` remain readable
history, not permission to create a current association or a substitute tariff.

## Preview explicit authored quantities

Supply a complete definition with `format='local-test-tariff@1'`, name,
description, `store='StationTest'`, `protocol='OCPP 1.6J'`, explicit `currency`
(INR/USD/EUR), UTC `validFrom`, explicit `validUntil` (or null), components,
`tax={mode:'Exclusive',basisPoints:...}` and
`calculationRevision='local-test-cost@1'`. These are test parameters chosen by the
caller; the examples install no pricing or tax defaults.

```python
from test_tariffs import preview_authored_tariff, definitive_total

# definition can be the exact definition from the selected saved tariff above.
preview = preview_authored_tariff(lab, tariff['definition'],
                                  {'energyWh': '1500', 'elapsedMs': '90000'})
total_text = definitive_total(preview)  # Original decimal string, never float.
assert preview['persisted'] is False and preview['dispatched'] is False
```

```typescript
import {previewAuthoredTariff, definitiveTotal} from './test_tariffs.js';

// Supply a reviewed complete definition. Keep rates as strings, not JSON numbers.
const preview = await previewAuthoredTariff(lab, tariff.definition,
  {energyWh: '1500', elapsedMs: '90000'}, signal);
const totalText = definitiveTotal(preview); // string, never Number/parseFloat.
```

Energy rates are currency/kWh, ElapsedTime rates currency/hour, Flat rates
currency/session. With explicit rates `'8.500000'`, `'60'`, `'1'` and exclusive tax
1800 basis points, these quantities yield subtotal `'15.25'`, tax `'2.75'` and
total `'18.00'`. The server may normalize rate text to `'8.5'`. Each component is
rounded HalfUp to minor units first, then summed; exclusive tax is rounded once.
Do not duplicate calculation with binary floats, recompute from a display total,
or apply locale rounding. A line tie can matter: 100 Wh at `'0.05'` plus Flat
`'0.005'`, with explicit zero tax, is `'0.02'` after per-line rounding.

The functions copy the original body before a credential callback, retain decimal
strings (including totals beyond safe JavaScript integer precision), and verify
selected response fields and amount/minor string representation. They are not a
complete schema validator or an independent eligibility/arithmetic proof. The API
still enforces the full definition, precision and calculation bounds. Missing
configured quantities are a validation error, never an inserted zero. Each preview
is one read-classified POST with no idempotency key; it saves no tariff, association
or estimate and dispatches no protocol command.

## Preserve Unknown in retained-session previews

Select the original `runUUID.startRequestSequence` session-attempt identity.
A protocol transaction ID is not interchangeable. Choose an exact existing
association revision explicitly, or keep null to ask for an unassociated preview.

```python
from test_tariffs import preview_session_cost, definitive_total

observed = preview_session_cost(lab, scope, original_session_id,
                                association_revision_id=None)
if definitive_total(observed) is None:
    unknown_reasons = observed['reasonCodes']  # Render safely as text, not a price.
```

```typescript
import {previewSessionCost, definitiveTotal} from './test_tariffs.js';

const observed = await previewSessionCost(lab, scope, originalSessionId, null, signal);
const total = definitiveTotal(observed); // null for Unknown, not '0.00'.
```

`{associationRevisionId:null}` is sent explicitly; `NO_ASSOCIATION` is Unknown.
Selecting a real association instead still requires current source/association
eligibility. Missing energy, incomplete source, validity boundaries and other
reasons can keep the definitive subtotal/tax/total unavailable. Preserve the
returned reason codes and components. A partial Known Flat line is not a total;
`NotConfigured` is distinct from Known zero. A genuine Known `'0.00'` is an exact
test calculation, not a claim of free charging. The response's source remains
Simulated/RetrospectiveTest and does not promote the original run gate.

HTTP 401/403, absent resources, expired evidence and dependency errors remain the
original SDK errors. Transport uncertainty also propagates. There is no retry,
automatic association, latest-price fallback, save or dispatch. Stop on revoked
access; review current scope explicitly before a separate request. TypeScript
accepts the SDK's existing AbortSignal; Python uses its existing bounded
synchronous request timeout, without a claim of instantaneous cancellation.

## Reproduce the controlled examples

From the dependency-linked checkout, run
`python3 -I -B tests/tariff_sdk_examples_test.py`. It runs strict TypeScript, a
closed actual-SDK/pure-contract bundle and Python/TypeScript controlled transports.
The same original pure tariff contract supplies the decimal vectors. Tests cover
half-up ties, large strings, known zero versus Unknown, partial lines, exact
scope/revision binding, truncation, malformed responses and rejection without
fallback. No server, current IAM, PostgreSQL, installed package, provider or native
runtime is executed. Earlier DEV-053 native/account proofs and the broader
Partial acceptance in [the tariff contract](../73_test_tariff_cost_contract.md)
retain their original scope; this small example proof does not replace them.

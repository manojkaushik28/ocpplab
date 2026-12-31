# Inspect an original virtual model template with the SDKs

Use the executable [Python](../../packages/clients/examples/model_catalog.py) and
[TypeScript](../../packages/clients/examples/model_catalog.ts) functions with an
already configured local SDK client. Copy the chosen example module beside your
caller and make its SDK available. Importing it performs no request, credential
lookup, model creation, prefill persistence or activation.

This workflow requires current **read** authority and the exact operations
**`modelcatalog.list`** and **`modelcatalog.get`** in your selected workspace and
environment. Select only the functions needed in your existing approved client
configuration. The example creates no credentials or grants. Responses have no
scope echo: the actual SDK URL carries scope and the server enforces current
operation/membership authority on each request. Prior metadata grants nothing.

## Discover a finite filtered revision

```python
from model_catalog import list_original_models, inspect_original_model

catalog = list_original_models(lab, {'kind': 'DC', 'protocol': 'OCPP 1.6J'})
# Choose deliberately from these returned items; do not assume an empty result
# contains a default or silently use an unrelated item after a failed lookup.
selected = next(item for item in catalog['items'] if item['id'] == original_item_id)
original = inspect_original_model(lab, selected)
```

```typescript
import {listOriginalModels, inspectOriginalModel} from './model_catalog.js';

const catalog = await listOriginalModels(lab,
  {kind: 'DC', protocol: 'OCPP 1.6J'}, signal);
const selected = catalog.items.find(item => item.id === originalItemId);
if (!selected) throw new Error('Review the selected finite catalog before reading detail.');
const original = await inspectOriginalModel(lab, selected, signal);
```

`lab` is your explicit existing client, `originalItemId`/`original_item_id` is an
actual returned ID, and `signal` is the existing optional TypeScript AbortSignal.
Each function makes one GET, without a body or idempotency key. The examples do
not call `modelcatalog.create`, `models.create`, station creation or a run action.

The five supported filters are bounded `q`, `kind`, `connectorType`, `publisher`
and `protocol`. Text values are at most 120 UTF-16 code units before trimming and
exclude controls. Kind is AC/DC/Custom; connector filters are
Type2/CCS2/CHAdeMO/Custom; the supported protocol is OCPP 1.6J. Empty values mean no
filter. Publisher and title/description/name search use the current case-insensitive
matching behavior. An unsupported protocol/filter is an error, not an invitation
to discover a remote provider. CHAdeMO is a legal filter with no original template
in this revision; an empty result remains empty.

The catalog revision is `evlab-original-models@1`, currently three project-authored
AC 7.4 kW, DC 50 kW and custom 1 kW virtual templates at item revision 1. `total`
counts the complete **filtered finite catalog**, not hardware in a workspace or an
OEM portal. There is no cursor, truncation flag, arbitrary paging or remote search.
Definitions preserve the exact declared single EVSE/connector topology and power
unit; a 7.4 kW simulator limit is not a measured physical capability.

## Keep the exact selected definition and source

The detail API addresses an item ID, without a historical revision query. The
example captures the selected list item before credential lookup, checks its
format/source/topology/claims and canonical definition SHA-256, then compares the
fresh detail **in full** with that captured selection. A changed catalog/item
revision, definition, digest, attribution or claim is rejected with
`INVALID_RESPONSE`. It does not adopt a new revision or silently refetch/reselect.
Keep the old selection clearly historical; discovery and any later selection are
separate explicit actions. A changed edited draft cannot be saved or attributed
through this read-only example.

Canonical hashing uses sorted JSON keys and the current original definitions'
plain JSON values, including the 7.4 decimal power. Python uses hashlib;
TypeScript requires Web Crypto SHA-256 and fails closed without it. This is byte
consistency with returned metadata, **not independent publisher authentication**,
a provenance signature, live authority or an independent model-schema proof.
These helpers are deliberately bounded to the current three original IDs and
catalog/item revisions; future formats need an explicit compatibility review.

Source attribution and the project-authored diagram metadata remain unchanged.
The claims continue to say declared virtual topology, selected local OCPP 1.6J
station/internal-reference subset, **physical capability Unverified** and
**vendor endorsement Not claimed**. No manufacturer data/media, external portal,
additional protocol/role/profile or full conformance is fetched or qualified.
Reading or selecting a template is separate from any authorized immutable model
save, station configuration, connection or execution; none occurs here.

## Recover without substituting a template

The existing SDK's 401/403, missing item and dependency errors propagate unchanged.
Transport uncertainty propagates too. There is no automatic retry, stale response
fallback, guessed item ID, materialization or cache of authorization. A failed
fresh read is not converted into a successful old result. Stop on lost access,
review the current scope explicitly and only then make a separate authorized read.
Keep tokens and full definitions/responses out of logs or model prompts.

TypeScript forwards the existing AbortSignal; pre-aborted calls make no token or
fetch request. Python retains the existing bounded synchronous SDK timeout, without
a claim of instantaneous cancellation. Existing SDK entry points are untouched.

Run `python3 -I -B tests/model_catalog_examples_test.py` in the dependency-linked
checkout. The focused proof uses actual Python/TypeScript SDKs with controlled
transports and the current original contract constants. It checks all three
unchanged definitions, the five filters, empty results, selection changes,
canonical hashes, claims/source/topology, authority-shaped failures and no fallback.
It runs no server, live IAM, PostgreSQL, browser, installed package, native runtime,
portal or physical device. The [DEV-050 contract](../70_original_model_catalog_and_prefill_contract.md)
and earlier local native/browser evidence retain their separate historical scope;
broader client, physical, other-baseline and release acceptance is not inferred.

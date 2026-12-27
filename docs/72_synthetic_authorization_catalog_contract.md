# Synthetic authorization catalogs and isolated test caches

**Description:** DEV-052 introduces immutable synthetic authorization fixture revisions for repeatable local tests, with explicit store/version selection, expiry and concurrent-use behavior. Editing a catalog, selecting it for a run and clearing a test cache are separate operations.

Status: Bounded local StationTest implementation qualified with 401 affected tests and 89 separate native reference checks. Focused actual browser recovery, execution and Viewer review passed. Full task/version/store/accessibility/release acceptance remains pending.

## Store and protocol boundaries

Identify every catalog by workspace, environment, store kind, family and immutable revision. Station-test, proxy-test and roaming-test stores have distinct identities and permissions. A station-test fixture belongs to the internal virtual test workflow; it does not prove that an authorization list was installed in a physical station. Proxy/roaming store availability remains explicit until their own adapters are implemented and qualified. Do not expose a successful write to an unavailable source.

Begin with the already approved local OCPP 1.6J station/internal-reference role. Independently review the pinned baseline's action response enums, expiry and concurrent-use semantics before adding behavior. Record original clause/case references and validation expectations without copying normative documents or schemas into public assets. Unsupported token types, statuses, protocol/role pairs or cache mechanisms fail before persistence or dispatch. Additional baselines remain subject to D02; this catalog cannot enable them.

## Immutable synthetic definitions

Use a closed bounded input with a title, description, source/store/version, stable synthetic aliases and reviewed per-alias status/expiry/concurrent-use policy. Accept only project test aliases; the UI must tell users to keep real card IDs, credentials and payment tokens out of this fixture store. Do not add a free-form production secret field or silently treat an alias as a physical credential.

Limit a revision to a documented finite number of aliases and reject duplicate aliases or contradictory expiry/priority/concurrency rules. Publish those limits in the DTO before implementation. A new revision cannot mutate an earlier definition, selection, admitted snapshot or original result. Reuse the established principal/scope/operation idempotency and expected-parent revision contracts; uncertain saves resolve their original receipt.

Keep current discovery metadata separate from admitted runtime state. A run explicitly selects an exact available catalog revision and seals its normalized definition/source fingerprint together with the suite/reference policy. Reject ambiguous simultaneous legacy-profile and catalog overrides. Existing suites with no catalog selection retain their exact canonical shape, saved revision, replay receipts and historical snapshots.

## Runtime behavior and evidence

Resolve an alias only inside its selected store and exact admitted revision. Apply the reviewed version adapter's accepted/blocked/invalid/expired/concurrent-use rule at the relevant protocol operation. Schema validity, expected rejection, active transaction state and final test gate remain separate. A correctly expected rejection may pass its assertion; it must not start a transaction or imply that authorization was accepted.

Use the explicit synthetic logical clock for deterministic fixture expiry and document its difference from transport/lease wall time. An expired test identity must have a genuinely expired fixture condition rather than merely a hard-coded label. Concurrent-use cases must demonstrate the actual selected transaction state and scoped policy; do not infer concurrency from unrelated workspace activity.

Cache observations belong to a run-owned test instance and identify their source revision, observation time and status. Revising a catalog does not silently invalidate an existing test cache. An explicit supported test-cache reset changes only that instance and records an actual reset observation. Do not label process memory reset as a successful device ClearCache response. A future protocol cache command requires its own selected-action implementation and response/effect evidence.

All protocol identifiers retain the existing original-wire validation and scoped durable redaction. Default run/session/trace/report/CLI/SDK/MCP/AI projections may expose only safe aliases/provenance; raw identifiers must not enter exports. Run instances, stores, environments and tenants must never share mutable authorization or transaction/cache state.

## API, console and authority

Define typed discovery/detail/create/revise/validate operations only when their handlers exist. Read-only users inspect definitions and source availability. Current Operators/Administrators may author permitted synthetic station-test fixtures; real proxy/physical policy mutation retains its separate administrator and adapter prerequisites. Validate scope and exact operation authority after waits, on replay and before run admission/dispatch.

The console presents a store selector, protocol/role prerequisite summary, bounded alias rows, a definition review, immutable revision history and explicit suite/run selection. Save, select and execute remain distinct. Retain drafts and logical request keys through unavailable/uncertain saves. Show denied, invalid, empty, unsupported, stale-parent and successful states with shared neutral controls, keyboard focus and a narrow-screen table alternative. Cache state/reset belongs in the actual run/test-instance view rather than a misleading global success toggle.

## Implementation and acceptance order

1. Review the approved 1.6 baseline and write a per-status/action/expiry/concurrency acceptance matrix, including the existing legacy profiles.
2. Define bounded original DTOs, store availability, immutable revisions and durable provenance/legacy compatibility; specify numeric limits before executing them.
3. Implement scoped CRUD/validation and exact-authority/idempotency tests, then explicit suite/run snapshot selection.
4. Implement and qualify actual native adapter outcomes, deterministic expiry, concurrent-use and independent run-owned caches; keep unavailable stores and unsupported command effects disabled.
5. Add console authoring/selection/investigation, generated client/reference coverage and real browser/client recovery checks.

Required evidence includes accepted and rejected actual native exchanges, expired versus valid logical-clock cases, selected concurrent-use state, unchanged prior suite/run snapshots, separate stores/caches, foreign/revoked authority, stale revisions and uncertain replay, redaction across all default evidence surfaces, and source failure/recovery. Full FR-FLT-007/SCN-27/AC-27/client/accessibility/release acceptance stays pending until those cases run. Preparation or CRUD alone cannot mark the task complete.

## Initial approved-source review

The [read-only preparation record](planning/evidence/dev052-authorization-baseline-preparation.json) matches three response schemas and the core/errata PDFs to the existing approved inventory. Core pages 13, 32, 75 and 85 were visually reviewed. The schema accepts five authorization status spellings, but that alone does not establish action-specific behavior: the core relates concurrent-transaction rejection to StartTransaction. Authorization cache, local list and a test fixture catalog must remain distinct. StopTransaction may omit authorization metadata; expiry metadata and an actually expired fixture are separate conditions.

The applicable errata and affected Start/Stop/cache clauses were subsequently reconciled for the bounded implementation below. Preparation alone does not expand support; the native checkpoint records the executed behavior.

## Local implementation contract, revision 1

Reviewed approved core clauses 3.5.1/3.5.2, 4.1/4.8/4.10, 5.4, 7.2/7.27/7.28 and applicable April 2025 core/JSON errata. Core errata 3.4 includes cache retention across reset; 3.17 concerns non-accepted start behavior; 3.23 distinguishes unsupported device cache clearing; 3.73–3.75 clarify authorization metadata and case-insensitive identifiers. JSON erratum 2.3 concerns SendLocalList, which remains outside this runtime subset. Existing normative files stay unchanged and private.

The original local catalog format is `local-authorization-catalog@1`: title/name up to 100 characters, description up to 500, store `StationTest`, protocol `OCPP 1.6J`, explicit `cacheEnabled`, and 1–64 entries. Aliases contain 1–16 suffix characters after `LAB_`, use ASCII letters/digits/underscores, normalize to uppercase and reject collisions. They are project labels, never physical identifiers. Entry status is Accepted, Blocked or Invalid; only Accepted may carry an optional exact UTC `expiresAt`. Concurrency policy is explicitly `single-active`. Expired is derived from the admitted logical clock, and ConcurrentTx from an actual already-active owned transaction at a subsequent start. Catalog list/detail/validate/create/revise are scoped; the bounded newest-200 result states its exact count/truncation. ProxyTest and RoamingTest availability is explicit and their writes are refused.

A run may explicitly select `authorizationSelection: {catalogRevisionId, alias}`. This selection is incompatible with an original regression-case claim or a non-default legacy authorization override. Admission seals exact definition, identity, alias and fingerprint; current dispatch verifies the original immutable row. Old input bodies, suite/reference canonical shapes and admitted snapshots remain unchanged when selection is absent.

`local-suite@4` extends the existing finite graph for authorization expectations and the explicitly named `test-cache-reset` fixture step. Earlier formats retain their rules and output shapes. New suites may expect Expired from Authorize or a non-accepted start; an explicit second start may expect ConcurrentTx only while an original transaction is already active. The latter is a deliberate internal negative test on the same virtual connector, not a multi-connector/physical interoperability claim. It must preserve the original transaction and safely stop it during run-owned cleanup. No configuration or energy-flow device option is implicitly implemented.

The run-owned synthetic authorization context uses the admitted reference clock, seed and monotonically increasing logical event ordinal across its connection epochs. Wire identifiers are generated privately by the runner; exported definitions contain safe aliases only. Remote Authorize/Start/Stop observations populate the optional test cache; ordinary authorization still sends the actual Authorize exchange. Expired entries become ineligible tombstones. No local offline authorization or automatic cache-hit charging is claimed.

`test-cache-reset` requires a bound cache-enabled fixture and a pre-transaction state. It advances the fixture clock and clears only that run's test cache. It is not an OCPP ClearCache request. A fenced durable operation journal records step, source binding, before/after counts and logical time. Incomplete/missing/unexpected fixture-control observations block the current evidence gate. Reset failure never reports success or triggers an uncertain retry. Cache/context remains across an explicit safe reconnect in the same live run; process-loss recovery retains evidence and fails the run rather than claiming device cache restoration.

The status/cache matrix is: valid Accepted → accepted remote authorization/start; Blocked or Invalid → expected authorization rejection with no transaction; elapsed expiry → Expired at Authorize or Start; second start with the same already-active alias → ConcurrentTx with the original transaction unchanged; cache reset → zero current entries and one durable fixture-operation observation, without changing the catalog or another run. A subsequent remote observation may repopulate that cache. Expired evidence denies fixture-state retrieval under the existing seven-day policy.

The console provides original presets, bounded row authoring, immutable revisions, explicit run selection, v4 workflow editing and source-labelled run cache/journal inspection. Read-only users inspect; only current operational writers save/run. Extra physical/device actions and proxy/roaming adapters remain unavailable.

Synthetic evidence uses `snapshot.testIdentityFixture`, `referenceState.testIdentity` and `fixtureOperations`; ordinary sensitive-key masking remains unchanged. These fields contain only validated project aliases and bounded fixture metadata, never the generated wire identifier.

## Qualified local checkpoint and usage

Open **Explore → Test authorization** in a real signed-in workspace. Review a saved definition, or validate and save an original StationTest catalog. Saving an immutable revision does not select it for a run or dispatch protocol traffic. In Test runs explicitly choose the exact catalog revision and its alias alongside a saved compatible suite. A `local-suite@4` workflow can contain the separate `test-cache-reset` fixture step before an active transaction. Run detail shows the exact admitted definition, remote-observation cache and reset journal; Review repeat run preserves the original selection.

An unavailable/uncertain write locks the retained original body/key until Resolve original save establishes its committed receipt. Reload restores this pending request. Revising preserves older definitions; source outages show stale prior results and an exact Retry. ProxyTest/RoamingTest show NotImplemented and an Unknown denominator. Viewers can review and cannot author. Recorded reset journal rows reject updates; retention may purge their private observations.

The [native checkpoint](planning/evidence/dev052-authorization-catalog.json), [focused browser record](planning/evidence/dev052-authorization-browser.json), [public accessibility/navigation follow-up](planning/evidence/dev052-parallel-ui.json) and [guarded local refresh](planning/evidence/dev052-local-refresh.json) carry distinct evidence. The reproducible [typed SDK example](../packages/clients/examples/authorization-quickstart.ts) executes a selected suite/catalog through an explicitly supplied scoped client configuration. The CLI exposes the same six operations; MCP exposes only permitted reads/validation.

Private 390px review remains Not run because the browser viewport override did not actually change its 1280px viewport. Complete contrast/AT/zoom/motion/role/state/client/performance and full FR-FLT-007/SCN-27/AC-27/release acceptance remain open. Separate public Chrome 200% and reduced-motion observations do not qualify every private screen.

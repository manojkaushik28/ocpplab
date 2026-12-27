# Immutable station models and simulator compatibility

**Description:** DEV-014 defines the versioned single-station model contract, validates local connector/profile combinations and protocol metadata, and seals the selected model with each admitted run. New model revisions preserve existing station references and historical evidence.

Status: **183 engineering tests passed**, including ten native model-specific cases; [qualification evidence](planning/evidence/dev014-model-revisions.json) records exact source/build hashes. [Actual UI review](planning/evidence/dev014-model-ui-review.json) covers create/revise/detail, validation recovery, empty/readonly views, station selection, visible keyboard focus and 390px reflow. **DEV-014 remains Partial** for backend-unavailable interactive recovery, complete contrast/reduced-motion review and actual 200% zoom.

## Original configuration and runtime mapping

New models use `local-single-model@2`, source **Simulated**, with one EVSE 1 and connector 1 mapped explicitly to OCPP 1.6 connector 1. Power is expressed in kW. An optional explicit topology must match this single-connector mapping and its declared station power; duplicate IDs, connector 0, other units and inconsistent limits are rejected before persistence or transport.

The selected local simulator profiles accept Type2/Custom for AC, CCS2/CHAdeMO/Custom for DC, and any listed connector for Custom. This describes the simulator's bounded profiles; it does not certify physical connector interoperability. The existing positive power limit up to 1,000 kW remains unchanged. Electrical dynamics and fleet topology belong to their later tasks.

Vendor and wire model names use bounded printable ASCII up to 20 characters; optional simulated firmware metadata allows 50. The internal runner sends these validated fields in an actual BootNotification. A missing firmware version stays omitted. The display name can remain distinct from its protocol model name.

Legacy configurations retain their exact original content. A labeled runtime projection supplies the explicit single-connector mapping and known local defaults without rewriting the stored model or older snapshots. Unsupported legacy combinations remain readable as incompatible and cannot acquire a new station/run execution grant. Historical parent relationships that were not recorded remain Legacy rather than being inferred.

## Revisions, admission and dispatch

Database updates cannot change a model revision's identity, scope, configuration, name or lineage. Creating a new revision records its actual selected parent; concurrent family revisions serialize and receive distinct numbers. References and fingerprints include workspace/environment scope. Idempotent retries resolve the same saved revision.

Run snapshot version 5 seals the model's original configuration, runtime mapping, storage/policy revision and scoped fingerprint. Saving a newer model does not retarget an existing station. Dispatch checks the station's current model reference and the complete admitted model content against its current immutable definition, rather than trusting a fingerprint string alone. A queued substitution sends no frames. Active corruption stops ordinary commands while retaining narrowly owned transaction cleanup. An older queued run without a model seal requires fresh admission; missing policy evidence is never fabricated.

Earlier model request records used a flat canonical body and shared create/revise key namespace. Unchanged retries of those committed records still return their original response; adding fields or changing input on the same legacy key is rejected. New create and revise requests have separate operation bindings and normalized model definitions.

## API, clients and screens

The catalog is `local-v1.5` with the same 35 implemented operations. Valid older flat model inputs remain supported; client headers `v1`, `local-v1.2`, `local-v1.3` and `local-v1.4` are accepted explicitly. New metadata/topology fields are typed in the API, native CLI and generated client contracts. Client generation compiles the current catalog source directly and cannot depend on stale website output.

The model screen shows saved revision definitions, compatibility, mapping, parent/source and protocol metadata. Operators can create a family or base a new immutable revision on an existing one; viewers retain read access. The station chooser lists compatible revisions and checks model/target details before enabling creation. Creation saves a configuration; it does not open a protocol connection.

## Qualification and remaining scope

Run `python3 scripts/qualify_models.py` for native builds, ten model-specific cases and the full affected regression. `--no-build` verifies existing native artifacts. Engineering qualification records actual executed test counts; older entry points retain their required minimum while recognizing newly added cases.

The owned fixtures prove actual native boot metadata for AC/DC/Custom profiles, denial without side effects, concurrent revisions/retries, database immutability, sealed report history, queued/active substitution handling and unchanged legacy migration/request records. All mutations and fault injection belong to disposable databases and internal peers.

Interactive accessibility/state review, actual browser zoom and full release SCN/AC/DX acceptance remain separately tracked. No physical charger, external CSMS, additional protocol profile, cloud deployment or owner credential activation is implied.

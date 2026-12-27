# Original model catalog and immutable configuration prefill

**Description:** DEV-050 adds a reviewed original simulator-model catalog, bounded discovery/detail and explicit prefill into model/station creation. Catalog metadata describes a versioned virtual definition; it cannot confer physical capability, vendor endorsement or complete protocol qualification.

Status: Detailed contract prepared before DEV-050 feature code. Existing user-authored single-connector model revisions remain the qualified baseline. No external vendor metadata, images or credentials are fetched or activated by this contract.

## Original catalog and claims

Publish a small set of project-original AC, DC and custom simulator templates with stable catalog/item revisions, names, descriptions, private simulator protocol metadata, declared connector/power bounds and original-source attribution. Use a project-original geometric EVSE/connector schematic; no manufacturer photographs, marks or third-party model descriptions are required. A project-original template is not an OEM product listing.

Separate declared virtual topology and the selected local internal OCPP 1.6J runtime subset from physical capability, complete conformance and optional profiles. Physical capability/endorsement remain unverified. Search/filter only actual catalog fields, including original publisher, kind, connector and selected protocol. An unsupported protocol/profile combination cannot become a compatible prefill.

Return exact original definitions and provenance from read-only catalog list/detail operations. Unknown IDs, unsupported filters and changed revisions fail explicitly. Retain published original revisions when later catalog revisions are introduced; updating discovery cannot rewrite a saved model or past run.

## Explicit model prefill and provenance

Selecting a template changes an unsaved draft only. Display the selected catalog/item revision and its limitations before saving. Saving an unchanged selection binds the exact original definition to recorded catalog provenance and a definition fingerprint. Reject unknown/stale/mismatched provenance before mutation. A client cannot claim catalog origin while changing the bound definition.

If the user edits a prefilled field, make the change of origin explicit: save the resulting model as an authored definition, or require reselecting the original template. Never silently attribute a custom definition to the unchanged catalog item. Creating a later model revision remains explicit; existing station configurations keep their selected immutable revision.

Store catalog provenance separately from the existing runtime configuration. Preserve older model response/snapshot shapes and fingerprints when no catalog provenance exists. New provenance participates in immutable validation/fingerprinting; tampering cannot leave a run's admitted model qualified. Adding a nullable metadata column must not rewrite existing configurations or invalidate their original sealed snapshots.

## Station creation and permissions

After a valid immutable model revision is saved, offer station creation with that exact revision preselected. Retain the existing explicit station identity, target choice, quota, role and idempotency boundaries. Opening a prefilled form does not create a station, start a connection, dispatch a run or enroll a physical device. Sites and bulk deployment remain their own explicit workflows.

Readers may inspect original catalog and saved revisions. Only current Operators/Administrators may save models or create virtual configurations. Source provenance and exact operation authority must be rechecked after relevant waits. Viewer controls stay read-only. Recovery preserves the original uncertain command key and draft; a later success must not reapply older edits.

## UI and acceptance

Use shared neutral tokens, compact labelled filters, truthful compatibility/source badges and an accessible list/detail alternative to any visual card. Provide loading, empty, invalid, unavailable, denied, stale revision and successful prefill/save states. Keep desktop/mobile keyboard navigation, visible focus and named scroll regions; full AT/contrast/actual zoom/motion remain separate acceptance work.

Implement versioned original catalog DTOs and provenance invariants first, followed by persisted binding/legacy compatibility, native catalog/save tests, console prefill/station handoff and scoped client/browser qualification. Test unknown/mismatched selection, changed definitions, exact key replay, past-run/station immutability, unauthorized saves and no side effects from selecting/opening a template.

This contract does not close SCN-26/AC-26, licensed external OEM data/media review, physical hardware qualification, new protocol/profile approvals, every-client/role/state or final release/performance acceptance.

The first implementation stays within the already approved OCPP 1.6 local station/internal-reference role. D02 remains open for additional protocol baselines/roles; no 2.0.1 or optional-profile support is inherited by an original model template. An explicit create-from-catalog operation may materialize only the unchanged selected definition; customization uses the ordinary authored-model workflow with that change of origin visible.

## Qualified local checkpoint

[236 affected tests](planning/evidence/dev050-model-catalog.json), [focused actual browser observations](planning/evidence/dev050-models-browser.json) and [guarded normal refresh](planning/evidence/dev050-local-refresh.json) passed. The app runs local-v1.23 with 49 operations and migration 042. Original model rows and admitted snapshots remain unchanged. Full task, additional baselines/roles, external OEM inventory, complete client/accessibility/SCN/AC and release/performance acceptance remain open.

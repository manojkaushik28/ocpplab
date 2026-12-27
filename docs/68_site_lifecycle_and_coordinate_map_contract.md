# Site lifecycle, personal favorites and coordinate-map contract

**Description:** DEV-048 extends the local virtual-site workflow with revision-checked site changes, safe archival, explicit bulk station assignment, personal favorites and a shared filtered map/list. Supplied location/grouping metadata does not create a managed physical site, verified business party or partner publication.

Status: Local checkpoint qualified by [203 affected tests](planning/evidence/dev048-site-lifecycle.json), [focused actual browser checks](planning/evidence/dev048-sites-browser.json) and a [guarded normal-app refresh](planning/evidence/dev048-local-refresh.json). Catalog local-v1.21 exposes 43 operations; migration 041 adds site lifecycle/preferences. Full task acceptance remains open. No external map/geocoder is activated.

## Site records and lifecycle

Add a monotonically increasing site revision, archived timestamp and optional supplied country code/operator label. Keep site name and paired optional latitude/longitude within their existing geographic bounds. A country code is two-letter supplied grouping metadata, consistent with tenant onboarding; it is not a verified address/jurisdiction. Operator label is a private test grouping, not a verified roaming party. Never infer either field or coordinates from another field or from the account's country.

Create requires the existing logical request key. Update accepts the expected site revision and explicit changed fields; clearing a location requires both coordinates to be null. Unknown fields, partial coordinate pairs, non-finite/out-of-range numbers and stale revisions fail before mutation. Preserve older create/list calls and their original response fields.

Deletion is recoverable archival. Refuse archival while any active station remains assigned; require explicit reassignment/unassignment first. Existing archived station references and historical run snapshots remain intact. New assignments and station restoration cannot silently select an archived site. Restoring a site uses its current revision and does not restore stations or publish it externally.

## Explicit bulk assignment

Offer one bounded, atomic request containing the target site (or null to unassign), its expected revision where applicable, and at most 100 explicit station IDs with their expected revisions. Require current Operator/Administrator authority, exact workspace/environment and active station/site eligibility. Reject duplicate, foreign, missing, archived or stale members without partial updates. Lock in a consistent order under existing workspace serialization.

Bind idempotency to actor, scope, target/revisions and the sorted explicit station set. Response loss resolves the original receipt; it cannot repeat a later move or overwrite newer station metadata. The receipt identifies changed/unchanged records and their resulting revisions and tells callers to inspect current assignments separately. Unchanged mappings need no artificial revision increment. Record a scoped batch audit. Never infer all matching stations, an entire fleet or a different page from a checkbox selection.

Current site/label changes affect private metadata only. They do not change protocol targets, dispatch device commands, rewrite admitted run snapshots, alter tariffs or publish partners. Later party/publication integrations must add their own association checks before enabling cross-party moves.

## Personal favorites and authorization

Favorites belong to the current human principal within one environment and site. Viewer may change their own favorites without receiving operational write permissions. Human account/MFA policy and current membership remain binding. Service credentials cannot mutate personal preferences or read the owner's private favorite state; those fields remain unavailable for a machine view.

Use an expected preference revision and original request key; two competing changes cannot silently overwrite one another. Return the committed desired state rather than a toggle. Replaying an old key returns its original receipt, not a claim about the current favorite. Keep the human preference routes explicitly outside machine operation discovery with documented exclusions. Scope and permission failures must not enumerate foreign sites/preferences.

## Query, map and accessible list

Extend the site list with bounded search, supplied country/operator grouping, coordinate presence, personal favorites and source/observed-station filters where actual data exists. Counts, current page and map use the same authorized query observation. Provide stable keyset paging, principal/query-bound cursors and explicit invalidation/recovery. Keep omitted/unknown source observations separate from an empty filtered result; only private virtual sites currently exist.

Reuse the original offline geographic coordinate grid. Group nearby grid markers into explicitly labelled visual clusters on the current page; cluster counts describe those rendered sites, not geographic distance or a complete global fleet. Keyboard activation reveals the same underlying site links available in the list. Missing coordinates never remove a site from list navigation, editing, favorites or assignment. Show supplied metadata and missing values truthfully.

No map tiles, location data or geocoding requests leave the installation. Optional external providers stay unconfigured; provider/geocoder failure must preserve the authorized list and never fabricate coordinates or partner publication. A future enabled provider needs its own protected configuration, consent and actual failure qualification.

Use the shared neutral palette, labelled compact forms, named scroll regions and explicit loading/empty/error/denied/conflict/success states. Retain edits and exact uncertain keys, lock submitted controls, guard delayed responses and focus errors/results. Check desktop/mobile/themes, keyboard list/cluster controls and detail-return context. Full AT/contrast/actual zoom/motion acceptance remains separately tracked.

## Implementation and acceptance order

1. Add site/preference schema migration and concrete versioned DTOs before handlers; preserve historical references.
2. Implement scoped revision/idempotency/archive/restore and atomic assignment boundaries, then personal preference isolation and current-authority rechecks.
3. Add current-query site pages and shared map/list/cluster projection without external providers.
4. Bind console edit/archive/restore, explicit station selection, favorite and recovery workflows to actual native records.
5. Exercise races, stale inputs, response loss/replay, foreign access, Viewer preferences, service denial, archived/reference guards, all-or-nothing batches, coordinate absence, map/list agreement and actual browser recovery/navigation.

Preparing this contract does not close DEV-048 or SCN-26/AC-26. Managed/physical source integration, verified business identities, external provider activation, partner publication and whole release acceptance retain their own tasks/gates.

Full site-address/time-zone modeling, managed physical sources, verified party/publication associations, any enabled external map provider and complete SCN-26/AC-26/client/accessibility/release acceptance remain unfinished. The current country/operator fields are supplied private grouping metadata only.

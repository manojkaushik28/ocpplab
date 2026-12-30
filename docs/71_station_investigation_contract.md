# Station investigation from retained local observations

**Description:** DEV-051 brings the station's saved model, current connection observations, scoped run history and available investigation links into one version-aware read-only view. Declared virtual configuration, historical capture and a live connection are distinct facts.

Status: Detailed local contract prepared before implementation. Selected remote/physical commands and additional protocol modules retain D03 and their independent implementation/qualification gates.

## Scope and source

Add a scoped `stationinvestigation.get` read at `stations/{id}/investigation`. It operates only on an authorized existing virtual configuration. Return a versioned projection with evaluation time and explicit source labels; no read creates resources, opens a connection or sends a protocol message. Foreign stations use the ordinary non-enumerating resource denial.

Use the actual saved model's protocol and immutable revision. The OCPP 1.6J investigation route returns `404 NOT_FOUND` for stations bound to a different protocol or without a matching model in this namespace. For an in-scope station with an unsupported model schema, return an explicit unavailable configuration and omit the run admission link. A compatible original OCPP 1.6J model may expose its declared single EVSE/connector, connector type and configured maximum kW. Label those values as simulator configuration. Never infer observed connector availability, delivered power or physical hardware, or substitute a generic model.

Network observations reuse the existing current-readiness function and recorded boot/heartbeat/epoch/run ownership. Historical accepted boot is not current readiness, uptime or a live socket. Do not derive uptime from model creation, first boot or elapsed wall time. Do not expose target addresses, transport credentials, authorization tokens or private target configuration. Firmware from the saved model is declared metadata; there is no device firmware inventory observation.

## Runs, sessions and evidence

Provide an exact all-run count and a bounded newest-ten run list in this station/scope. Each row identifies state, creation/finish time, cleanup, gate and current evidence availability, with authorized console links. Count includes retained metadata after evidence expiry and says so. Do not read or return frame bodies, secrets, arbitrary diagnostic payloads or new derived session totals. Full logs and original session attempts remain separate scoped views with their existing retention and authority checks.

Expose investigation links to the station-filtered session query and the station's actual run evidence. A run link is navigation rather than an export grant. Do not label terminal Passed as evidence completeness, human review acceptance or physical conformance. Evidence expiring during preparation must never become an available log link.

Configuration, network, connector, logs/sessions, diagnostics, firmware/certificates, energy flow and commands each state whether their data is declared, observed, missing or unsupported. Diagnostics/certificate/physical-network/energy-flow inventories are unavailable until a reviewed adapter captures their actual source. Do not populate placeholder observations with synthetic success or zeros.

## Permission and consistency

Readers, including real human Viewers and specifically scoped read-only developer credentials, may inspect this view. Recheck current exact operation authority after database waits and before returning; expired/revoked credentials or human logout cannot release the projection. Read-only developer discovery includes the operation. Keep existing station responses and prior advertised catalog revisions compatible.

Use one database statement snapshot for station/configuration/run observations where practical, with explicit evaluation time. Bound output independently of total history. Do not claim a cross-request immutable snapshot. A source failure returns sanitized service unavailability; the browser may retain previous results only with a visible stale label and a retry of the exact station query.

## Console behavior

Add compact labelled investigation sections to the real station detail using shared neutral tokens. Show the selected protocol/revision and each section's source/prerequisite. Preserve existing metadata editing, inventory return context, current connection fields and run admission. The separate public synthetic preview remains separately labelled and receives no private data.

Support initial loading, no runs, unavailable model, denied/missing station, source error, stale results and recovery. Disable overlapping refresh, discard late responses after navigation, and focus status after an explicit refresh/retry. Actual run/session links preserve scope. Named scrollable run tables work at narrow widths with keyboard access.

The command panel explains that additional station commands are unavailable and links only to the existing explicit internal-run workflow for eligible Operators/Administrators. It does not fabricate action buttons, queued commands or observed outcomes. D03 will be asked one concrete action/profile decision at a time when command implementation becomes blocking.

## Verification and remaining acceptance

Qualify native reads before and after an actual internal run, compatible and missing/incompatible models, retained metadata with expired evidence, history bounds/counts, unknown query fields, foreign/Viewer/service access, and current authority loss during an observed database wait. Assert no model/station/run/audit/protocol-capture mutation from reads and no secret target/configuration leakage. Check generated CLI/SDK/reference parity and focused browser loading/refresh/retry/navigation/mobile/theme behavior.

This bounded local read-only implementation does not close full FR-FLT-006/SCN-27/AC-27. Selected authorized commands and their queued/accepted/observed outcome model, actual diagnostics/configuration write-only metadata, certificates, physical/proxy/version adapters, all-client/state/role, assistive technology, contrast, actual zoom/motion and final release/performance acceptance remain explicit unfinished work.

## Qualified local read-only checkpoint

[269 affected test executions](planning/evidence/dev051-station-investigation.json), [focused actual browser observations](planning/evidence/dev051-investigation-browser.json) and a [guarded normal refresh](planning/evidence/dev051-local-refresh.json) passed. The app runs local-v1.24 with 50 operations and unchanged migration 042. Original model definitions, admitted snapshots, application counts and protected configuration are retained. Additional command/device/source/profile and full client/accessibility/SCN/AC/release/performance acceptance remain unfinished.

# Observed station readiness, heartbeats and reconnect

**Description:** DEV-017 separates a saved station configuration, an admitted socket, an accepted registration and a currently usable run-owned connection. Station list/detail and analytics use the same current observation policy rather than treating an old Connected label as readiness.

Status: **213 engineering regression tests, 89 reference checks, eight station socket cases and 106 wire checks passed** on 2026-12-25. [Qualification evidence](planning/evidence/dev017-station-connections.json) records exact sources/builds. DEV-017 remains Partial for rendered UI review.

Qualification command: `python3 scripts/qualify_connections.py`. The task register and qualification evidence record actual results. Rendered accessibility and whole-release acceptance retain separate unfinished status.

## Connection and boot states

Creating a station leaves it NeverConnected with no invented epoch, registration or heartbeat. An admitted run first records Connecting intent. A negotiated socket records BootPending. Only its original schema-valid BootNotification response with Accepted establishes Ready. Pending, Rejected, errors and missing replies never enable Ready.

The runner checks live peer availability during normal progression and authored waits; an unexpectedly closed socket stops ordinary execution and triggers owned cleanup.

Current readiness also requires a matching owner run, the correct station, an unexpired ownership lease, an active internal counterpart and fresh response observations. Requested cancellation immediately removes ordinary readiness while retaining the owner's bounded cleanup authority. A stale or dead owner projects Unknown even if the stored historical label was Ready.

API responses expose current `connectionState` separately from `recordedConnectionState`, the observed run/epoch, last boot outcome/time, last heartbeat time, negotiated interval and response freshness deadline. The signed-in station detail labels recorded boot history separately from current connection readiness. Saving a model or station configuration does not open a connection.

Migrations 031 and 032 add the observation fields and current-state function. Old connection labels and timestamps remain unchanged. A historical Connected row without original boot, epoch and live ownership evidence projects Unknown; migration never fabricates an accepted boot.

## Wall-time heartbeat maintenance

The selected internal reference negotiates sixty seconds. Original incoming boot and heartbeat replies establish observation times from actual capture wall time, independently of the reference's synthetic logical clock. Other correlated valid responses refresh communication evidence and reset the idle heartbeat timer.

Maintenance runs in the workflow's sequential execution path, including authored waits. It does not create a second concurrent command loop or overwrite an assertion's supporting response. A periodic heartbeat adds actual captured frames but does not invent another authored assertion. All existing ownership, cancellation, capture and five-minute run guards still apply.

Response freshness allows two negotiated intervals plus the existing thirty-second step allowance. The ownership lease can remove readiness sooner. Disconnect/cleanup clears active freshness while preserving original historical boot and heartbeat metadata. Observations from an old recovered worker cannot overwrite a newer connection owner.

## Safe connection recovery

Connection/boot negotiation permits the initial attempt and the two already-approved retries for safe operations. Actual wall-time backoff is 200 then 400 ms, inside the original thirty-second step budget. Every retry rechecks authority, closes/drains the previous owned instance and uses a new epoch and message IDs. A non-retryable protocol or authority failure stops immediately. A later cancellation/revocation takes precedence over an earlier transient connection failure.

The explicit `reconnect` workflow step is allowed only before authorization or transaction work. It closes the old connection, observes a fresh boot on a new epoch, and preserves prior frames as a separate observed connection. Reconnect after authorization, while charging or during an uncertain transaction is rejected before admission. Transaction commands are never automatically replayed.

Run-owned Pending/Rejected negative fixtures end explicitly with their expected observations and teardown. This bounded local flow is not a persistent provisioning service or a complete TriggerMessage/transaction-recovery implementation. External and physical counterparts retain their later qualification gates.

## Contracts and verification

The catalog advances to `local-v1.6` with the same 35 implemented operations. Older explicit client revisions remain accepted, including `local-v1.5`. Generated clients and the native CLI share the expanded step and station-observation DTOs. Historical request responses and saved definitions retain their original content.

The dedicated API suite exercises actual pending/accepted replies, negative/error outcomes, manual heartbeat metadata, safe reconnect and ordinal reset, pre-admission denial, stale observations, cancellation, actual worker kill and fresh admission, permissions and legacy migration. One case waits the real negotiated sixty-second interval to verify periodic heartbeat behavior without accelerated time. Eight native socket cases cover retry exhaustion, bounded deadline, cancellation, revocation and non-retrying negative registrations, including idempotent closure and no transaction replay.

Qualification also runs the full reference/action/transport and affected model/privacy/retention/ownership/identity/client/documentation regression. Faults occur only in owned disposable databases and local sockets. No application database receives fault injection. This is not physical interoperability, certification or whole SCN/AC/DX acceptance.

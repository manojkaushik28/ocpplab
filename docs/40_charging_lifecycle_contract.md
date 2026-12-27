# Charging lifecycle and acknowledged session evidence

**Description:** This implementation contract for DEV-018 covers virtual plug/authorization/start/meter/stop/unplug behavior and the evidence needed to report a charging session. It closes the distinction between a request, a normal acknowledgment, a protocol error and an unknown outcome.

Status: **Local backend qualified; focused browser review passed; complete UI/release acceptance pending.** [Engineering evidence](planning/evidence/dev018-charging-lifecycle.json) records 229 engineering tests plus 89 reference, eight station, 38 lifecycle and 106 transport/action checks. [Browser evidence](planning/evidence/dev018-browser-review.json) records the approved disposable desktop/mobile review and its limits. The default twenty-frame/six-check lifecycle remains unchanged.

## Transaction and connector behavior

One connector has at most one active transaction. Rejected authorization cannot create a transaction. A rejected start cannot advance the meter or allocate an accepted transaction. Concurrent starts must serialize; the second request cannot create another active transaction. Transaction identities remain owned by their actual reference instance.

Explicit virtual plug/unplug steps expose Preparing, Charging, Finishing and Available transitions through correlated StatusNotification exchanges. Existing suites retain their implicit plug/unplug behavior and their original twenty-frame default lifecycle. Reconnect remains forbidden after authorization or transaction work.

A new optional local-start meter value supplies an original whole-Wh base, defaulting to zero for unchanged suites. Metering and stop use nondecreasing absolute registers; delivered energy is the acknowledged register minus the original accepted start register. An absolute register must not be presented as delivered energy when the starting register is nonzero.

## Selected metering contract

The local workflow authors whole-Wh start/stop values. Native metering samples may contain fractional Wh. The internal counterpart normalizes raw aggregate Energy.Active.Import.Register readings in Wh or kWh using decimal normalization, including the standard omitted-field defaults, without introducing a floating multiplication error. Unsafe numeric magnitude/precision and unsupported signed aggregate values are rejected. Phase-specific and other measurands never become an invented aggregate energy observation. Delivered-energy subtraction preserves the original decimal register rather than displaying an absolute register as delivery.

Validation of an OCPP schema remains separate from this selected simulator behavior. A schema-valid payload can receive a business error when it falls outside the declared local profile. No claim to all metering formats or physical electrical interoperability follows from schema inventory.

Every sample in a meter batch must be checked before applying the update. A later invalid or decreasing sample leaves the complete original register unchanged. The same invariant applies to a rejected stop. This is synthetic testing evidence, not a billing or physical power measurement.

## Session evidence and uncertainty

Session summaries require a uniquely correlated original request and schema-valid normal reply in the same run, connection epoch and action. A CALLERROR is not an acknowledgment of a successful start, meter update or stop. An outbound request is intent; a missing reply cannot be reconstructed from expected fixture behavior.

The summary distinguishes rejected attempts, start acknowledgment, stop intent, stop acknowledgment and an uncertain outcome. Rejected starts never confer a transaction ID. Delivered energy comes only from an acknowledged register associated with the accepted transaction. Missing or ambiguous legacy correlation stays unavailable.

Observed protocol outcomes remain independent of assertion-store success and the final run gate. A session that actually started must remain inspectable if a later assertion failed. A confirmed stop can coexist with a failed run; it does not make that run pass. Missing start/stop responses keep an explicit uncertainty boundary.

Cleanup may stop a positively identified active transaction on the same owned internal counterpart under its valid cleanup lease. A persisted, definitive error and known local state can justify a new cleanup action; an unknown stop effect cannot justify blindly replaying the uncertain stop. Preserve the first terminal cause and show cleanup separately.

## Executed verification

Native protocol cases cover rejected and concurrent starts, nonzero meter bases, Wh/kWh conversion and fractional metering, unsupported formats, atomic batches, stop errors and missing replies. API/session/report/CLI cases check exact response correlation, no false acknowledgment from errors, delivered-energy deltas, original history, scope, retention and interrupted cleanup. Existing connection, reference, transport, identity and evidence regressions remain required.

All faults remain confined to disposable owned databases and local peers. The normal application and provider configuration is refreshed only after verification. Rendered UI review, physical/external execution and whole-release SCN/AC/DX acceptance remain separate gates.

The native capture/storage fixture observes 1.1 Wh from `0.0011 kWh` and the API reports 0.1 Wh delivered above the original 1 Wh base. Its final run remains InfrastructureError/Blocked because the fixture does not execute a complete authored suite. It cannot create passing release evidence.

The focused browser review corrected immediate structured-input synchronization, keyboard step focus, focus on opened capture summaries and named focusable horizontal tables. Actual browser zoom and a complete rendered reduced-motion/accessibility audit remain pending.

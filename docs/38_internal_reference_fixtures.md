# Internal reference CSMS fixtures and isolated state

**Description:** DEV-016 adds immutable suite-owned reference behavior, repeatable synthetic time, bounded error/delay rules and retained observations for each run's private loopback counterpart. The same saved revision and seed reproduce logical outcomes while transport deadlines continue to use wall time.

The implementation adds friendly boot/authorization/clock/rule fields to the existing suite editor, saved reference disclosures and a run-state panel. Browser visual/accessibility review remains unexecuted because the local preview origin was previously declined; no alternate browser route was used.

Status: **201 engineering tests, 89 native reference checks and 106 wire checks passed** on 2026-12-25. [Qualification evidence](planning/evidence/dev016-reference-fixtures.json) records source/build identities and limitations. DEV-016 stays Partial for rendered UI review.

Qualification command: `python3 scripts/qualify_reference.py`. The task register and linked qualification evidence record actual execution; implementation specifications alone do not accept a release. Rendered editor/state-panel accessibility remains a separate unfinished review.

## Saved behavior and revision identity

Operators create or revise the reference profile through the existing immutable suite API and native CLI operations. `suites.get` reads the original saved definition. A separate external listener or target-enrollment endpoint is not introduced. The profile revision is `local-reference-fixture@2`.

Boot responses select Accepted, Pending or Rejected. Authorization selects Accepted, Invalid or Blocked. Rejected authorization cannot establish a transaction. Typed profile fields reject unknown values and arbitrary response bodies before a revision is saved or an execution starts. The seven selected live actions remain unchanged.

An example original profile is:

```json
{
  "revision": "local-reference-fixture@2",
  "bootStatus": "Accepted",
  "authorizeStatus": "Accepted",
  "clock": {"origin": "2026-01-01T00:00:00.000Z", "tickMs": 1000},
  "rules": [{"action": "Heartbeat", "onCall": 1, "delayMs": 100}]
}
```

Rules select one of the seven live actions and its one-based occurrence, from 1 through 32. Each can apply a 0–30,000 ms wall-time delay, a reviewed OCPP RPC error code, or both. There are at most sixteen rules, no duplicate action/occurrence pairs, and the combined authored wait/delay budget cannot exceed 240,000 ms. These are bounded fixture inputs within the existing five-minute run and thirty-second step limits. Rule ordering is normalized before persistence.

The existing ten RPC error spellings, including `OccurenceConstraintViolation`, remain explicit. An error rule runs before business mutation. Valid delayed effects execute only while the owned instance remains open. Closing the reference cancels its pending delays and pending station waits; an absent response remains absent.

## Logical time and original evidence

The default synthetic origin is 2026-01-01T00:00:00.000Z. A run seed adds a reproducible millisecond offset. The clock advances by the configured tick per received selected action, including a business rejection or configured error. It records simulated progression rather than physical elapsed time.

Actual socket timeouts, configured delays, capture timestamps, ownership leases and retention use their original wall-time contracts. Logical ticks never speed up physical or external traffic. Live external and physical counterparts remain outside this local deliverable.

Run snapshot version 6 seals the original saved suite, normalized reference definition, scoped fingerprint and engine revision `local-native-runner@6`. A changed definition or missing seal stops ordinary dispatch before another frame. A changed active definition retains only the existing narrowly owned transaction cleanup authority.

Database suite updates cannot rewrite a saved revision. New revisions preserve prior suite/run definitions. Legacy definitions and pending idempotency responses remain unchanged; the runtime projection is labeled. Migration 030 adds no invented historic reference observations. Old unsealed queued work requires fresh admission.

## Run-owned state and privacy

Each owned reference maintains its own registration, authorization, connector, transaction, meter and clock state. Two simultaneous references cannot share authorization or meter state. A rejected start leaves the original meter unchanged. An invalid sample later in a MeterValues batch leaves the whole business meter update unchanged.

`runs.get` and the authorized JSON report expose the same retained `referenceState`: phase, registration, connector status, active transaction ID, meter Wh, logical event ordinal and clock. It does not include the private authorization tag. Capture and final-close state writes use the run's current ownership fence.

Registration accepted in a completed reference is a historical observation. It does not establish a currently connected or ready charger. The state panel labels this distinction and shows the counterpart phase separately. Missing observations stay unavailable rather than being reconstructed from a fixture.

The seven-day evidence boundary hides observations immediately. A retention sweep removes the stored state atomically with run evidence, and removes copies restored after a prior purge. Saved configuration and historical execution summaries retain their separate policies.

## Verification scope

The owned native matrix has 89 checks: six boot/authorization profiles, seventy action/error pairs, seven wall-delay actions, atomic business rejection, two-reference isolation, repeatable clocks, close during delay, timeout and unsupported-action recovery. Twelve API/database cases cover saved revisions and concurrency, actual outcomes, malformed configuration, CLI access, permissions, errors, delay, expiry, admission tampering, active definition changes and original legacy migration/request replay.

The qualification command also rebuilds affected native executables and runs adapter/model/privacy/retention/job/capacity/identity/isolation/client/documentation regressions. All faults and SQL mutations occur only in disposable owned databases and loopback peers. No application database receives fault injection.

The runner conservatively retains uncertain cleanup on start/stop error boundaries where it cannot establish the complete effect history. These outcomes remain blocked. This engineering evidence is not certification, physical interoperability, full rendered accessibility or whole SCN/AC/DX release acceptance.

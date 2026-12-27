# Internal health observations and scoped alert history

**Description:** DEV-025 makes the origin, age and limits of each local health signal visible. It separates station connection readiness, recent reference-protocol responses, control/database requests, runner observations and interface update failures.

Status: **Local backend and focused browser qualification complete; external delivery and full release acceptance remain open.** The checkpoint passed 346 engineering tests and 266 standalone native checks. See [backend evidence](planning/evidence/dev025-internal-health.json) and [approved browser review](planning/evidence/dev025-browser-review.json). External provider adapter/routing/retry/receipt work remains deferred under D11.

## Observation contract

Use a versioned `local-health-observation@1` snapshot and a consistent evaluation timestamp. Reauthorize each request against the current workspace/environment membership. A successful health request proves that this authorized API/database observation completed; it does not prove continuous availability. If the metrics request fails, present the observation source as unavailable and keep any prior values explicitly historical. Do not convert a metrics outage into a fabricated charger or reference-target failure.

Keep separate observations for:

- **Control API and PostgreSQL:** this completed request and database observation, with its timestamp.
- **Local runner:** the actual worker observation, its existing 15-second freshness budget and whether execution is deliberately disabled. No row means Unknown; an old row means Stale. Disabled execution is explicit, not an inferred crash.
- **Reference protocol:** the latest retained original response, original run/frame links, schema/error-envelope result and observation time. A fresh CALLERROR, rejected boot or invalid original response is Degraded. Pending boot remains Unknown for readiness. Stale retains the last original observed status, envelope/validation facts and time. A valid response only establishes that observed exchange. It must never imply that a station is currently boot-accepted or continuously online.
- **Virtual stations:** bounded scoped station summaries based on the DEV-017 run owner, connection epoch, registration status, original boot/heartbeat, live lease and freshness evidence. Preserve recorded connection state separately from current readiness. An intentionally closed run-owned connection is Disconnected. No usable observation is Unknown; elapsed observation freshness is Stale; an explicit observed registration rejection is distinct. A lost owner/lease cannot remain Ready.
- **Interface:** Manual refresh, Refreshing, Paused or Unavailable describes the UI only. It cannot rewrite any underlying protocol result.

The released internal reference currently negotiates the fixed, validated 60-second heartbeat; this task does not enable arbitrary external intervals. Heartbeat-derived windows reuse the implemented negotiated interval calculation: twice the original accepted interval plus the existing 30-second grace, with a minimum 60-second window for the recent protocol observation. Station readiness keeps its exact DEV-017 freshness expiry rather than extending it. Do not replace a valid slower negotiated interval with the old fixed 120-second protocol threshold. Expose the interval/window and actual expiry alongside the source timestamp. No business capacity, step, run or cleanup budget changes.

Retained response health must link to exact same-scope original evidence; expiry or missing provenance is explicit and cannot yield an unqualified green claim. Keep legacy missing metadata Unknown/Unverified. No external CSMS or OCPI health is inferred from the internal reference.

## Local alerts and delivery

Deduplicate an internal problem by workspace, environment, original run and category. Show the actual first cause, separate cleanup/recovery facts, observation time and source run link. Repeated health reads cannot create duplicate alerts, re-run a scenario or claim a notification was sent. A changed historical result does not become a new occurrence silently.

Represent delivery independently: `NotConfigured` with zero attempts and no destination while D11 is deferred. Do not pretend to exercise an external SMTP/webhook success without an authorized configured destination. Keep a bounded adapter/delivery contract ready for later configuration; delivery failures, retry limits and receipts must be qualified against the actual selected provider before activation. Authentication email configuration is not permission to send operational alerts to an invented recipient.

## Console and recovery

Use the shared neutral tokens. Put source and observation time next to each status. Keep station → station detail → observed run → exact frame navigation scoped. Show a bounded station subset and a link to the full station list when more exist. Put local alerts in a compact table with explicit delivery status and original cause.

Manual refresh is explicit; permit one active request, preserve keyboard focus and useful prior context, and expose an accessible success/error status. On source failure, show the failure and mark retained observations historical; on recovery, replace them only with the new authorized snapshot. Lost access removes protected data. Reuse the bounded network/loading recovery introduced by DEV-024. No failed mutation is automatically replayed.

## Qualification

Use actual native reference responses, accepted and rejected boots, a valid slower heartbeat, explicit run closure and only owned worker/database faults. Exercise Unknown → observed → Stale, fresh negative response, missing/expired evidence, lost owner and source outage/recovery. Demonstrate independent station/reference/worker/UI signals and exact scoped source links. Repeat health reads to verify alert deduplication and zero external delivery attempts.

Review desktop/mobile, keyboard focus, manual refresh failure/recovery and current-access denial in the disposable browser workspace. Record the actual evidence and limitations. Keep full release SCN-21/AC-21 and unexecuted accessibility/zoom checks open.

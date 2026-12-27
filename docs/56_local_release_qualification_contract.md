# Local R0 release qualification and measured workload

**Description:** DEV-035 assembles assertion-level local release evidence without promoting historical task tests or synthetic previews into accepted customer workflows. It adds a repeatable ten-minute native workload within existing approved limits and records unfinished release checks explicitly.

Status: Bounded measured checkpoint and release index implemented. Full local release acceptance remains pending tasks 001–034 and the remaining scenario/NFR assertions.

## Measured native reference profile

Use one owned Perry API/runner and an isolated PostgreSQL cluster, ten saved virtual stations and at most two concurrent charging runs. Each run uses the pinned internal OCPP 1.6J lifecycle and existing five-minute/step/cleanup/capacity budgets. This is ten configurations with two executing stations, not ten simultaneously connected chargers or a scale-test profile. No external target, account provider, model or deployment is activated.

Warm up with a completed original charge, exclude it explicitly, then admit successive bounded charges for at least 600 wall-clock seconds. Measure admission HTTP response latency separately from run completion/queue time; measure successful control reads separately. Record every attempted call/error. Require at least 1,000 observations per latency path before a percentile target can pass. Do not silently extend the approved run duration or increase concurrency to improve sample count. Use nearest-rank p50/p95/p99, sample counts, actual duration and exclusions.

Poll captured frames and record their first HTTP-visible observation against source capture wall time on the same host. This conservatively includes pre-commit and HTTP/poll delay; it is not a direct database-commit timestamp or rendered browser display measurement. At each terminal run, verify complete retained capture ordinals within each connection epoch and the actual outcome/cleanup/gate. Report raw capture-to-API visibility separately from the still-open browser display requirement. Source sequence numbers shared across runs are not expected to be contiguous within one run.

Sample the native server's RSS and CPU at one-second intervals, with explicit units/process boundaries and sampling limitations. PostgreSQL, operating system and Python measurement client are excluded. Observe executing/online reservations and queue depth, record any quota overshoot, and keep all errors visible. Sampled RSS cannot prove a continuous peak.

## Release matrix

Link each R0 scenario branch and NFR to exact current/historical evidence, expected observations and unresolved assertions. A task checkpoint is not a whole scenario pass. Preserve canonical SCN/AC definitions and Not-run acceptance records until all required assertions and reviewer findings are satisfied. Hosted recovery and later protocol/physical/roaming/provider branches stay outside local R0 acceptance.

Actual browser zoom, assistive technology, full reduced-motion/network inspection and remaining state transitions stay open. Credentials deferred by the owner are configuration boundaries, not fabricated successful integrations. Unknown workload samples, failed checks or interrupted qualification produce an incomplete or failed result with cleanup evidence. Retain measurements and source/binary digests; stop only owned disposable services.

## Recorded measurement and artifact boundary

[The measured checkpoint](planning/evidence/dev035-native-workload.json) ran for 600.719 seconds with 1,229 complete passing charges, 8,444 read samples and 24,580 capture-to-API visibility samples. Read p95 was 43.630 ms; admission p95 was 29.459 ms; capture-to-API p95 was 169.335 ms. No errors or observed capacity overshoot occurred. Maximum sampled native RSS was 284,000 KiB; this is sampled server memory, excluding PostgreSQL/OS/client and without a continuous peak claim.

The measurement used pinned API SHA-256 `5cfc57b9cb46b56bd32c630c0070b266271b7da33e3d34c5fef2c15a41c6214a`, started before the DEV-036 compatibility fix. The normal app now uses the separately qualified DEV-036 binary. These performance results remain historical and are not silently assigned to that newer artifact. The [release matrix](planning/r0_release_matrix.json) indexes 12 local scenario branches, 14 NFRs, incomplete prerequisites and unexecuted assertion/reviewer work. Browser display, full accessibility and final-artifact release qualification remain open.

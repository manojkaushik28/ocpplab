# Non-functional requirements

Status: Proposed targets for review. Owner: Engineering lead; measurements owned below. These are pilot engineering budgets, not SLAs. R0 reference workload: one developer machine, 4 CPU cores/8 GiB RAM available, 10 simulated stations, two concurrent runs, five frames/station/second, synthetic payload ≤64 KiB, local database and no external transport. Record actual machine and engine build for every measurement. Hosted/load targets require a separate approved capacity profile.

| ID | Requirement and target | Measurement / acceptance method | Owner / release |
| --- | --- | --- | --- |
| NFR-01 | Control reads p95 ≤300 ms; run admission p95 ≤1 s excluding queue/execution | Warm 10-minute reference workload; report p50/p95/p99 and sample count; zero unreported errors | API lead / R0 |
| NFR-02 | Committed frame visible p95 ≤2 s; zero unexplained sequence gaps | Compare capture and display clocks during 10-minute run; injected gap must appear as incomplete evidence | Evidence lead / R0 |
| NFR-03 | R0 supports reference workload within 2 GiB application RSS, excluding database/OS | Measure RSS, CPU and queue depth; no quota overshoot during concurrent admission | Runner lead / R0; R2 separately budgeted |
| NFR-04 | WCAG 2.2 AA target; all first-run/evidence actions keyboard accessible at 360/1440 px | Automated accessibility scan plus keyboard/screen-reader review, visible focus, error labels, reduced motion and 200% zoom; document unmet criteria | Design/QA / R0 |
| NFR-05 | Zero cross-workspace data exposure across API, streams, exports and object store | Two-workspace negative suite on every protected resource; revoked session/grant rechecked within proposed 60 s | Security/QA / R0 |
| NFR-06 | Zero credentials, raw access tokens or test token identifiers in default exports/logs | Synthetic canary secrets through header/payload/error paths; fail closed if redaction uncertain | Security / R0 |
| NFR-07 | Restart identifies abandoned runs ≤60 s after API/runner available; committed evidence retained | Restart during boot, active charge and cleanup; reconcile lease and record honest terminal/cleanup outcomes | Operations / R0 |
| NFR-08 | Cancel stops new dispatch ≤2 s; cleanup deadline ≤30 s locally | Wall-time injection at queued/running/timeout states; no new case after cancellation acknowledgment | Runner/QA / R0 |
| NFR-09 | Replay/same seed produces identical normalized state/assertions | Run fixture twice, compare excluding only declared IDs/capture times; pin normalization rules | QA / R0 fixtures; R2 imported replay |
| NFR-10 | Proposed hosted RPO ≤15 min and RTO ≤4 h; no local durability claim beyond committed store | Staging restore drill with backup manifest, data/key availability and timestamps; region reviewed | Operations / R1 |
| NFR-11 | Hard workload and resource budgets enforced before and during execution | Concurrent quota test plus target-disconnect/load stop-threshold fault injection; measure cleanup/usage accuracy to ±1 s | Platform / R0; load R2 |
| NFR-12 | CI required-case verdict and JSON/JUnit agree in 100% of golden fixtures | Validate pass/fail/skip/timeout/cancel/infrastructure fixtures; missing evidence blocks gate | QA / R1 |
| NFR-13 | Proposed default retained run/frame data 7 days, audit 90 days; deletion completes ≤24 h after expiry | Advance retention clock; check DB/index/blob removal and export invalidation; backups expire ≤30 days | Data/operations / R0 design, hosted R1 |
| NFR-14 | No live egress from public demo or offline replay; external jobs default deny | Browser network inspection (demo data bundled) and runner egress-denial tests incl. redirects/DNS changes | Security / R0 demo, R2 replay |
| NFR-15 | Each protocol support claim has edition/schema pin and lifecycle evidence | Coverage review rejects missing artifacts; version-specific charge/onboarding-to-CDR required | Protocol lead / every release |
| NFR-16 | Load reports include p50/p95/p99/errors/connections/reconnect/resource use with denominators | Record wall-time latency separately from logical simulated time; threshold stops growth ≤2 s (proposed control interval) | Performance lead / R2 |

Default run budgets: 5 min wall time, 30 s step deadline, ≤2 concurrent runs and ≤10 online simulated stations per local workspace; retry limit 2 only for safe operations. The 10-minute measurement workload consists of successive bounded runs, not an exception to the 5-minute run limit. Limits are proposed configuration, not a pricing tier. Any larger capacity requires approval of a measured workload, target enrollment and recovery budget (DEC-05). No hosted availability percentage is promised.

# Local run integrity, recovery and reproducible build delivery

**Description:** This guide records the first development increment under the complete 106-task plan: sealed run evidence inventories, truthful transaction cleanup, bounded receive queues, immutable admission qualification and a fresh-source build/recovery checker. It explains the new API/UI behavior and the remaining acceptance limits.

Status: Implemented locally on 2026-12-23. This advances W1; it does not complete W1 or the whole product. DEV-020's bounded snapshot/idempotent-admission contract has engineering qualification; all whole SCN/AC and DX acceptance records remain pending. The isolated Python ADK runtime answer is still outstanding. Google/GitHub/SMTP credentials and AWS setup retain their earlier deferred status.

## Run evidence integrity

Migration `015_run_integrity.sql` adds expected frame/assertion counts and a scoped integrity view. The runner seals the counts at finalization and checks the required assertion count derived from the immutable saved suite. Current reads compare the retained frame/check inventory, scoped assertion references, original schema verdicts and epoch/action/message/direction request-response pairing.

Runs expose `captureIntegrity`, `expectedFrameCount` and `expectedCheckCount`. Integrity is Pending while admitted, Complete when the retained inventory matches, Incomplete when capture/references/pairing are missing or inconsistent, Expired after retention, and Unverified for historical runs that have no sealed inventory. Unverified historical execution and recorded gate are retained; they do not acquire a verified current passing gate. Re-run the suite for new complete evidence.

Run details and listings, JSON/JUnit reports, CLI/client reads and analytics now agree that incomplete/unverified evidence cannot count as a current passed gate. Reports may still show a historical Passed execution while their current gate is Blocked. The UI explains this rather than rewriting the historical verdict. Inventory checks establish capture consistency, not cryptographic tamper resistance against a privileged database administrator or protocol certification.

## Transaction cleanup and cancellation

The runner remembers a confirmed run-owned transaction before persisting its acceptance assertion. If the assertion store fails, cleanup can stop that known transaction. A missing start acknowledgement is explicitly uncertain; only the state of the internal run-owned reference CSMS may identify a transaction for cleanup. External transaction IDs are never guessed from this mechanism.

An uncertain authored stop is not automatically replayed. Lost acknowledgements or forced/failed connection closure cannot be reported as complete cleanup. The reference close path attempts orderly shutdown, then always attempts to release its own sockets/listener within bounded fallback windows. Forced closure remains uncertain. Active cancellation and role/credential revocation stop further authored dispatch while allowing the run-owned cleanup path under its current lease. Worker loss fences the job and preserves uncertain effects rather than replaying it.

The protocol layer preserves a deliberate dispatch-cancellation reason instead of replacing it with a generic evidence error. It bounds queued inbound work to 64 frames and 512 KiB, separately from the approved 64 KiB frame size and eight outstanding calls. Overflow closes the connection and fails pending work explicitly. Already queued messages cannot invoke handlers after the peer is closed. These are defensive local buffer bounds, not a new capacity offering or SLA.

## Immutable admission qualification

The new native API case submits the same saved run concurrently six times, changes future model/suite revisions, waits for the original snapshot result, checks a changed-body conflict, and loses an HTTP response before retrying with the same logical key. The qualified result is one logical run and audit creation, unchanged original model/suite/fixture/baseline/engine/policy/seed/budgets and no duplicate admission after response loss.

This closes the bounded engineering deliverable DEV-020. It does not accept the entire concurrency, scheduler, cancellation, release or standards scenario families. The [source-backed evidence record](planning/evidence/local-foundation-2026-12-23.json) identifies commands, source revisions and limits; the [task register](21_complete_task_plan.md) retains every other remaining condition.

## Clean source and failed-build recovery

Run `python3 scripts/qualify_clean_build.py` to copy an explicit source allowlist into an isolated temporary snapshot. It excludes the original `.local`, `node_modules`, `dist`, credentials, Git metadata and environment files; rejects source symlinks; installs locked main-project dependencies with lifecycle scripts disabled; fetches/verifies the approved official bundle; builds native API/CLI and browser assets; checks links/type/planning/viewer/regressions; and verifies a fresh native listener and released port.

It also injects a syntax error and temporarily removes the TypeScript tool in that disposable copy. Both failures must preserve the previously published site, missing tools must explain `npm ci`, and restoring the source/tool must rebuild successfully. No user source, existing database, identity service, mail destination, model or cloud resource is changed by these fixtures. Snapshot build output is removed by default; logs, source digests, build manifests and a result record remain under `.local/qualification`. Use `--keep-snapshot` only when the build reproduction itself needs inspection.

This is a fresh project source/dependency/output qualification on the current supported macOS host, which already supplies documented system prerequisites. npm may use its integrity-checked package cache. It is not a fresh operating-system installation, database/identity reset drill, full onboarding acceptance or a Windows/Linux distribution claim. DEV-005/034 remain partial for their full closure obligations.

The failed TypeScript ADK/Perry experiment now lives in `scripts/qualification/adk-native` with its own dependency lock and runtime requirement. It is outside the main product/development dependency graph and is not compiled into the API. Python ADK remains an isolated prepared candidate; moving the experiment does not approve its runtime or enable a provider.

## Verification and remaining work

Native API checks cover missing unasserted frames, same-count mismatched message pairs, missing assertions, legacy inventory, real database faults during transaction assertion/start/stop capture, active cancellation, membership revocation, process restart, concurrent idempotency and response loss. Protocol checks cover the original seven cases plus cancelled dispatch before send and receive-queue overflow. Existing real-identity, SDK/MCP/schedule and browser-session integration remains separate verification.

Full W1 still needs the complete typed contracts, all redaction/error/recovery branches, broader screen/accessibility states, actual browser-download completion verification, local policy/operational/enquiry closure and complete R0 scenario/NFR evidence. Later waves remain in the complete plan. Do not mark all 106 tasks, all R0 cases or hosted readiness complete from this increment.

Executed final checks: 30 native API/CLI cases, nine native protocol cases, seven real-identity integration cases and the isolated clean-source/failure-recovery qualification passed. The latter includes the 13 preview/managed-skill/assistant-contract regression tests and documented system prerequisite limits. The local application now runs the tested native binary with migration 015. Browser download completion and full screen/accessibility acceptance remain open.

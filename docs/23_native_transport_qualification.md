# Native WebSocket lifecycle and correlation qualification

**Description:** This document closes the bounded DEV-002 transport task with native Perry client/server evidence. It describes handshake admission, frame and queue bounds, cancellation/deadlines, reconnect epochs and forced-close recovery, together with a repeatable qualification command and explicit scope limits.

Status: DEV-002 engineering qualification completed 2026-12-24 UTC. This is one completed task in W1, not acceptance of the entire OCPP lifecycle, all 40 release scenarios or the full platform. DEV-003 persistence/runtime validation is the next unfinished task. The user's instruction is to finish tasks one at a time; already closed DEV-001 and DEV-020 remain closed.

## Delivered behavior

The production reference listener now uses a shared admission callback that checks its exact run-owned path, loopback source, offered `ocpp1.6` subprotocol and single-station limit before consuming admission. Missing/wrong protocol or path attempts cannot prevent the subsequent valid station from connecting. The native server qualification exercises this exact callback and actual schema-validated BootNotification/Heartbeat handlers.

`openLocalOcppSocket` explicitly bounds the handshake, requires negotiated `ocpp1.6` and rejects nonlocal endpoints or URL credentials before opening a socket. It is the current internal loopback connector, not an external-target enrollment API. `OcppPeer` requires an open negotiated socket. Binary messages close with a visible rejection; malformed text envelopes are diagnosed without completing an unrelated request.

Outbound CALLs are serialized and byte-checked before asynchronous capture. Their wire snapshot is independent of later caller mutations. UTF-8 bytes, not character counts, enforce the 64 KiB bound. The existing eight-request cap, 64-frame/512 KiB receive queue and bounded duplicate history remain enforced. Late, duplicate, unmatched and old-epoch responses cannot satisfy another pending request. Duplicate inbound CALLs do not repeat handler effects.

Closing the local peer settles all pending waits, clears their step timers, prevents queued handlers or delayed outgoing capture from dispatching after closure, and starts a bounded two-second graceful-close fallback. A peer that ignores the close handshake is forcibly disconnected and diagnosed. Cancelling a wait or closing transport does not claim that an already transmitted remote command was undone. The run engine retains its separate outcome/cleanup/evidence gate contract.

New run snapshots identify `local-native-runner@3` and `local-ocpp16-transport@2`; historical snapshots retain their original values.

## Native compatibility guard

The unresponsive-close test reproduced an empty buffered read reaching `receiver.write` in the pinned WebSocket dependency's forced-close path. Native builds now generate a complete local copy of **ws 8.23.4**, preserving its installed license, with a narrow guard that skips null/undefined read results and preserves nonempty chunk handling. Both the exact installed source checksum and version are checked before applying the guard; an unexpected source or version fails the build for review.

Perry compiles the generated package through its ESM entry alias. Keeping the complete package together preserves named exports and circular module identity. Installed `node_modules` files are not edited. Generated files are updated atomically and unchanged copies are left untouched. Each native build manifest records the alias, patch revision and original/patched source hashes. Perry remains pinned at 0.5.1665 with the qualified LLVM object tools.

Additional tests temporarily hid the generated source copy after compilation, restored it in a finally block, and passed native correlation, forced close, immutable wire snapshot and server boundary checks. Those tested binaries do not need that generated JavaScript source copy to execute. This is not a universal dependency-free deployment claim; the host and other application dependencies still require their own qualification.

## Qualification matrix

| Area | Executed cases |
| --- | --- |
| Correlation and epochs | Unmatched/duplicate responses, eight out-of-order results, late reply on the same connection, timeout/reconnect, abrupt disconnect/reconnect, 20 connect/exchange/close cycles with distinct epochs |
| Deadlines and cancellation | Silent counterpart timeout, handshake timeout, cancellation before send, cancellation of eight outstanding calls, closure during response capture, late completion of outgoing/incoming capture after deadline, no calls accepted after close |
| Framing and bounded work | Oversized inbound/outbound text, multibyte UTF-8 overflow, binary rejection, malformed-then-valid input, frame-count queue overflow, byte-count queue overflow, no queued handler effects after close |
| Failure and snapshot behavior | CALLERROR, invalid response schema, outgoing dispatch rejection, incoming capture failure, caller mutation while capture waits, abrupt and graceful disconnect, unresponsive close peer |
| Native server admission | Non-upgrade HTTP refusal, unsupported upgrade-version refusal, wrong path, missing/wrong subprotocol, valid offered protocol after rejected attempts, second-station refusal |
| Native server frames and release | Valid fragmented CALL assembly/correlation, one response to duplicate CALL, aggregate fragmented-message size rejection, process shutdown and immediate port reuse |

The client matrix has **35 cases**. The native-server fixture has **11 checks**. The original native WebSocket smoke test also passes. Invalid-version upgrade refusal on the native path may be a connection reset rather than a particular HTTP error status; the test requires no successful upgrade and verifies that a valid station can still connect afterward. No stronger error-status claim is made.

## Repeat the evidence

```sh
npm ci
npm run standards:fetch
npm run test:transport
```

The command requires the documented local system/toolchain prerequisites. It rebuilds all three native fixtures, verifies build-manifest hashes, runs the complete client/server/smoke matrix using owned loopback ports, detects source changes during qualification and writes `.local/qualification/dev002-result.json`. Node supplies only controlled test peers; the transport implementation and admission handlers are native Perry. No database, identity configuration, provider credential, external charger, AI model or AWS resource is changed by this command.

For application regression after rebuilding the API, use `npm run api:build`, `npm run test:api` and `npm run test:identity`. The latter uses the existing local Keycloak and isolated synthetic test database and creates/removes its own synthetic identity fixtures. Final regression evidence for this closure passed **30 native API/CLI tests and 7 real-identity integration tests**, plus TypeScript checking. The [engineering evidence record](planning/evidence/dev002-transport.json) captures source digests, build manifests, test results and limitations.

## Closure boundary and next task

DEV-002's declared upgrade/subprotocol, bounded frames, unique correlation, disconnect, timeout, local cancellation and reconnect-epoch branches now terminate within the fixture budgets without accepting an unrelated response or retaining an occupied native listener. The tracker marks this bounded engineering task Done. SCN-01/19 and their full version/profile branches remain pending until their complete lifecycle and release evidence is accepted.

This qualification is for the current macOS architecture and selected uncompressed local text transport. TLS, compression, external/physical interoperability, persistent fleet lifecycle, broader recovery/performance work and complete protocol certification are not qualified by these checks. DEV-003 is next; later tasks and the pending ADK runtime/credentials/AWS decisions retain their existing scope and timing.

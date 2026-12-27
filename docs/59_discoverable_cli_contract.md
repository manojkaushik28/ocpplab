# Discoverable native CLI inputs and output

**Description:** DEV-038 completes the local command interface with explicit JSON/human output, bounded JSON from a named file or stdin, stable gate/error exits and safe help. It builds on the qualified browser/keyring and scoped service-token paths without widening API operations or authority.

Status: Local implementation qualified on the recorded macOS architecture; specification preceded implementation. Current offered native platform is the qualified local macOS architecture; other installers/platforms require their own D12 qualification/publication review.

## Input contract

Preserve existing aliases and generic catalog calls. `--file PATH` reads one regular bounded JSON document; `--file -` reads one bounded stdin JSON document to EOF. Unknown flags, duplicate flags, invalid resource IDs/context, missing original idempotency keys, invalid JSON and unsupported operation fields fail before authentication or dispatch. stdin is for operation input, never a substitute plaintext credential store. Ordinary request bodies are at most 16 KiB; the existing private offline validation route accepts at most 65 KiB. Generic call envelopes add at most 2 KiB of bounded context, while the serialized request body must still fit its operation limit. Stdin must reach EOF within five seconds and stops at the limit plus one byte. Named files use an owned descriptor, no symlink/FIFO/device input and bounded reads, including if the file grows. Original mutation keys never change automatically.

The CLI remains local IPv4 loopback only. Explicit CI credentials bypass OS lookup, fixture use requires `--as`, and real-account commands require explicit workspace/environment. `--schema`, help and managed skill discovery require no account/keyring lookup. No secret may enter help, errors, human tables, progress or diagnostic output.

## Output and exits

`--output json` remains the compatibility default. JSON commands write one complete result to stdout; structured failures go to stderr. Browser-login progress remains explicitly identified and contains no token. `--output human` presents concise operation/context/result information using readable text and preserves all failure, incomplete-evidence and gate distinctions. Unknown output modes fail explicitly. Human item lists include a compact summary table; terminal controls/bidirectional formatting are neutralized and credential fields/patterns are redacted. Run qualification (gate, cleanup, evidence, capture, assertion status and blockers) precedes detailed output. Long displays explicitly disclose truncation and point to JSON; presentation never turns an incomplete result into a pass. JUnit export remains XML and is not silently rewritten as a table.

Run/watch exits remain 0 for a verified complete pass, 1 for an obtained nonpassing terminal result and 2 for client/auth/validation/retrieval/watch failure. A wait timeout does not cancel the server run. Commands do not automatically retry mutations or invent idempotency keys. Human mode changes presentation only; API requests, authorization, pagination and verdicts must be equivalent.

## Qualification and distribution

Exercise actual native help/schema/output parsing, stdin EOF/size/invalid input, existing aliases and generic calls, human/JSON parity, CI/keyring/fixture precedence, pass/fail/incomplete/timeouts and secret-free errors. Retain actual compiled/source identities and failure cleanup. Do not publish installers, packages or signing claims without the corresponding qualified artifact and D12 disposition. Unqualified platforms and whole release/accessibility acceptance remain open rather than inferred from local compilation.

## Current checkpoint

[138 affected regression tests passed](planning/evidence/dev038-discoverable-cli.json), including twelve dedicated actual native CLI cases, existing real-account browser/keyring/CI precedence and native API/catalog regressions. The dedicated cases exercise stdin/file replay/conflict, encoding/size/EOF/FIFO/symlink refusal, generic pre-authentication validation, human/JSON result parity, actual passing/failed/missing-capture gates, queued timeout/explicit cancel, XML and terminal/credential redaction. No additional OS, installer, signing, distribution, every-client or full release acceptance is inferred.

# Controlled optional local validation UI

`packages/ui/trace_payload_validation.ts` is unmounted. It changes no
existing envelope-only component, route, capability, server, stylesheet or build.
The website's neutral card/field/button/actions/hint conventions are reused.
There is no animation, smooth scrolling, timer, automatic request or transport
implementation. Native form/checkbox/button semantics provide keyboard operation;
status is labelled, live and focusable. Pending submission focuses status before
disabling its initiating button. Focus failure never blocks clearing/submission.
Actual browser/AX, mobile, contrast and OS reduced-motion checks remain unrun.

## Interface

`mountTracePayloadValidation(host, {namespace,scope,destination}, ports)` returns
`{clear(),invalidate(),dispose()}`. Scope has exactly workspaceId/environmentId.
Destination must be canonical HTTP(S) on localhost/127.0.0.1/[::1] with the exact
`/v1/workspaces/{w}/environments/{e}/trace-imports/validated` path and no
credentials/query/fragment. The destination is visible as text, not a link.

The parent injects:

- `assertCurrent({scope,operation:'traceImports.validateCreate'})` (synchronous
  display/lifecycle gate, not actual IAM proof).
- `validate({scope,operation,method:'POST',destination,rawNDJSON,
  consent:'TransientLocalProcessing',signal})` (explicit submission only).
- `parseReceipt(unknown)` returning exactly `{state:'ValidationCompleted'}`.
  This parent closure must use the actual shared server response parser when
  integrated. The UI receipt acknowledges completion only, never valid or saved.

The parent binds the approved selected baseline and owns original-key recovery,
actual authenticated local-only transport, timeout, exact returned report parsing,
server privacy guarantees and persisted review lifecycle. The component cannot
prove that an injected callback obeys these boundaries. No transport is mounted
and a supplied display receipt never grants current access or schema validity.

The callback receiver/arguments are preserved. Static adapter failures are made
with `tracePayloadValidationUIFailure(code)`; unbranded or hostile errors render a
static unavailable message without reading their properties/prototypes. Supported
codes: AccessUnavailable, LocalOnlyUnavailable, InvalidTrace, LimitExceeded,
Conflict, Unconfirmed. No raw error, payload, server message or configuration
excerpt is displayed.

## Data lifetime

Consent starts unchecked, is required for every explicit submission and is reset
when submitting/clearing. Drafts are never auto-submitted, parsed, logged or stored.
The textarea is cleared before the callback, and the component releases its local
raw-string reference immediately after invoking it. Only the trusted injected port
receives raw text. This is not a promise of physical memory erasure or callback
reference control. Acknowledgements contain no payload/report bodies.

AbortSignal/generation/host-owner/current checks suppress stale results. Clearing,
consent/input change, parent invalidation, pagehide, remount and disposal clear raw
input and prior acknowledgement. Detached explicit invalidation also clears before
reattachment. Cancellation/failure does not claim the server rolled back; the user
is told an outcome may already exist and to check before explicitly retrying.
There is no implicit retry. Parent scope/access/session/visibility changes must
call invalidate or dispose; no continuous current-permission monitor is invented.

## Check

`python3 tests/trace_payload_validation_ui_test.py` runs strict TS, exact four-input
controlled Node and two-input browser bundles, privacy/lifecycle/focus cases and
module/global no-transport/no-timer tripwires. The controlled DOM is not browser
layout, actual keyboard/AX, HTTP, real IAM, local server validation or OS-egress
proof. A 16 MiB UTF-8 input check is defensive; actual server/body/output bounds
remain the parent's responsibility.

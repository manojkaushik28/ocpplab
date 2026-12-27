# Isolated charging preview and static evidence contract

**Description:** DEV-030 hardens the original public Perry/WASM workflow, synthetic findings and static report. Public explanation remains usable without a private API, live target, motion or successful WASM initialization.

Status: Implemented and bounded-qualified: 74 affected tests and isolated rendered workflow/outage review. Specification preceded the DEV-030 changes. Shares codex-neutral@1 and the public route/claim contract in [document 50](50_public_product_website_contract.md). No live charger, private transport, normative schema publication or customer evidence enters the preview.

## Workflow and controls

Perry owns the six-stage Connect → Authorize → Start → Meter → Stop → Inspect state and logical clock. Play stops at completion; Pause stops progress; Step and direct stage selection pause playback. Reset clears playback and failure. No stage exceeds bounds. Opening a message pauses playback and preserves the actual trigger for Escape/Close focus return.

Each state renders coherent status, power, energy, logical time, session text and a bounded original message inventory. Pending checks remain pending until their supporting sample step. Meter failure means expected 150 Wh and observed 123 Wh; the assertion, message detail and linked sample report must agree. These are illustrative comparisons, not a runtime schema or interoperability verdict.

## Reduced motion and background behavior

On initial reduced-motion preference, render a coherent completed paused state. Preference changes to reduced motion pause the current playback; manual controls remain usable. No automatic playback occurs on page entry. Pause while the page is hidden. The static sample report and explicit no-animation workflow text remain available before JavaScript or when WASM fails. Do not change the user's OS/browser motion preference to qualify this path; exercise the shipped preference bridge through a controlled test environment, and distinguish that from actual browser preference testing.

## Failure and privacy boundary

A missing/rejected/late WASM initialization shows a bounded error with a static report link. Uninitialized controls cannot imply execution. A late successful initialization must recover controls coherently rather than leaving a loaded but unusable preview. Copy failures announce manual-selection recovery without a false success; static examples remain keyboard-selectable. Public scripts must not contact the API, MCP, an external provider or a charger merely by visiting or manipulating the demo.

Qualify actual compiled WASM transitions with denied network/transport functions, the shipped DOM bridge with controlled preference/failure/visibility callbacks, and real browser controls against an isolated preview whose server has no API forwarding. Record observed local requests; do not equate a static source search with complete cross-origin network instrumentation. Full browser network/assistive-technology/200-percent zoom and publication acceptance stay open where not measured.

## Verification

Exercise completion, replay, repeated failure toggles, direct stage selection, boundary steps, pause/reset and static reduced-motion entry. Verify failed assertion → exact synthetic meter payload and response → report agreement → reset. Inject only an owned asset failure and restore it for explicit reload recovery. Check dialog keyboard/focus return, mobile widths and theme, and preserve static content without a successful engine. No account state or protected owner configuration is modified. Continue automatically to DEV-031 once this bounded checkpoint is recorded.

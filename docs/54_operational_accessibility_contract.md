# Operational screen states, keyboard access and responsive review

**Description:** DEV-033 reviews the existing public/account/console surfaces as one product, fixes shared interaction defects, and records a screen/state matrix with source, role, viewport, theme and evidence. It does not promote a synthetic preview or API-only check into rendered accessibility acceptance.

Status: Implemented bounded checkpoint; complete task acceptance remains open. Uses the shared EV Lab tokens, existing route and authority rules and a clear distinction between real and sample data. No provider, physical device, external target or hosted deployment is activated by UI qualification.

## Measurable baseline

Follow the project's NFR-04 and [UI/UX baseline](93_ui_ux_guidelines.md). W3C's [WCAG 2.2](https://www.w3.org/TR/WCAG22/) distinguishes text resizing to 200 percent from reflow at a 320 CSS-pixel width. Check those separately; a viewport override is not zoom evidence. Ordinary text needs 4.5:1 contrast, with the large-text exception evaluated only where applicable. Pointer targets have a 24px minimum subject to the documented exceptions; aim for 44px operational controls. Do not claim whole WCAG conformance from a token calculation or an accessibility-tree snapshot.

Check the account name, email, two-factor settings and workspace links with a controlled account. Exercise blank, whitespace-only and corrected organization names, invalid country codes, API field errors and pending submission. At 320 px and 390 px confirm the account rows stack and the keyboard can reach each action. Verify that narrow navigation keeps the current destination and that switching themes preserves focus. Test the separate identity theme after rebuilding the Keycloak image.

## Screen and state matrix

Review Overview, Virtual stations, New station, Station detail, Test suites, Test runs, Run detail, Protocol traces, Playground, Health, Settings, Team, Developer access, Station models, Sites, Sessions, Analytics, Scheduled runs and Fleet insight. Add relevant real-account entry/onboarding/account/invitation surfaces, the public homepage/demo/docs/enquiry pages and offline documentation viewer.

For each applicable screen, identify loading, empty, success, source unavailable/error, expired/revoked access and recovery states. Record genuine not-applicable states rather than generating fake rows or claiming a disabled feature succeeded. Read-only, Operator and Administrator controls must reflect current authority. A permission change or service failure must not reveal data or silently substitute synthetic success.

Desktop review uses a useful operational viewport; mobile includes 390 and 320px. Tables/code retain labeled keyboard-scrollable regions when two-dimensional content needs it; surrounding pages must reflow. Sticky navigation must not cover focused fields or messages. Ensure headings, form labels/descriptions, field-error associations, meaningful button/link names, visible neutral focus and text for semantic statuses. Keep the bottom account action and compact current-workspace context reachable.

## Interaction recovery

Preserve edited content and exact source context across recoverable reads/errors. While a mutation is pending, the displayed draft must remain consistent with the submitted request. An uncertain result keeps its original idempotency identity and permits deliberate recovery; it must not create a replacement request automatically. Re-enabling a disabled button should restore appropriate keyboard focus without stealing focus from a different user-selected element.

Explicit reload/retry of an unavailable screen should focus a useful status or the recovered content. Dialog Escape/Close returns to the actual connected trigger. Navigation/menu expanded state and selected/current state remain programmatically meaningful. Dynamic results use bounded status announcements rather than flooding a screen reader with every protocol frame. A lost screen load exposes recovery and never remains a permanent unexplained spinner.

Reduced-motion preference disables decorative transitions and automatic preview playback, with static explanation and manual controls still available. Do not alter the owner's OS accessibility settings to qualify a web page. Actual browser preference, zoom and screen-reader work must use supported tooling or an explicitly arranged manual review; unexecuted cases stay open.

## Qualification and safety

Use disposable named-loopback origins and guarded local data/services. Separate real-account evidence from explicit fixture-mode screen inspection. Browser UI actions use the approved computer-use tool; read-only DOM/style inspection may measure rendered names, contrast, geometry and focus. Never inspect owner cookies, hidden stores or provider secrets. Inject faults only into owned services and restore them after review.

Source/build/unit checks supplement the rendered matrix. Record the actual tested rows, discovered fixes and incomplete rows without counting the same case repeatedly. No browser download/consent/password step is assumed completed merely because its API path worked. Preserve the existing normal app and protected configuration while continuing unblocked work.

## Recorded checkpoint

[103 affected tests](planning/evidence/dev033-ui-states.json) and [rendered observations](planning/evidence/dev033-browser-review.json) accompany the [observed and incomplete screen matrix](planning/ui_state_matrix.json). Fixes cover pending/uncertain form locking and focus, the Viewer direct station route, intermediate header overflow, administrator table-label overflow and light secondary contrast. Full actual zoom, assistive technology, motion preference and remaining role/state interactions are explicitly open. Historical test totals are unchanged; seven inherited duplicate HTTP executions were removed from future unit discovery.

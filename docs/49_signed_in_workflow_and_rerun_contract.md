# Signed-in workspace workflow and reviewed repeat runs

**Description:** DEV-028 completes navigation through the existing real-account organization/workspace, station, suite, run and evidence screens, and adds a reviewed repeat-run draft using original admitted inputs. It preserves current context and safe sign-in returns without substituting public demo data.

Status: **Implemented and qualified for the bounded local workflow, with isolated real-account browser evidence. Complete task/release acceptance remains open.** Existing real Keycloak onboarding, scoped creation/admission and evidence APIs remain authoritative. No provider credentials or additional owner decision are required for this local work.

## Reviewed run preparation

A permitted Operator/Administrator can choose **Review repeat run** from a retained or historical run. This opens a preparation page/form in the same workspace/environment; navigation never dispatches work. Fetch the original authorized run and exact current station and immutable suite revision, including when those resources are outside the first list page. Identify the source run, station, selected model/target/suite revisions, original seed, selected case or admitted integer inputs and explicit no-case selection.

Use only explicitly recorded admitted configuration. Do not infer inputs from frames, a historical verdict, current suite defaults or the first available station. Unsupported/legacy/missing admitted input metadata is an explicit unavailable state. Missing/foreign/revoked resources, archived stations and changed station model/target revisions block repeat preparation without falling back to a different resource. Evidence expiry preserves the historical result; original retained configuration may prepare a new run where explicitly available, but cannot restore old evidence.

Label the operation as a **new run** using the selected original inputs under the currently installed engine/policy. It does not reproduce a past connection, transaction ID, physical event, transport timing, evidence frame or old runtime. The new admission records its own versions, provenance, result and cleanup. Current permission, target/model compatibility, capacity and limits still apply at admission.

Keep ordinary run preparation editable, while source context clearly identifies which values were loaded. Selecting a different input is a new explicit preparation. Preserve empty selection as no execution. A Viewer sees read-only navigation and has no start/repeat control; direct form URLs cannot bypass the existing API authority checks.

A station detail **Start test run** link preselects that exact authorized station. Query parameters used for preparation are consumed by the console and never forwarded as unknown API list filters. History pagination preserves intended preparation context only where explicit; it cannot imply a station-filtered history unless that filter is actually implemented. Missing source resources fail explicitly.

## Submission and recovery

Only the user's explicit start action submits the reviewed draft. Reuse the existing `runs.create` operation and current admission/idempotency contract. Keep the original key for an explicit retry of the same uncertain request; changing the input creates a new intent. An accepted response navigates to its actual durable run, and execution remains Queued/Running until observed terminal evidence arrives. Do not show a passing result from a click or replay an uncertain operation automatically.

Preserve labels, focus, draft values and actionable failure/retry states. Explain current target and virtual-only scope before submission. No valid source, no compatible station/suite or unavailable backend means no enabled submission. Preserve original first-cause/evidence navigation and trace/health return context.

## Account and environment context

Retain the real identity and organization/workspace onboarding flow, administrator MFA and current-membership environment switching. Scope temporary onboarding drafts and pending create intent to the authenticated account. A draft from another account must not populate the form; an unowned legacy unscoped draft must not be silently adopted. Retain the same account's draft across the required MFA handoff. Successful creation clears only that account's completed draft.

Preserve safe local route/query/frame context across sign-in. Accept only bounded same-origin application paths and the implemented query/fragment forms for those screens. Reject absolute/protocol-relative URLs, unknown route/query forms, duplicates, control characters and excessive return state. Reauthorize the destination after authentication. Saved opaque trace/page positions are context, never access grants. No arbitrary external return or target URL is introduced.

Keep public synthetic previews distinct from signed-in actual workspace screens. Denial, expired sessions, unavailable dependencies and stale revisions cannot fall back to synthetic stations, passing runs or a demo workspace. Use the shared neutral components and clear loading, empty, error and success states.

## Qualification and remaining acceptance

Exercise actual native admitted default, explicit-case, integer-override and no-case inputs; source lookup beyond list pages; foreign/revoked/archived/changed-revision refusal; Viewer denial and response-loss/idempotency behavior. Test return-context parsing against unsafe URL/query/fragment cases and account-specific draft storage. Verify ordinary list pagination continues to satisfy its declared API query contract.

Through approved disposable browser workflows, follow station → preparation → actual new run → original evidence, then source-run repeat review → explicit new admission. Exercise denial/outage/retry, labels/focus, empty states, mobile and neutral themes. Real-account signup/verified onboarding/MFA and environment switching must be tested with disposable accounts before claiming complete DEV-028 acceptance; development identities alone do not establish that flow. Keep actual 200-percent browser zoom, full accessibility and whole release acceptance open where unexecuted.

Implementation order: reconcile recorded-input and safe-return contracts → source-aware preparation/navigation and account draft isolation → native/contract tests → focused rendered real-data review → task/evidence/status updates. Continue automatically through unblocked work; Google/GitHub/SMTP/model and deployment activation remain separate.

## Browser identity fixture isolation

Browser cookies are scoped by host and path, not port. Real-account browser qualification therefore uses a fresh guarded database and Keycloak/Mailpit Compose namespace, a unique one-label `.localhost` preview hostname and the explicit `127.0.0.1` identity host. Local configuration may select only `localhost` or `127.0.0.1` for the identity issuer; exact configured issuer/realm/client/audience validation remains required. An explicitly configured preview origin may use those loopback hosts or one bounded `.localhost` label; external hosts, credentials, paths, fragments and non-HTTP schemes remain refused. Normal application defaults/configuration stay unchanged. No existing account cookies or owned workspace is used for this fixture.

Email verification may finish in a second tab. The original callback may resume only after a fresh same-origin server-validated browser-session read; missing OAuth state alone is never treated as authenticated. A missing/stale session fails explicitly, and no uncertain token/session mutation is automatically replayed.

## Recorded implementation checkpoint

[The affected-boundary checkpoint](planning/evidence/dev028-console-workflow.json) records **124 engineering tests**, catalog `local-v1.15`, unchanged 37 operations and migrations through 035. [The isolated real-account browser review](planning/evidence/dev028-browser-review.json) records actual email activation, MFA draft preservation, organization/workspace/station creation, original charging evidence and explicit reviewed repeat admission. Before submission there is one run; after the explicit action there are two Passed runs with identical selected inputs and different connection epochs. Exact source-frame focus and natural session-renewal return context were verified.

Cross-tab email verification exposed a callback recovery defect; the original tab now resumes only after a current server-validated browser-session read. The missing/stale-session branch was verified after actual logout. Repeat source links update when the investigator changes frame selection. Onboarding drafts use authenticated-account keys and are not loaded from an unowned legacy key.

Run `python3 scripts/qualify_console_workflow.py` to rebuild/reproduce the affected boundaries. This is not cumulative with earlier checkpoints or a new full transport-matrix run. The browser account/password/authenticator were preprovisioned in the private issuer; signup/password recovery/enrollment, rendered environment switching and full uncertain-admission/outage/accessibility/zoom/release acceptance remain open. Continue automatically through the next unblocked developer workflow task.

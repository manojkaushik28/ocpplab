# DEV036 refinement — Exact developer operation selection

**Description:** Let a real MFA human create a credential for an explicit nonempty subset of released operation IDs, or let a native CLI request that same subset before the human reviews OAuth consent. Preserve all historical omission/default, frozen-ceiling, rotation, PKCE, account and read-only MCP behavior.

**Status: Active in the normal local application; finite native and browser qualification recorded.** The backend has16 real-account/native methods and a separate old-server compatibility method;25 controlled policy/backend/CLI cases and20 controlled DOM cases retain separate boundaries. Existing catalog95/schema049 and the five-action runtime stay unchanged. The detailed tests are component proof, not complete DEV-036/release acceptance.

## Original implementation gap addressed by this increment

- `apps/api/credentials.ts:credentialChange` accepts only name/scopes/expiry at creation. It computes all current catalog operations whose capability is in the selected scopes. `allowed_operations` already stores the resulting frozen ceiling. Rotation changes token/generation and retains that ceiling.
- `apps/api/developer_authorization.ts:createAuthorization` is intentionally anonymous and does not enumerate workspace membership. It accepts a closed PKCE/native-client request and snapshots every catalog operation in its coarse scopes into `developer_authorizations.operations`. Human approval checks membership, MFA, role and export entitlement; exchange passes the stored ceiling to credential creation. Existing pending requests do not acquire later catalog operations.
- `apps/cli/developer_login.ts` and CLI discovery accept scopes but no exact operation list. They use an owned loopback callback, S256, current human consent and private OS credential storage; no token argument is accepted.
- `apps/console/developer_consent.ts` already shows the frozen IDs in a collapsed details list, but cannot distinguish a narrow request from the broad scope default. It must review the stored exact list, not regenerate it from today's catalog.
- `apps/console/developers.ts` shows coarse scope checkboxes and an informational catalog. The issuer cannot select individual IDs through the product. Journal-only qualification therefore used explicitly labeled own-fixture SQL narrowing after genuine credential issuance.
- Migration014 already supplies `developer_credentials.allowed_operations`; migration037 supplies pending `operations`. No schema migration is needed. Whether the request explicitly selected IDs is not essential to authority and is not inferred from equality with today's default list; store/review the frozen IDs in either case.

## Additive closed request contract

Creation accepts the existing required fields plus optional `operations:string[]`:

- Manual `POST .../credentials`: name, scopes, expiresAt, optional operations.
- Native `POST /api/developer/requests`: the existing exact client/name/context/scopes/expiry/callback/state/S256 fields, plus optional operations.
- Omission means exactly the historical behavior: all currently released operations for the requested capability scopes, frozen at creation/request time. Do not narrow legacy requests accidentally.
- If present, the array must be nonempty, unique, dense and contain exact case-sensitive known IDs. Null, empty, duplicates, whitespace-padded IDs, wildcard/prefix patterns, unknown/overlong/nonstring IDs and unsupported fields are400 VALIDATION_FAILED. Never treat an invalid selection as omitted/default-all.
- Each selected ID's compiled capability must be included in scopes. A read scope with a write/export ID is invalid. Extra coarse scopes are not silently dropped or added; existing role-ceiling semantics remain based on the explicit scope list.
- Bound selection to the smaller of256 and current catalog size, each ID at most128characters, and encoded selection at most8192UTF8 bytes. This remains within the existing manual/native request and32KiB CLI response budgets. Default selection must not be silently truncated if a future catalog exceeds a bound; that requires reviewed contract growth.
- Canonicalize a newly explicit selection in compiled catalog order. Persist and later return that exact vector unchanged. Approval/exchange must not reorder/recompute a stored ceiling against a newer catalog.

Approval and token exchange bodies remain unchanged/closed. They cannot accept a replacement operations list. Rotation/revocation still require the existing empty object; selection edits require a newly reviewed credential, never widening rotation.

## Eligibility, current checks and trust boundary

Anonymous request creation validates only public catalog IDs/scopes/shape. It does not check or disclose whether a workspace/user/export entitlement exists. At human review, approval and exchange, enforce current real human membership and MFA, Viewer cannot issue/approve write scope, and export scope requires the exact current explicit export grant. Retain current account/owner/session and expiry checks. Do not auto-prune a requested list when authority changes: deny or CONSENT_CHANGED, then require a new request where appropriate.

"Eligible operations" here means released IDs within currently issuable capability scopes and current coarse membership/export rules. It does **not** promise every resource/body-dependent operation will be executable. Existing endpoint-specific owner/admin/source/lease/profile/exact-grant checks remain mandatory at use. There is no complete central per-ID role policy in the current catalog; do not fabricate one or claim a catalog checkbox grants administration.

For issuance, acquire current scope/membership and an export grant share lock inside the credential transaction, recheck current human authority after waits and before commit, and fail closed with rollback/no token/audit on denial. This is separate from permission advertised by a previously loaded UI. Token strings stay show-once, hashed in storage and absent from logs, command arguments, drafts and evidence.

Validate a stored OAuth operation ceiling as nonempty/unique/known and capability-compatible at approval and exchange. A removed or reclassified ID yields409 CONSENT_CHANGED, not a silently narrowed or newly expanded grant. Existing valid old ceilings stay old after catalog growth. Existing credential rotation preserves the stored vector even if the catalog subsequently changes; current request authorization still denies unavailable/ungranted operations. No grant migration/backfill is performed.

## Compatibility and capability advertising

No environment operation is added: these account/auth endpoints are outside the95-operation environment catalog. Prefer an optional release feature object, not a spurious catalog operation or a new protocol capability:

`/api/auth/config` in real-account mode may advertise `developerAuthorization` with revision `local-developer-operation-selection@1`, exactOperations true, current catalogRevision, maximumOperations and maximumSelectionBytes. Development mode does not advertise usable real-account credential issuance.

`GET .../credentials` may add an optional matching `operationSelection` observation with current eligibleScopes, requiresHumanMfa and catalog/bounds. It is a UI observation, not an authorization token or guarantee that a later mutation will succeed. Existing list entries/allowedOperations stay unchanged.

A new CLI with --operations refuses an old server lacking this feature object, instead of omitting the field and broadening access. A CLI without --operations sends the original request and continues to work with an old server. Old clients ignore optional response metadata and retain original omission defaults. Existing95 grants and pending ceilings never expand through this change.

## Native CLI

Add optional `auth login --operations ID,ID` and advertise it in --help discovery. Operation IDs are nonsecret arguments; credentials/code/verifier remain forbidden as flags. Trim CSV separators for ergonomics, reject empty/duplicate/case-invalid/unknown/mismatched IDs with fixed errors that do not echo arbitrary raw input (which could be an accidentally pasted secret). Do not silently deduplicate or accept wildcards.

Validate local selection before reading an OS credential entry or starting a callback. After real-server capability discovery, send operations only if explicitly provided. The server validates again. Preserve S256, exact loopback callback, single-use code, bounded login wait, native private credential storage, lost-response handling and explicit logout behavior. Final public output may show safe operation count/IDs only after they have been validated, never token material. No extra keychain fields or credential-file migrations are needed.

## Console credential selection and consent

Manual creation uses the authenticated current catalog plus server-advertised eligibility. Present exact IDs, titles and capability group, with search and a visible selected count. Current role/export guards disable ineligible scopes; stale flags never replace server checks. The updated UI should start in explicit-selection mode with no selected operation, and allow an intentional "all currently released operations in these capabilities" mode that omits operations. Do not silently fall back to all when selection is empty or a feature check fails.

Changing scopes retains visibly invalid selected IDs and blocks submission until the user removes them or restores the capability; do not silently drop, add or reselect permissions. No wildcard/full-catalog shortcut is represented as a single ID. Keep scope and exact vector review visible before creation. If MFA sign-in discards the form, require a fresh visible selection rather than defaulting to all. No credential is persisted in browser storage; selection drafts, if added later, must contain only validated nonsecret IDs/capabilities and exact scoped context.

Consent renders the **stored** operations list prominently (open by default) with its exact count and scope. Today's catalog may enrich titles, never replace the ceiling. Approval is approve/deny of that list, not an edit operation. If an ID/capability is no longer valid or current eligibility is lost, show a safe failure/restart path; do not auto-fix the list. Keyboard focus, labels/fieldset semantics, disabled/error/loading states and escaping remain required. A network-uncertain creation/decision is not retried automatically; inspect original request/credential metadata before starting another.

## Isolated candidate and test order

1. Pure closed selector/default/stored-ceiling helper and original unit tests against current and synthetic grown/removed catalog metadata.
2. Copied credentials/authorization modules use it, preserving default order and stored ceiling. Add only necessary current authority/export share checks. Copied CLI accepts/validates/passes optional operations; copied UI selection/consent consumes feature metadata.
3. Isolated Node tests may use explicit mock DB/auth/keyring/browser ports and copied current catalog. Label them correctly; they are not native/real-account or UI accessibility qualification. No services/native build during the frozen journal release.
4. After central promotion/review/freeze: actual native isolated PG/manual issuance, pending/approval/exchange/rotation, no effects on invalid/current-denied input and concurrent single-use exchange; then dedicated real Keycloak PKCE/MFA and disposable OS keychain native login/callback tests. Do not inspect the owner's keychain.
5. Actual UI/browser desktop/mobile/keyboard/error/focus and old/new capability fallback qualification; regenerate only genuinely affected contracts/SDK docs after review, preserving95 operation count and no protocol action activation.

## Acceptance matrix (specified, not yet executed)

- Omitted manual/native fields equal the historical scope-derived vector, including order. Explicit singleton journal read creates only that ID and requires no get/frames/export scope.
- Every malformed/empty/duplicate/unknown/whitespace/case/wildcard/nonstring/oversize/extra field or mismatched-scope request fails before credential/pending row/audit/token/keychain/callback effects; no raw submitted value echoed.
- Current role/export/MFA/account/session/expiry loss after actual lock/owner waits denies and rolls back. Anonymous creation remains non-enumerating; approval/exchange recheck current authority.
- Explicit/omitted pending requests created before catalog growth preserve their original vectors on inspect/approval/exchange; removed/reclassified IDs cannot be silently replaced. Rotation never expands or narrows old ceilings, and accepts no operation-edit body.
- Actual pending and manual selection through all supported public fields replaces the journal test's fixture-SQL narrowing; real journal-only token sees one MCP tool and is denied other reads/export/writes. Read-only MCP never gains write actions from operation selection.
- CLI CSV/unknown/default/server-feature behavior, help, PKCE/callback/timeout/deny/replay/keyring error handling all retain no-secret output and no automatic replacement token.
- Console exact/default choice, visible count/IDs, capability filtering, retained invalid selections, stale catalog/eligibility, MFA return, consent stored list and uncertain response handling are truthful and keyboard accessible.
- Existing credentials/pending requests, old CLI/client defaults, connected credential logout, read/write/export endpoint checks, source/profile gates, existing catalog95/schema/publication and normal protected artifacts remain unchanged.

No migration, new device action or owner decision is proposed by this refinement.

## Candidate review additions

The isolated CLI verifies that an explicitly requested ceiling equals the issued credential's returned allowedOperations before private storage. A broader/different returned ceiling triggers a best-effort revoke of that newly issued connection, no storage and a fixed OPERATION_SELECTION_CHANGED error; no replacement request is made. The manual UI likewise refuses to display/use a mismatched issuance and attempts revocation under the current human account, reporting revocation uncertainty truthfully. These client checks supplement server authority, not replace it.

The copied issuance implementation rechecks the requested credential expiry after current-authority waits and before commit. It keeps export grant share locking and final human authority checks in the transaction. Actual clock/owner/role/export races and rollback remain native/PG qualification dependencies, not established by mock-port tests.

## Promotion review: current wall-clock expiry checkpoints

The original17-case candidate is preserved in `historical17/`. Approval originally checked pending and credential expiry before scope/export/current-account waits; a later lock wait could cross expiry and still commit Approved. The refined candidate rechecks actual stored pending expiry and requested credential expiry after waits and immediately before approval/denial or exchange COMMIT. Expired pending returns410 AUTHORIZATION_EXPIRED; expired credential time keeps400 VALIDATION_FAILED. All writes/audits/issued credential/connection rows roll back; no code replacement, retry or new token is issued. Anonymous request creation also rechecks requested credential expiry after global capacity waits and before commit. Controlled-clock regression is separate from the later real-PG wait/host-clock qualification.

## Native review: inherited rotation expiry boundary

A separate actual native/PG probe reproduced an inherited issue: a scoped audit wait crossed an existing credential expiry, but rotation returned200 with an expired show-once generation2 token. The refined isolated rotation UPDATE uses `clock_timestamp()` and its final stored expiresAt check runs after authority/audit waits immediately before commit. Expired rotation returns the existing404 NOT_FOUND; generation/token/audit updates roll back. Explicit revocation of an expired credential remains allowed. The initial15-method report and actual2-method reproduction are historical; the full corrected16-method batch subsequently passed against its separately pinned fresh API build.

## Fail-closed UI and unconfirmed creation

The current UI requires recognized matching catalog/count/eligibility/MFA metadata. Missing/malformed metadata blocks creation; it cannot substitute an omitted operations field. Exact mode starts empty. Only a deliberate supported all-mode choice omits operations. Hidden or capability-invalid selections stay visible in the draft and block submission until resolved. Before dispatch, the page observes current session/catalog/scoped eligibility again.

An uncertain creation response clears any secret display and locks the form. The original nonsecret request remains only in page memory. Explicit metadata review never replays it; names and matching fields cannot prove which request committed. The user must inspect/revoke unwanted credentials and separately acknowledge review before a new deliberate request. Known validation denial may remain editable. A malformed or broader issuance is not displayed/used; exact revocation is attempted, with uncertainty preserved. No token enters browser storage.

## Integrated local activation checkpoint

The corrected site passed12 finite actual-browser groups including manual exact issuance, stored consent, uncertain creation review, keyboard,390px themes and actual200% zoom. The initial missing-module failure remains recorded separately. Guarded normal activation of API/CLI/site preserved19 table hashes and seven protected configurations without a migration. See [browser evidence](../planning/evidence/dev036-operation-selection-ui.json) and [activation evidence](../planning/evidence/dev036-operation-selection-activation.json). Whole DEV-036/client/role/accessibility acceptance remains open.

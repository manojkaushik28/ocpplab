# Developer sign-in and OS credential storage

**Description:** DEV-037 extends the existing show-once, expiring, scoped developer grants with explicit local CLI sign-in and OS credential storage. It must preserve environment and operation ceilings, service-token precedence and secret-free diagnostics. The contract was written before implementation; current qualification is recorded below.

Status: Local first-party CLI browser consent and macOS credential storage implemented; full interactive/release acceptance remains open.

## Native runtime boundary

Keep the CLI on native Perry. First qualify bounded child-process pipes and exit/error/timeout handling using original synthetic data and an owned temporary test fixture. Do not read or modify the owner's login keychain during compatibility probes. macOS store qualification uses an owned private temporary keychain and synthetic credentials. Creation may register that one test keychain; cleanup removes only that entry/file, preserves other search-list entries and never changes the default keychain. Never replace the user's search list to restore a snapshot.

The production integration must pass secret input through private standard input or a supported native credential API, never command arguments, environment dumps, diagnostics or a plaintext file. If the OS store is missing, locked or denies access, authentication fails with an actionable secret-free message. No plaintext fallback is allowed. Unsupported platforms remain explicitly unavailable until their own native provider is qualified.

## Authorization contract

Browser sign-in uses the selected local identity service and explicit user consent. A CLI callback binds the original request/state and standard PKCE exchange to an exact literal-loopback callback and current principal; it never accepts an arbitrary redirect or raw human session as an environment grant. Grant issuance requires current verified identity/MFA and existing workspace/environment, role, requested operations, export entitlement and explicit expiry checks. Public registration and Google/GitHub setup remain their existing separate flows.

Persist only protected verification material and secret-free metadata. Show the resulting grant once to its authorized recipient; uncertain issuance must not create an automatic replacement grant. Connected-app metadata must permit owner inspection and revocation. A restarted/expired/consumed/changed authorization cannot silently broaden or replay authority. Document exact endpoint, code/consent/expiry/recovery semantics before exposing those handlers.

## CLI credential selection

An explicitly supplied CI service token takes precedence over OS-stored local sign-in. Never combine either with a seeded development identity. Require explicit API origin, workspace and environment; bind stored entries to the reviewed local endpoint/account/context. Status reports metadata and the chosen source, not token values. Logout removes only the selected entry and cannot delete an unrelated keychain item. Current expiry/revocation and frozen operation ceilings remain server-authoritative on each request and before dispatch.

## Qualification

Exercise native pipes, no-input/error/timeout cleanup, OS-store unavailable/locked/refused paths, context isolation, explicit-token precedence, redacted diagnostics, show-once semantics and revoked/expired reads/queued dispatch. Browser password changes and real credential-grant consent require the applicable manual browser steps; backend fixture tests are not rendered consent acceptance. Keep all unimplemented or unexecuted cases open. No provider credential, owner keychain, external target, registry publication or cloud deployment is activated by this investigation.

## Native boundary checkpoint

[Six actual native cases](planning/evidence/dev037-private-pipes.json) pass for private stdin roundtrip, multi-chunk UTF-8, nonzero exit, missing executable, bounded timeout and output refusal. TypeScript checking also passes. The reusable primitive lives in `apps/cli/private_process.ts`; it captures OS diagnostics privately and returns generic errors. This initial pipe checkpoint alone did not qualify a keyring or consent flow. The later implementation exposes explicit auth login/status/logout as described below.

Platform investigation consulted [Perry’s native module documentation](https://docs.perryts.com/stdlib/other.html) and [Apple’s keychain documentation](https://developer.apple.com/documentation/security/keychains); the recorded probe, rather than documentation alone, establishes the tested pipe behavior. The initial pipe probe performed no OS-store creation. Subsequent qualification uses a disposable keychain and removes only its own entry; the owner login keychain and default remain unchanged.

## Local authorization-code implementation contract

The sole initial connected client is `evlab-native-cli`; third-party OAuth registration and hosted access are not implied. JSON endpoints stay outside the environment operation catalog:

- Anonymous `POST /api/developer/requests` accepts client ID, name, explicit workspace/environment, unique read/write/export scopes, explicit credential expiry within 90 days, S256 challenge, random state and an exact `http://127.0.0.1:<unprivileged-port>/evlab/oauth/callback`. It performs no tenant lookup or grant creation. Requests expire after five minutes; a serialized global ceiling of 64 live requests bounds local pending work.
- Authenticated human `GET /api/developer/requests/{id}` verifies membership and shows the actual workspace, environment, permissions, frozen operations and expiry. `POST` with `decision=approve|deny` requires MFA and current role/export authority. Approval returns a one-use code redirect to the original callback; denial returns an access-denied redirect. No grant token enters browser storage or callback URLs.
- Anonymous `POST /api/developer/token` requires the exact request/client/callback, code and PKCE verifier. Under a row lock it rechecks the approving session, scope, expiry and consented operation ceiling, creates one credential using the existing grant rules and consumes the code atomically. Lost acknowledgement does not permit a second token or automatic replacement. Restarted approval sessions fail closed.
- A developer connection records credential/client linkage without a token. Existing credential inspection/rotation/revocation remains authoritative. `POST /api/developer/logout` lets an authenticated connected CLI credential revoke only itself; unrelated manual service credentials cannot use this path.

The consent page is `/developer/authorize?request=<uuid>`. It supports safe sign-in/MFA return, useful loading/error/expired/denied/completed states, explicit approve/deny and a link to developer access. It never auto-approves. Request identifiers/code/verifier are excluded from audit messages; request storage retains hashes/public challenge and minimal metadata, not raw grant tokens or verifier. Expired request metadata is removed in bounded maintenance batches.

CLI `auth login` requires workspace/environment, scopes and expiry; a bounded ephemeral loopback callback validates state before exchanging. macOS storage uses a service/account key bound to API origin and explicit context, private stdin for writes, bounded reads and verified write-back. `EVLAB_TOKEN` has precedence and suppresses keyring access; an explicit fixture selector also bypasses the keyring and cannot mix with a real credential. Missing/locked/denied/invalid stores fail closed. `auth logout` removes only the selected valid entry and reports server revocation separately. A failed store after issuance attempts to revoke only the new connection and reports any uncertainty without printing its secret.

## Current qualification scope

The native CLI and API now implement the endpoints and credential-selection rules above. [Native OS-store evidence](planning/evidence/dev037-native-keyring.json) records six actual isolated cases, including refusal to overwrite an entry and context-specific removal. [Browser observations](planning/evidence/dev037-consent-browser.json) cover real fixture account details, mobile/theme/focus, expired/denied/completed states and explicit denial. The backend/native CLI suite additionally exercises actual approval, S256 exchange, current grant use, CI precedence, self-revocation, replay and storage-failure recovery. [The completed regression report](planning/evidence/dev037-developer-login.json) records 165 test executions, with six native keyring and six pipe cases reported separately. Full browser approval, interactive locked-store prompts and release accessibility remain open.

The CLI requires an explicit fixture selector for fixture access. This supersedes the initial implicit Viewer fallback. An OS entry is inserted without replacement, so concurrent logins cannot overwrite a selected account. Explicitly log out of that context before signing in again. The native callback keeps an accepted response alive for a bounded 100 ms drain before closing; denial and timeout cleanup are tested against actual native HTTP.

## Exact operation ceilings and current expiry

The [exact-operation contract](specs/developer_operation_selection.md) adds optional nonempty `operations` to manual credential creation and native PKCE request creation. Omission preserves the original scope-default vector. Explicit IDs must be released, unique and capability-compatible; approval/exchange and rotation retain the stored vector. The new CLI supports `--operations ID,ID` and refuses an older server that cannot honor it. A separate actual old-server check verifies that the omitted-flag native flow remains compatible.

The integrated native checkpoint rechecks actual pending/credential expiry after lock and authority waits and before commit. Expired rotation returns the existing Not Found error and rolls back token/generation/audit; expired revocation remains available. Metadata/UI observations never grant authority. An uncertain creation/decision is not retried automatically; inspect the original metadata and resolve unwanted credentials before a new explicit request. These finite checks do not close every DEV-036/037/038 or full release assertion.

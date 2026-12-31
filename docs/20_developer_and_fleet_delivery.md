# Developer access, local fleet tools and scheduled execution

**Description:** This guide records the implemented local developer clients, scoped credentials, read-only MCP, managed agent skills, model/site authoring, session analytics, durable events and scheduled charging tests. It distinguishes working code from provider activation and the unfinished full roadmap.

Status: Local implementation with native and real-identity integration checks. This increment is not a declaration that all 106 backlog tasks or full release scenarios are complete. Google/GitHub and external SMTP credentials are explicitly deferred by the user. Google ADK with configurable model/provider credentials was selected. The user specified the official JavaScript SDK; a single bundled ADK 2.7.0 agent/session/runner now executes offline under native Perry. This supersedes the failed direct-module layout and disconnected Python experiment. See [the reproducible SDK qualification](../scripts/qualification/adk-native/README.md). Full fleet-chat and live provider acceptance remain unfinished.

## Developer credentials and operation catalog

The private **Developer access** screen creates environment-scoped credentials from a human account with MFA. Choose a name, an explicit expiry within the local 90-day maximum and read/write/export capabilities. This is an engineering bound, not a commercial offering. Viewer cannot create write grants; evidence export still requires the owner's explicit entitlement. A machine credential is capped at Viewer or Operator and cannot administer memberships, personal accounts, policies or other credentials.

Only a token hash, display suffix, owner, environment, expiry, role ceiling, granted operation IDs and audit metadata are stored. The full token is shown once. Rotation invalidates the old token and its run authority generation; revocation/expiry/current membership removal block subsequent requests and dispatch. Operation IDs are frozen when issued: adding a new API operation never silently widens an old credential. Issue a new grant to select newly available operations.

`GET /v1/catalog` describes implemented environment operations. `packages/contracts/catalog.ts` is canonical. Build generation produces `packages/clients/operations.json`, `openapi.json`, `parity.json` and operation definitions for the two SDKs. Account/membership administration and selected maintenance operations are deliberately excluded from generic machine clients. Planned protocols are not advertised as implemented operations.

## Local quickstarts

Start with the [Python and TypeScript clients](quickstarts/local-sdk.md), [read-only MCP](quickstarts/local-mcp.md) or [managed skill pack](quickstarts/local-skills.md). Each guide includes setup, access failure and cleanup steps.

## Python and TypeScript clients

Local packages are in `packages/clients/python` and `packages/clients/typescript`; they have not been published to a package registry. Python 3.11 and the current local TypeScript/Node test environment were exercised. Other supported runtimes require qualification before a release claim.

```sh
python -m pip install ./packages/clients/python
npm install ./packages/clients/typescript
```

Provide the API base URL, token, workspace ID and environment ID explicitly. Both clients expose catalog-wide `call`, typed/common station and run conveniences, pagination, run waiting and authorized JSON/JUnit reports. They preserve structured error codes, field errors and request IDs. They reject credential-bearing redirects, missing idempotency keys and invalid resource IDs; they do not silently retry a mutation with a new key. Pagination preserves its filters and rejects repeated cursors. Client wait timeout does not cancel the run. The TypeScript client additionally supports AbortSignal on generic calls, paging and waiting.

`require_complete_pass` / `requireCompletePass` require a Passed execution and current gate, complete cleanup and retained assertion evidence. Transport success or an accepted create is not a CI passing verdict.

## Native CLI and managed skills

Build the existing Perry CLI with `npm run cli:build`. Supply credentials through `EVLAB_TOKEN`, never a command flag. Real credentials require explicit `--workspace` / `--environment`, or deliberately configured `EVLAB_WORKSPACE_ID` / `EVLAB_ENVIRONMENT_ID`. Seeded identities are available only in the explicitly enabled fixture stack and cannot be mixed with a real credential.

```sh
.local/native/lab --schema
.local/native/lab auth status --workspace WORKSPACE --environment local
.local/native/lab call --operation stations.list --workspace WORKSPACE --environment local
.local/native/lab call --operation runs.create --file run-request.json --workspace WORKSPACE --environment local
```

The generic call file contains only the operation's `id`, `query`, `body` and `idempotencyKey` as appropriate. Existing station/suite/run/watch/cancel/report aliases remain available. JSON goes to stdout and errors to stderr. Run gate exit codes remain 0 for complete pass, 1 for a known nonpassing result and 2 when an authorized complete result cannot be obtained. The working binary is qualified for this local macOS architecture only; registry/distribution and OS-keyring/browser developer-login work remain unfinished.

```sh
.local/native/lab generate-skills --out .local/agent-skills --dry-run
.local/native/lab generate-skills --out .local/agent-skills
.local/native/lab generate-skills --out .local/agent-skills --update
.local/native/lab generate-skills --out .local/agent-skills --remove
```

The pack contains original drive-test, investigate-evidence and cleanup guides, a catalog revision and a hash inventory. Generation refuses unrelated files, edited managed files and symlink destinations. Update/removal act only on the managed inventory and preserve unrelated notes. Generated documentation contains no credentials and grants no API access. It does not install itself into an agent's private configuration directory.

## Read-only MCP

The native Perry API serves stateless JSON-response Streamable HTTP at `/mcp`, using MCP revision **2025-11-25**. The local browser host forwards this path; a typical endpoint is `http://127.0.0.1:8787/mcp`. A dedicated scoped developer token is required. Host, Origin, token expiry, frozen operation permissions and current membership are checked. SSE listening is not offered: authenticated GET returns 405. Accepted initialized/cancel notifications return 202 without a body.

Initialize, ping, tools/list and tools/call are implemented. Discovery is narrowed to allowed read/export operations; direct calls cannot invoke writes even when the key also has API write scope. Tool arguments cannot select another workspace or arbitrary URL. Results are bounded; large evidence requires a narrower query. Protocol/report content is explicitly untrusted data. No MCP agent mutation is enabled.

The server has local explicit-token configuration, not a completed remote OAuth dynamic-client/consent or OS-keyring integration. Those contracts remain in the full developer acceptance matrix. This local implementation does not claim certification by every MCP client. Normative reference: [MCP 2025-11-25 transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports).

## Models, sites, station metadata and suites

**Station models** creates original single-connector AC/DC/custom configurations with a connector type and power bound. New revisions preserve previous definitions, and existing stations retain their chosen revision. Displayed AC/DC metadata is not a claim to physical charger or full protocol-profile qualification. Current execution uses the internal OCPP 1.6J subset and connector 1. The station form now selects saved model/target revisions instead of hard-coding the seeded AC model.

**Sites** stores an optional latitude/longitude pair, validates coordinate bounds and displays actual assigned-station counts. The accessible list remains useful without coordinates. The local coordinate grid sends no data to third-party map tiles or geocoding services. Full geographic clustering/publication/managed-physical inventory is not implemented.

Station detail assigns a site, edits bounded tags and archives/restores a configuration using its current revision. Stale changes conflict. Archiving is blocked while a run is Queued/Running; archived stations are excluded from active lists and cannot admit a new run. Metadata never edits observed connection state.

The suite screen has a keyboard-accessible step builder, explicit Up/Down/Remove controls and advanced JSON. A saved revision can seed a new immutable revision. Supported workflow steps include a bounded wait in milliseconds, at most 30 seconds per step and 240 seconds total authored waits. Dispatch authority, cancellation and wall-clock budget are rechecked during waits; cleanup remains separate. The full advanced graph/assertion/catalog format is still unfinished.

## Session evidence, analytics and durable events

**Sessions** shows up to 200 recent retained internal virtual sessions, based on captured Start/StopTransaction evidence and accepted-transaction assertions. It does not weaken idTagInfo redaction to reconstruct session status. Missing meter/stop information stays Unknown or explicitly lacks a retained acknowledgment. Source remains Simulated. Run/transaction references lead to actual evidence; no physical station or settled financial data is fabricated.

**Analytics** counts actual historical run outcomes separately from current unexpired passing gates. Its chart uses seven UTC days; the all-record summary and daily chart have explicit denominators. Observed run seconds are not an invoice, price estimate or uptime claim.

Run/frame/assertion/cleanup changes emit typed metadata events in the same transaction. Opaque PostgreSQL checkpoints bind principal, authority, environment and filters and preserve per-run ordering across API restart. Retention gaps require a checkpoint reset and snapshot refresh. Numeric nonzero offsets are rejected. JSON polling and finite SSE batches share the same replay semantics; neither implies an infinite live connection. See [the contract/replay qualification](27_control_contracts_and_replay.md).

## Durable local schedules

**Scheduled runs** requires a saved station/suite, seed, explicit interval of 60–86,400 seconds and the owner's active environment write credential. It stores the credential ID/generation rather than its secret. The first run is due after one interval. Current token operations, membership, targets and run capacity are checked again at admission and dispatch.

The worker leases one due tick, persists its original tick time and reuses the same idempotency key after an interrupted admission. It skips a schedule while a previous run remains admitted. Missed intervals are skipped instead of replayed in a burst. Unknown dependency outcomes retain the original tick for lease retry. Expired, rotated or revoked authority disables further schedule admission. Human disable and admission serialize through the workspace boundary. Disabling does not cancel an already admitted run.

Tick admission is not a test verdict. The UI links each admitted tick to its run's evidence, cleanup and gate. Schedules execute only against the approved internal target and are not active in fixture authentication mode. Full external webhook/CI-provider integration and broad restart/fault acceptance remain unfinished.

## Browser sessions and verification

Browser review exposed a full-navigation token-loss loop that pure bearer/API checks had missed. The callback now establishes a random HttpOnly/SameSite=Strict application session with the access token kept only in server memory. Each request still validates it with Keycloak; neither a JWT nor a refresh token is persisted in browser storage. Session expiry/restart requires OIDC again. Callback code confirms that the cookie can be restored before navigating; automatic retries are bounded. Origin checks still protect cookie-authenticated mutations. Report downloads use authenticated fetch, and Operators use their stable principal ID when cancelling their own runs.

Verification passed 24 existing native API/CLI cases, seven real-identity integration cases containing SDK/MCP/model/site/schedule/revocation/browser-session assertions, and ten preview/managed-skill cases. The new checks execute real local Keycloak tokens and actual charging traffic, not mock identity claims. Browser review reached the real private workspace after MFA, created a DC model and site, assigned tags/site to a station and completed a run with six passing checks and 20 captured frames. Download event automation stalled; HTTP report content, entitlement and revocation checks remain the verification evidence for downloads. Complete release/DX scenarios and all provider paths are not declared passed.

## Configuration and unfinished work

The protected `.local/identity/smtp.json` template accepts host, port, sender, username, password and `starttls`/`tls`. Blank host keeps actual local verification/recovery mail in Mailpit. External SMTP is not activated or represented as tested until the user configures it. Provider secrets never enter public assets, the operation catalog, generated skills or application audit.

The official Google ADK JavaScript worker and private Fleet insight job/UI path now pass local native loopback-provider qualification; see [the current worker guide](../apps/assistant-js/README.md). Real configured models, full conversational history/budgets and complete AI acceptance remain open. Remaining work includes advanced fleet/bulk/protocol/roaming functions, complete developer OAuth/keyring/client distribution, personal-account deletion/privacy safeguards, sharing, external integrations, commercial policies and complete release acceptance. Google/GitHub/SMTP activation awaits the user's configuration. AWS provisioning remains deferred. Use the backlog for the complete target scope; this increment does not turn later unsupported capabilities into successful demo responses.

## Local CLI browser sign-in and macOS storage

The [DEV-037 contract](58_developer_login_and_keyring_contract.md) adds `auth login` with explicit workspace/environment, requested scopes and future expiry; a local browser reviews the exact request with MFA. A one-use S256 exchange issues one environment credential, stored only through the OS credential provider. `auth status` validates its current account, and `auth logout` removes only that context while reporting server revocation separately. Existing entries are never overwritten by concurrent login.

An explicitly supplied `EVLAB_TOKEN` bypasses OS storage and takes precedence, including invalid or expired tokens; no fallback changes identity. Fixture mode requires `--as`. Unsupported, unavailable, malformed or locked stores fail closed. `EVLAB_KEYCHAIN_PATH` selects an explicit encrypted macOS store for an owned installation/test; it is not a plaintext token-file option. Browser approval and default-keychain/locked-prompt acceptance remain distinct from backend and disposable-store tests.

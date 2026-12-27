# Developer clients, delegated tools and integration guides

**Description:** This specification details the shared operation catalog, developer credentials, Python/TypeScript clients, CLI, MCP scopes, agent skills and versioned onboarding. It makes developer parity a testable contract rather than a marketing page.

Status: Proposed expanded backlog requested 2026-12-22; not implemented or runtime-qualified. R0 scope remains unchanged. All records inherit [permissions](../08_security_and_permissions.md), [lifecycles](../07_data_and_lifecycles.md), [quality targets](../05_non_functional_requirements.md) and the [development roadmap](../96_development_roadmap.md). The reference is discovery evidence, not a normative protocol source or automatic approval.

Detailed proposed method/command mappings, credential/consent flows, original SDK/skill examples, current implementation status and 24 developer verification cases are in the [developer delivery contracts and acceptance matrix](../16_developer_delivery_contracts.md). These refine the requirements below without publishing a package, enabling a tool or changing R1/R2 scope.

## FR-DEV-001 — Machine-readable operation catalog and API compatibility

- Description: Describe each released operation once so documentation, clients and tools agree on its name, inputs, scopes and asynchronous behavior.

- Release / business need: R1; [BR-25](../00_business_requirements.md#br-25--equivalent-developer-clients-and-discoverable-interfaces).
- Prerequisites and inputs: Versioned operation manifest, API/event schemas and capability flags.
- Rules and success behavior: Record stable operation IDs, resource scope, read/write classification, field types, pagination, idempotency, polling, cancellation and typed errors. Generate client/tool discovery from the reviewed manifest; hide unreleased operations.
- Permission: API owner publishes; clients use their current workspace permissions.
- Failure and recovery: Reject invalid manifests, incompatible clients and unsupported versions explicitly; deprecation does not silently change operation semantics.
- Data effects: Manifest revision, compatibility matrix, generated artifact provenance and deprecation notices.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-28 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Generate an operation in two clients and prove equivalent requests, denied scopes, 202 polling and terminal errors against contract fixtures.

## FR-DEV-002 — Developer credential and local CLI session lifecycle

- Description: Issue and revoke credentials that let developers automate permitted work without exposing their account session or secrets.

- Release / business need: R1; [BR-25](../00_business_requirements.md#br-25--equivalent-developer-clients-and-discoverable-interfaces).
- Prerequisites and inputs: Principal, selected workspaces, explicit scopes, credential name and configured expiry policy.
- Rules and success behavior: Display new secrets once; store protected verification material/reference, not recoverable cleartext. Support expiry, rotation, last-used metadata and revocation. CLI browser sign-in uses the selected provider and OS credential store; CI uses an explicitly supplied service token with documented precedence.
- Permission: Users manage their own allowed credentials; administrators cannot mint authority beyond the assigned service role.
- Failure and recovery: A revoked/expired credential fails on reads, streams, exports and before new dispatch; unavailable keyring never falls back to a plaintext token file.
- Data effects: Credential metadata, scope/expiry/revocation revision and secret-free audit.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-28 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: A token is shown once; expiry and revocation stop subsequent calls and queued effects; logs/help/error output contain no secret.

## FR-DEV-003 — Python and TypeScript client packages

- Description: Provide typed Python and TypeScript clients for the released control API, with predictable asynchronous results and errors.

- Release / business need: R2; [BR-25](../00_business_requirements.md#br-25--equivalent-developer-clients-and-discoverable-interfaces).
- Prerequisites and inputs: Reviewed API manifest, supported language/runtime versions, scoped credential and endpoint.
- Rules and success behavior: Generate resource clients and models; support page iteration, operation polling, timeout/cancellation and authorized evidence downloads. Retry only declared safe/idempotent operations and respect Retry-After. Publish original package names, examples and compatibility versions after release qualification.
- Permission: Identical to the underlying API; package installation conveys no extra authority.
- Failure and recovery: Preserve request IDs and structured errors; response loss recovers via operation ID rather than blindly creating another run.
- Data effects: Package/version manifests and test evidence; server-side effects belong to the called operation.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-29 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Python, TypeScript and UI fixtures produce identical resource/operation references and error classifications for pass, timeout, cancellation and denied access.

## FR-DEV-004 — Discoverable cross-platform command line

- Description: Expose released domain operations through a scriptable CLI with useful human help and stable machine output.

- Release / business need: R1; [BR-25](../00_business_requirements.md#br-25--equivalent-developer-clients-and-discoverable-interfaces).
- Prerequisites and inputs: Operation catalog, selected environment, explicit credentials, typed flags or JSON input.
- Rules and success behavior: Provide help, JSON schema discovery, human tables and explicit JSON output for pipes. Support nested fields, stdin/file JSON with size bounds, long-operation watch and stable exit classes. Qualify macOS/Linux/Windows independently; ship only tested binaries.
- Permission: Same server permissions/quotas as UI; local login does not grant hosted access.
- Failure and recovery: Reject conflicting inputs before dispatch; invalid credentials and unknown operations return structured errors and nonzero exit status without secrets.
- Data effects: CLI package/version, local non-secret preferences and operation/request references.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-29 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Help/schema expose only released operations; piped JSON parses; a repeated idempotent command yields one logical run and failure/incomplete evidence gives the correct nonzero exit.

## FR-DEV-005 — Workspace-scoped read-only MCP service

- Description: Let MCP clients discover and inspect permitted platform resources using an explicit workspace consent grant.

- Release / business need: R2; [BR-26](../00_business_requirements.md#br-26--delegated-agent-access-with-explicit-action-authority).
- Prerequisites and inputs: Selected MCP transport, registered client, provider-backed consent, principal, workspace and read scopes.
- Rules and success behavior: Derive tool/resource discovery from the operation catalog; read-only grants omit and refuse write tools. Support narrowed domain catalogs, pagination, limits, revocation and safe linked evidence. Document actual client configuration and token expiry instead of copying reference values.
- Permission: Intersection of consent, current membership, resource grants and API permission.
- Failure and recovery: A forged direct write call is rejected even if the client bypasses discovery; revoked grants cannot refresh or resume private streams.
- Data effects: Consent/grant lifecycle, connected-app metadata, tool-call audit and request correlation.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-30 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Two-workspace and revoked-grant fixtures cannot retrieve foreign evidence; read-only discovery and direct-call enforcement both reject mutations.

## FR-DEV-006 — Confirmed agent write operations

- Description: Offer a separately enabled subset of agent mutations with a reviewable action proposal and confirmation bound to its exact effects.

- Release / business need: R2 proposed write expansion; [BR-26](../00_business_requirements.md#br-26--delegated-agent-access-with-explicit-action-authority).
- Prerequisites and inputs: Approved write-tool subset, current grant/role, selected resources, proposed inputs, expiry and confirmation.
- Rules and success behavior: Present target, effect and budget before each consequential action. Bind confirmation to principal/workspace/resource revisions and canonical inputs; recheck before dispatch. Never infer consent from chat, traces, docs or a prior unrelated action. External/physical tools stay unavailable until their own policies are approved.
- Permission: Explicit write consent plus normal operation-specific role and target authorization; no all-powerful full-access shortcut.
- Failure and recovery: Changed inputs, expired confirmation, role revocation or quota changes require a new proposal or deny dispatch; cleanup retains existing bounded authority rules.
- Data effects: Action proposal/confirmation metadata, operation reference and secret-free audit.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-30 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Changing a confirmed target invalidates the proposal; replay cannot create duplicate effects; a read-only grant cannot call an enabled mutation.

## FR-DEV-007 — Versioned agent workflow skill packages

- Description: Publish original agent instructions and generated operation guides that explain safe platform workflows without granting execution authority.

- Release / business need: R2; [BR-26](../00_business_requirements.md#br-26--delegated-agent-access-with-explicit-action-authority).
- Prerequisites and inputs: Reviewed operation catalog, client compatibility, original workflow examples and release manifest.
- Rules and success behavior: Provide install/update/remove guidance, project versus user scope and supported agent paths. Generate operation skills from the same CLI manifest; cover authentication references, deploy/drive, run/poll, investigate and cleanup. Never embed credentials, competitor installers or automatic shell execution from protocol content.
- Permission: Skill files convey instructions only; all tool calls still require independent credentials and API permissions.
- Failure and recovery: Stale operation references fail publication checks; incompatible packs show an upgrade path rather than inventing commands.
- Data effects: Skill package/version, provenance and manifest-to-document links.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-31 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: Each published skill references a released operation and tested example; secret scanning and read-only agent fixtures cannot broaden authority.

## FR-DEV-008 — Developer onboarding and client release documentation

- Description: Maintain a task-oriented developer portal that accurately explains available interfaces and how to recover from errors.

- Release / business need: R0 core guides; R1/R2 client guides; [BR-30](../00_business_requirements.md#br-30--versioned-product-learning-and-integration-guidance).
- Prerequisites and inputs: Published operation/client manifest, original examples and customer-content allowlist.
- Rules and success behavior: Give API, SDK, CLI, MCP and skills their own pages when available. Include authentication, async polling, quotas, errors, troubleshooting, compatibility and changelog; examples use our routes/package names and synthetic targets. Planned pages never expose fake install commands or working tokens.
- Permission: Public approved guides; private examples require current resource access.
- Failure and recovery: Unavailable tools have explicit planned status and a working alternative; broken or untested snippets block publication.
- Data effects: Versioned customer docs, example fixtures and compatibility notes.
- Dependencies: [development roadmap](../96_development_roadmap.md), affected approved standards and contracts; verification via SCN-39 in the [acceptance register](../10_delivery_and_acceptance.md).
- Acceptance: A new developer follows each released quickstart end to end; unavailable packages and internal architecture/decision logs cannot leak through public routes.

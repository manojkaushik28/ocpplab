# OCPP 2.0.1 control API and developer clients

**Description:** Explicit version-specific operations, original DTOs and client
transport rules for the five selected internal actions. Existing 1.6 contracts,
operation IDs and frozen credential grants retain their meaning.

**Status: Partial. The selected local control surface and retained journal are
active on local-v1.28 /95 operations and migration049.** The latest
[HTTP34](planning/evidence/dev045-journal-http.json),
[real-account developer9](planning/evidence/dev045-journal-developer.json) and
[fresh-install](planning/evidence/dev045-fresh-install.json) checkpoints include
the exact journal read and frozen94→95 grant compatibility. The earlier
[26-method audited HTTP checkpoint](planning/evidence/dev045-http-audit.json)
and [focused real-MCP audit checkpoint](planning/evidence/dev045-mcp-audit.json)
qualify the current API. The earlier [11-method real developer parity checkpoint](planning/evidence/dev045-developer-parity.json)
covers isolated OIDC/PKCE/MFA and SDK/native CLI/read-only MCP behavior on its
separately pinned pre-audit API. Full authority combinations and release
qualification remain open. Historical observations below retain their original
builds; the [normal local refresh](planning/evidence/dev045-local-refresh.json)
is historical; the [paired journal activation](planning/evidence/dev045-journal-activation.json)
records the current normal build.
All paths below use the existing workspace/environment prefix plus `ocpp201/`.

| Operation family | Relative paths | Result |
| --- | --- | --- |
| models201.list/get/create/revise | models, models/{id}, models/{id}/revisions | Original ModelResource201 or bounded model list |
| targets201.list | targets | Independent selected internal target list |
| stations201.list/get/create/rebind/archive | stations, stations/{id}, stations/{id}/rebind, stations/{id}/archive | Original Station201Resource or bounded station list |
| suites201.list/get/create/revise | suites, suites/{id}, suites/{id}/revisions | Original SuiteResource201 or bounded suite list |
| runs201.list/get/create/cancel | runs, runs/{id}, runs/{id}/cancel | Bounded metadata list, retained result resource or durable admission |
| runs201.frames/report | runs/{id}/frames, runs/{id}/report | Original redacted frame document or entitled JSON report |
| runs201.journal | runs/{id}/journal | Exact-read complete retained logical core/attempt/comparison document; independent export entitlement |
| protocol201.validate | protocol/validate | Independent selected request/response payload verdict; no dispatch |

Create/revise requests use the closed typed bodies in the resource contracts.
Run creation accepts exactly stationId, suiteRevisionId and bounded seed. It
returns the original durable admission with HTTP 202 and Location; it does not
claim a completed protocol outcome. Writes that create durable resources use
their original scoped idempotency key, including station rebind/archive.

Station rebind/archive requires an exact expected revision through `If-Match`,
encoded as one quoted positive decimal, for example `"1"`. Weak, wildcard,
multi-value, missing and out-of-range revisions fail before effects. Rebind body
contains only modelRevisionId and targetRevisionId; archive body is empty.
Identity remains immutable. Revision conflicts use the existing 409 error
contract. A new idempotency key is not an automatic response-loss recovery.

The catalog may declare a closed optional `headers` schema on these new
operations. Initially the only allowed request extension is `If-Match`.
Generated OpenAPI and SDK/CLI generic calls carry that exact declared value.
Clients reject undeclared headers, duplicates and CR/LF; they cannot override
Authorization, Cookie, Origin, Host, Content-Type or idempotency headers through
this extension. Operations without declared headers retain their existing calls.
Keep mutation-capable MCP tools disabled.

New version-scoped request bodies are bounded to 64 KiB UTF-8; the CLI file
envelope remains separately bounded with small metadata allowance. New scoped
evidence responses are bounded to 16 MiB. Legacy body/response limits remain
unchanged. Resource lists explicitly cap at 200, expose matched/returned counts
and truncation, and do not advertise cursor pagination prematurely.

## Safe result documents

Run detail wraps safe identity/timestamps/binding revision IDs and the separate
`local-ocpp201-run-result@1` result. It excludes admitted internal authority and
reconstruction material. List rows identify recorded outcome and evidence
availability; a list row does not claim an independently re-evaluated passing
gate. Detail performs the qualified current-source evaluation.

Frames expose the original closed Assertion201Frame projection, with logical
rpc/transaction/identity aliases and original validation references. Reports are
JSON only in this increment and keep recorded outcomes separate from current
proof. Expired payload requests return 410; missing/corrupt required source is
explicitly unavailable. Ordinary failed comparisons may still have complete
exportable evidence. No 1.6 numeric transaction, JUnit class or session/cost DTO
substitutes for independent 201 evidence.

Offline validation accepts exact protocol, baselineId, profile, one of the five
approved actions, Request/Response direction and an object payload. Its result
wraps the guarded validator verdict with explicit selected context. It does not
publish schemas, execute actions or relax the generator's whole-Wh profile.

## Integration acceptance

Qualify exact new operation grants and current roles; old/rotated/pending-consent
ceilings; idempotency and If-Match recovery; genuine native API calls through
Python/TypeScript SDK, CLI and read-only MCP; success/error/availability schema
agreement; closed publication assets; and unchanged legacy client requests and
responses. Only then add the operations to advertised capabilities and refresh
the normal application. Public distribution and hosted/provider effects remain
separate from this local contract.

## Observed isolated native HTTP checkpoint

The [DEV-045 HTTP control report](planning/evidence/dev045-http-control.json) records **18/18 methods passed in 40.657 seconds**, with **496 observed HTTP requests and 471 requests carrying explicit case assertions**. The dedicated Perry 0.5.1665 API binary is pinned as `7b592e71c712d1d1fb93d47fcc4e21183b3b4f8e15f44408d9a0337330f32243`. The final round-two report, test log, binary, build metadata/log, receipt and fixture API/PostgreSQL logs were preserved in the private read-only `checkpoint18` snapshot. Its 13 scoped source hashes matched live files before subsequent capability edits; this is a historical candidate checkpoint, not a claim that later builds have the same hashes. The initial failed log remains preserved. Counts are separate from earlier pure, worker and terminal batches.

Actual native HTTP observations cover the 21 separate operations, prior client revision compatibility, original revision receipts/conflicts, station `If-Match` mutations and invalid/duplicate header refusals, durable run admission with Location, selected five-action worker execution, safe terminal detail, redacted frames and JSON reports. Expected negative Boot/Auth results with zero transaction cores passed. Complete failed comparisons remained exportable. Development human Viewer, foreign scope, explicit export entitlement and legacy/new namespace boundaries were exercised. Missing required payload blocked current proof and export; expired payload endpoints returned 410. Queued cancellation did not execute the run or duplicate audit. Offline validation and bounded closed body/query/report behavior were checked, alongside an actual legacy 1.6 execution on its original operation.

The passing batch encountered **nine actual PostgreSQL serialization conflicts (SQLSTATE 40001), all recovered by full read-transaction retries**. The selected read service rolls back the whole observation, opens a fresh repeatable-read snapshot and repeats current scope/grant checks; it retries only this SQL error, at most three attempts within a five-second retry budget. Mutations are not automatically retried. The API exposed **zero dependency-failure HTTP responses** in this batch. Its single 503 was the intended missing-source report refusal, not a leaked serialization failure. These aggregate log/request observations accompany the focused retry composition tests; they do not establish unlimited retries, a long-duration load guarantee or a hard latency deadline for all dependencies.

The disposable receipt records migrations 001–049, exclusion of normal API/database ports, verified API and PostgreSQL stop, and removal of only owned data after stop. The normal application remained DEV-053/local-v1.26/migration 044 and was not refreshed by this checkpoint. Authentication was development human fixture access: real OAuth/OIDC/service credentials, old/rotated/pending-consent grant ceilings and genuine Python/TypeScript/native CLI/read-only MCP parity remain pending. Generated distribution/publication, rendered console/browser and accessibility behavior, broader lifecycle/legacy/load/recovery regressions, automatic retention scheduling, physical/external targets, hosted effects and complete release acceptance are separate.

## Observed final HTTP capability and reconnect checkpoint

The later [DEV-045 HTTP capability report](planning/evidence/dev045-http-capability.json) records **22/22 methods passed in 49.393 seconds**, with **587 observed requests and 560 requests carrying explicit case assertions**. It pins binary `900ca7be55b76a860c74ac7863db9f22bacef55908f35294598a2137bd394fde`, 15 scoped source hashes and the private read-only `checkpoint22` report/log/build/database/API-log snapshot. This batch reruns the earlier cases and adds four cases; its count is not additive to the earlier 18-method batch.

Environment detail returned the exact scoped capability, selected source, five actions, runner state and current operation ceiling. Viewer observations omitted writes and unentitled export. Creating a future environment through the actual API bootstrapped its independent internal 201 target and available capability. The old target endpoint returned 404 for that target; the legacy list omitted it and the explicit 201 list included it.

An actual legacy 1.6 transaction completed the original session-history, retained known-cost preview, immutable cost-estimate seal, detail and export chain. It retained the original 1.6 DTOs; no 201 session or cost substitution was introduced. A separate 201 transaction disconnected and reconnected across two capture epochs with one Boot, one Started, one Ended, one logical transaction alias and consecutive event sequence numbers. Its final register was **1,500 Wh**, and its current retained-proof gate passed. A disconnected active transaction without Ended instead retained an active transaction and a blocked InfrastructureError result; socket closure did not fabricate an Ended frame.

The batch observed **14 actual PostgreSQL serialization conflicts**, all recovered internally through the bounded full-read retry policy, and **zero dependency-failure HTTP responses**. The one 503 remained the intended missing-source report refusal. These are scoped request/log observations, not a load or unlimited-retry guarantee.

A separate earlier `final22-startup` attempt failed during disposable PostgreSQL setup because the filesystem was full. It ran **zero tests and zero HTTP requests**; its copied migration inventory is explicitly **not applied-migration qualification**. Its outcome/log/cleanup receipt are preserved separately from the passing checkpoint. The passing receipt records migrations 001–049, normal API/database/preview exclusion, verified service stop and owned data removal. The normal DEV-053/local-v1.26/migration 044 application remained unchanged. Development human fixture authentication does not establish real credential/consent or SDK/CLI/MCP parity. Browser/rendered UX, wider regression/release acceptance and hosted/external/physical execution remain separate.

## Observed real-account developer parity checkpoint

The [DEV-045 developer-parity report](planning/evidence/dev045-developer-parity.json) records **11/11 methods passed in 122.698 seconds** against dedicated local Keycloak/OIDC/PKCE/MFA services and an application database upgraded from migration **044 to 049**. It pins the unchanged candidate API `900ca7be55b76a860c74ac7863db9f22bacef55908f35294598a2137bd394fde`, native CLI `83416e5a3f78c360ddad61a16bcf7906b044eaad634de9d879002cc5c60294e4`, frozen 94-operation SDK artifacts and 161 source/artifact hashes. The private read-only `checkpoint11` stores the final report/log, three cleanup/protection receipts, existing old/new API and CLI artifacts, typed quickstart and SDK artifacts. No rebuild was needed for that evidence snapshot. These methods are separate from the earlier HTTP/worker/pure batches and their counts are not cumulative.

All **21 new operation IDs** were covered: **nine writes** through Python SDK, TypeScript SDK and native CLI with original-key receipt replay, and **12 nonwrites** through both SDKs, native CLI and the actual read-only MCP server with matching normalized results. Declared `If-Match` revisions survived client calls and replays. Missing, undeclared or weak header input failed before station revision effects. A typed TypeScript quickstart compiled and called the actual pinned offline validator with its credential supplied only at runtime. Mutation MCP tools remained refused.

The pre-upgrade credential and pending consent retained the original **73-operation ceiling** after upgrade and rotation. They gained no 201 route or MCP tool, while the old native CLI still read its original operation. New consent explicitly included the 94-operation ceiling. Deliberately narrowed 21-operation fixture grants exercised the current subset; a grant containing only `runs201.create` executed without legacy `runs.create` or extra read grants. Discovery for a grant containing only `protocol201.validate` did not grant other reads.

Real local Viewer writes, unentitled report export and foreign access were denied. The tests observed an actual workspace-lock wait, then removed the pending write's exact operation or expired its credential; the native API denied the write without creating a model. These are specific real-account/credential observations, not coverage of every role, consent, provider, failure or client combination.

Earlier fixture failures are preserved separately. The initial attempt ran **zero methods** because its setup called protected discovery anonymously and correctly received 401. Round two ran 11 methods, with **four passing and seven fixture setup errors** after the private Keycloak master-admin token expired before later synthetic-user creation. Neither outcome establishes a product defect or adds passing methods to the final 11. The final fixture refreshed only its own short-lived setup authority and passed the complete batch.

The receipts record API/PostgreSQL stop and owned data removal, removal of the three owned identity/mail/database containers and their volume/network, and **all seven normal protected configuration hashes unchanged**. The five private identity configuration/credential filenames were absent in all three owned identity states after cleanup. No identity configuration, cookie, token or secret file was copied into the snapshot or recreated; selected text artifacts passed a finite token-pattern guard. The normal DEV-053/local-v1.26/migration 044 application and owner identity data remained unchanged. Rendered browser/mobile/accessibility checks, wider authority/lifecycle/load/recovery/release acceptance, owner Google/GitHub/SMTP/model activation, physical/external targets and hosted deployment remain separate.


## Audited exports and current API checkpoint

The later [HTTP audit checkpoint](planning/evidence/dev045-http-audit.json) passes **26/26 methods in 53.905 seconds**, with **684 observed requests and 652 explicitly asserted requests**, on API `e536f3634d46c2f99cbcbcde44bfca8ffb75263701bbf6184aaa4e9db5b0d237`. It reruns the earlier HTTP cases; these overlapping counts must not be added. Two explicit report requests each commit one scoped `run201.report.exported` audit row with that request's API request ID. Viewer, revoked, missing-source and expired requests commit none. A real SQLSTATE 40001 after the staged audit forces a whole-transaction retry: two attempts commit one row under the original request ID. Revocation after staging causes rollback and no committed audit. HTTP evidence retains exact SQL assertions, rather than claiming a separate raw-row export.

A [separate focused real-MCP method](planning/evidence/dev045-mcp-audit.json) passes **1/1 in 42.099 seconds** on this same API. A real MFA-issued read/export-only Viewer-ceiling credential discovers twelve read tools and no writes. Two actual report tool calls commit exactly two correctly scoped audit rows with distinct inner API request IDs; safe actual rows are retained. Outer MCP response IDs remain separate observations. The earlier full eleven-method parity batch was not repeated on this API.

The browser reports a download request and asks the user to check completion. A committed export audit records the service's preparation of evidence; it cannot prove the browser saved a file. The final two status-text changes were verified in the site inventory, with their exact wording still browser Not run. No MCP writes or broader protocol actions are enabled.

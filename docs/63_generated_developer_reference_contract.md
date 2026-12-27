# Current developer reference and executable guidance

**Description:** DEV-041 connects the tested local authentication, CLI, SDK, CI and webhook guidance to a generated operation reference. Published examples must describe the actual catalog and qualified local packages, with no invented installer, credential, protocol or hosted availability.

Status: Local implementation checkpoint qualified with 89 affected test executions and focused browser review. See `planning/evidence/dev041-developer-reference.json` and `planning/evidence/dev041-reference-browser.json`. Later [installed-package evidence](planning/evidence/dev041-installed-sdk.json) qualifies five clean artifact methods and separate TypeScript/Python native quickstarts. Every-client, additional-platform and complete release/accessibility acceptance remain open.

## Reference source and presentation

Generate a customer reference from the reviewed current environment operation catalog, without copying internal requirements, private configuration, official protocol schema bodies or arbitrary repository files. Show each operation's stable anchor, title, method, scoped path, capability, success status, query/request schema, response contract and relevant asynchronous/idempotency/retry behavior. Keep the 37 actual operation IDs distinct from human account/team/credential/integration administration exclusions.

Link the reference from the API/developer guides. Use readable, keyboard-operable disclosure/code regions, scoped headings, neutral tokens and narrow layouts. Display the actual catalog revision and supported client revisions. Unsupported packages/platforms, browser/keyring availability and hosted access remain accurately labelled; a source-built native macOS package is not a signed cross-platform installer.

## Customer journeys and examples

Retain separate API, CLI, SDK, read-only MCP, managed skills, CI and result-delivery entry points. Authentication examples use context placeholders and explicit credential references, never a usable token. API calls, admission/watch/cancel/report examples and referenced schemas must match the current catalog. The native CLI help/schema and repository Python/TypeScript examples must execute against owned actual services; invalid/expired/revoked/incomplete/unavailable results must not become successful empty output.

The provider-neutral CI example uses the original logical request key and supplied commit/execution provenance. The local webhook guide explains approval, signature/window/deduplication, uncertainty and bounded attempts without enabling an external destination. Model/provider choice, Google/GitHub/SMTP configuration and cloud deployment keep their own prerequisites.

## Publication and qualification

Generation must fail on stale catalog/disposition inputs or unreviewed imports; a page must not quietly publish an older cached contract. Check every operation anchor, method/path/capability/body/response and exclusion against its source. Exercise actual offered quickstarts and negative paths, route/link/asset/publication boundaries and focused keyboard/mobile/theme review. Keep clean supported-setup qualification separate from an incremental local test run. Record exact revisions and evidence; full cross-platform/live-provider/release acceptance remains open until executed.

## Local SDK installation prerequisites

From a dependency-installed checkout, run `npm run clients:build` before installing or packing the TypeScript package. It has no automatic prepare hook. Install the built package or local tarball in a separate application with the actual absolute path. Python supports a separate virtual environment and a local wheel or source distribution. See the [TypeScript guide](../packages/clients/typescript/README.md) and [Python guide](../packages/clients/python/README.md). The packages are not registry-published. Clean installed artifacts and unchanged package imports were exercised on macOS ARM64 with Node22.23.2/npm10.8.2 and Python3.11.6; this is not every-operation or additional-OS qualification.

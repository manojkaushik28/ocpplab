# Reviewed developer discovery and client dispositions

**Description:** DEV-036 makes generated developer discovery checkable against current source and records an explicit UI, CLI, TypeScript, Python, MCP and documentation disposition for each released operation. It retains the current API catalog revision and existing scoped authorization.

Status: Implemented bounded discovery checkpoint; full task acceptance remains open. Current catalog is local-v1.15 with 37 environment operations; account, credentials and administration remain separately authorized interfaces.

## Generation and drift

Compile the closed contract-only module graph from current TypeScript source, validate unique operation IDs/method-path pairs, complete request/response/error contracts, capability/classification and accepted status, then generate catalog, OpenAPI, SDK descriptors and parity rows. Missing or extra disposition entries fail generation. A `--check` mode computes expected outputs and fails on any missing/changed file without rewriting shipped artifacts. Temporary compilation remains development tooling.

Each parity row gives the actual UI route/behavior or an explicit reason for no direct UI action. SDK/CLI generic calls remain catalog-bound; read-only MCP excludes write operations. Documentation links describe local availability and do not imply registry publication or hosted activation. Generated OpenAPI includes the reviewed UI/tool disposition without leaking private schema bodies, provider data or credentials.

## Compatibility rules

Operation IDs and existing authorization ceilings remain stable. Additive optional response fields do not require old consumers to reject unknown fields; new required inputs, removed/renamed fields, changed meaning/status/scope or broadened existing credential operation ceilings require an explicitly versioned compatibility review. Unsupported revisions fail with the current typed error. A local generated-artifact change alone does not approve an API behavior change or grant MCP writes.

Compare the native API catalog and native CLI schema with generated source discovery; retain existing real scoped SDK/MCP and error/poll/replay evidence as historical unless rerun. Qualify changed generator/disposition boundaries with actual source generation, intentional artifact drift, native discovery and supported/unsupported revision cases. Broader success/error parity for every operation across every client remains open until exercised, rather than inferred from a list of names.

## Recorded checkpoint

[116 affected tests](planning/evidence/dev036-client-discovery.json) pass, including source generation/intentional drift, exact native API/CLI/catalog equality, every advertised client revision, typed unsupported errors, native contract/API regressions and real-account scoped SDK/MCP access. The test found the advertised local-v1.14 revision was rejected; API validation and catalog now use one shared list. The catalog revision remains local-v1.15, with no new operation or authority. Every-operation/every-client success/error parity is still open.

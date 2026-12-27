# Internal target revisions and dispatch policy

**Description:** DEV-009 binds a run to its saved internal reference target and rejects unsupported definitions, changed targets and redirects before they can redirect local test traffic.

Status: **129 local engineering tests passed**, recorded with source/build hashes in [qualification evidence](planning/evidence/dev009-internal-targets.json). DEV-009 remains Partial until its interactive target-choice checks are complete. Full release SCN/AC/DX acceptance remains separate.

## Saved revisions and admission

Migration 023 adds a persisted definition to each existing internal target. Supported definitions contain exactly four fields: runtime `owned-loopback`, protocol `ocpp1.6`, implementation `local-reference@1` and policy `internal-r0@1`. No endpoint, credential, proxy, redirect or other destination field is accepted. Other supported internal revision IDs and display names can identify distinct scoped saved resources; a name is never interpreted as a URL.

A database trigger prevents changing an existing target's scope, revision identifier, name, kind or definition. Unreferenced records can still be deleted; referenced revisions retain their existing foreign-key protection. Original environment seeding creates its own target. New target registration through UI/API/CLI is not exposed in local R0.

Station creation resolves the target in the current workspace/environment and validates the supported definition. Foreign/unavailable/unsupported choices are denied without creating the station or starting transport. Run admission captures the exact target revision, definition and a fingerprint bound to the workspace/environment. The runner compares the current saved target and station reference against that snapshot before every normal dispatch. A missing or changed seal fails closed; it never reconstructs approval from the current row.

## Actual connection boundary

The reference server creates a private listener on 127.0.0.1 and an unpredictable run-owned path. The runner constructs the WebSocket destination from that listener's actual bound port. Neither a supplied revision ID, display name nor database endpoint-shaped field supplies an address. The transport explicitly sets `followRedirects: false` and `maxRedirects: 0`.

Queued target substitution fails before any frame is sent. A policy failure during an active run blocks new normal commands and the run's gate. The existing fence/lease/transaction checks permit only bounded cleanup of its own known transaction; cleanup does not authorize a new destination.

## Discovery, UI and developer clients

`GET .../targets` lists only supported saved internal definitions. `GET .../targets/{id}` reads one sealed revision. Foreign IDs return 404; an unsupported saved definition is denied. The station target chooser checks its selected saved revision, reports loading/unavailable states and disables submission when no approved choice is available.

The actual generated catalog is `local-v1.4`, with 35 released operations. The addition is read-only `targets.get`; generated OpenAPI, Python/TypeScript operation metadata, native CLI generic calls and read-only MCP derive from the same catalog. Headers requesting existing v1/local-v1.2/local-v1.3 contracts remain supported. Existing service grants retain their frozen operation set and do not gain the new handler automatically. Historical qualification counts remain historical; this number comes from the generated current catalog.

## Verify and continue

Run `python3 scripts/qualify_targets.py` to build the native API/CLI/handshake probe and browser/clients, then execute the isolated target and application regressions. `--no-build` is available when those exact artifacts have already been built; the qualifier verifies native manifests and stable source hashes. Policy corruption and migration checks use owned disposable clusters. An actual native handshake receives an HTTP 302, rejects it and leaves the redirect destination untouched.

Interactive target-choice keyboard/focus/error/mobile/200% zoom checks remain pending. External enrollment/approval, destination authorization, TLS, physical interoperability and full protocol conformance are later tasks and are not enabled by this implementation.

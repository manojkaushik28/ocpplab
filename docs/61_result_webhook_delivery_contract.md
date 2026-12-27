# Inspectable local result webhook delivery

**Description:** DEV-040 adds explicitly approved destination aliases, signed result notifications, durable bounded retry and inspectable attempts. Delivery observations remain separate from execution, cleanup and passing evidence gates.

Status: Local signed-delivery implementation checkpoint qualified; specification preceded implementation. Independent local receiver fixtures can be qualified now. External destinations, integration secrets and actual delivery acceptance remain under D11; no destination is preconfigured or automatically enabled.

## Destination approval and subscription

A protected owner-owned configuration outside the public build supplies approved aliases for an exact workspace/environment, literal IPv4 loopback receiver URL and signing-secret reference. The initial local implementation rejects external hosts, redirects, userinfo, query/fragment credentials and the platform/identity/database/service ports. It never resolves an arbitrary browser-supplied URL. Missing, disabled, malformed or permissively readable configuration means unavailable; it does not select a sample receiver.

Administrator human accounts with current MFA can inspect approved alias metadata and explicitly subscribe using an original idempotency key, current approved revision and their own active read credential that permits `runs.get`. The grant supplies a narrow, revocable durable read authority; a human session or unrelated credential is not a stored bearer token. Enable/disable uses optimistic revisions and records scope-safe audit. A changed destination/key/configuration or grant generation prevents old deliveries from silently switching recipients. Current role, membership, verified account and credential scope/expiry/revocation apply again before dispatch.

Use scoped human integration routes under `/v1/workspaces/{workspaceId}/environments/{environmentId}/webhooks`; these administration endpoints are explicitly outside environment service-credential operations. Do not expose write-capable MCP or public configuration from this work. The neutral platform screen shows unavailable, loading, empty, error, conflict, pending and observed delivery states without pretending a queued message reached a receiver.

## Event identity and payload

A subscription starts at its explicit activation time. It does not backfill earlier runs. When a new run has terminal execution and resolved cleanup, create a durable event with a stable ID and unique `(subscription, approved revision, run)` identity. Retain only a minimal result projection: schema version, event/run/workspace/environment IDs, observation time, execution, cleanup, gate, evidence status and safe run reference. Do not send protocol frames, private questions, tokens, personal account details or secrets. Describe the result as an observation at the stated time, not a permanently passing release claim.

The original event ID and payload remain stable across uncertain acknowledgements and restarts. Reordered events do not replace a newer result: a receiver deduplicates the event ID transactionally and uses run identity/time for ordering. Exactly-once network delivery is not promised. Keep execution verdicts and notification delivery statuses independent.

## Signing and receiver checks

Use the established native crypto standard library for HMAC-SHA256 and constant-time verification. Version the envelope and signature input explicitly: `eventId.timestamp.rawBody`, with decimal UTC seconds and exact UTF-8 bytes. Headers identify event ID, timestamp and versioned base64 signature; secrets never appear in arguments, response errors, logs, database rows or public assets. A receiver verifies structure, signature and a bounded five-minute timestamp window before applying an event, and deduplicates its stable ID. A fresh dispatch timestamp may be signed on retry while event payload/ID remain unchanged. Key/destination revision changes invalidate the old subscription rather than silently rerouting or resigning it.

## Durable attempts and recovery

Default-unconfigured workers make no delivery request. Configured work uses fenced expiring claims, current dispatch authority, a bounded body/response and a three-second total request deadline. No redirect is followed. A 2xx response is an acknowledged delivery; an interrupted/timeout response is uncertain. Retry only the same signed logical event. Up to five attempts use bounded 1/5/30/120-second backoff; after the final attempt retain an inspectable exhausted result. Explicit 4xx rejection is terminal; 408/429, 5xx, unavailable transport and uncertain acknowledgement are bounded retries. Response bodies are discarded, never retained as diagnostics.

Disabling a subscription or losing its approved configuration/authority prevents new dispatch. Attempt/lease recovery cannot mint another event, overwrite a newer fence or fabricate an acknowledgement. Manual replay, if later offered, must be separately specified and reauthorize the original event/destination; this implementation does not silently reset attempt budgets. Result payloads and attempt details expire after 90 days; reads hide expired payloads immediately and bounded maintenance purges them. Minimal stable event identity tombstones remain with the run to prevent a purged event from being minted again. Local engineering bounds are 20 subscriptions, 5,000 active events and 20,000 retained event identities per environment; limits report an inspectable problem and never evict unknown work. These are protective implementation bounds, not new commercial capacity claims.

## Qualification and acceptance

Use owned loopback receivers, protected temporary configuration and synthetic signing keys with actual native requests/PostgreSQL. Exercise positive acknowledgement, signature/window/duplicate/reordered receiver checks, lost acknowledgement, retry/exhaustion, redirect/body/timeout bounds, stale fences, restart and configuration/credential/revision denial. Verify one receiver effect for repeated same-event delivery and unchanged run verdict. Record exact source/build identities and cleanup. Full live D11 destination acceptance, complete rendered accessibility and whole release/client acceptance remain open until actually executed.

## Current qualification

[211 affected regression tests passed](planning/evidence/dev040-result-webhooks.json), including eighteen dedicated owned native/real-account/receiver cases, with eight native signature cases recorded separately. Independent Python crypto verifies actual request bytes; a durable SQLite receiver applies duplicate/reordered/lost-ack events once. Competing/killed/stale workers, observed lock-wait expiry, role/grant/configuration changes, 90-day purge/tombstones, reviewed replacement and actual background dispatch are exercised. Notification rejection/exhaustion preserves the original complete passing result. Catalog local-v1.17 keeps 37 service operations and explicitly excludes human webhook administration.

[Focused browser observations](planning/evidence/dev040-delivery-browser.json) cover real delivery states, 1280/320 layouts, light/dark, event keyboard navigation, named scroll/code regions, visible focus and configuration unavailability/recovery. The review corrected oversized headers and panel spacing. First narrow pointer activation and expired fixture login are recorded limitations; complete browser notification submissions, interactive sign-in, AT/zoom/motion/roles and whole release acceptance remain open. No external destination was configured.

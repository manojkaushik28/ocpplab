# Scoped control contracts and durable event replay

**Description:** The DEV-006 implementation and repeatable native qualification
for typed API contracts, operation monitoring and lossless scoped replay.

## Released contract

Catalog `local-v1.3` defines 35 environment operations. Each has a success status,
typed response, error envelope and body/query schema where applicable. The API
validates requests after authorization and responses before delivery. Generated
OpenAPI and clients share that source. Unsupported API revisions fail explicitly;
local-v1.2 remains compatible. Encoded path segments are decoded once, supporting
revision IDs containing `@`; encoded separators are rejected.

Creates return the durable resource in `Location`. Accepted runs return HTTP 202;
the run and `/operations/{runId}` describe asynchronous progress. Execution,
cleanup and release gate remain separate. Repeating an admission key with the
same input resolves the original resource; changed input conflicts.

## Replay and recovery

`/events` and `/runs/{runId}/events` expose versioned metadata, not raw frames.
Typed events cover run admission/start/cancellation/finish, captured frames,
completed assertions, cleanup and evidence gaps. Per-run sequence is allocated
transactionally. Opaque PostgreSQL checkpoints bind the principal, authority,
workspace, environment and filters and survive API process restart. Every page
reauthorizes access.

Checkpoints store per-run positions. A global serial ID alone is unsafe: another
run can commit a larger ID before a smaller uncommitted ID becomes visible. The
native regression deliberately exercises this order and verifies both events
are delivered. No global commit ordering is promised.

Retained pruning watermarks and evidence age detect missing history. A gap
requires `after=now`, then refreshing the resource snapshot, then resuming from
the returned checkpoint. Unsafe legacy nonzero numeric offsets return 410;
`after=0` starts retained history. Checkpoints expire after one hour. The bounded
local implementation limits each authority to 1000 live checkpoints and each
checkpoint to 4096 run positions; narrow to a run when needed.

With `Accept: text/event-stream`, a request returns a **finite batch** and closes.
Its SSE ID is the next checkpoint. The client reconnects with `Last-Event-ID` and
reauthorizes. The preview forwards that header, API revision and retry headers.
Polling clients receive the same JSON envelope and gap semantics.

## Qualification

Run `python3 scripts/qualify_control.py` against the owned local services. It
builds the API, website and CLI, typechecks, executes five contract/replay tests,
30 existing native tests, eight real Keycloak tests and four workspace lifecycle
checkpoint tests. The [evidence record](planning/evidence/dev006-control-contracts.json)
pins inputs and test/build logs. This is local engineering closure of DEV-006;
the full SCN/AC/DX acceptance registers remain unchanged.

## Workspace lifecycle checkpoint

DEV-007 adds revisioned project/environment creation, rename, archive/restore,
scoped inventory and console switching. New environments seed original records
inside their creation transaction, independently of another workspace's data.
Only human MFA Administrators manage lifecycle. Active work prevents archiving;
the seeded local environment remains available for recovery and administration.
Archiving retains evidence and denies environment access until restoration.

The native checkpoint covers two environments, API restart, foreign references,
roles, retries, stale revisions, active-work protection and rollback of an
injected seed failure. Comprehensive indirect-reference, revocation and database
fault acceptance across every resource type remains open; DEV-007 stays Partial.

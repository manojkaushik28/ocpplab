# Local fleet deployment

An operator previews a batch of virtual station configurations before starting a
durable job. The first implementation uses existing reviewed OCPP 1.6 models,
internal targets and an active site in the selected environment. It creates
station records with their real connection state. A later run owns any network
connection and the existing online reservation.

## Preview and admission

The plan contains a prefix, count, model revision, target revision, site ID and
site revision. Generate identities in order using the prefix and a two-digit
ordinal. The local preview accepts up to ten configurations per batch. This is
a conservative batch bound for the initial local implementation. The existing
workspace online limit applies to actual connections. Validate every generated
identity with the existing station contract.

Preview reports collisions and available capacity using current workspace data.
Admission rechecks the exact plan and revision fingerprints under the workspace
lock. An original key replays the same job. A different plan under that key
conflicts. Reserve unique identities per environment, including against ordinary
station creation. Reject a conflicting batch before any item is created.

## Lifecycle and recovery

The server processes one item in a transaction. It locks the job, rechecks the
owner's current authority and immutable revisions, creates the station and
stores its receipt together. A restarted worker resumes committed progress.
Pause and stop apply between transactions. An administrator can stop a job after the original operator loses access. Stop preserves completed stations
and releases pending reservations. Retry only failed items, preserving their
original identities and model, target and site references. An unknown outcome
requires reading the original job before taking any further action.

Show per-item status, errors and actual station links. A new configuration starts
as NeverConnected. The inventory supplies observed connection state separately.
The preview and progress screens use the existing neutral console controls.

## Verification

Exercise same-key replay, competing batches, individual creation races, scope
and role changes, archived sites, stale revisions, restart, pause, stop, failed
item retry and a partial result. Verify that completed items cannot be created
twice. Confirm that admission never dispatches a charger connection.

## Local workflow

Open Fleet inventory at `/w/{workspaceId}/e/{environmentId}/stations` and expand
**Deploy virtual stations**. Choose the active site and saved model and target
revisions, then preview the generated identities. Select **Create stations** and
keep the deployment ID. Use it to resume inspection after a reload. The server
processes one item at a time and the UI polls its original job.

The isolated PostgreSQL and HTTP workflow passed ten checkpoints in 13.051
seconds. It covered original-key replay, conflicting submissions, an ordinary
station creation race, stopping after partial progress, resuming across server
restart, and changed membership. See [the recorded tests](planning/evidence/dev091-local-deployment.json).
The run used development accounts and Node test tooling.

## Combined local operator workflow

On local-v1.32 with schema 054, Chrome signed in as a development Operator,
previewed a virtual station, submitted the job and displayed its detail link.
PostgreSQL confirmed exactly one identity. The same workspace verified draft
submission, deletion and quota retention in Fleet insight. Both screens fit at
375 pixels with reduced motion. See the [combined checks](planning/evidence/local-history-fleet-integration.json).

## Native fleet creation with MFA

An administrator signed in through a disposable Keycloak instance and created a
site. The [native Perry check](planning/evidence/dev091-native-fleet-mfa.json)
passed eight checkpoints against local-v1.32 and schema 054. The preview rejected
eleven stations and accepted three. Repeating the same request returned the
original job. Changing the plan under its key or attempting a competing reservation
returned HTTP 409.

The worker created three unique configurations. PostgreSQL showed all three as
`NeverConnected`, with zero runs and zero online reservations. The completed job
rejected a stop request. The fixture removed its database and identity services.
Native restart and retry coverage, full accessibility and online connection checks
remain open.

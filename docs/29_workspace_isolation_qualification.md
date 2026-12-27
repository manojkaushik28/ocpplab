# Workspace isolation and lifecycle qualification

**Description:** DEV-007 storage, authorization, recovery and interface work,
with repeatable evidence and the remaining browser verification clearly marked.

Status: **Backend qualification passed; task remains Partial for the unexecuted
200% browser zoom check.** No release scenario or DX acceptance is promoted.

## Delivered behavior

Human workspace Administrators can create, rename, archive and restore projects
and environments with current revisions. Creates return Location links and
principal-bound idempotent results. Project detail returns only that workspace's
project/environment metadata. Operational environment detail additionally exposes
project ID, revision and creation time. Existing API fields remain compatible. Legacy creation timestamps were backfilled when migration 019 was installed; those timestamps are not proof of original historical creation time.
Unknown management query parameters fail explicitly instead of implying a filter.

Each new environment receives its original model, internal reference target,
charging suite and creator export entitlement in the creation transaction. The
seed does not read another tenant's records. A failed seed leaves neither a
partial environment nor a committed retry key. The local recovery environment
stays available. Active runs, AI jobs or unreconciled station connections prevent
archiving; parent projects require their environments to be archived first.

Current membership is rechecked inside lifecycle transactions after acquiring
the workspace admission lock. Real Administrator actions require MFA. Developer
credentials retain their selected environment and frozen operations; workspace
discovery does not reveal sibling environments to an environment credential.
Archiving denies scoped access and restoration rechecks the parent project.

Migration `021_schedule_scope.sql` adds a composite database reference between
a schedule and its credential's workspace/environment. Existing API checks
already enforce this relationship; storage now enforces it independently. The
read-only preflight found zero mismatches in both existing local databases.
Applied migration files were not rewritten.

## Interface and recovery

Settings provides labelled creation/rename controls, scoped environment
switching, retained archive/restore states, visible feedback, field errors and
focus management. Project creation selects that project for the next environment
and focuses the environment-name field. Completed changes announce the actual
server result. Errors preserve field values and restore controls; field errors
focus the affected input and other failures focus the alert. Active project
children explain why archival is unavailable.

Workspace loading failures now offer retry and workspace selection. They do not
redirect an operating user into synthetic data. Shared focus and reduced-motion
rules remain in effect. The isolated keyboard review exercised creation, rename,
archive, failed restoration and successful restoration. Normal and mobile
layouts had no document overflow. See the [UI checkpoint](planning/evidence/dev007-workspace-ui.json).

## Reproduce the backend qualification

Run `python3 scripts/qualify_workspaces.py`. It typechecks and builds, then
executes 101 tests: seven new cross-resource/disposable-cluster cases, four
lifecycle cases, five replay cases, 30 native API cases, eight real Keycloak
cases, 36 unit/HTTP cases and eleven documentation-viewer cases.

The [qualification record](planning/evidence/dev007-workspace-isolation.json)
pins sources, binary/build information, commands, logs, fixture scope and HTTP
observations. Fault injection creates and stops only an owned PostgreSQL 18
cluster on a different port; the application cluster is never stopped for these
tests. Disposable data and logs are retained for inspection with services stopped.

The new cases exercise four environment scopes across two workspaces, including
identical environment IDs. They cover every implemented environment read family,
foreign direct/indirect references and unchanged mutation counts after denial.
Actual charging runs provide captured frames, assertions, session projections
and entitled reports. Current membership denies reads/writes and a mutation whose
actor was revoked while waiting for admission. Composite foreign-key failures
independently protect model, site, station, suite and schedule-credential links.

A database crash during environment seeding rolls back the environment and retry
record. All resource reads fail explicitly while the database is unavailable;
the API survives. Restart preserves committed resources and event checkpoints.
Concurrent creates and a discarded response body resolve the original project.
Unavailable station configuration references retain their existing generic 400
response, matching nonexistent references without revealing foreign resources;
direct resource lookups return 404 and foreign credential selection is denied.

## Remaining verification

The browser driver stopped responding during the actual 200% zoom review. That
check is **Not run**. Responsive viewport checks are not substituted for browser
zoom, and DEV-007 is not marked Done. All implementation and backend checks above
are complete; finish that UI check when browser control is available.

These results qualify the exercised local macOS ARM64/Perry/PostgreSQL paths.
They do not establish full product release acceptance, other OS distributions,
live external identity/model providers, physical devices or cloud deployment.

The normal real-account local application was refreshed after qualification. Readiness passed, migration 021's scope constraint is validated, and the assistant/social/SMTP configuration files remain byte-for-byte unchanged. No fault injection was applied to that application cluster.

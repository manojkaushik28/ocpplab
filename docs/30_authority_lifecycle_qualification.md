# Local identity lifecycle and dispatch authorization

**Description:** DEV-008 strengthens membership, developer credentials, invitations and queued work so restoring access cannot accidentally restore an earlier authorization. This document defines the implemented boundaries, migration behavior, repeatable checks and remaining UI review.

Status: **123 engineering tests passed**: [121-test authority/regression evidence](planning/evidence/dev008-authority-lifecycle.json) and [two isolated legacy-upgrade cases](planning/evidence/dev008-authority-upgrade.json). DEV-008 remains **Partial** until its interactive team and credential accessibility checks are complete. DEV-007's outstanding actual 200% browser zoom check also remains open. These engineering checks do not accept SCN-04/AC-04 or the full release.

## Membership and credential changes

Administrator/Operator/Viewer remain the canonical workspace roles. Explicit development fixtures map Admin/Engineer/Viewer to those roles and remain unavailable through real-account mode. Membership administration requires current Administrator access and real-account MFA. Environment credentials cannot administer accounts, membership or other credentials.

Every real role/access transition advances the membership revision. Queued runs and fleet-insight jobs capture the revision at admission and compare it again before dispatch. Removing and restoring access, even in one database transaction, does not authorize earlier work. No-op membership edits preserve the revision and do not revoke credentials.

Changing a member's role or active state atomically revokes **all** their existing developer credentials in that workspace, including read-only credentials. Changing the account's MFA preference advances its security revision and revokes its existing credentials across workspaces. Reversing either change does not reactivate old credentials. After reviewing restored access, a human with MFA can issue a fresh credential. Audit records identify each revoked credential and its policy cause, alongside the actor's membership audit.

Service grants keep their explicit environment, expiry, generation, capabilities, frozen operation list and role ceiling. Rotation invalidates the previous token and generation; existing schedules retain their original generation and must be replaced if rotation invalidates them. Expiry and revocation are checked on API access and again for each new run command or scheduled admission. Event, report/export and MCP requests share the same current credential authentication. Run cleanup never grants general API access.

## Human sessions and assurance

The API validates actual OIDC token introspection and verified account claims. Each application authority binds a live OIDC session, assurance level and security revision to an opaque identifier. Token refresh preserves a still-live context. Application logout removes the context, and subsequent authentication creates a different identifier. Neither refreshing a token nor authenticating again can repair the authority captured by an older job.

An MFA preference change invalidates prior job authority even if the preference changes back before a dispatch check observes it. Provider logout, expired sessions, disabled/unverified accounts and lost membership prevent new normal commands. API restart deliberately loses in-memory human authority; old admitted jobs fail closed rather than borrowing a new login's authority.

## Current account status for service identities

Local identity setup creates a separate confidential `evlab-identity-status` client in the approved realm. It has only the realm's `view-users` role and the matching role scope, plus Keycloak's required `kc-admin-api` audience scope. It cannot change accounts and never receives master/bootstrap or `manage-users` credentials. The read role covers realm users; it is not a per-user Keycloak permission. Product code queries only the credential owner's exact issuer/subject.

The API caches the status client's own access token briefly, but does not positively cache owner status. Each machine request and normal dispatch checks that the owner still exists, is enabled and has verified email. Observed owner disable/deletion/unverification permanently revokes their outstanding credentials with audit. Re-enabling the owner requires fresh credentials. A transient identity failure returns bounded `IDENTITY_UNAVAILABLE` and does not permanently revoke otherwise valid credentials.

This is authorization at request/dispatch boundaries. It cannot recall a command already transmitted, or detect a disable/restore transition that happened entirely between observations. A human's ordinary OIDC logout does not itself revoke independently issued, unexpired service credentials; explicit credential, membership, MFA-policy and owner-status controls govern those identities.

Keycloak 26.8 requires the Admin API audience and scope for custom service clients; the setup uses its built-in scope and retains the audience check. See [the official upgrade guide](https://www.keycloak.org/docs/26.8.4/upgrading/) and [Admin REST API](https://www.keycloak.org/docs-api/26.8.1/rest-api/).

## Invitations and last Administrator

Private local invitations remain link-only; no email delivery is claimed. The UI now displays the server's exact expiry instead of assuming a duration. The existing local seven-day expiry remains in effect; the earlier 72-hour hosted policy remains a proposal.

New invitations capture the recipient's existing membership identity and revision, or its absence. Acceptance requires the matching verified email, an unexpired/unrevoked link and that same membership revision. A stale invitation returns `STATE_CONFLICT` and requires a new invitation. It cannot undo a later removal or demotion. Creating another link revokes the older pending link. Concurrent acceptance by the same account commits one acceptance and returns the same workspace on retry; replay never reapplies the original role.

Administrator invitations require recipient MFA. All membership/invitation changes serialize on the workspace row. Concurrent Administrator removals cannot both commit and leave the workspace without an active Administrator. Expected revisions reject stale membership edits.

## Dispatch and cleanup

| Boundary | Required behavior |
| --- | --- |
| Queued run starts | Current membership, admitted revision, live session or exact service grant, account status and assurance must pass before a frame is sent. |
| Active normal command | Recheck authority, lease and cancellation; no subsequent normal MeterValues after observed revocation. |
| Run-owned cleanup | Preserve the run's fence, lease, scope, connection and transaction ownership. Attempt StopTransaction for its own known transaction within the existing 30-second cleanup budget. |
| Scheduled tick | Recheck exact credential generation and current owner authority; invalid authority fails the tick, disables further scheduling and admits no run. |
| Fleet insight | Check the captured membership revision and session before evidence selection/model dispatch and before publishing an answer; revoke/cancel the active worker and withhold the answer on failure. |
| Dependency failure | Fail closed with a typed error or blocked run. Never substitute fixture authority or report successful cleanup without evidence. |

The first terminal cause remains visible. Successful owned cleanup does not turn an authorization failure into a passing run.

## Migration and local setup

`022_authority_lifecycle.sql` is additive; migrations 001–021 remain unchanged. It adds account security revisions, invitation membership bindings, the assistant job admission revision and transactional credential-revocation triggers.

Previously pending invitations did not record the membership they could overwrite. The migration revokes those links once; Administrators can issue fresh links. Accepted history and previously issued expiry timestamps are unchanged. Old unversioned queued runs/AI turns fail closed rather than inventing their original authorization. Finish or cancel pending local work before refreshing the API.

Run the normal local startup, which configures identity and applies migrations, or explicitly run `python3 scripts/identity.py configure` before starting the updated API. Protected `.local/identity/app.json` receives the dedicated status client configuration; existing Google/GitHub, SMTP and AI configuration values are preserved. No provider credentials are required for these checks.

## Reproduce verification

With the owned local PostgreSQL, Keycloak and Mailpit services available, run:

```sh
python3 scripts/qualify_authority.py
python3 tests/authority_upgrade_test.py
```

The command builds native/browser artifacts and runs 13 dedicated real-identity lifecycle cases, eight existing identity cases, 30 native API/CLI cases, seven native ADK API cases, workspace/replay/isolated-database regressions and source/viewer checks. Integration groups run sequentially so process-local human authorities do not compete between test runners. It checks stable source hashes, exact test counts and native build integrity before writing evidence. Synthetic identity fixtures are deleted; retained records belong only to the test database. Fault injection uses an owned disposable database, never the application's cluster.

The separate upgrade fixture starts from immutable migrations 001–021 with original pending/accepted links, an existing grant and an unversioned queued run. It proves migration 022 preserves existing history/expiry and grant state, revokes unsafe pending links, is idempotent and stops old work before any protocol frame. Its API and private database are confirmed stopped.

Still required: interactive team/credential keyboard and focus flows, mobile layouts, actual 200% browser zoom and their error-state review. No passing browser result is inferred from generated HTML or API tests. Hosted invitation delivery, external login/mail/provider acceptance, broader protocols, deployment and other backlog tasks remain separate.

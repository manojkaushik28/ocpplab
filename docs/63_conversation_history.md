# Private conversation history and explicit job budgets

The DEV-098 candidate adds owner-only history to Fleet insight. The combined source build includes the history feature. The normal installation still runs the earlier catalog. A model provider is not selected or activated by history configuration.

The owner approved 30-day retention and 50 admitted assistant jobs per person/workspace/environment per 30-day window. Initial setup still requires an explicit UTC window start. The server accepts only a private regular policy file owned by the process user with 0600 permissions. No provider secret belongs in this policy or the browser. Use the setup command below; this contract illustration is intentionally incomplete until its revision and UTC window are supplied:

```json
{
  "revision": "REQUIRED_POLICY_REVISION",
  "retentionSeconds": 2592000,
  "periodStart": "REQUIRED_UTC_MILLISECOND_TIMESTAMP",
  "periodEnd": "REQUIRED_UTC_MILLISECOND_TIMESTAMP",
  "callLimit": 50,
  "unit": "admittedAssistantJobs"
}
```

The default installation path is `.local/assistant/history-policy.json`; an installation may explicitly set `LAB_ASSISTANT_HISTORY_POLICY` to another protected local path. Periods do not roll over automatically. Reusing a revision with changed allowance/window does not reset its ledger. A new policy revision applies to new conversations; it does not silently lengthen an existing conversation's retention. Missing/invalid policy prevents storage and shows a page-only draft. Do not put real credentials or personal data in a draft.

The allowance measures committed assistant jobs, including No-data jobs and jobs later cancelled or failed. It is not a count of provider requests, tokens or money. Token/currency policies are unsupported and cannot activate a provider. An uncertain request must reuse its original key rather than start a new turn. Current owner/scope access is checked again on retries, reads and submissions.

With policy configured, create a conversation, save its redacted immutable draft, then submit that draft. Unavailable provider or exhausted allowance leaves the draft intact. Cancel a draft before replacing it. A genuinely empty current evidence view returns No data with `generated:false` and makes no model call. Generated answers require current authorized citations; revoked or expired output is withheld. Partial output and cancellation are not a verified final answer. The current worker returns complete bounded answers; live token streaming is not available.

Recent history is private to the human owner in the selected workspace/environment. There is no sharing, machine-credential history or MCP exposure. Switching scope clears the old view; late responses cannot populate the new selection. Deleting a conversation tombstones its key and removes retained text and derived answers. Retention expiry also denies reads and is physically purged through the scoped retention sweep. Minimal quota and tombstone records remain to prevent free retries or silent resurrection.

The [implementation guide](implementation/DEV-098-local-history-slice.md)
describes local storage and quota enforcement. The
[recovery guide](implementation/DEV-098-recovery.md) covers native Perry
and Keycloak MFA checks for interrupted requests. Existing ADK JavaScript/native Perry and protected provider-key/remote-evidence gates remain unchanged.

## Approved local policy setup

The owner approved 30 days of conversation retention and 50 admitted assistant jobs per person, workspace and environment per 30-day window. This resolves the previously unselected policy values; it does not approve provider activation, token pricing or remote evidence.

Choose the explicit UTC start of the first window, then apply the protected policy locally:

```sh
python3 scripts/configure_assistant_history.py --start '<YYYY-MM-DDTHH:MM:SS.mmmZ>'
```

The command writes only the history policy, with 0600 permissions, and never changes the model/provider configuration. Initial setup refuses an existing policy. After its window has elapsed, advance exactly one contiguous window:

```sh
python3 scripts/configure_assistant_history.py --successor
```

An early/repeated successor cannot reset an active allowance. The previous policy bytes are retained privately under a hash-named receipt; quota rows remain bound to the original owner and window. Revision changes cannot create a second allowance for the same or an overlapping period. Missed windows require explicit successive advancement; no silent time jump or automatic retry grants extra work. Malformed or unsafe existing policy is an error, never a request to disable accounting. Legacy jobs preserve their historical behavior when no policy exists; with a policy they share the same admission quota, including original-key replay without a second charge.

Tests use only disposable policy paths. No policy has been applied to the preserved normal runtime by this delivery.

## Local use and expiry

Open **Fleet insight** at `/w/{workspaceId}/e/{environmentId}/assistant`.
Choose **New conversation**, type a question, select an evidence view and save
the draft. Submit it once. An empty evidence view can return a no-data answer
without invoking a model. Deleting the conversation removes its content while
the admission stays charged. In the [combined Chrome and PostgreSQL check](planning/evidence/local-history-fleet-integration.json)
one job remained charged against the allowance of 50 after deletion.

If a save or submission loses its response, keep the tab open and choose
**Resolve original request**. The console resends the original body and key.
After a failed read or uncertain deletion, choose **Refresh conversations**
to check the current state before taking another action.

A contiguous successor window can admit new work in a still-live conversation.
The original conversation expiry stays fixed. A cited answer also requires
live evidence at delivery. If the job or a referenced run expires while the
server waits for the database, the answer becomes unavailable. Delayed actions
from a previously selected conversation cannot update the new selection.

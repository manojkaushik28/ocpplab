# Recover a private Fleet insight conversation

Open **Fleet insight** at `/w/{workspaceId}/e/{environmentId}/assistant`.
The current local history policy retains conversations for 30 days and counts
up to 50 admitted jobs per person in each workspace environment per 30-day
window. The provider and its credentials remain separately configured.

## Review and save

Choose a recent conversation or create one. **Refresh conversations** reads
the list, allowance and selected conversation independently. If an inventory
read fails, use the same control to retry. A selection with no current detail
cannot submit, cancel or delete. A page draft can be cleared explicitly before
switching to another conversation.

**Save draft** sends the question once. The returned receipt clears the editor.
Check the stored, redacted question before choosing **Submit saved draft**.
The receipt remains visible if the subsequent detail read fails. A provider
refusal leaves the saved turn available on a fresh read. No model is needed
for an admitted no-data result.

## Recover an interrupted request

Keep the tab open. If the create, draft or submit response is uncertain, the
screen holds the exact serialized body and key in memory. The separate
**Resolve original request** control sends them again only on explicit action.
No new question can replace the original input while it is unresolved. A
confirmed submission is an admission receipt. The turn result and current
allowance are separate reads.

If cancel or delete loses its response, refresh the selected conversation
before any further change. Those operations are never replayed automatically.
An uncertain delete followed by an unavailable read leaves the content hidden.
Only current successful observations can enable another action. A cancelled
admission still counts against the allowance. Polling stops on read failure.

The page clears its editor, unresolved request, displayed data and timers on
disposal, page exit or current authentication loss. The volatile draft also
clears when persistence is unconfigured. No local or session storage is used.
A reload ends tab-only recovery. Verify recent conversations and current
turns before creating new work.

## Focused checks

```sh
python3 -I -B tests/assistant_recovery_test.py
python3 -I -B tests/assistant_history_test.py
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc --noEmit --strict --target ES2022 --module ES2022 --moduleResolution Bundler --skipLibCheck tests/fixtures/assistant_recovery/tests.ts
```

The 19 controlled handler cases use the actual console modules and existing
DOM fixture with controlled requests, timers and account notifications. They
cover independent reads, exact recovery, budget feedback, lost receipts,
storage boundaries, stale observations and cleanup. The existing 44 history
cases also pass.

## Native recovery with a disposable account

The [native Perry and Chrome checks](../planning/evidence/dev098-native-history.json)
used a Keycloak MFA administrator, PostgreSQL 054 and the approved history
policy. The test interrupted the draft and submit responses after commit.
Each explicit recovery sent the original body and key. A failed detail read
left the admission receipt visible and disabled deletion until refresh.

At 375 px, an interrupted delete cleared the displayed content. Refresh
confirmed the deletion with one request and one admission out of 50.
The database retained a deletion marker with the question, answer and
evidence cleared. The model stayed off. Provider streaming, remaining
account roles, full accessibility and release acceptance remain open.

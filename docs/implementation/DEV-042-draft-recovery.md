# Recover a workflow draft in the current tab

**Description** Keep the original workflow JSON and parent revision available when browser storage refuses a write or temporarily denies access.

## Review a saved draft

Open **Test suites** at `/w/{workspace}/e/{environment}/suites`. The editor checks session storage for this account and environment. A stored draft requires an explicit choice.

- **Restore tab draft** replaces the editor text with the original JSON and restores its parent. Review that parent before validating or publishing. Invalid JSON stays editable and the last valid visual graph stays disabled.
- **Discard stored draft** removes the scoped tab record and keeps the current editor text. If removal fails, **Retry draft storage** repeats removal. Changes made while a previous draft awaits review stay in memory.
- If storage access returns, **Retry draft storage** checks for an earlier record before writing. An existing record still needs review. An empty tab saves only pending edits. A successful retry moves focus to the status message when the focused button disappears.
- A quota refusal keeps the current text in memory. Retry after storage becomes available. Invalid reference rules stay in memory until repaired. Stored JSON is limited to 16 KiB and the complete encoded record to 18,000 bytes.

Importing a JSON file starts a new suite family and clears the previous parent before autosave. A file that finishes reading after a newer edit cannot replace it. Explicit publication still uses the selected parent and the original request body. An unconfirmed response or stale-parent conflict preserves the draft. A confirmed publication cancels pending autosave and clears only the observed, reviewed tab record. If removal fails, retry removal while the form is mounted. A refreshed editor offers any remaining record for explicit review.

## Verification

```sh
python3 -I -B tests/workflow_draft_recovery_test.py
node node_modules/typescript/bin/tsc --noEmit
```

The 29 controlled scenarios mount the actual suite screen, editor, storage and publication handlers. They exercise quota denial, regrant, hidden-control focus, invalid text, storage replacement, stale imports, publication conflicts and cleanup. The fixture supplies local DOM, storage, timers and request responses. It records source digests, output and owned-process cleanup in `.local/qualification/dev042-recovery-*/report.json`.

These checks cover the tab lifecycle. Actual browser policy changes, assistive technology, authenticated publication, full release acceptance and synchronized server drafts remain separate.

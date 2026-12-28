# DEV-014 model editor recovery

This delivery completes a bounded recovery slice of the existing OCPP 1.6J model console. It changes no API, model definition, immutable revision, permission, idempotency policy, request timeout or protocol execution limit. It does not qualify physical interoperability or the separate OCPP 2.0.1 authoring screens.

## Mounted behavior

The existing `modelScreen(viewer)` and `bindCatalog(refresh)` interfaces are unchanged. `catalog.ts` is already a published console asset; no new browser asset or route is required. `model_catalog.ts` keeps its existing interfaces.

- An initial saved-model query failure renders the editor and an explicit **Retry saved revisions** action. Unknown inventory is never shown as an empty successful list.
- Refresh and retry replace only the saved inventory. They preserve the current form, expected parent and original unresolved save. Revision definitions remain accessible in the existing details controls. Compatible models retain exact `modelRevisionId` station links.
- A failed exact revision read has an explicit **Retry selected revision** action. Editing the draft, starting a new family, choosing another revision, starting a save, changing scope, replacing the mounted page or losing current authentication invalidates an older selection continuation.
- A save captures its resource, serialized body, parent and UUID once before dispatch. A transport failure, unavailable response, conflict or unconfirmed receipt retains that request and locks replacement editing. **Resolve original save** explicitly sends only the same request. There are no timers, automatic retries or request-key rotation on resolution.
- A first-attempt explicit 400/401/403/404/422 rejection unlocks the original draft. A rejection while resolving an earlier uncertain request does not prove that the earlier attempt never committed, so it stays unresolved. The server still checks current authentication, permissions and idempotency on every request.
- A confirmed receipt remains visible beside the editor, and a later save is a separate immutable revision based on that receipt. Inventory refresh does not replace the whole route. No live connection or protocol effect is inferred.
- Recovery state stays in memory in the current tab. The screen explicitly tells the user to keep it open while a request is unresolved. This delivery does not persist account-scoped drafts across reload/sign-out or silently abandon an unresolved request.
- Original-template customization cannot overwrite an unresolved authored request. Its programmatic prefill also invalidates older revision reads. The template's saved-revision refresh uses the local inventory control rather than replacing the authored editor.

## Accessible feedback

The model fields retain their labels and existing bounds. Each field has a stable `aria-describedby` error target. Typed local power/connector checks and server field errors mark `aria-invalid`, show an alert summary and focus the first affected field after controls unlock. Editing clears obsolete field feedback. Inventory/save progress uses focusable status regions and `aria-busy`. The revision inventory is a labelled keyboard-focusable scroll region. No motion or autoplay was added.

These are source and controlled-handler checks. Actual contrast, browser focus behavior, reduced motion, 200-percent zoom and screen-reader acceptance remain separate browser evidence.

## Reproducible focused checks

```sh
python3 -I -B tests/model_recovery_test.py
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc -p tests/fixtures/model_recovery/tsconfig.json
```

The Python wrapper selects the installed Node 22.23.2 path and uses the existing owned-process-group helper, 15-second stage bounds and sustained 1 GiB disk floor. It retains a fresh `.local/qualification/dev014-recovery-*/report.json`, build metadata and child logs. The closed bundle includes exactly the two actual console modules, the byte-identical original HTML-escaping helper and the three controlled test sources. Only the HTTP/auth-notification/context imports are replaced with declared test ports; no API, credentials, live network, database or provider is used.

All **27 controls passed**, including delayed completion/denial races, original path/body/key equality, no automatic POST retry, unchanged drafts/parents, unknown-versus-empty inventory, explicit detail retry, wrong receipt parent, current-auth loss, Viewer read-only behavior and the template interactions. Global and fixture strict TypeScript checks passed. A first controlled attempt passed 24 cases and failed three template cases because the controlled DOM omitted `form.elements.namedItem`; that first artifact is retained and the fixture-only correction is explicit.

## Station creation and retry

From **Station models**, use **Retry saved revisions** if the inventory is unavailable. The editor keeps your draft. After saving, open **Use this exact model**. If a list or detail request fails during station creation, enter the station identity and use **Retry saved revisions**. The form waits for the original model revision and internal target to be verified before enabling **Create configuration**. An unavailable prefilled model requires an explicit selection.

The [combined local test](../planning/evidence/dev014-local-recovery.json) interrupted three GET requests. Chrome recovered the model draft and station identity, and PostgreSQL confirmed exactly one station against the saved model revision. Keyboard focus, reduced motion, 375-pixel reflow and four sampled text/background pairs in light and dark themes passed. Full accessibility, 200-percent zoom and real-account acceptance remain open.

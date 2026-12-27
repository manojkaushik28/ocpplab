# Native Google ADK JavaScript evidence worker

**Description:** Read-only agent orchestration using the official Google ADK
JavaScript SDK, bundled into a native Perry worker. The API, charging runner and
AI worker use Perry. Node is used only for development bundling/reference tests.
The older Python experiment is disconnected and superseded.

Build with `npm run assistant:build`. The build uses pinned ADK 2.7.0 and esbuild
0.28.2, preserves upstream legal comments and compiles the single browser ESM
bundle without minification. It does not alter installed SDK code. The native
manifest records compiler, compatibility flags and binary hash.

## Owner configuration

Provider activation is deliberately separate from building the feature. When
ready, create a protected local file and edit it locally:

```sh
python3 scripts/configure_assistant.py
```

Do not overwrite an existing configuration. Set `provider`, a provider-specific
`model` ID and your `apiKey`; set `enabled` to true when ready. The file must be
owned by your user, regular, not a symlink and readable only by its owner. Do not
commit secrets or paste them into chat. `LAB_ASSISTANT_CONFIG` can select another
owner-protected configuration for an independently launched installation.

Adapters are `openai-compatible`, `gemini` and `anthropic`. `apiBase` is optional
for those providers' default APIs. For a compatible gateway, enter its base API
URL, without the final `/chat/completions`, `/messages` or `/models/...` suffix.
Loopback HTTP is permitted; other endpoints require HTTPS. Remote evidence
delivery additionally requires `allowRemoteEvidence: true`. Every provider,
gateway and model needs live qualification after owner configuration; these
adapters do not promise compatibility with every model company or API variant.
No model is selected or contacted by the disabled example.

## Platform boundary

The native API selects evidence from four reviewed environment views: selected
run assertions, seven-day recorded run outcomes, recent failures and retained
simulated sessions. The browser submits a question/view/run reference, never
facts, generated SQL or a tool definition. Known secret/email patterns are
redacted from questions. Protocol wire payloads, caller tokens, provider secrets,
user names and raw arbitrary assertion strings are excluded from model facts.

The worker receives at most 40 `{id,text}` facts and a 2000-character question,
bounded to 64 KiB. It has no database or shell tools and permits one model call.
Responses must contain plain text and only allowed citation IDs. The API creates
deep links itself and rechecks evidence retention/current scope before reads.
Tables/charts come from reviewed database views, not model-generated values.

Private AI turns use durable asynchronous rows, principal-bound idempotency and
current workspace membership. Cancellation, permission/provider revocation and
worker deadlines stop the child. Lost leases fail explicitly and never replay
an uncertain model call. Local safety permits two pending turns per workspace
and one worker per API process; these are engineering bounds, not commercial
allowances. Conversation history/sharing, usage billing and operator actions are
separate unfinished tasks. This worker cannot operate chargers.

Question text is cleared at completion; failed/cancelled turns clear evidence
and answers. Successful redacted facts/results expire after seven days and are
hidden immediately at expiry; the worker sweep removes expired content. Audit
contains turn IDs and actions, not questions or credentials. Revocation cannot
recall a request already received by an approved provider.

## Verification

`npm run test:adk-compatibility` repeats the offline SDK/native orchestration
probe. `npm run test:assistant` checks the actual compiled worker against owned
loopback HTTP adapters, with protected temporary configurations. Native API
integration checks are in `tests/assistant_api_test.py`. These fixtures verify
orchestration, protocol shapes and security boundaries; they do not qualify a
hosted model's answer quality, cost, latency or privacy policy.

Official sources: [ADK JavaScript](https://github.com/google/adk-js),
[Gemini generate content](https://ai.google.dev/api/generate-content),
[OpenAI chat](https://platform.openai.com/docs/api-reference/chat/create),
[Anthropic messages](https://docs.anthropic.com/en/api/messages).

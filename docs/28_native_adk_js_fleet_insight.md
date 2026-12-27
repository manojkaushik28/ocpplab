# Native ADK JavaScript fleet insight

**Description:** The implemented local read-only question/answer path, its native
runtime qualification, protected provider configuration and remaining AI scope.

The user selected [Google ADK JavaScript](https://github.com/google/adk-js). ADK
2.7.0's bundled browser distribution executes in a native Perry worker. The API,
charging runner and AI worker remain native Perry; Node is development tooling.
The failed direct-module probe and old Python worker are historical and superseded.

## What is implemented

Fleet insight is an actual private console screen. It submits asynchronous,
owner-private turns against the selected environment. The server supports four
reviewed views: selected run assertions, seven-day recorded run outcomes, recent
failed runs and retained simulated sessions. Caller-supplied evidence, generated
SQL, write tools and arbitrary queries are rejected.

The broker forwards constrained redacted facts with opaque citation IDs. It
excludes raw protocol frames, credentials, names and arbitrary assertion strings.
Common secret/email patterns in questions are redacted. The model gets one call
and no tools; replies require plain text and allowed citation IDs. The API builds
links and the tables/charts itself. Empty observations produce No data without
calling a model. Physical/roaming/billing facts are not invented.

Queued/Running/Succeeded/Failed/Cancelled states are durable. Admission keys bind
principal, environment and normalized input. A workspace has two pending-turn
slots and each API process runs one worker. Cancellation, current-membership and
provider checks, a hard child deadline and explicit lost-lease failure prevent
unbounded or silently repeated calls. A lost worker fails; it is never retried
automatically after an uncertain provider request. Active AI work also prevents
environment archival.

## Private browser API

Under `/v1/workspaces/{workspace}/environments/{environment}`:

| Route | Behavior |
| --- | --- |
| `GET /assistant/status` | Safe capability/configuration status without credentials |
| `POST /assistant/jobs` | Question, reviewed intent and optional selected run; Idempotency-Key; 202 with Location |
| `GET /assistant/jobs/{id}` | Current owner-private state, retained result and validated citations |
| `POST /assistant/jobs/{id}/cancel` | Idempotent cancellation and audited child termination |

These human-only R2 routes are not advertised as released service-credential
catalog/SDK/MCP operations. Existing frozen developer grants are unchanged.
Every request requires current membership and normal Administrator MFA where
applicable; another member cannot read someone else's turn.

Question text is cleared at completion. Failed/cancelled turns clear their
answers/facts. Successful redacted results expire after seven days; reads hide
them immediately when either turn or cited-run evidence expires, and maintenance
removes expired content. Audit contains IDs/actions, not prompts or provider keys.
Revocation cannot recall data already received by a configured provider.

## Configure later

The existing owner configuration remains disabled. No hosted model was enabled
or contacted. Build with `npm run assistant:build`; use
`python3 scripts/configure_assistant.py` to create a disabled owner-only template
without replacing an existing file. Follow the [worker configuration guide](../apps/assistant-js/README.md)
when ready to select a provider/model and API key. Remote evidence requires an
explicit additional setting. Google/GitHub and SMTP setup remain independent.

## Qualification and limits

`python3 scripts/qualify_assistant.py` verifies existing native build manifests
and repeats six worker tests plus six API tests; `--build` rebuilds first. The
[evidence record](planning/evidence/adk-js-worker-and-api.json) pins sources,
SDK/bundle/binaries, test commands and logs. The provider fixtures are owned
loopback HTTP servers, not hosted model qualifications.

The tests include actual failed OCPP traffic, same-environment foreign-workspace
sentinels, private owners, redaction, invalid citations, No data, cancellation,
membership revocation, retention, capacity, archive guards and restart without
duplicate calls. An early response rejection exposed a native fetch handle that
kept the worker alive after emitting its error. Response abort plus explicit
one-turn process termination fixes that tested boundary. Bounds work with and
without Content-Length and redirects are denied.

DEV-096/097 remain Partial: live configured-model quality/security and complete
AI/release acceptance are unfinished. Interactive accessibility, full conversation
history/budgets, broader fleet/protocol/roaming facts, sharing and individually
confirmed operator proposals remain separate tasks. The full SCN/AC/DX registers
are not promoted by these engineering tests.

Browser review found and fixed a separate preview-route omission. Shared navigation now drives build/server routing, and an HTTP regression visits every generated private console screen. The unconfigured insight state, labelled environment forms and actual scope switching were observed in an isolated fixture; normal and 390px layouts had no document overflow. [UI/routing checkpoint](planning/evidence/insight-ui-routing-review.json) records scope and remaining accessibility work. The real-account local stack was refreshed with preserved data/configuration and verified ready; development fixture login remains disabled there.

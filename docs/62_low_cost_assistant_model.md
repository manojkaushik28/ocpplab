# Initial low-cost assistant model

**Description:** The owner authorized a low-cost OpenAI, Google or Anthropic model. The initial selection is `claude-haiku-5-5` through the existing Anthropic adapter inside the official Google ADK JavaScript native worker. This selection does not change the native Perry API/runner or grant the assistant operational tools.

The protected local configuration now contains the non-secret provider/model/endpoint selection, a 30-second provider deadline and at most 1,024 output tokens. It remains disabled, remote evidence remains disabled and no API key is present. No paid request has been made. A reusable disabled example is in `apps/assistant-js/presets/anthropic-low-cost.example.json`; public build allowlists exclude all assistant configuration.

## Selection and current prices

Checked against official provider documentation on 25 December 2026. [Claude Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/overview) is active and lists $0.10 input / $0.50 output per million tokens for prompts up to 100,000 tokens. Above that threshold the listed rates rise; the current evidence request is separately bounded. Prices are a reference, not a currency spending guarantee or provider quality qualification.

[Google's Gemini 2.5 Flash-Lite documentation](https://aistudio.google.com/docs/models/gemini-2.5-flash-lite) restricts access to prior active users and recommends newer models for new projects, so it is not the initial default despite its older low price. [OpenAI's current pricing](https://developers.openai.com/api/docs/pricing) lists GPT-6 Luna at $0.10/$0.50 for short Standard requests, but its exact endpoint/model compatibility still needs separate live qualification with our adapter. The selection avoids claiming an untested live provider works.

## Complete configuration locally

Add the Anthropic API key only to the protected `.local/assistant/config.json`, never chat, source files, command arguments or logs. Keep its owner-only permissions. Before live use, explicitly enable the worker and remote-evidence setting, then qualify the chosen model using original synthetic evidence first. Existing evidence redaction, current environment authority, one model call per turn, citation checks and output/time bounds remain binding. A provider/model error stays an error; there is no automatic expensive fallback or model retry.

Live provider/model compatibility, answer quality, usage accounting and hosted retention/cost acceptance remain open until credentials and actual qualification are available. Google/GitHub/SMTP setup and cloud deployment remain independent.

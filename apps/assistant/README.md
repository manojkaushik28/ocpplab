# Historical Python ADK worker experiment

**Description:** A superseded Python ADK/LiteLLM experiment, retained for traceable historical evidence. It is disconnected from the product and is not started by normal development commands.

The user explicitly chose [Google ADK JavaScript](https://github.com/google/adk-js). The official SDK now executes offline under native Perry with the qualified single-bundle layout. See [the current SDK qualification](../../scripts/qualification/adk-native/README.md) and [native JavaScript worker source](../assistant-js/worker.ts). No Python runtime exception was approved. Do not activate this historical worker or apply its old provider-prefixed model configuration to the JavaScript implementation.

The old worker and hashed Python dependencies remain solely to explain earlier offline test records. Their presence does not establish current fleet-chat implementation or live provider support.

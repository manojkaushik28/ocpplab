# Google ADK JavaScript compatibility

**Description:** An isolated, offline test of the real Google ADK JavaScript agent,
session service and runner compiled to a native Perry executable. It is a build
fixture, not a Node service or a production model endpoint.

The direct module layout fails during SDK initialization in this toolchain.
Bundling the official browser distribution with pinned esbuild, without
minification and with names preserved, executes successfully on native macOS
ARM64. This identifies a working layout; it does not establish the compiler bug's
root cause. No installed SDK code is edited.

Install the pinned isolated dependencies using the project-supported Node
toolchain, then run `python3 scripts/qualify_adk_js.py` from the repository root.
The script runs a Node development reference, builds the single module, compiles
it with the pinned Perry/LLVM tools and runs the native binary. It records source,
bundle, binary and log hashes in the documentation evidence register.

The fixture uses an offline custom model and prohibits fetch during the agent
run. A passing test verifies orchestration only. Configured providers, deadlines,
scoped evidence selection, citations and the platform UI need their own tests.
No credentials or user evidence are used here.

Official source: [Google ADK JavaScript](https://github.com/google/adk-js).

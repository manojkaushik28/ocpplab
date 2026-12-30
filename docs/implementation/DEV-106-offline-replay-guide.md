# Replay a synthetic trace in EV Lab

Open `/docs/offline-replay` or search **offline replay** in `/docs`. The guide
is also linked from **Developers**, **Local SDKs** and **Offline protocol
playground**. Copy the sample into **Evidence → Offline trace replay** in a
signed-in workspace. Select **Review locally**, then step through five events.

The last event leaves one pending call, one completed exchange, one duplicate
and one orphan. The exercise uses envelope relationships only. The browser
replaces original IDs with aliases and omits all bodies. The sample needs
neither a charger connection nor opt-in server payload validation.

For an optional saved exercise, follow the guide's quarantine and review steps.
Use **Compare two replays** on the reviewed import to check both final states.
The guide covers downloading and verifying the comparison against the same
import. The separate, optional payload-validation instructions identify the
local destination, consent requirement, review layers and retry behavior.

The Python example reads one reviewed import with `read` and `traceImports.get`
in the selected workspace and environment. It counts correlations without
writing anything or requiring export access.

## Controlled checks

Run `python3 -I -B tests/offline_replay_guide_test.py` from the repository root
with Node and the repository dependencies installed. The checks inspect the
public page registry, search metadata, API links and current console labels.
They feed the rendered example to the actual trace parser and replay model at
all six cursor positions. The Python client reads the resulting sanitized
bundle from an in-memory response. The example rejects mismatched scope,
record identity, quarantine, expiry and deletion.

The [integrated browser checks](../planning/evidence/dev088-dev106-replay-ui.json)
searched the 22-guide directory for **offline replay** and opened the guide
at 100% and 200% zoom. Both code blocks were keyboard focusable. At 200%, the
document fit the 640-pixel CSS viewport. Live authorization for the optional
SDK example and public release acceptance remain open.

# Private OCPP 2.0.1 validator build

**Description:** Build-only tooling for the exact locally selected Edition 4,
November 2026 errata and appendices v1.5. It generates private standalone code
for execution under native Perry. It does not enable a protocol adapter.

The owner selected the baseline and five initial internal actions in the two
receipts under `docs/standards/`. The guard verifies those exact receipts, the
unchanged archives, all 128 schema hashes/IDs, the reviewed vocabulary and local
references. It rejects reference siblings instead of treating finite checks as
general draft-06 support. No runtime schema compilation or remote schema fetch
is available.

From the project root, with the pinned archives already in the ignored local
standards cache:

```sh
python3 scripts/ocpp201_schema_guard.py
python3 scripts/build_ocpp201_validator.py --install-deps --native
python3 scripts/ocpp201_validator_corpus.py
python3 scripts/qualify_ocpp201_validator.py
```

The last command is a local checkpoint harness: it requires the recorded
DEV-053 native/site artifacts and its running normal API, so it can verify that
this new validator leaves that checkpoint intact. Its individual source/native
tests can also run against a newly prepared private validator build. The oracle
versions in `requirements.txt` are qualification dependencies only. Use an
isolated environment if they are unavailable; no Python product service is
introduced.

`--install-deps` runs fresh `npm ci --ignore-scripts` using this separate exact
lock in `.local/ocpp201-build/deps`. Root runtime dependencies stay unchanged.
Node is used for build generation; the resulting validator runs under Perry.
Reusing an installed context without that flag assumes its files are trusted.
Central qualification uses a clean install and freezes the resulting inputs.

All original copies, generated code, compiled pin constants and manifests stay
under `.local/ocpp201-runtime/`. None may be copied to public website, docs,
packages or exports. Public evidence contains original metadata and results.
The dedicated native binary never replaces the API, CLI or reference binaries.

The runtime verifies compile-time expected authority and file hashes before
schema use. It assumes a trusted native binary and owned local filesystem.
Concurrent filesystem replacement races are not qualified. A running instance
uses its pinned AOT implementation; current-source rechecks and instance lifetime
are explicit service-integration concerns, rather than live file watching.

Schema-valid payloads can overlap protocol versions. Dispatch must still match
explicit protocol, baseline and approved action context. The five-action registry
does not execute those actions. Positive/rejected/timeout/reconnect/interrupted
transaction behavior, transport integration and complete OCPP support require
their own separate qualification.

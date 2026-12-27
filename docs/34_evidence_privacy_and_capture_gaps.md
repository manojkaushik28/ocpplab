# Evidence privacy, original verdicts and capture gaps

**Description:** DEV-012 separates the original protocol observation from its safe stored display. Native validation uses the original volatile wire data, while durable evidence contains bounded redacted copies and explicit metadata for any missing capture.

Status: **DEV-012 Done for its bounded local technical scope. All 157 engineering tests passed**, including nine native privacy/upgrade cases. The separate transport regression passed 35 client cases, eleven server checks and the original WebSocket smoke fixture. [Qualification evidence](planning/evidence/dev012-evidence-redaction.json) records exact source/build hashes; [transport evidence](planning/evidence/dev012-transport-regression.json) records that matrix. Whole-release acceptance stays separate.

## Stored evidence contract

`local-redaction@2` learns private identifiers and credentials within one run and replaces them with stable run-scoped aliases. Nested private fields, repeated values, known credential text, URL passwords, email addresses and private material headers are handled before persistence. The original object and transmitted frame remain unchanged. Message IDs receive the same scoped treatment, preserving request/response joins without publishing their original values.

The policy preserves schema-owned status containers such as `idTagInfo.status`; a private child such as `parentIdTag` is redacted individually. It validates the original payload first and stores that original verdict. A redacted alias may exceed the original field length, so consumers must not revalidate display JSON and call that the original wire verdict. Frames expose both storage/display revisions and `schemaVerdictSource: original-wire`.

Invalid payload bodies and arbitrary CALLERROR descriptions/details are omitted. Unsupported actions use safe metadata. Control validation errors expose only schema-owned field paths, never attacker-supplied private property names. Read-side masking adds a defense for retained records, without pretending to recover a past alias dictionary.

This is a bounded operating-evidence policy, not universal semantic discovery of unknown private free text. Canonical identity and protected configuration have separate authorization and storage rules. No alias dictionary or cleartext copy is persisted alongside new captures.

## Failure and completeness

Normal redaction allows 240 aliases and 48 KiB of learned values; narrowly bounded cleanup can use the reserved capacity up to 256 aliases and 64 KiB. These internal safety bounds do not change the approved workload or protocol limits. Failure stores no payload and records a metadata-only diagnostic, including the original Valid/Invalid verdict when it was available.

Malformed JSON, rejected binary traffic, receive failures and redaction failures create blocking capture gaps. Duplicate or late replies create informational diagnostics. Diagnostics contain fixed codes, counts, connection epoch and timestamps, with `payloadStored: false`; they never retain rejected bytes. Blocking gaps prevent a complete evidence gate even when the remaining observed request/response pair is complete. The run result, cleanup and evidence gate stay separate.

Frame/check/gap events and audit metadata commit under the existing exact run fence. Missing replies and failed captures are never reconstructed. Outgoing capture still records intent rather than proof of transmission or acceptance.

## Existing data and rollback

Migration 026 scrubs legacy frames atomically and labels their storage policy `legacy-scrub@2`. It preserves original verdicts and capture times, omits opaque error/invalid bodies and records an informational legacy-policy diagnostic. Information discarded by earlier policies cannot be recovered.

Before changing an application database containing frames, local migration creates an owned mode-0600 custom-format dump inside a mode-0700 rollback directory. The dump deliberately contains pre-migration data and must remain private; it is never served through a platform route or packaged as a public asset. DEV-013 owns its retention and recovery policy. An owned fixture actually restores this dump and verifies the old schema/data, rather than merely checking that a file exists.

## Verification

Run `python3 scripts/qualify_evidence.py` for native builds, nine wire/privacy/upgrade cases and the affected recovery, capacity, identity, API, client, assistant and documentation regressions. `--no-build` verifies existing native build manifests. Run `python3 scripts/qualify_transport.py` for the complete 35-case native client matrix, eleven server checks and original WebSocket smoke fixture.

Privacy fixtures use owned disposable clusters and loopback peers. They search persisted operating evidence, events, audit, logs, trace/API responses, JSON/JUnit and native CLI exports for sentinels. The fixture run is sealed as an infrastructure test with a blocked business gate; a valid observed boot check does not impersonate a passed charging suite. The assistant regression checks sanitized persisted questions and the actual native broker's model input using an owned provider fixture. Owner model configuration stays disabled and unchanged.

Whole-release SCN/AC/DX acceptance and unrelated interactive UI checks remain separate. No external target, physical charger, hosted deployment or new model egress is enabled by this work.

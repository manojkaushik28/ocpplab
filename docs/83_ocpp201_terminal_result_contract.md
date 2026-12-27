# OCPP 2.0.1 terminal results and retained proof

**Description:** A separate pure result gate for the selected local 2.0.1 profile. It preserves original recorded outcomes while independently checking retained evidence, exact planned membership, delivery and cleanup.

**Status: Partial. The pure gate and isolated native PostgreSQL/socket terminal seal writer and historical retained-proof reader are qualified in the [42-method terminal-results checkpoint](planning/evidence/dev045-terminal-results.json). Shared worker finalization, current real-account HTTP/report/export authority, API/client/UI activation and full release qualification remain Not run by this checkpoint.** Existing 1.6 views and result contracts retain their meaning.

The input/exported types are in `apps/api/ocpp201_result_gate.ts`. A trusted current reader must authorize the exact read/report/export operation, establish one consistent scoped database observation, compute the original admitted snapshot fingerprint and check expiry before loading private payloads. It supplies closed record projections, not a claim that a controller completed. The pure gate imports no database, transport or private generated validator. Its result never grants execution authority.

## Original facts and current proof

The run's recorded state, gate and cleanup are immutable facts. A separately sealed terminal record binds those facts to the admitted source fingerprint, exact normalized suite plan, final checkpoint and the complete expected typed source inventory. Source kinds are Frame, EventCore, EventAttempt, Checkpoint, Check and Diagnostic. Each expected member carries its original identifier and retained-record fingerprint. This is not a raw-wire-byte hash. Counts and expected membership survive private payload retention; missing rows cannot reduce the denominator.

Current integrity uses the immutable admitted definitions and retained original evidence. It does not require today's station assignment, private seed or currently installed validator build to equal an older run's execution context. Replay eligibility is separate. Expired, missing, corrupt, mixed-policy or unrecognized evidence blocks current qualification while preserving recorded metadata. An originally Blocked or Pending gate is never promoted to Passed by a later read.

## Exact membership and comparisons

Every authored step must have exactly one checkpoint at its zero-based index with the exact step ID and receipt fingerprint. Checkpoint memberships are cumulative prefixes of the final whole-run inventory. The final checkpoint must cover every actual retained frame/core/attempt; no unaccounted trailing source is permitted. Every authored assertion is recorded once with its exact ID, step, subject, expected value, required flag, title and description. Extra, duplicate or missing comparisons block.

Each retained comparison's payload fingerprint, metadata, source count and complete typed references must match. Re-evaluation uses exactly its own checkpoint's cumulative source subset. Failed comparisons can be completely recorded; they still block a passing gate. Missing or inconsistent proof is Inconclusive, never a fabricated zero or rewritten recorded verdict. All checkpoints, including steps with no authored assertion, require independent evidence validation.

## Capture, delivery and terminal policy

Capture inventory completeness is independent of successful delivery. A normal correlated reply is paired with its exact epoch/action/request alias and original validation reference. An unmatched TransactionEvent request can be classified as a recovered timeout only with its exact Written attempt, a recorded TimedOut outcome and a later correlated acknowledgment of the same immutable logical core using a fresh request alias. It remains a distinct attempt, not a second event. Unclassified unmatched requests, orphan/ambiguous replies, invalid original references and blocking diagnostics block qualification. RPC rejection is not acknowledgment.

Every actual logical core must be accounted for, including cores after the latest authored comparison. A passing terminal result requires all cores acknowledged, no disposed/unresolved core, no unended transaction and no semantic/source blocker. Initial policy also blocks any Unconfirmed attempt: absent Written metadata alone does not prove a harmless prewrite failure. It does not infer an Ended event from socket disposal.

Zero-core negative Boot or Authorize workflows may pass when actual normal replies prove their expected result, the complete checkpoint inventory proves zero events, all required comparisons pass and cleanup completes. `controller.complete` is not a universal condition. Queue zero alone is also insufficient. Active-transaction assertions may pass at intermediate steps, but an unended transaction still blocks the terminal gate.

## Bounds and safe output

Input is bounded to 16 MiB, 4,096 frames, 256 cores, 2,304 attempt records, 32 checkpoints, 32 comparisons, 256 diagnostic records and 8,192 expected inventory references. The gate returns a version-specific safe DTO with recorded facts, current gate/reasons, retained-source state, independent capture/delivery/coverage summaries, and recorded/current comparison status. It never returns raw wire identifiers, private reconstruction material, internal authority strings or arbitrary invalid source payloads. Only known logical aliases and scoped typed reference metadata may appear in qualified projections.

The delivery `unconfirmed` count identifies cores with any Unconfirmed attempt, including a core acknowledged on a later attempt; it can overlap `acknowledged`. Initial policy deliberately blocks this case. Other delivery counts derive from the final retained journal, not a sum of attempt rows. A seal may truthfully have null last-checkpoint fields after failure before the first checkpoint. A passing gate requires an actual complete final checkpoint; no placeholder checkpoint is manufactured.

Pure Node/esbuild tests qualify only this deterministic function and its original fixtures. They do not establish PostgreSQL source binding, terminal seal atomicity, current authorization, native worker behavior or product availability.

**Pure checkpoint: 21 Node/esbuild test methods passed.** They cover zero-event rejected/pending boot and denied authorization, normal completed delivery, recovered timeout, active/disposed/unconfirmed delivery, original Blocked preservation, mismatched and missing checks, changed/extra/deleted sources, expired payload absence with recorded metadata retained, diagnostic membership/severity, sources after the last authored assertion, scoped provenance and limits. Temporary bundles are removed. Those pure methods alone establish no native/PostgreSQL/worker/retention/API qualification. The separate native checkpoint below covers only its recorded components.

## Observed isolated native terminal-results checkpoint

The [DEV-045 terminal-results report](planning/evidence/dev045-terminal-results.json), recorded on 26 December 2026, reports **42/42 methods passed in 50.787 seconds**. It pins the dedicated native binary, scoped source hashes, migrations 045–049 and the private `checkpoint42` build/test/database receipts. This batch is separate from the 21 pure gate methods and the earlier 30-method storage checkpoint; the counts are not cumulative.

Observed native/PostgreSQL/socket behavior includes atomic terminal inventory seal, outcome and audit commit under the owned cleanup fence; independent verification of the whole typed retained inventory; and comparison re-evaluation at each original checkpoint. Negative Boot with zero cores passed when proven. An unended transaction or missing required comparison blocked a requested passing outcome. Recorded blocked status never upgraded. A later disagreement in the mutable run row preserved the immutable original recorded facts and blocked current proof.

Later station reconfiguration and removal of reconstruction seed material did not rewrite historical proof. Deleted frame/comparison payload and expiry blocked current proof while retaining the original recorded pass. The actual retention sweep purged private terminal seal payloads along with the other five private stores, while preserving terminal metadata and its expected typed source inventory. No missing seal, frame or comparison payload was regenerated.

The disposable database applied migrations 001–049; its receipt excludes the normal port and records a verified stop followed by owned data removal. The normal application remained DEV-053/local-v1.26 at migration 044, with OCPP 2.0.1 capability disabled. This component checkpoint does not establish shared queue/worker execution or finalization, current real-account HTTP/read/report/export authority, advertised catalog/generated SDK/CLI/read-only MCP behavior, rendered console/browser UX, automatic retention scheduling, physical/external/hosted execution or complete release acceptance.

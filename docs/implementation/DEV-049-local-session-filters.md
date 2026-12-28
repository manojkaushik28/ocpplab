# DEV-049 retained session run-state filtering

This additive slice filters original retained internal virtual-session attempts by their **owning run state**. It does not infer transaction acknowledgment, active charging, physical/proxy observations, measured power, pricing or successful cleanup from that state. For example, a Passed run can still have no retained stop acknowledgment; the existing evidence projection remains authoritative for those separate facts.

## API and compatibility

`sessionhistory.list` accepts optional `runState` with exactly the eight values in `apps/api/migrations/003_runs.sql`: `Queued`, `Running`, `Passed`, `Failed`, `TimedOut`, `Cancelled`, `InfrastructureError`, `Skipped`. Case variants, whitespace/control characters, empty values, duplicate fields, acknowledgment labels and invented Active/Completed groups are rejected. The existing station/run/time/limit/cursor fields are unchanged. No source selector is added: the actual supported source remains Simulated, with `physicalSessions: false`.

The bound SQL predicate applies inside `attempts`, before its count, keyset selection or page limit. The count therefore covers all matching retained original attempts, not a filtered subset of an already loaded page. The existing scope/protocol/retention predicates, original-frame projection bounds, parent locks and both current-operation checks remain intact. Existing SQL parameter positions 1–11 stay unchanged; the optional state is parameter 12, never interpolated SQL.

Absent `runState` preserves the exact legacy query echo. A supplied valid state is echoed in `query.runState` and becomes part of the existing opaque cursor query binding. Changing or dropping it, changing page size or changing principal/workspace/environment/authority cannot adopt the cursor. Each page remains a fresh observation, not a stable historical snapshot. Owning run state can change between requests; no new state cache or cursor authority is introduced.

Detail/export continue to accept only measurement `from`/`to`. Their complete-attempt summary and range/gap/unknown energy/power/cost semantics are unchanged. No migration, write action, operation grant, source adapter or run dispatch is added.

## Console navigation

The existing session query adds a labelled **Owning run state** selector and an explicit acknowledgment distinction. All-states queries omit the optional parameter. Editing it disables paging until applied. Apply/reset, next/previous, explicit retry and saved URLs use the same query state. Detail links encode the exact list query in the existing scoped `sessionReturn`; the detail request itself still contains only a measurement range. A failed page leaves its denominator and rows marked stale and retries the same filter/cursor. No unknown measurement becomes zero.

The existing `sessionHistoryScreen`, `bindSessionHistory`, detail and export mount interfaces are unchanged. These console assets are already published. Central integration owns catalog local-v1.33, adding optional exact-enum `runState` to the list query and optional response `query.runState`, then regenerating discovery/SDK schemas. No new operation or permission is required; older no-filter callers retain their response shape.

## Focused verification

```sh
python3 -I -B tests/session_filters_test.py
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc -p tests/fixtures/session_filters/tsconfig.json
```

Twenty controlled cases exercise the actual parser, history handler, cursor map, retained-frame projection and console navigation. They check all SQL states, strict refusals, legacy query shape, the exact bound predicate placement, filtered counts/pages, context-bound cursor denial, both current-authority tails, null energy/incomplete capture despite Passed run state, dirty paging, previous/next/retry/reset and list→detail→return query preservation. The database result/authority/HTTP/DOM are explicitly controlled ports; **these cases do not execute PostgreSQL or prove real current IAM**. The closed bundle retains the actual session evidence/measurement, energy, form-submission and chart modules. No native/backend source substitute is used.

The existing bounded child helper enforces 15 seconds per build/body stage, a sustained 1 GiB floor and owned-group cleanup. Fresh `.local/qualification/dev049-filters-*/report.json` receipts retain source hashes and logs. The first fixture attempt failed four UI cases because its controlled selector matcher omitted unquoted attribute selectors (`button[type=submit]`); the original failed artifacts remain retained. Correcting that fixture boundary, without changing product semantics or acceptance, yielded all twenty passes. Global and fixture strict TypeScript checks also passed.

Actual PostgreSQL predicate execution, real retained charging-session fixtures, current-IAM and browser navigation/assistive/zoom checks are integration followups owned centrally. This delivery does not close all DEV-049/SCN-27/AC-27 release acceptance or qualify physical/proxy adapters.

## Actual local verification

The [combined local check](../planning/evidence/dev049-session-run-filter.json) used a real virtual charging run with a 1,000 Wh start register and a 1,010 Wh acknowledged reading. Passed returned one attempt with 10 Wh. Failed returned zero. Chrome opened the retained detail with Enter and restored the filter on return. PostgreSQL and HTTP confirmed invalid list and detail inputs were refused. The first pointer attempt did not establish navigation.

The generated Python, TypeScript, OpenAPI, operation and parity files reflect local-v1.33. The compiled native CLI schema exposed the filter. This check used a development account and Node API tooling. Native API execution of the new filter and broader release acceptance remain open.

# Retained session history and measurement investigation

**Description:** DEV-049 adds scoped session-attempt paging, individual evidence views and a shared chart/table/JSON measurement projection. Each value must come from an original, uniquely correlated normal acknowledgment. A retained simulated transaction is not a physical charging observation or a billing record.

Status: Local checkpoint qualified by [238 affected tests](planning/evidence/dev049-session-history.json), [focused actual browser review](planning/evidence/dev049-sessions-browser.json) and a [guarded normal-app refresh](planning/evidence/dev049-local-refresh.json). Catalog local-v1.22 exposes 46 operations; migration 041 remains unchanged. Full task/release acceptance remains open.

## Scope and stable identity

Keep the existing session summary fields and their original start/meter/stop correlation rules. Give each attempt a stable control identity derived from its run ID and original start-request sequence; this identity must not depend on a transaction ID that may be absent, rejected or reused elsewhere. Details belong to an exact workspace/environment and retained run. Preserve station, run, connection epoch and original request/response frame links.

List pages cover actual retained internal attempts with explicit time bounds, station/run filters and stable keysets. State whether a total describes all matching original attempts or only loaded observations. Do not silently truncate runs with multiple attempts. Counts and pages should use one database observation; later pages are fresh observations rather than a historical snapshot. Reject foreign, changed-context, expired and malformed cursors. A rejected or unconfirmed start remains inspectable and cannot be described as an active accepted transaction.

## Measurement provenance and missing values

Reuse the reviewed aggregate-energy decimal normalization. The starting register is available only after an accepted start; acknowledged nondecreasing registers may produce delivered energy relative to that accepted base. A CALLERROR, missing/ambiguous reply, wrong epoch/transaction, unsupported signed/phase-specific format or decreasing/unsafe register cannot become an acknowledged energy observation.

Retain ordered original sample events, their source units, normalized units, actual capture timestamps and frame sequences. Distinguish the payload sample timestamp from the capture/acknowledgment timestamp; malformed or missing times remain explicit. Never invent timestamps, interpolate through an uncertainty gap or turn a missing value into zero. A known zero is allowed only when supported by its original measurement semantics.

Expose power only when an actual supported acknowledged aggregate power sample exists. Use W as the normalized display unit and preserve the original unit. Do not infer instantaneous power from an energy register or the configured model maximum. If an interval average is added later, it needs an explicitly separate calculation revision, timestamps and gap policy. Current authored local energy-only suites may truthfully have no power samples.

Keep pricing/currency/cost unavailable when no reviewed tariff/calculation is attached. Missing price is not free charging. Charts, accessible tables and downloaded JSON use the same authorized projection and selected range, with explicit source, gaps, unit and denominator metadata. Exports contain original product DTOs, not raw token identifiers or private normative files.

## Authority, retention and recovery

Recheck current workspace/environment membership and exact operation authority after database waits before returning session evidence. Human and service access follow existing read/export capabilities. A foreign or expired detail cannot reveal records; evidence expiration is distinct from an empty range. No run, station assignment or protocol target is changed by read/export work.

Use the shared neutral components, labelled filters, named keyboard-scrollable tables, explicit loading/empty/unavailable/denied/expired states and visible focus. Preserve the exact current query on detail return and distinguish stale retained rows from fresh observations after a failed refresh. A chart rendering failure must preserve the table and authorized JSON navigation.

## Acceptance and implementation order

1. Define original versioned list/detail/measurement DTOs and stable attempt identity before changing handlers.
2. Add scoped retained-attempt paging and current-authority/retention boundaries, preserving legacy summary calls.
3. Add one provenance-aware measurement projection shared by detail, chart/table and JSON; unknown power/cost remain unknown.
4. Connect console list/detail/range/export and station/run/frame navigation to actual records.
5. Exercise multiple attempts, rejected/active/completed/uncertain starts, nonzero and fractional energy, missing/duplicate/error replies, gaps, wrong transaction/epoch, retention, authority lost during waits, page ties and chart/table/JSON agreement.

Preparing this contract does not close SCN-27/AC-27, physical-source integration, tariff calculation, every-client/role/state, full assistive technology/contrast/zoom/motion or final release/performance acceptance.

## Qualified local boundary

The new `sessionhistory.list`, `sessionhistory.get` and entitled `sessionhistory.export` preserve the older `sessions.list` response. Stable identities use `runId.startSequence`. List filters apply to original start capture time; detail ranges apply to point request capture time. UTC capture timestamps are normalized separately from supplied protocol timestamps. Two actual native transactions in one owned capture drill were observed individually, including fractional kWh, 3.7 kW and known zero W; the drill correctly retains an InfrastructureError/Blocked run gate.

The original scatter chart never connects or interpolates points. Chart/table/JSON use the same projection; an entitled download refreshes that exact displayed observation. Viewer can read but has no default export entitlement. The final UI preserves metric selection through refresh/download and selects Sessions in the mobile section navigator. Original frame navigation opens/focuses the inline capture.

Current bounds are 4096 retained relevant frames and 2048 measurement points per detail. The finite projection reports truncation and incomplete capture. Native checks cover page ties, multiple attempts, current authority lost during source waits, retention, range/export equality and actual missing stop capture. Broader operational-state/source filtering, physical/proxy adapters, production power authoring beyond the current energy-only suite editor, actual cursor aging/capacity pressure and complete SCN-27/AC-27/client/AT/contrast/zoom/motion/role/state/release/performance acceptance remain unfinished.

## Filter by the owning run

In **Session history** at `/w/{workspaceId}/e/{environmentId}/sessions`, select **Owning run state** and apply the query. The filter is combined with station ID, run ID and the original start-capture interval. For example, `GET /v1/workspaces/{workspaceId}/environments/{environmentId}/session-history?runState=Passed&limit=25` requests attempts whose owning run is currently recorded as Passed.

The eight permitted values are Queued, Running, Passed, Failed, TimedOut, Cancelled, InfrastructureError and Skipped. Omit the field to show every owning run state. An empty, repeated or unknown value returns HTTP 400. The detail and export routes keep their original time-range parameters.

The server applies the state to retained attempts before counting and paging. A changed filter requires a new first page. A cursor cannot authorize another person, scope or filter. The response echoes `query.runState` only when the field was supplied. The **Inspect session** link keeps the list query for navigation back. Start and stop acknowledgments and missing measurements retain their original evidence rules.

Catalog `local-v1.33` adds this optional list parameter to the existing operation. Earlier client revisions remain supported. The normal installation retains its separately qualified catalog. Check `GET /v1/catalog` before requesting the new parameter.

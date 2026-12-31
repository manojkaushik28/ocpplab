# Follow a retained charging attempt to its run report

Open `/docs/session-history` from **Docs**, **Developers**, **Local SDKs**
or **Fleet tools**. The customer guide is also searchable from `/docs`.
Its filters use the local-v1.34 contract for retained internal OCPP 1.6J
virtual sessions. Check the active server catalog before using the examples.

In **Sessions**, combine an exact run ID with **Passed** and **Stop acknowledged**.
Inspect the original attempt, verify the retained start and stop exchanges and
review the measurement range. The guide explains how to return to the same
filters and what to try when the query has no matches.

The console measurement download requires current export entitlement. The
SDK examples use `sessionhistory.list` and `runs.report` with an explicit run ID
and the respective read and export grants. A matching attempt returns an
in-memory run report. An empty result skips the export. The application
chooses whether to save the bytes.

## Verification

Run `python3 -I -B tests/session_history_guide_test.py` with the project
dependencies installed. The four checks inspect generated public links, API
reference anchors, actual console labels and operation grants. They run the
copyable Python and TypeScript examples with controlled client calls for
matching and empty pages. TypeScript also checks the example against the
local client source under strict settings. Checks are static or controlled.
Browser navigation and customer release acceptance remain open.

Chrome opened the published guide from **Search public guides** at 100%
and 200% zoom. The two code examples remained keyboard-focusable at both
widths. The [browser evidence](../planning/evidence/dev091-dev106-fleet-guides.json)
records the isolated site and the 21 guide entries.

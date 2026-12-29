"""Read retained sanitized envelopes only; no import, review, delete or dispatch."""
from evcharginglab import Client, TraceImportList, TraceImportDetail, TraceImportRecord, TraceEnvelopeDownload


def inspect_trace_window(lab: Client) -> TraceImportList:
    # This is one current 200-record window, not cursor pagination.
    # If truncated is true, do not claim a complete inventory or invent a cursor.
    return lab.trace_imports.list()


def inspect_trace(lab: Client, original_id: str) -> TraceImportDetail:
    # Current traceImports.get read; payload bodies are omitted, not validated.
    return lab.trace_imports.get(original_id)


def export_selected_trace(lab: Client, selected: TraceImportRecord) -> TraceEnvelopeDownload:
    # Separate traceImports.export grant + current entitlement are required.
    # Metadata is not permission. A stale/expired/revoked request must stop.
    # selected_revision describes the selection, not a current revision receipt.
    return lab.trace_imports.download(selected)

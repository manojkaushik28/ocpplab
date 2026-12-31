"""Retained OCPP 1.6 sessions; explicit caller-configured scoped client only."""
from typing import Iterator
from evcharginglab import Client, SessionHistoryDetail, RunReportDownload, SessionMeasurementDownload


def inspect_sessions(lab: Client, run_id: str, *, from_capture: str | None = None,
                     to_capture: str | None = None) -> Iterator[SessionHistoryDetail]:
    selected_range = {}
    if from_capture is not None:
        selected_range['from'] = from_capture
    if to_capture is not None:
        selected_range['to'] = to_capture
    for page in lab.session_history.pages({
        'runId': run_id, 'runState': 'Passed',
        'transactionState': 'Stop acknowledged', 'limit': 25,
    }):
        for attempt in page['items']:
            # A null point value is unknown, not zero. Do not rewrite the DTO.
            yield lab.session_history.get(attempt['id'], selected_range)


def inspect_run(lab: Client, run_id: str) -> RunReportDownload | None:
    # Optional separate export: requires runs.report, not just session reads.
    for page in lab.session_history.pages({
        'runId': run_id, 'runState': 'Passed',
        'transactionState': 'Stop acknowledged', 'limit': 25,
    }):
        if page['items']:
            return lab.runs.download_report(run_id)
    return None


def export_measurements(lab: Client, attempt_id: str, *, from_capture: str,
                        to_capture: str) -> SessionMeasurementDownload:
    # Independent export: exact sessionhistory.export plus current entitlement.
    # Use the original attempt ID and explicitly selected capture range.
    # Nulls remain unknown; truncated=True is partial, never a complete run gate.
    # Return original bytes in memory. Your application chooses whether to save.
    return lab.session_history.download_measurements(
        attempt_id, {'from': from_capture, 'to': to_capture},
    )

"""Two-phase local CI with explicit caller labels; no hosted code-host verification."""
from dataclasses import dataclass
from typing import Any
from evcharginglab import Client, LabError, require_complete_pass


@dataclass(frozen=True)
class CiSubmission:
    station_id: str
    suite_revision_id: str
    seed: int
    provider: str
    pipeline_id: str
    execution_id: str
    commit_sha: str
    request_key: str


def submit_ci(lab: Client, request: CiSubmission) -> dict[str, Any]:
    # Submit once. If acknowledgment is lost, keep this exact request and key.
    # Restore legitimate access and inspect the original execution before any
    # explicit replay; never generate a replacement execution ID automatically.
    run = lab.runs.create({
        'stationId': request.station_id,
        'suiteRevisionId': request.suite_revision_id,
        'seed': request.seed,
        'trigger': {
            'kind': 'ci', 'provider': request.provider,
            'pipelineId': request.pipeline_id, 'executionId': request.execution_id,
            'commitSha': request.commit_sha,
        },
    }, idempotency_key=request.request_key)
    if not isinstance(run, dict) or not isinstance(run.get('id'), str) or not run['id']:
        raise LabError('INVALID_RESPONSE', 'CI admission returned no original run ID. Inspect the original execution before replaying.')
    return run


def observe_ci(lab: Client, original_run_id: str, *, timeout_seconds: float = 120,
               cancel_event=None) -> dict[str, Any]:
    # Call only after retaining the admission receipt. This phase never submits.
    run = lab.runs.wait(original_run_id, timeout_seconds=timeout_seconds,
                        cancel_event=cancel_event)
    if run.get('id') != original_run_id:
        raise LabError('INVALID_RESPONSE', 'The observed run did not match the original CI receipt.')
    # Incomplete evidence, failed cleanup or failed execution is not a CI pass.
    require_complete_pass(run)
    return run

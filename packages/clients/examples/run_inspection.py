"""One private coherent run inspection; never a report download or export grant."""
from datetime import datetime
import re
from urllib.parse import quote
from evcharginglab import Client, LabError

_STATES = ('Queued', 'Running', 'Passed', 'Failed', 'TimedOut', 'Cancelled', 'InfrastructureError', 'Skipped')


def _require(condition, code='INVALID_RESPONSE'):
    if not condition: raise LabError(code, 'Use the exact original run, scoped Inspection manifest and retained inventory.')


def _id(v): return isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}', v) is not None

def _count(v): return type(v) is int and 0 <= v <= 2147483647

def _text(v): return isinstance(v, str) and 0 < len(v) <= 4000

def _sequence(v): return isinstance(v, str) and re.fullmatch(r'[1-9][0-9]{0,18}', v) is not None and int(v) <= 9223372036854775807


def _time(v):
    if not isinstance(v, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])', v): return False
    try: datetime.fromisoformat(v.replace('Z', '+00:00')); return True
    except ValueError: return False


def _known(v): return v if isinstance(v, str) and v else None


def _field(value, key): return value.get(key) if isinstance(value, dict) else None


def _verification(v, terminal):
    _require(isinstance(v, dict) and set(v) == {'policyRevision', 'terminal', 'gate', 'blockers'}
             and v['policyRevision'] == 'local-result-verification@1' and type(v['terminal']) is bool and v['terminal'] == terminal
             and v['gate'] in ('Passed', 'Blocked') and isinstance(v['blockers'], list) and len(v['blockers']) <= 12
             and all(isinstance(code, str) and re.fullmatch(r'[A-Z][A-Z0-9_]{0,127}', code) for code in v['blockers'])
             and len(set(v['blockers'])) == len(v['blockers']) and (v['gate'] != 'Passed' or not v['blockers']))


def _inspection(run, scope, original_id):
    _require(isinstance(run, dict) and run.get('id') == original_id and run.get('state') in _STATES
             and run.get('cleanup') in ('Pending', 'Complete', 'Uncertain') and run.get('recordedGate') in ('Pending', 'Passed', 'Blocked')
             and run.get('gate') in ('Pending', 'Passed', 'Blocked') and run.get('evidenceState') in ('Available', 'Pending')
             and _text(run.get('captureIntegrity')) and _time(run.get('evaluatedAt')) and isinstance(run.get('snapshot'), dict) and 'authority' not in run['snapshot']
             and isinstance(run.get('checks'), list) and len(run['checks']) <= 32 and isinstance(run.get('unrecordedChecks'), list))
    manifest, frames = run.get('evidenceManifest'), run.get('evidenceFrames')
    _require(isinstance(manifest, dict) and manifest.get('revision') == 'local-evidence-manifest@1'
             and manifest.get('kind') == 'Inspection' and 'preparationId' in manifest and manifest['preparationId'] is None
             and manifest.get('scope') == scope and manifest.get('runId') == original_id and manifest.get('evaluatedAt') == run['evaluatedAt']
             and isinstance(frames, list) and len(frames) <= 4096 and type(manifest.get('evidenceComplete')) is bool)
    terminal = run['state'] not in ('Queued', 'Running')
    _verification(manifest.get('verification'), terminal)
    _verification(run.get('verification'), terminal)
    _require(manifest.get('gate') == manifest['verification']['gate'] and run.get('verification') == manifest['verification']
             and (run['gate'] == 'Passed' if manifest['gate'] == 'Passed' else run['gate'] in ('Pending', 'Blocked')))
    execution = manifest.get('execution')
    _require(isinstance(execution, dict) and execution.get('state') == run['state'] and execution.get('recordedGate') == run['recordedGate']
             and execution.get('cleanup') == run['cleanup'] and type(execution.get('terminal')) is bool and execution['terminal'] == terminal
             and execution.get('terminationReason') == (run.get('terminationReason') or run.get('reason') or None)
             and execution.get('cleanupReason') == (run.get('cleanupReason') or None) and execution.get('recoveryReason') == (run.get('recoveryReason') or None))
    inventory, wire, comparison = manifest.get('inventory'), run.get('wireEvidence'), run.get('assertionEvidence')
    _require(isinstance(inventory, dict) and all(_count(inventory.get(k)) for k in ('retainedFrames', 'returnedFrames', 'recordedChecks', 'unrecordedChecks'))
             and inventory['returnedFrames'] == len(frames) == min(4096, inventory['retainedFrames'])
             and type(inventory.get('truncated')) is bool and inventory['truncated'] == (inventory['retainedFrames'] > 4096)
             and inventory['recordedChecks'] == len(run['checks']) and inventory['unrecordedChecks'] == len(run['unrecordedChecks'])
             and inventory.get('qualificationIntegrity') == run.get('captureIntegrity')
             and inventory.get('wireIntegrity') == (wire.get('status') if isinstance(wire, dict) else 'Unavailable')
             and inventory.get('comparisonEvidence') == (comparison.get('status') if isinstance(comparison, dict) else 'Unavailable')
             and inventory.get('assertionCoverage') == (_field(run.get('assertionCoverage'), 'status') or 'Unavailable')
             and inventory.get('evidenceState') == run['evidenceState'])
    for key, field in [('expectedFrames', 'expectedFrameCount'), ('expectedChecks', 'expectedCheckCount')]:
        _require(field in run and (run[field] is None or _count(run[field])) and key in inventory
                 and (inventory[key] is None or _count(inventory[key])) and inventory[key] == run[field])
    source = manifest.get('source')
    qualified = isinstance(wire, dict) and wire.get('status') == 'Complete' and wire.get('originalProvenance') is True
    _require(source == {'station': 'Virtual', 'target': 'InternalReference', 'transport': 'OwnedLoopback', 'capture': 'QualifiedOriginalInventory' if qualified else 'UnavailableOrIncomplete'})
    redaction = manifest.get('redaction')
    _require(isinstance(redaction, dict) and _text(redaction.get('revision')) and redaction.get('aliasScope') == 'run'
             and redaction.get('schemaVerdictSource') == 'original-wire' and redaction.get('opaqueErrorsOmitted') is True)
    snapshot = run['snapshot']
    expected_versions = {'baseline': _known(snapshot.get('baseline')), 'engine': _known(snapshot.get('engineRevision')), 'policy': _known(snapshot.get('policyRevision')),
        'model': _known(_field(snapshot.get('model'), 'revisionId') or _field(snapshot.get('station'), 'model_revision_id')),
        'target': _known(_field(snapshot.get('target'), 'revisionId') or _field(snapshot.get('station'), 'target_revision_id')),
        'suite': _known(_field(snapshot.get('suite'), 'revision_id') or run.get('suiteRevisionId')), 'transport': _known(snapshot.get('transportRevision'))}
    _require(manifest.get('versions') == expected_versions)
    seen, prior = set(), None
    for frame in frames:
        _require(isinstance(frame, dict) and _sequence(frame.get('sequence')) and (prior is None or int(frame['sequence']) > prior)
                 and _text(frame.get('epoch')) and frame.get('direction') in ('in', 'out') and _text(frame.get('action'))
                 and isinstance(frame.get('wire'), list) and type(frame.get('schemaValid')) is bool and _time(frame.get('capturedAt'))
                 and frame.get('schemaVerdictSource') == 'original-wire' and frame.get('displayRedactionRevision') == redaction['revision']
                 and _text(frame.get('redactionRevision')) and frame.get('provenanceState') in ('Observed', 'LegacyUnavailable'))
        if frame['provenanceState'] == 'Observed': _require(_sequence(frame.get('captureOrdinal')) and isinstance(frame.get('validationReference'), dict))
        else: _require(frame.get('captureOrdinal') is None or frame.get('validationReference') is None)
        _require(not qualified or frame['provenanceState'] == 'Observed')
        seen.add(frame['sequence']); prior = int(frame['sequence'])
    for check in run['checks']:
        _require(isinstance(check, dict) and type(check.get('passed')) is bool and 'frameSequence' in check
                 and (check['frameSequence'] is None or _sequence(check['frameSequence'])))
    if manifest['evidenceComplete']:
        _require(terminal and run['cleanup'] == 'Complete' and qualified and not inventory['truncated'] and len(frames) > 0 and len(run['checks']) > 0
                 and inventory['retainedFrames'] == len(frames) and isinstance(comparison, dict)
                 and (comparison.get('status') == 'Legacy' or comparison.get('complete') is True)
                 and all(check['frameSequence'] in seen for check in run['checks']))
    else:
        _require(manifest['gate'] == 'Blocked' and 'REPORT_EVIDENCE_INCOMPLETE' in manifest['verification']['blockers'])
    if manifest['gate'] == 'Passed':
        _require(manifest['evidenceComplete'] and run['state'] == 'Passed' and run['evidenceState'] == 'Available'
                 and run['captureIntegrity'] == 'Complete' and all(c['passed'] for c in run['checks']))
    path = '/w/' + quote(scope['workspaceId'], safe='') + '/e/' + quote(scope['environmentId'], safe='') + '/runs/' + quote(original_id, safe='')
    _require(manifest.get('links') == {'run': path, 'frames': path + '#captured-evidence'})
    return run  # No local promotion from count, provenance or recording completeness.


def inspect_run_evidence(lab: Client, scope: dict, original_run_id: str) -> dict:
    _require(isinstance(scope, dict) and set(scope) == {'workspaceId', 'environmentId'}
             and all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in scope.values()), 'VALIDATION_FAILED')
    selected = dict(scope)
    _require(_id(original_run_id), 'VALIDATION_FAILED')
    return _inspection(lab.call('runs.get', id=original_run_id, query={'includeEvidence': True}), selected, original_run_id)

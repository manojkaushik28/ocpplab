"""Original project catalog/results reads, without review writes or result promotion."""
from copy import deepcopy
from datetime import datetime
import json
from pathlib import Path
import re
from urllib.parse import quote
from evcharginglab import Client, LabError

_ORIGINALS = json.loads(Path(__file__).with_name('case_originals.json').read_text(encoding='utf8'))
_STATES = ('Queued', 'Running', 'Passed', 'Failed', 'TimedOut', 'Cancelled', 'InfrastructureError', 'Skipped')


def _require(value, code='INVALID_RESPONSE'):
    if not value: raise LabError(code, 'Use the exact original project catalog, scoped case and separate latest/history observations.')


def _canonical(value):
    try: return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False)
    except (TypeError, ValueError): _require(False)


def _scope(value):
    _require(isinstance(value, dict) and set(value) == {'workspaceId', 'environmentId'}
             and all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in value.values()), 'VALIDATION_FAILED')
    return dict(value)


def _id(value): return isinstance(value, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}', value) is not None


def _text(value): return isinstance(value, str) and 0 < len(value) <= 2000


def _instant(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])', value): return None
    try: return datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError: return None


def _catalog(value):
    _require(isinstance(value, dict) and set(value) == {'revision', 'source', 'modules', 'items', 'selectionMeaning'}
             and _text(value.get('selectionMeaning'))
             and _canonical({key: value[key] for key in _ORIGINALS['catalog']}) == _canonical(_ORIGINALS['catalog']))
    return value  # Public source consistency, never permission or official certification.


def read_case_catalog(lab: Client, scope: dict) -> dict:
    selected = _scope(scope)
    return {'selectedScope': selected, 'catalog': _catalog(lab.call('cases.list'))}


def _summary(row, case_id, expected, scope):
    _require(isinstance(row, dict) and _id(row.get('id')) and _id(row.get('stationId')) and _id(row.get('suiteRevisionId'))
             and _text(row.get('createdBy')) and row.get('state') in _STATES and row.get('cleanup') in ('Pending', 'Complete', 'Uncertain')
             and row.get('gate') in ('Pending', 'Passed', 'Blocked') and row.get('recordedGate') in ('Pending', 'Passed', 'Blocked')
             and _text(row.get('captureIntegrity')) and row.get('evidenceState') in ('Pending', 'Available', 'Expired')
             and type(row.get('cancelRequested')) is bool and _instant(row.get('createdAt')) is not None)
    for key in ['startedAt', 'finishedAt']:
        _require(key in row and (row[key] is None or _instant(row[key]) is not None))
    _require('reason' in row and (row['reason'] is None or _text(row['reason'])))
    for key in ['expectedFrameCount', 'expectedCheckCount']:
        _require(key in row and (row[key] is None or type(row[key]) is int and 0 <= row[key] <= 2147483647))
    selection = row.get('catalogSelection')
    _require(isinstance(selection, dict) and selection.get('catalogRevision') == _ORIGINALS['catalog']['revision'] and selection.get('caseId') == case_id
             and (row['evidenceState'] != 'Expired' or row['gate'] == 'Blocked'))
    matches = _canonical(selection) == _canonical(expected)
    href = '/w/' + quote(scope['workspaceId'], safe='') + '/e/' + quote(scope['environmentId'], safe='') + '/runs/' + quote(row['id'], safe='')
    return {'runId': row['id'], 'runHref': href, 'selectionConsistency': 'MatchesOriginalSelectionMetadata' if matches else 'UnavailableOrInconsistent'}


def read_case_results(lab: Client, catalog_read: dict, original_case_id: str) -> dict:
    captured = deepcopy(catalog_read)  # No callback can replace the selected original.
    _require(isinstance(captured, dict) and set(captured) == {'selectedScope', 'catalog'}, 'VALIDATION_FAILED')
    selected = _scope(captured['selectedScope']); _catalog(captured['catalog'])
    _require(isinstance(original_case_id, str) and any(item['id'] == original_case_id for item in captured['catalog']['items']), 'VALIDATION_FAILED')
    expected = next(item for item in _ORIGINALS['selections'] if item['caseId'] == original_case_id)
    value = lab.call('cases.results', id=original_case_id)
    _require(isinstance(value, dict) and set(value) == {'catalogRevision', 'caseId', 'latestRun', 'historicalRuns', 'truncated', 'historyLimit', 'meaning'}
             and value['catalogRevision'] == captured['catalog']['revision'] and value['caseId'] == original_case_id
             and isinstance(value['historicalRuns'], list) and len(value['historicalRuns']) <= 19
             and type(value['truncated']) is bool and type(value['historyLimit']) is int and value['historyLimit'] == 20 and _text(value['meaning']))
    latest = value['latestRun']; history = value['historicalRuns']
    _require(latest is not None or not history and not value['truncated'])
    _require(not value['truncated'] or latest is not None and len(history) == 19)
    refs, seen, prior = [], set(), None
    for row in ([] if latest is None else [latest]) + history:
        refs.append(_summary(row, original_case_id, expected, selected))
        _require(row['id'] not in seen and (prior is None or _instant(row['createdAt']) <= prior))
        seen.add(row['id']); prior = _instant(row['createdAt'])
    return {'selectedScope': selected, 'results': value, 'references': {'latest': refs[0] if refs else None, 'history': refs[1:]}}

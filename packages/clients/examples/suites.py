"""Explicit immutable-suite list/detail reads, never authoring or execution."""
from copy import deepcopy
from datetime import datetime
import re
from evcharginglab import Client, LabError

_KINDS = ('connect', 'reconnect', 'plug', 'unplug', 'heartbeat', 'authorize', 'local-start', 'meter', 'local-stop', 'assert-energy', 'wait', 'assert', 'test-cache-reset')


def _require(value, code='INVALID_RESPONSE'):
    if not value: raise LabError(code, 'Use the original scoped suite page and exact immutable revision; explicitly restart after a rejected cursor.')


def _id(value): return isinstance(value, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}', value) is not None


def _cursor(value): return isinstance(value, str) and re.fullmatch(r'[a-f0-9-]{36}', value) is not None


def _scope(value):
    _require(isinstance(value, dict) and set(value) == {'workspaceId', 'environmentId'}
             and all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in value.values()), 'VALIDATION_FAILED')
    return dict(value)


def _instant(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])', value): return None
    try: return datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError: return None


def _suite(value):
    _require(isinstance(value, dict) and _id(value.get('revisionId')) and isinstance(value.get('name'), str)
             and 1 <= len(value['name']) <= 100 and bool(value['name'].strip()) and _instant(value.get('createdAt')) is not None)
    definition = value.get('definition')
    _require(isinstance(definition, dict) and definition.get('name') == value['name'] and isinstance(definition.get('steps'), list)
             and 1 <= len(definition['steps']) <= 32 and all(isinstance(step, dict) and step.get('kind') in _KINDS for step in definition['steps'])
             and ('formatRevision' not in definition or definition['formatRevision'] in ('local-suite@2', 'local-suite@3', 'local-suite@4')))
    # Preserve parameter refs, enumerated cases, typed assertions and workflow graphs.
    # This envelope guard is not a second semantic suite validator or resolver.
    for key, expected_type, maximum in [('parameters', dict, 8), ('cases', list, 16), ('tags', list, 8)]:
        _require(key not in definition or isinstance(definition[key], expected_type) and len(definition[key]) <= maximum)
    return value


def _page(value, selected, limit, requested=None, previous=None):
    _require(isinstance(value, dict) and set(value) == {'items', 'nextCursor'} and isinstance(value['items'], list)
             and len(value['items']) <= limit and (value['nextCursor'] is None or _cursor(value['nextCursor'])
             and len(value['items']) == limit and value['nextCursor'] != requested))
    prior = previous['page']['items'][-1] if previous and previous['page']['items'] else None
    previous_ids = {row['revisionId'] for row in previous['page']['items']} if previous else set()
    seen = set()
    for row in value['items']:
        _suite(row)
        _require(row['revisionId'] not in seen and row['revisionId'] not in previous_ids
                 and (prior is None or _instant(row['createdAt']) >= _instant(prior['createdAt'])))
        seen.add(row['revisionId']); prior = row
    return {'selectedScope': selected, 'limit': limit, 'page': value}


def read_suite_page(lab: Client, scope: dict, *, limit=50) -> dict:
    selected = _scope(scope)
    _require(type(limit) is int and 1 <= limit <= 200, 'VALIDATION_FAILED')
    return _page(lab.call('suites.list', query={'limit': limit}), selected, limit)


def next_suite_page(lab: Client, previous: dict) -> dict | None:
    captured = deepcopy(previous)  # Capture before any credential callback.
    _require(isinstance(captured, dict) and set(captured) == {'selectedScope', 'limit', 'page'}, 'VALIDATION_FAILED')
    selected = _scope(captured['selectedScope']); limit = captured['limit']
    _require(type(limit) is int and 1 <= limit <= 200, 'VALIDATION_FAILED')
    _page(captured['page'], selected, limit)
    token = captured['page']['nextCursor']
    if token is None: return None  # No request at the known end of this page chain.
    return _page(lab.call('suites.list', query={'limit': limit, 'cursor': token}), selected, limit, token, captured)


def inspect_suite_revision(lab: Client, page: dict, original_revision_id: str) -> dict:
    captured = deepcopy(page)
    _require(isinstance(captured, dict) and set(captured) == {'selectedScope', 'limit', 'page'} and _id(original_revision_id), 'VALIDATION_FAILED')
    selected = _scope(captured['selectedScope']); limit = captured['limit']
    _require(type(limit) is int and 1 <= limit <= 200, 'VALIDATION_FAILED')
    _page(captured['page'], selected, limit)
    original = next((item for item in captured['page']['items'] if item['revisionId'] == original_revision_id), None)
    _require(original is not None, 'VALIDATION_FAILED')
    value = _suite(lab.call('suites.get', id=original_revision_id))
    _require(value['revisionId'] == original_revision_id and value['name'] == original['name'] and value['definition'] == original['definition']
             and _instant(value['createdAt']) == _instant(original['createdAt'])
             and isinstance(value.get('seriesId'), str) and (value['seriesId'] == '' or _id(value['seriesId']))
             and type(value.get('revision')) is int and 1 <= value['revision'] <= 2147483647
             and 'parentRevisionId' in value and (value['parentRevisionId'] is None or _id(value['parentRevisionId']) and value['parentRevisionId'] != original_revision_id))
    return {'selectedScope': selected, 'suite': value}  # No latest-revision lookup or run submission.

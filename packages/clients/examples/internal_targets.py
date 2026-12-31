"""Inspect independent internal target declarations, never connect or admit work."""
from copy import deepcopy
import hashlib
import json
import re
from evcharginglab import Client, LabError

_16 = {'runtime': 'owned-loopback', 'protocol': 'ocpp1.6', 'implementation': 'local-reference@1', 'policy': 'internal-r0@1'}
_CONTEXT = {'protocol': 'OCPP 2.0.1', 'baselineId': 'ocpp201-ed4-errata-2026-11-app15', 'profile': 'local-ocpp201-internal@1'}
_201 = {'runtime': 'owned-loopback', 'protocol': 'ocpp2.0.1', 'implementation': 'local-reference201@1', 'policy': 'internal-201@1', 'baselineId': _CONTEXT['baselineId'], 'profile': _CONTEXT['profile']}


def _require(value, code='INVALID_RESPONSE'):
    if not value: raise LabError(code, 'Use the exact scoped internal target revision and its independent protocol policy.')


def _id(value, version201=False):
    pattern = r'[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}' if version201 else r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}'
    return isinstance(value, str) and re.fullmatch(pattern, value) is not None


def _text(value, maximum, clean=False):
    if not isinstance(value, str): return False
    try: value.encode('utf8')
    except UnicodeEncodeError: return False
    return 0 < len(value.encode('utf-16-le')) <= maximum * 2 and (not clean or bool(value.strip()) and re.search(r'[\x00-\x1f\x7f]', value) is None)


def _scope(value):
    _require(isinstance(value, dict) and set(value) == {'workspaceId', 'environmentId'}
             and all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in value.values()), 'VALIDATION_FAILED')
    return dict(value)


def _json(value, canonical=False): return json.dumps(value, sort_keys=canonical, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def _target(value, scope, version201=False):
    required = {'revisionId', 'name', 'kind', 'definition', 'fingerprint'} | ({'format', *_CONTEXT} if version201 else set())
    _require(isinstance(value, dict) and set(value) == required and _id(value['revisionId'], version201)
             and _text(value['name'], 100 if version201 else 254, clean=version201) and value['kind'] == 'internal'
             and isinstance(value['definition'], dict) and value['definition'] == (_201 if version201 else _16)
             and isinstance(value['fingerprint'], str) and re.fullmatch(r'[a-f0-9]{64}', value['fingerprint']))
    if version201:
        _require(value['format'] == 'local-ocpp201-target-resource@1' and all(value[k] == v for k, v in _CONTEXT.items()))
    prefix = [scope['workspaceId'], scope['environmentId'], value['revisionId'], value['name'], 'internal']
    original = prefix + [value['definition']] if version201 else prefix + [value['definition'][key] for key in ['runtime', 'protocol', 'implementation', 'policy']]
    _require(hashlib.sha256(_json(original, canonical=version201).encode('utf8')).hexdigest() == value['fingerprint'])
    return value  # Scope/metadata digest consistency is not authority or liveness.


def _list(value, scope, version201=False):
    _require(isinstance(value, dict) and isinstance(value.get('items'), list))
    if version201:
        _require(set(value) == {'format', *_CONTEXT, 'items', 'matchedCount', 'returnedCount', 'truncated'}
                 and value['format'] == 'local-ocpp201-target-list@1' and all(value[k] == v for k, v in _CONTEXT.items())
                 and len(value['items']) <= 200 and type(value['returnedCount']) is int and value['returnedCount'] == len(value['items'])
                 and type(value['matchedCount']) is int and len(value['items']) <= value['matchedCount'] <= 9007199254740991
                 and type(value['truncated']) is bool and value['truncated'] == (value['returnedCount'] < value['matchedCount']))
    else:
        _require(set(value) == {'items', 'nextCursor'} and value['nextCursor'] is None)
        # Legacy SQL has no 200-row limit. Existing SDK response-byte limits remain.
    seen = set()
    for item in value['items']:
        _target(item, scope, version201)
        _require(item['revisionId'] not in seen); seen.add(item['revisionId'])
    return value


def read_internal_targets(lab: Client, scope: dict) -> dict:
    selected = _scope(scope)
    return {'selectedScope': selected, 'protocol': 'OCPP 1.6J', 'observation': _list(lab.call('targets.list'), selected)}


def inspect_internal_target(lab: Client, read: dict, original_revision_id: str) -> dict:
    captured = deepcopy(read)
    _require(isinstance(captured, dict) and set(captured) == {'selectedScope', 'protocol', 'observation'}
             and captured['protocol'] == 'OCPP 1.6J' and _id(original_revision_id), 'VALIDATION_FAILED')
    selected = _scope(captured['selectedScope']); _list(captured['observation'], selected)
    original = next((item for item in captured['observation']['items'] if item['revisionId'] == original_revision_id), None)
    _require(original is not None, 'VALIDATION_FAILED')
    current = _target(lab.call('targets.get', id=original_revision_id), selected)
    _require(current == original)
    return {'selectedScope': selected, 'protocol': 'OCPP 1.6J', 'target': current}


def read_internal_targets201(lab: Client, scope: dict) -> dict:
    selected = _scope(scope)
    return {'selectedScope': selected, 'protocol': 'OCPP 2.0.1', 'observation': _list(lab.call('targets201.list'), selected, True)}


def select_internal_target201(read: dict, original_revision_id: str) -> dict:
    captured = deepcopy(read)
    _require(isinstance(captured, dict) and set(captured) == {'selectedScope', 'protocol', 'observation'}
             and captured['protocol'] == 'OCPP 2.0.1' and _id(original_revision_id, True), 'VALIDATION_FAILED')
    selected = _scope(captured['selectedScope']); _list(captured['observation'], selected, True)
    original = next((item for item in captured['observation']['items'] if item['revisionId'] == original_revision_id), None)
    _require(original is not None, 'VALIDATION_FAILED')
    return {'selectedScope': selected, 'protocol': 'OCPP 2.0.1', 'target': original}  # Local selection; no targets201.get operation.

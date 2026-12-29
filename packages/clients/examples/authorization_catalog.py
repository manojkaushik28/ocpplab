"""Read synthetic StationTest definitions only; no grants, cache action or run."""
from datetime import datetime
import re
from evcharginglab import Client, LabError

_RESOURCE = {'revisionId', 'familyId', 'revision', 'parentRevisionId', 'definition', 'createdBy', 'createdAt', 'fingerprint'}
_DEFINITION = {'revision', 'name', 'description', 'store', 'protocol', 'cacheEnabled', 'entries'}
_UUID = r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}'


def _require(condition, code='INVALID_RESPONSE'):
    if not condition:
        raise LabError(code, 'Use the original bounded synthetic StationTest catalog observation.')


def _text(value, maximum, required=False):
    if not isinstance(value, str) or re.search(r'[\x00-\x1f\x7f]', value) or required and not value.strip():
        return False
    try:
        return len(value.encode('utf-16-le')) <= maximum * 2
    except UnicodeEncodeError:
        return False


def _utc(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z', value):
        return False
    try:
        return datetime.fromisoformat(value.replace('Z', '+00:00')).isoformat(timespec='milliseconds').replace('+00:00', 'Z') == value
    except ValueError:
        return False


def _expiry(value):
    return isinstance(value, str) and value.startswith('20') and _utc(value)


def _catalog(value, original_revision_id=None):
    _require(isinstance(value, dict) and set(value) == _RESOURCE)
    family, revision = value['familyId'], value['revision']
    _require(isinstance(family, str) and re.fullmatch(_UUID, family) is not None
             and type(revision) is int and 1 <= revision <= 10000)
    _require(value['revisionId'] == family + '@' + str(revision)
             and value['parentRevisionId'] == (None if revision == 1 else family + '@' + str(revision - 1)))
    _require(original_revision_id is None or value['revisionId'] == original_revision_id)
    _require(isinstance(value['fingerprint'], str) and re.fullmatch(r'[a-f0-9]{64}', value['fingerprint']) is not None
             and isinstance(value['createdBy'], str) and bool(value['createdBy']) and _utc(value['createdAt']))
    definition = value['definition']
    _require(isinstance(definition, dict) and set(definition) == _DEFINITION
             and definition['revision'] == 'local-authorization-catalog@1'
             and definition['store'] == 'StationTest' and definition['protocol'] == 'OCPP 1.6J'
             and type(definition['cacheEnabled']) is bool and _text(definition['name'], 100, True)
             and _text(definition['description'], 500))
    entries = definition['entries']
    _require(isinstance(entries, list) and 1 <= len(entries) <= 64)
    previous = ''
    for entry in entries:
        _require(isinstance(entry, dict) and {'alias', 'status', 'concurrency'} <= set(entry)
                 and set(entry) <= {'alias', 'status', 'concurrency', 'expiresAt'})
        alias = entry['alias']
        _require(isinstance(alias, str) and re.fullmatch(r'LAB_[A-Z0-9_]{1,16}', alias) is not None
                 and alias > previous and entry['status'] in ('Accepted', 'Blocked', 'Invalid')
                 and entry['concurrency'] == 'single-active')
        if 'expiresAt' in entry:
            _require(entry['status'] == 'Accepted' and _expiry(entry['expiresAt']))
        previous = alias
    return value  # Alias status/expiry/cacheEnabled are definitions, not live authority.


def list_station_catalogs(lab: Client, query: str = '') -> dict:
    _require(_text(query, 100), 'VALIDATION_FAILED')
    query = query.strip()
    value = lab.call('authorizationcatalog.list', query={'store': 'StationTest', 'q': query})
    _require(isinstance(value, dict) and set(value) == {'revision', 'query', 'source', 'items', 'matchedCount', 'returnedCount', 'limit', 'truncated'}
             and value.get('revision') == 'local-authorization-catalog@1'
             and value.get('query') == {'store': 'StationTest', 'q': query})
    source, items = value.get('source'), value.get('items')
    _require(isinstance(source, dict) and set(source) == {'store', 'status', 'meaning'}
             and isinstance(source.get('meaning'), str) and source.get('store') == 'StationTest' and source.get('status') == 'Available')
    _require(isinstance(items, list) and value.get('limit') == 200
             and type(value.get('matchedCount')) is int and value['matchedCount'] >= 0
             and len(items) == min(200, value['matchedCount'])
             and type(value.get('returnedCount')) is int and value['returnedCount'] == len(items)
             and type(value.get('truncated')) is bool and value['truncated'] == (value['matchedCount'] > len(items)))
    for item in items:
        _catalog(item)
    _require(len({item['revisionId'] for item in items}) == len(items))
    return value  # One newest-200 window; there is no continuation cursor.


def inspect_station_catalog(lab: Client, original_revision_id: str) -> dict:
    _require(isinstance(original_revision_id, str) and re.fullmatch(_UUID + r'@[1-9][0-9]{0,4}', original_revision_id) is not None
             and int(original_revision_id.rsplit('@', 1)[1]) <= 10000, 'VALIDATION_FAILED')
    return _catalog(lab.call('authorizationcatalog.get', id=original_revision_id), original_revision_id)
